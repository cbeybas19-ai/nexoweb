/* Validación de datos en SERVIDOR (F1.2): nunca confiar en lo que llega del navegador. */

export interface LeadDatos {
  nombre: string;
  negocio: string;
  telefono: string;
  email: string;
  plan: string;
  mensaje: string;
  consentimiento: boolean;
  origen: string;
}

export function textoLimpio(valor: unknown, max: number): string {
  if (typeof valor !== "string" && typeof valor !== "number") return "";
  // quita caracteres de control (excepto salto de línea y tab) y recorta
  const s = String(valor).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  return s.slice(0, max);
}

export function esEmailValido(v: string): boolean {
  return typeof v === "string" && v.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}

export function normalizarEmail(v: string): string {
  return String(v || "").trim().toLowerCase();
}

export function validarPassword(p: string): string | null {
  const s = String(p || "");
  if (s.length < 12) return "La contraseña debe tener mínimo 12 caracteres.";
  if (s.length > 200) return "La contraseña es demasiado larga.";
  if (!/[a-z]/.test(s)) return "Debe incluir al menos una letra minúscula.";
  if (!/[A-Z]/.test(s)) return "Debe incluir al menos una letra mayúscula.";
  if (!/[0-9]/.test(s)) return "Debe incluir al menos un número.";
  return null;
}

const ORIGENES_VALIDOS = ["web", "whatsapp", "referido"];

export type ResultadoValidacionLead =
  | { ok: true; datos: LeadDatos }
  | { ok: false; errores: string[] };

export function validarLead(body: unknown): ResultadoValidacionLead {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const errores: string[] = [];

  const nombre = textoLimpio(b.nombre, 120);
  if (nombre.length < 2) errores.push("nombre");

  const negocio = textoLimpio(b.negocio, 120);

  const telefonoCrudo = textoLimpio(b.telefono, 30);
  const digitos = telefonoCrudo.replace(/\D/g, "");
  if (digitos.length < 7 || digitos.length > 15) errores.push("telefono");
  const telefono = telefonoCrudo;

  const email = textoLimpio(b.email, 120);
  if (email !== "" && !esEmailValido(email)) errores.push("email");

  const plan = textoLimpio(b.plan, 120);
  const mensaje = textoLimpio(b.mensaje, 500);

  const consentimiento = b.consentimiento === true;
  if (!consentimiento) errores.push("consentimiento"); // Ley 1581: obligatorio

  const origenCrudo = textoLimpio(b.origen, 20).toLowerCase();
  const origen = ORIGENES_VALIDOS.includes(origenCrudo) ? origenCrudo : "web";

  if (errores.length) return { ok: false, errores };
  return { ok: true, datos: { nombre, negocio, telefono, email, plan, mensaje, consentimiento, origen } };
}

/* IP del cliente para la auditoría; se descarta si no tiene forma de IP. */
export function ipValida(cabecera: string | null): string | null {
  const primera = String(cabecera || "").split(",")[0].trim();
  if (!/^[0-9a-fA-F:.]{2,45}$/.test(primera)) return null;
  return primera;
}

export function construirUrlWhatsApp(numero: string, texto: string): string | null {
  const n = String(numero || "").replace(/\D/g, "");
  if (n.length < 8) return null;
  return "https://wa.me/" + n + "?text=" + encodeURIComponent(texto);
}

export type ResultadoSesion = { ok: true; sub: string; rol: string; nombre: string } | { ok: false };

export function parsearPayloadSesion(objeto: unknown): ResultadoSesion {
  if (!objeto || typeof objeto !== "object") return { ok: false };
  const o = objeto as Record<string, unknown>;
  if (typeof o.sub !== "string" || typeof o.rol !== "string") return { ok: false };
  return { ok: true, sub: o.sub, rol: o.rol, nombre: typeof o.nombre === "string" ? o.nombre : "" };
}
