import { test } from "node:test";
import assert from "node:assert/strict";
import { firmarSesion, verificarSesion } from "../supabase/functions/_shared/jwt.ts";

const SECRETO = "secreto-de-prueba-con-mas-de-32-caracteres-para-hs256";

test("JWT: firma y verifica la sesión del panel", async () => {
  const token = await firmarSesion({ sub: "u-123", rol: "admin", nombre: "Elena" }, SECRETO, 3600);
  assert.equal(token.split(".").length, 3);
  const datos = await verificarSesion(token, SECRETO);
  assert.ok(datos);
  assert.equal(datos.sub, "u-123");
  assert.equal(datos.rol, "admin");
  assert.equal(datos.nombre, "Elena");
});

test("JWT: token manipulado o con otro secreto se rechaza", async () => {
  const token = await firmarSesion({ sub: "u-123", rol: "comercial", nombre: "X" }, SECRETO, 3600);
  const partes = token.split(".");
  const payloadAlterado = Buffer.from(JSON.stringify({ sub: "u-123", rol: "admin", nombre: "X", iat: 1, exp: 9999999999 })).toString("base64url");
  assert.equal(await verificarSesion(partes[0] + "." + payloadAlterado + "." + partes[2], SECRETO), null);
  assert.equal(await verificarSesion(token, SECRETO + "-otro"), null);
  assert.equal(await verificarSesion("no.es.jwt", SECRETO), null);
  assert.equal(await verificarSesion("", SECRETO), null);
});

test("JWT: token vencido se rechaza", async () => {
  const vencido = await firmarSesion({ sub: "u-1", rol: "lectura", nombre: "Y" }, SECRETO, -10);
  assert.equal(await verificarSesion(vencido, SECRETO), null);
});
