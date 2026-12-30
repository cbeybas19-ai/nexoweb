/* Contraseñas con Argon2id (regla 1). Nunca texto plano, nunca MD5/SHA1.
   Parámetros base OWASP para Argon2id: 19 MiB de memoria, 2 iteraciones, 1 hilo.
   Formato almacenado (PHC, autodescriptivo):  $argon2id$v=19$m=19456,t=2,p=1$<sal hex>$<hash hex> */
import { argon2id } from "hash-wasm";
import { aHex, deHex } from "./crypto.ts";

export const PARAMETROS_ARGON2 = { memoriaKiB: 19456, iteraciones: 2, paralelismo: 1, largo: 32, salBytes: 16 } as const;

export function igualdadConstante(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const sal = crypto.getRandomValues(new Uint8Array(PARAMETROS_ARGON2.salBytes));
  const hash = await argon2id({
    password,
    salt: sal,
    parallelism: PARAMETROS_ARGON2.paralelismo,
    iterations: PARAMETROS_ARGON2.iteraciones,
    memorySize: PARAMETROS_ARGON2.memoriaKiB,
    hashLength: PARAMETROS_ARGON2.largo,
    outputType: "hex",
  });
  return (
    "$argon2id$v=19$m=" + PARAMETROS_ARGON2.memoriaKiB +
    ",t=" + PARAMETROS_ARGON2.iteraciones +
    ",p=" + PARAMETROS_ARGON2.paralelismo +
    "$" + aHex(sal) + "$" + hash
  );
}

export async function verificarPassword(password: string, hashAlmacenado: string): Promise<boolean> {
  try {
    const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([0-9a-f]+)\$([0-9a-f]+)$/i.exec(String(hashAlmacenado || ""));
    if (!m) return false;
    const [, memoria, iteraciones, paralelismo, salHex, hashHex] = m;
    const sal = deHex(salHex);
    if (sal.length < 8) return false;
    const calculado = await argon2id({
      password,
      salt: sal,
      parallelism: Number(paralelismo),
      iterations: Number(iteraciones),
      memorySize: Number(memoria),
      hashLength: hashHex.length / 2,
      outputType: "hex",
    });
    return igualdadConstante(calculado, hashHex.toLowerCase());
  } catch {
    return false;
  }
}
