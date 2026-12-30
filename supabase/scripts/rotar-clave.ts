/* =====================================================================
   NexoWeb · FASE 1 · Rotación de ENCRYPTION_KEY (regla 10)
   Descifra con la clave VIEJA y recifra con la NUEVA todos los campos
   sensibles de `clientes` y `mensajes`. Se ejecuta desde tu equipo, NUNCA
   desde el navegador, con la service_role en variables de entorno.

   Uso (requiere Deno instalado):
     $env:OLD_ENCRYPTION_KEY="<base64 32 bytes vieja>"
     $env:NEW_ENCRYPTION_KEY="<base64 32 bytes nueva>"
     $env:SUPABASE_URL="https://<ref>.supabase.co"
     $env:SUPABASE_SERVICE_ROLE_KEY="<service_role>"
     deno run --allow-net --allow-env supabase/scripts/rotar-clave.ts

   Es reanudable: si un campo ya se puede descifrar con la clave nueva, se
   salta. Hacer respaldo antes y, al terminar, cambiar el secret
   ENCRYPTION_KEY en Supabase por la clave nueva y redesplegar.
   No imprime datos de clientes (regla 9).
   ===================================================================== */
import { importarLlave, descifrarCampo, cifrarCampo, esCifrado } from "../functions/_shared/crypto.ts";

const URL_BASE = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const VIEJA = Deno.env.get("OLD_ENCRYPTION_KEY") || "";
const NUEVA = Deno.env.get("NEW_ENCRYPTION_KEY") || "";

if (!URL_BASE || !SERVICE || !VIEJA || !NUEVA) {
  console.error("Faltan variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OLD_ENCRYPTION_KEY, NEW_ENCRYPTION_KEY");
  Deno.exit(1);
}

const llaveVieja = await importarLlave(VIEJA);
const llaveNueva = await importarLlave(NUEVA);
if (VIEJA.replace(/\s+/g, "") === NUEVA.replace(/\s+/g, "")) {
  console.error("La clave nueva es igual a la vieja; no hay nada que rotar.");
  Deno.exit(1);
}

async function sb(ruta: string, init: RequestInit = {}): Promise<Response> {
  const cabeceras = new Headers(init.headers);
  cabeceras.set("apikey", SERVICE);
  cabeceras.set("Authorization", "Bearer " + SERVICE);
  if (init.body) cabeceras.set("Content-Type", "application/json");
  return fetch(URL_BASE + "/rest/v1" + ruta, { ...init, headers: cabeceras });
}

/* Devuelve el valor recifrado con la clave nueva, o null si ya estaba migrado. */
async function recifrar(valor: unknown): Promise<string | null> {
  if (valor == null || valor === "") return null;
  const texto = String(valor);
  if (!esCifrado(texto)) return null; // no tocamos datos que no estén cifrados
  try {
    await descifrarCampo(texto, llaveNueva);
    return null; // ya está con la clave nueva
  } catch {
    /* sigue: debe estar con la vieja */
  }
  const plano = await descifrarCampo(texto, llaveVieja);
  return cifrarCampo(plano, llaveNueva);
}

let clientesMigrados = 0;
let mensajesMigrados = 0;

// ---------- clientes: telefono + email ----------
{
  const r = await sb("/clientes?select=id,telefono,email&limit=1000");
  if (!r.ok) { console.error("No se pudieron leer clientes (status " + r.status + ")"); Deno.exit(1); }
  const filas = (await r.json()) as { id: string; telefono: string | null; email: string | null }[];
  for (const f of filas) {
    const parche: Record<string, string> = {};
    const tel = await recifrar(f.telefono);
    if (tel) parche.telefono = tel;
    const email = await recifrar(f.email);
    if (email) parche.email = email;
    if (Object.keys(parche).length === 0) continue;
    const pr = await sb("/clientes?id=eq." + encodeURIComponent(f.id), {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(parche),
    });
    if (!pr.ok) { console.error("Fallo al actualizar un cliente (status " + pr.status + ")"); Deno.exit(1); }
    clientesMigrados++;
  }
}

// ---------- mensajes: telefono ----------
{
  const r = await sb("/mensajes?select=id,telefono&limit=5000");
  if (!r.ok) { console.error("No se pudieron leer mensajes (status " + r.status + ")"); Deno.exit(1); }
  const filas = (await r.json()) as { id: string; telefono: string | null }[];
  for (const f of filas) {
    const tel = await recifrar(f.telefono);
    if (!tel) continue;
    const pr = await sb("/mensajes?id=eq." + encodeURIComponent(f.id), {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ telefono: tel }),
    });
    if (!pr.ok) { console.error("Fallo al actualizar un mensaje (status " + pr.status + ")"); Deno.exit(1); }
    mensajesMigrados++;
  }
}

console.log("Rotación terminada. Filas actualizadas: clientes=" + clientesMigrados + ", mensajes=" + mensajesMigrados);
console.log("Siguiente paso: cambiar ENCRYPTION_KEY en los secrets de Supabase por la clave nueva y redesplegar las funciones.");
