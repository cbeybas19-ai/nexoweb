/* =====================================================================
   NexoWeb · FASE 1 · Edge Function: panel-login
   Verifica email + contraseña contra la tabla usuarios usando Argon2id.
   Devuelve un JWT de sesión (8 h) firmado con SESSION_SECRET.
   Registra en auditoría cada intento (login / login_fallido).
   ===================================================================== */
import { cabecerasCors, respuestaJson } from "../_shared/http.ts";
import { verificarPassword } from "../_shared/argon2.ts";
import { firmarSesion } from "../_shared/jwt.ts";
import { sbJson, registrarAuditoria } from "../_shared/db.ts";
import { normalizarEmail, ipValida, esEmailValido } from "../_shared/validate.ts";

interface UsuarioFila {
  id: string;
  nombre: string;
  email: string;
  password_hash: string;
  rol: string;
  activo: boolean;
}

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

  const email = normalizarEmail(typeof body?.email === "string" ? body.email : "");
  const password = typeof body?.password === "string" ? body.password : "";
  const ip = ipValida(req.headers.get("x-forwarded-for"));

  if (!esEmailValido(email) || password.length < 1 || password.length > 200) {
    return respuestaJson({ ok: false, error: "credenciales_invalidas" }, 401, cors);
  }

  const r = await sbJson<UsuarioFila[]>(
    "/usuarios?select=id,nombre,email,password_hash,rol,activo&email=eq." + encodeURIComponent(email) + "&limit=1"
  );
  const u = Array.isArray(r.data) ? r.data[0] : null;

  const valido = !!u && u.activo === true && (await verificarPassword(password, u.password_hash));

  if (!valido) {
    await registrarAuditoria({
      usuarioId: u?.id ?? null,
      accion: "login_fallido",
      tabla: "usuarios",
      registroId: u?.id ?? null,
      ip,
    });
    return respuestaJson({ ok: false, error: "credenciales_invalidas" }, 401, cors);
  }

  const secreto = Deno.env.get("SESSION_SECRET") || "";
  if (secreto.length < 32) {
    console.error("panel-login: SESSION_SECRET ausente o demasiado corto");
    return respuestaJson({ ok: false, error: "servicio_no_configurado" }, 500, cors);
  }

  const duracionSeg = 8 * 3600;
  const token = await firmarSesion({ sub: u.id, rol: u.rol, nombre: u.nombre }, secreto, duracionSeg);

  await sbJson("/usuarios?id=eq." + encodeURIComponent(u.id), {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ ultimo_acceso: new Date().toISOString() }),
  });
  await registrarAuditoria({ usuarioId: u.id, accion: "login", tabla: "usuarios", registroId: u.id, ip });

  return respuestaJson(
    {
      ok: true,
      token,
      usuario: { id: u.id, nombre: u.nombre, rol: u.rol },
      expira_en_segundos: duracionSeg,
    },
    200,
    cors
  );
});
