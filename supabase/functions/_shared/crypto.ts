/* AES-256-GCM campo por campo.
   La llave maestra vive SOLO en la variable de entorno ENCRYPTION_KEY (Edge Function).
   Formato almacenado en la BD:  enc:v1:<iv en hex (24) <:> <texto cifrado + etiqueta GCM en hex>  */
const PREFIJO = "enc:v1:";
const LARGO_IV = 12; // 96 bits, recomendado para AES-GCM

export function aHex(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, "0");
  return s;
}

export function deHex(hex: string): Uint8Array {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) throw new Error("hex inválido");
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function importarLlave(base64: string): Promise<CryptoKey> {
  const limpio = String(base64 || "").replace(/\s+/g, "");
  let crudo: Uint8Array;
  try {
    crudo = Uint8Array.from(atob(limpio), (c) => c.charCodeAt(0));
  } catch {
    throw new Error("ENCRYPTION_KEY no es base64 válido");
  }
  if (crudo.length !== 32) throw new Error("ENCRYPTION_KEY debe ser de 32 bytes (AES-256)");
  return crypto.subtle.importKey("raw", crudo, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function cifrarCampo(texto: string, llave: CryptoKey): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(LARGO_IV));
  const cifrado = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, llave, new TextEncoder().encode(String(texto)))
  );
  return PREFIJO + aHex(iv) + ":" + aHex(cifrado);
}

export async function descifrarCampo(valor: string, llave: CryptoKey): Promise<string> {
  const texto = String(valor || "");
  if (!texto.startsWith(PREFIJO)) throw new Error("El dato no está cifrado con el formato esperado");
  const partes = texto.slice(PREFIJO.length).split(":");
  if (partes.length !== 2) throw new Error("Dato cifrado corrupto");
  const iv = deHex(partes[0]);
  if (iv.length !== LARGO_IV) throw new Error("IV inválido");
  const cifrado = deHex(partes[1]);
  const plano = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, llave, cifrado);
  return new TextDecoder().decode(plano);
}

export function esCifrado(valor: unknown): boolean {
  return typeof valor === "string" && valor.startsWith(PREFIJO);
}

/* Enmascara un dato para roles sin permiso de verlo completo (rol "lectura"). */
export function enmascarar(valor: string | null | undefined): string | null {
  if (valor == null || valor === "") return null;
  const s = String(valor);
  if (s.length <= 4) return "•••";
  return s.slice(0, 2) + "•••" + s.slice(-2);
}
