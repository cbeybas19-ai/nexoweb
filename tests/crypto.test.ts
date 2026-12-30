import { test } from "node:test";
import assert from "node:assert/strict";
import { importarLlave, cifrarCampo, descifrarCampo, esCifrado, enmascarar } from "../supabase/functions/_shared/crypto.ts";

function llaveBase64(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");
}

test("AES-256-GCM: cifra y descifra teléfono y email (ida y vuelta)", async () => {
  const llave = await importarLlave(llaveBase64());
  const telefono = "+57 300 123 4567";
  const email = "cliente@negocio.co";

  const telCifrado = await cifrarCampo(telefono, llave);
  const emailCifrado = await cifrarCampo(email, llave);

  assert.ok(telCifrado.startsWith("enc:v1:"));
  assert.ok(!telCifrado.includes("300"), "el teléfono no debe aparecer en claro");
  assert.ok(!emailCifrado.includes("cliente"), "el email no debe aparecer en claro");
  assert.equal(await descifrarCampo(telCifrado, llave), telefono);
  assert.equal(await descifrarCampo(emailCifrado, llave), email);
});

test("AES-256-GCM: dos cifrados del mismo dato son distintos (IV aleatorio)", async () => {
  const llave = await importarLlave(llaveBase64());
  const a = await cifrarCampo("3001234567", llave);
  const b = await cifrarCampo("3001234567", llave);
  assert.notEqual(a, b);
  assert.equal(await descifrarCampo(a, llave), "3001234567");
  assert.equal(await descifrarCampo(b, llave), "3001234567");
});

test("AES-256-GCM: un dato manipulado NO se descifra (autenticación GCM)", async () => {
  const llave = await importarLlave(llaveBase64());
  const cifrado = await cifrarCampo("3001234567", llave);
  const partes = cifrado.slice("enc:v1:".length).split(":");
  const alterado = partes[1].slice(0, -2) + (partes[1].endsWith("00") ? "ff" : "00");
  await assert.rejects(() => descifrarCampo("enc:v1:" + partes[0] + ":" + alterado, llave));
});

test("AES-256-GCM: con otra llave no se puede descifrar", async () => {
  const llave1 = await importarLlave(llaveBase64());
  const llave2 = await importarLlave(llaveBase64());
  const cifrado = await cifrarCampo("dato secreto", llave1);
  await assert.rejects(() => descifrarCampo(cifrado, llave2));
});

test("Llave maestra inválida se rechaza (no mide 32 bytes)", async () => {
  await assert.rejects(() => importarLlave(Buffer.from("corta").toString("base64")));
  await assert.rejects(() => importarLlave("no-es-base64-@@@"));
});

test("esCifrado detecta el prefijo y enmascarar oculta el dato", async () => {
  assert.equal(esCifrado("enc:v1:aa:bb"), true);
  assert.equal(esCifrado("3001234567"), false);
  assert.equal(enmascarar("3001234567"), "30•••67");
  assert.equal(enmascarar(""), null);
  assert.equal(enmascarar("abc"), "•••");
});
