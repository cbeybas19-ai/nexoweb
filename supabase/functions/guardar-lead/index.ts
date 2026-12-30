/* =====================================================================
   NexoWeb · FASE 1 · Edge Function: guardar-lead
   Flujo (F1.2): Formulario → validación servidor → cifrado AES-256 →
   Supabase (cliente + mensaje + auditoría en una transacción) →
   respuesta con enlace de WhatsApp (doble canal: el lead queda guardado
   aunque el WhatsApp nunca se envíe).
   Secretos: ENCRYPTION_KEY · WHATSAPP_NUMBER · WHATSAPP_WEBHOOK_URL · ALLOWED_ORIGINS
   ===================================================================== */
import { cabecerasCors, respuestaJson } from "../_shared/http.ts";
import { importarLlave, cifrarCampo } from "../_shared/crypto.ts";
import { sbJson } from "../_shared/db.ts";
import { validarLead, construirUrlWhatsApp, ipValida } from "../_shared/validate.ts";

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
  if (!body || typeof body !== "object") return respuestaJson({ ok: false, error: "json_invalido" }, 400, cors);

  // Trampa para bots: el formulario trae un campo oculto "website". Si viene lleno,
  // se responde ok sin guardar nada (no se le da pistas al bot).
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return respuestaJson({ ok: true, lead_id: null, whatsapp_url: null }, 200, cors);
  }

  const validacion = validarLead(body);
  if (!validacion.ok) {
    return respuestaJson({ ok: false, error: "datos_invalidos", errores: validacion.errores }, 422, cors);
  }
  const datos = validacion.datos;
  const ip = ipValida(req.headers.get("x-forwarded-for"));

  // 1) Cifrado campo por campo con la llave maestra (solo variable de entorno)
  let llave: CryptoKey;
  try {
    llave = await importarLlave(Deno.env.get("ENCRYPTION_KEY") || "");
  } catch {
    console.error("guardar-lead: ENCRYPTION_KEY ausente o inválida");
    return respuestaJson({ ok: false, error: "servicio_no_configurado" }, 500, cors);
  }
  const telefonoCifrado = await cifrarCampo(datos.telefono, llave);
  const emailCifrado = datos.email ? await cifrarCampo(datos.email, llave) : null;

  // 2) Guardado atómico: cliente + mensaje + auditoría (función SQL 004)
  const rpc = await sbJson<unknown>("/rpc/api_crear_lead", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      p_nombre: datos.nombre,
      p_negocio: datos.negocio || null,
      p_telefono_cifrado: telefonoCifrado,
      p_email_cifrado: emailCifrado,
      p_plan: datos.plan || null,
      p_mensaje: datos.mensaje || null,
      p_origen: datos.origen,
      p_ip: ip,
    }),
  });
  if (rpc.status < 200 || rpc.status >= 300 || !rpc.data) {
    console.error("guardar-lead: fallo al guardar en base de datos (status " + rpc.status + ")");
    return respuestaJson({ ok: false, error: "no_se_pudo_guardar" }, 500, cors);
  }
  const fila = (Array.isArray(rpc.data) ? rpc.data[0] : rpc.data) as { mensaje_id?: string } | null;
  const leadId = fila?.mensaje_id ?? null;

  // 3) Aviso opcional por webhook (best-effort: si falla, el lead YA quedó guardado)
  const webhook = Deno.env.get("WHATSAPP_WEBHOOK_URL") || "";
  if (webhook) {
    try {
      await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: "nuevo_lead",
          lead_id: leadId,
          nombre: datos.nombre,
          negocio: datos.negocio,
          plan: datos.plan,
          mensaje: datos.mensaje,
          telefono: datos.telefono,
          fecha: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      console.error("guardar-lead: el aviso por webhook falló (el lead sí quedó guardado)");
    }
  }

  // 4) Enlace de WhatsApp para que el visitante envíe su mensaje (doble canal)
  const texto =
    "Hola, soy " + datos.nombre + "." +
    (datos.negocio ? "\nNegocio: " + datos.negocio : "") +
    "\nTeléfono: " + datos.telefono +
    (datos.plan ? "\nPlan de interés: " + datos.plan : "") +
    (datos.mensaje ? "\n\n" + datos.mensaje : "") +
    "\n\n(Enviado desde la página web)";
  const whatsappUrl = construirUrlWhatsApp(Deno.env.get("WHATSAPP_NUMBER") || "", texto);

  return respuestaJson({ ok: true, lead_id: leadId, whatsapp_url: whatsappUrl }, 200, cors);
});
