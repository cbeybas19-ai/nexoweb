import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verificarPassword, igualdadConstante } from "../supabase/functions/_shared/argon2.ts";

test("Argon2id: genera un hash PHC y nunca guarda la contraseña en claro", async () => {
  const password = "ClaveSegura#2026";
  const hash = await hashPassword(password);
  assert.match(hash, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.ok(!hash.includes(password), "el hash no debe contener la contraseña");
  assert.equal(igualdadConstante(hash, password), false);
});

test("Argon2id: verifica correctamente y rechaza contraseña incorrecta", async () => {
  const password = "ClaveSegura#2026";
  const hash = await hashPassword(password);
  assert.equal(await verificarPassword(password, hash), true);
  assert.equal(await verificarPassword("ClaveSegura#2027", hash), false);
  assert.equal(await verificarPassword("", hash), false);
});

test("Argon2id: dos hashes de la misma contraseña son distintos (sal aleatoria)", async () => {
  const a = await hashPassword("ClaveSegura#2026");
  const b = await hashPassword("ClaveSegura#2026");
  assert.notEqual(a, b);
  assert.equal(await verificarPassword("ClaveSegura#2026", a), true);
  assert.equal(await verificarPassword("ClaveSegura#2026", b), true);
});

test("Argon2id: hashes basura o de otro algoritmo se rechazan", async () => {
  assert.equal(await verificarPassword("x", "texto-plano"), false);
  assert.equal(await verificarPassword("x", "$2b$12$abcdefghijklmnopqrstuv"), false); // bcrypt no soportado aquí
  assert.equal(await verificarPassword("x", "$argon2id$v=19$m=19456,t=2,p=1$zz$zz"), false);
});
