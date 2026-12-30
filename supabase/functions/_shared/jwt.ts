/* Token de sesión del panel: JWT HS256 firmado con SESSION_SECRET (variable de entorno).
   Se usa WebCrypto (disponible en Deno Edge Functions y en Node 24 para las pruebas). */
const codificador = new TextEncoder();
const decodificador = new TextDecoder();

export interface SesionPayload {
  sub: string;
  rol: string;
  nombre: string;
  iat: number;
  exp: number;
}

function b64urlDeBytes(bytes: Uint8Array): string {
  let binario = "";
  for (let i = 0; i < bytes.length; i++) binario += String.fromCharCode(bytes[i]);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDeTexto(texto: string): string {
  return b64urlDeBytes(codificador.encode(texto));
}

function bytesDeB64url(s: string): Uint8Array {
  const normal = s.replace(/-/g, "+").replace(/_/g, "/");
  const relleno = "=".repeat((4 - (normal.length % 4)) % 4);
  const binario = atob(normal + relleno);
  const out = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) out[i] = binario.charCodeAt(i);
  return out;
}

function llaveHmac(secreto: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", codificador.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function firmarSesion(
  datos: { sub: string; rol: string; nombre: string },
  secreto: string,
  duracionSegundos = 8 * 3600
): Promise<string> {
  const ahora = Math.floor(Date.now() / 1000);
  const payload: SesionPayload = { sub: datos.sub, rol: datos.rol, nombre: datos.nombre, iat: ahora, exp: ahora + duracionSegundos };
  const cabecera = b64urlDeTexto(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const cuerpo = b64urlDeTexto(JSON.stringify(payload));
  const firma = new Uint8Array(await crypto.subtle.sign("HMAC", await llaveHmac(secreto), codificador.encode(cabecera + "." + cuerpo)));
  return cabecera + "." + cuerpo + "." + b64urlDeBytes(firma);
}

export async function verificarSesion(token: string, secreto: string): Promise<SesionPayload | null> {
  const partes = String(token || "").split(".");
  if (partes.length !== 3) return null;
  const [cabeceraB64, cuerpoB64, firmaB64] = partes;
  try {
    const cabecera = JSON.parse(decodificador.decode(bytesDeB64url(cabeceraB64)));
    if (!cabecera || cabecera.alg !== "HS256") return null;
    const firmaOk = await crypto.subtle.verify(
      "HMAC",
      await llaveHmac(secreto),
      bytesDeB64url(firmaB64),
      codificador.encode(cabeceraB64 + "." + cuerpoB64)
    );
    if (!firmaOk) return null;
    const datos = JSON.parse(decodificador.decode(bytesDeB64url(cuerpoB64))) as SesionPayload;
    if (!datos || typeof datos.sub !== "string" || typeof datos.rol !== "string") return null;
    if (typeof datos.exp !== "number" || datos.exp <= Math.floor(Date.now() / 1000)) return null;
    return datos;
  } catch {
    return null;
  }
}
