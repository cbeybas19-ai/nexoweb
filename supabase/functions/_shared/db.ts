/* Acceso a Supabase por REST con service_role. SOLO se ejecuta en el servidor
   (Edge Functions). El navegador nunca ve esta llave. */

export function sbUrlBase(): string {
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) throw new Error("Falta SUPABASE_URL");
  return url.replace(/\/$/, "");
}

function serviceKey(): string {
  const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!k) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY");
  return k;
}

export async function sbFetch(ruta: string, init: RequestInit = {}): Promise<Response> {
  const cabeceras = new Headers(init.headers);
  cabeceras.set("apikey", serviceKey());
  cabeceras.set("Authorization", "Bearer " + serviceKey());
  if (!cabeceras.has("Accept")) cabeceras.set("Accept", "application/json");
  if (init.body && !cabeceras.has("Content-Type")) cabeceras.set("Content-Type", "application/json");
  return fetch(sbUrlBase() + "/rest/v1" + ruta, { ...init, headers: cabeceras });
}

export async function sbJson<T = unknown>(ruta: string, init: RequestInit = {}): Promise<{ status: number; data: T | null }> {
  try {
    const r = await sbFetch(ruta, init);
    const texto = await r.text();
    let data: unknown = null;
    if (texto) {
      try { data = JSON.parse(texto); } catch { data = null; }
    }
    return { status: r.status, data: data as T | null };
  } catch {
    return { status: 0, data: null };
  }
}

export interface EntradaAuditoria {
  usuarioId: string | null;
  accion: "ver" | "crear" | "editar" | "eliminar" | "login" | "login_fallido";
  tabla: string;
  registroId?: string | null;
  ip?: string | null;
}

/* Registra auditoría (regla: quién vio qué y cuándo). Nunca lanza: la auditoría
   no debe tumbar la operación principal, pero sí se intenta siempre. */
export async function registrarAuditoria(e: EntradaAuditoria): Promise<void> {
  try {
    await sbJson("/auditoria", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        usuario_id: e.usuarioId,
        accion: e.accion,
        tabla: e.tabla,
        registro_id: e.registroId ?? null,
        ip: e.ip ?? null,
      }),
    });
  } catch {
    /* silencioso a propósito: no loguear datos sensibles (regla 9) */
  }
}

export function errorInterno() {
  console.error("nexoweb: error interno en Edge Function"); // sin datos del cliente (regla 9)
}
