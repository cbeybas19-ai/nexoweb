/* =====================================================================
   NexoWeb · FASE 1 · Edge Function: panel-api
   API del panel interno. Valida la sesión (JWT), aplica roles y audita.
   Roles:
     admin     → leads (ver/editar estado) · clientes (lista y ficha) · auditoría · usuarios
     comercial → leads (ver/editar estado)
     lectura   → leads en SOLO LECTURA y con contacto enmascarado
   Los datos sensibles se descifran SOLO aquí, en el servidor, al abrir la ficha.
   ===================================================================== */
import { cabecerasCors, respuestaJson } from "../_shared/http.ts";
import { verificarSesion } from "../_shared/jwt.ts";
import { importarLlave, descifrarCampo, enmascarar } from "../_shared/crypto.ts";
import { hashPassword } from "../_shared/argon2.ts";
import { sbJson, registrarAuditoria, errorInterno } from "../_shared/db.ts";
import { validarPassword, normalizarEmail, esEmailValido, ipValida, textoLimpio } from "../_shared/validate.ts";

const ESTADOS = ["nuevo", "contactado", "cotizado", "cerrado", "perdido"];
const ROLES = ["admin", "comercial", "lectura"];
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface UsuarioDb {
  id: string;
  nombre: string;
  email: string;
  rol: string;
  activo: boolean;
}

Deno.serve(async (req: Request) => {
  const cors = cabecerasCors(req);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return respuestaJson({ ok: false, error: "metodo_no_permitido" }, 405, cors);

  const prohibido = () => respuestaJson({ ok: false, error: "sin_permiso" }, 403, cors);
  const errorDb = () => {
    errorInterno();
    return respuestaJson({ ok: false, error: "error_interno" }, 500, cors);
  };

  try {
    // ---------- 1) Sesión válida y usuario activo ----------
    const auth = req.headers.get("authorization") || "";
    const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
    const secreto = Deno.env.get("SESSION_SECRET") || "";
    if (secreto.length < 32) return respuestaJson({ ok: false, error: "servicio_no_configurado" }, 500, cors);
    const sesion = await verificarSesion(token, secreto);
    if (!sesion) return respuestaJson({ ok: false, error: "sesion_invalida" }, 401, cors);

    const ru = await sbJson<UsuarioDb[]>(
      "/usuarios?select=id,nombre,email,rol,activo&id=eq." + encodeURIComponent(sesion.sub) + "&limit=1"
    );
    const usuario = Array.isArray(ru.data) ? ru.data[0] : null;
    if (!usuario || !usuario.activo) return respuestaJson({ ok: false, error: "sesion_invalida" }, 401, cors);
    const rol = usuario.rol;
    const ip = ipValida(req.headers.get("x-forwarded-for"));

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return respuestaJson({ ok: false, error: "json_invalido" }, 400, cors);
    }
    const accion = typeof body?.action === "string" ? body.action : "";
    const permitir = (...roles: string[]) => roles.includes(rol);

    // ---------- 2) Llave de cifrado (solo si hace falta descifrar) ----------
    let llave: CryptoKey | null = null;
    async function obtenerLlave(): Promise<CryptoKey> {
      if (!llave) llave = await importarLlave(Deno.env.get("ENCRYPTION_KEY") || "");
      return llave;
    }
    async function descifrarOFallo(valor: unknown): Promise<string | null> {
      if (valor == null || valor === "") return null;
      try {
        return await descifrarCampo(String(valor), await obtenerLlave());
      } catch {
        return null;
      }
    }

    // ---------- 3) Acciones ----------
    switch (accion) {
      // ===================== LEADS =====================
      case "leads.list": {
        const r = await sbJson<Record<string, unknown>[]>(
          "/mensajes?select=id,created_at,estado,plan,mensaje,telefono,cliente_id,clientes(nombre,negocio,email)&order=created_at.desc&limit=200"
        );
        if (r.status >= 300 || !Array.isArray(r.data)) return errorDb();
        const esLectura = rol === "lectura";
        const leads = [];
        for (const f of r.data) {
          const c = (f.clientes as Record<string, unknown> | null) || {};
          const telPlano = await descifrarOFallo(f.telefono);
          const emailPlano = await descifrarOFallo(c.email);
          leads.push({
            id: f.id,
            fecha: f.created_at,
            estado: f.estado,
            plan: f.plan,
            mensaje: f.mensaje,
            telefono: esLectura ? enmascarar(telPlano) : telPlano,
            email: esLectura ? enmascarar(emailPlano) : emailPlano,
            cliente: { nombre: c.nombre || "", negocio: c.negocio || "" },
            cliente_id: f.cliente_id,
          });
        }
        return respuestaJson({ ok: true, rol, leads }, 200, cors);
      }

      case "leads.ver": {
        const id = textoLimpio(body?.id, 40);
        if (!RE_UUID.test(id)) return respuestaJson({ ok: false, error: "id_invalido" }, 400, cors);
        const r = await sbJson<Record<string, unknown>[]>(
          "/mensajes?id=eq." + encodeURIComponent(id) +
            "&select=id,created_at,estado,plan,mensaje,telefono,cliente_id,clientes(id,nombre,negocio,telefono,email,plan_interes,origen,consentimiento,consentimiento_fecha,created_at)&limit=1"
        );
        if (r.status >= 300) return errorDb();
        const f = Array.isArray(r.data) ? r.data[0] : null;
        if (!f) return respuestaJson({ ok: false, error: "no_encontrado" }, 404, cors);
        const c = (f.clientes as Record<string, unknown> | null) || {};
        const esLectura = rol === "lectura";
        const tel = await descifrarOFallo(f.telefono);
        const telC = await descifrarOFallo(c.telefono);
        const emailC = await descifrarOFallo(c.email);
        await registrarAuditoria({ usuarioId: usuario.id, accion: "ver", tabla: "mensajes", registroId: id, ip });
        return respuestaJson(
          {
            ok: true,
            lead: {
              id: f.id,
              fecha: f.created_at,
              estado: f.estado,
              plan: f.plan,
              mensaje: f.mensaje,
              telefono: esLectura ? enmascarar(tel) : tel,
              cliente: {
                id: c.id ?? null,
                nombre: c.nombre ?? "",
                negocio: c.negocio ?? "",
                telefono: esLectura ? enmascarar(telC) : telC,
                email: esLectura ? enmascarar(emailC) : emailC,
                plan_interes: c.plan_interes ?? null,
                origen: c.origen ?? null,
                consentimiento: c.consentimiento ?? null,
                consentimiento_fecha: c.consentimiento_fecha ?? null,
                created_at: c.created_at ?? null,
              },
            },
          },
          200,
          cors
        );
      }

      case "leads.estado": {
        if (!permitir("admin", "comercial")) return prohibido();
        const id = textoLimpio(body?.id, 40);
        const estado = textoLimpio(body?.estado, 20);
        if (!RE_UUID.test(id) || !ESTADOS.includes(estado)) {
          return respuestaJson({ ok: false, error: "datos_invalidos" }, 400, cors);
        }
        const r = await sbJson<Record<string, unknown>[]>(
          "/mensajes?id=eq." + encodeURIComponent(id),
          {
            method: "PATCH",
            headers: { Prefer: "return=representation" },
            body: JSON.stringify({ estado }),
          }
        );
        if (r.status >= 300) return errorDb();
        if (!Array.isArray(r.data) || r.data.length === 0) return respuestaJson({ ok: false, error: "no_encontrado" }, 404, cors);
        await registrarAuditoria({ usuarioId: usuario.id, accion: "editar", tabla: "mensajes", registroId: id, ip });
        return respuestaJson({ ok: true, estado }, 200, cors);
      }

      // ===================== CLIENTES (solo admin) =====================
      case "clientes.list": {
        if (!permitir("admin")) return prohibido();
        const r = await sbJson<Record<string, unknown>[]>(
          "/clientes?select=id,nombre,negocio,plan_interes,origen,consentimiento,created_at,telefono,email&order=created_at.desc&limit=200"
        );
        if (r.status >= 300 || !Array.isArray(r.data)) return errorDb();
        const clientes = [];
        for (const f of r.data) {
          clientes.push({
            id: f.id,
            nombre: f.nombre,
            negocio: f.negocio,
            plan_interes: f.plan_interes,
            origen: f.origen,
            consentimiento: f.consentimiento,
            fecha: f.created_at,
            telefono: enmascarar(await descifrarOFallo(f.telefono)),
            email: enmascarar(await descifrarOFallo(f.email)),
          });
        }
        return respuestaJson({ ok: true, clientes }, 200, cors);
      }

      case "clientes.ver": {
        if (!permitir("admin")) return prohibido();
        const id = textoLimpio(body?.id, 40);
        if (!RE_UUID.test(id)) return respuestaJson({ ok: false, error: "id_invalido" }, 400, cors);
        const r = await sbJson<Record<string, unknown>[]>(
          "/clientes?id=eq." + encodeURIComponent(id) +
            "&select=id,nombre,negocio,telefono,email,plan_interes,origen,consentimiento,consentimiento_fecha,created_at,updated_at&limit=1"
        );
        if (r.status >= 300) return errorDb();
        const f = Array.isArray(r.data) ? r.data[0] : null;
        if (!f) return respuestaJson({ ok: false, error: "no_encontrado" }, 404, cors);
        const ficha = {
          id: f.id,
          nombre: f.nombre,
          negocio: f.negocio,
          telefono: await descifrarOFallo(f.telefono),
          email: await descifrarOFallo(f.email),
          plan_interes: f.plan_interes,
          origen: f.origen,
          consentimiento: f.consentimiento,
          consentimiento_fecha: f.consentimiento_fecha,
          created_at: f.created_at,
          updated_at: f.updated_at,
        };
        await registrarAuditoria({ usuarioId: usuario.id, accion: "ver", tabla: "clientes", registroId: id, ip });
        return respuestaJson({ ok: true, cliente: ficha }, 200, cors);
      }

      // ===================== AUDITORÍA (solo admin) =====================
      case "auditoria.list": {
        if (!permitir("admin")) return prohibido();
        const r = await sbJson<Record<string, unknown>[]>(
          "/auditoria?select=id,fecha,usuario_id,accion,tabla,registro_id,ip,usuarios(nombre,email)&order=fecha.desc&limit=200"
        );
        if (r.status >= 300 || !Array.isArray(r.data)) return errorDb();
        const registros = r.data.map((f) => {
          const u = (f.usuarios as Record<string, unknown> | null) || {};
          return {
            id: f.id,
            fecha: f.fecha,
            usuario: u.nombre ?? "(sistema / anónimo)",
            accion: f.accion,
            tabla: f.tabla,
            registro_id: f.registro_id,
            ip: f.ip,
          };
        });
        return respuestaJson({ ok: true, registros }, 200, cors);
      }

      // ===================== USUARIOS (solo admin) =====================
      case "usuarios.list": {
        if (!permitir("admin")) return prohibido();
        const r = await sbJson<unknown[]>(
          "/usuarios?select=id,nombre,email,rol,activo,ultimo_acceso&order=nombre.asc"
        );
        if (r.status >= 300 || !Array.isArray(r.data)) return errorDb();
        return respuestaJson({ ok: true, usuarios: r.data }, 200, cors);
      }

      case "usuarios.crear": {
        if (!permitir("admin")) return prohibido();
        const nombre = textoLimpio(body?.nombre, 120);
        const email = normalizarEmail(typeof body?.email === "string" ? body.email : "");
        const password = typeof body?.password === "string" ? body.password : "";
        const rolNuevo = textoLimpio(body?.rol, 20);
        if (nombre.length < 2 || !esEmailValido(email)) {
          return respuestaJson({ ok: false, error: "datos_invalidos" }, 400, cors);
        }
        const errPass = validarPassword(password);
        if (errPass) return respuestaJson({ ok: false, error: "password_invalida", detalle: errPass }, 400, cors);
        if (!ROLES.includes(rolNuevo)) return respuestaJson({ ok: false, error: "rol_invalido" }, 400, cors);

        const hash = await hashPassword(password);
        const ins = await sbJson<{ id: string }[]>("/usuarios", {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ nombre, email, password_hash: hash, rol: rolNuevo }),
        });
        if (ins.status === 409) return respuestaJson({ ok: false, error: "email_ya_existe" }, 409, cors);
        if (ins.status >= 300 || !ins.data) return errorDb();
        const creado = Array.isArray(ins.data) ? ins.data[0] : (ins.data as { id: string });
        await registrarAuditoria({ usuarioId: usuario.id, accion: "crear", tabla: "usuarios", registroId: creado?.id ?? null, ip });
        return respuestaJson({ ok: true, usuario: { id: creado?.id, nombre, email, rol: rolNuevo } }, 201, cors);
      }

      default:
        return respuestaJson({ ok: false, error: "accion_desconocida" }, 400, cors);
    }
  } catch (err) {
    console.error("panel-api: excepción no controlada");
    return respuestaJson({ ok: false, error: "error_interno" }, 500, cors);
  }
});
