/* =====================================================================
   NexoWeb · FASE 1 · Edge Function: crear-usuario
   Bootstrap del primer admin (con SETUP_TOKEN) y creación de más usuarios
   (con sesión de admin). Nunca devuelve el hash.
   Roles: admin · comercial · lectura
   ===================================================================== */
import { cabecerasCors, respuestaJson } from "../_shared/http.ts";
import { hashPassword, igualdadConstante } from "../_shared/argon2.ts";
import { verificarSesion } from "../_shared/jwt.ts";
import { sbJson, registrarAuditoria } from "../_shared/db.ts";
import { validarPassword, normalizarEmail, esEmailValido, ipValida, textoLimpio } from "../_shared/validate.ts";

interface UsuarioDb {
  id: string;
  rol: string;
  activo: boolean;
}

const ROLES_VALIDOS = ["admin", "comercial", "lectura"];

Deno.serve(async (req: Request) => {
  const cors = cabecerasCors(req);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return respuestaJson({ ok: false, error: "metodo_no_permitido" }, 405, cors);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return respuestaJson({ ok: false, error: "json_invalido" }, 400, cors);
  }
  const ip = ipValida(req.headers.get("x-forwarded-for"));

  // ¿Ya existe algún admin? Si no, esto es el bootstrap y se exige SETUP_TOKEN.
  const rAdmin = await sbJson<{ id: string }[]>("/usuarios?select=id&rol=eq.admin&limit=1");
  const hayAdmin = Array.isArray(rAdmin.data) && rAdmin.data.length > 0;

  let actorId: string | null = null;
  if (hayAdmin) {
    const auth = req.headers.get("authorization") || "";
    const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
    const secreto = Deno.env.get("SESSION_SECRET") || "";
    if (secreto.length < 32) return respuestaJson({ ok: false, error: "servicio_no_configurado" }, 500, cors);
    const sesion = await verificarSesion(token, secreto);
    if (!sesion) return respuestaJson({ ok: false, error: "sesion_invalida" }, 401, cors);
    const ru = await sbJson<UsuarioDb[]>("/usuarios?select=id,rol,activo&id=eq." + encodeURIComponent(sesion.sub) + "&limit=1");
    const u = Array.isArray(ru.data) ? ru.data[0] : null;
    if (!u || !u.activo) return respuestaJson({ ok: false, error: "sesion_invalida" }, 401, cors);
    if (u.rol !== "admin") return respuestaJson({ ok: false, error: "sin_permiso" }, 403, cors);
    actorId = u.id;
  } else {
    const setup = String(body?.setup_token || "");
    const esperado = Deno.env.get("SETUP_TOKEN") || "";
    if (esperado.length < 16 || !igualdadConstante(setup, esperado)) {
      return respuestaJson({ ok: false, error: "setup_token_invalido" }, 403, cors);
    }
  }

  // Validación de datos
  const nombre = textoLimpio(body?.nombre, 120);
  if (nombre.length < 2) return respuestaJson({ ok: false, error: "datos_invalidos", campo: "nombre" }, 400, cors);

  const email = normalizarEmail(typeof body?.email === "string" ? body.email : "");
  if (!esEmailValido(email)) return respuestaJson({ ok: false, error: "datos_invalidos", campo: "email" }, 400, cors);

  const password = typeof body?.password === "string" ? body.password : "";
  const errorPassword = validarPassword(password);
  if (errorPassword) return respuestaJson({ ok: false, error: "password_invalida", detalle: errorPassword }, 400, cors);

  // En el bootstrap el primer usuario SIEMPRE es admin
  const rol = hayAdmin
    ? (ROLES_VALIDOS.includes(String(body?.rol)) ? String(body.rol) : "comercial")
    : "admin";

  const hash = await hashPassword(password);
  const ins = await sbJson<{ id: string }[]>("/usuarios", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ nombre, email, password_hash: hash, rol }),
  });
  if (ins.status === 409) return respuestaJson({ ok: false, error: "email_ya_existe" }, 409, cors);
  if (ins.status < 200 || ins.status >= 300 || !ins.data) {
    console.error("crear-usuario: fallo al insertar usuario (status " + ins.status + ")");
    return respuestaJson({ ok: false, error: "error_interno" }, 500, cors);
  }
  const creado = Array.isArray(ins.data) ? ins.data[0] : (ins.data as { id: string });

  await registrarAuditoria({
    usuarioId: actorId,
    accion: "crear",
    tabla: "usuarios",
    registroId: creado?.id ?? null,
    ip,
  });

  return respuestaJson({ ok: true, usuario: { id: creado?.id, nombre, email, rol } }, 201, cors);
});
