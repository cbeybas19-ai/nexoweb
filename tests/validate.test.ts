import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validarLead,
  validarPassword,
  esEmailValido,
  normalizarEmail,
  ipValida,
  construirUrlWhatsApp,
  textoLimpio,
} from "../supabase/functions/_shared/validate.ts";

test("validarLead: acepta un lead completo y recorta espacios", () => {
  const r = validarLead({
    nombre: "  Ana Pérez ",
    negocio: "Panadería Ana",
    telefono: "+57 300 123 4567",
    email: "ana@panaderia.co",
    plan: "Plan Crecimiento ($426.800/mes)",
    mensaje: "Quiero información",
    consentimiento: true,
    origen: "web",
  });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.datos.nombre, "Ana Pérez");
    assert.equal(r.datos.telefono, "+57 300 123 4567");
    assert.equal(r.datos.consentimiento, true);
  }
});

test("validarLead: rechaza sin consentimiento (Ley 1581), teléfono corto y nombre vacío", () => {
  const r = validarLead({ nombre: "", telefono: "123", consentimiento: false });
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.ok(r.errores.includes("nombre"));
    assert.ok(r.errores.includes("telefono"));
    assert.ok(r.errores.includes("consentimiento"));
  }
});

test("validarLead: ignora email inválido, origen raro y corta el mensaje a 500", () => {
  const r = validarLead({
    nombre: "Beto",
    telefono: "3001234567",
    email: "no-es-correo",
    mensaje: "a".repeat(900),
    consentimiento: true,
    origen: "hackeo",
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.errores.includes("email"));

  const r2 = validarLead({
    nombre: "Beto",
    telefono: "3001234567",
    mensaje: "a".repeat(900),
    consentimiento: true,
    origen: "hackeo",
  });
  assert.equal(r2.ok, true);
  if (r2.ok) {
    assert.equal(r2.datos.origen, "web");
    assert.equal(r2.datos.mensaje.length, 500);
  }
});

test("validarLead: acepta consentimiento solo si es booleano true", () => {
  const base = { nombre: "Beto", telefono: "3001234567" };
  assert.equal(validarLead({ ...base, consentimiento: "true" }).ok, false);
  assert.equal(validarLead({ ...base, consentimiento: 1 }).ok, false);
  assert.equal(validarLead({ ...base, consentimiento: true }).ok, true);
});

test("validarPassword: exige 12+ caracteres, mayúscula, minúscula y número", () => {
  assert.ok(validarPassword("corta"));
  assert.ok(validarPassword("todaminusculas123"));
  assert.ok(validarPassword("TODOMAYUSCULAS123"));
  assert.ok(validarPassword("SinNumerosSuficiente"));
  assert.equal(validarPassword("ClaveSegura#2026"), null);
});

test("Utilidades: email, IP, URL de WhatsApp y limpieza de texto", () => {
  assert.equal(esEmailValido("a@b.co"), true);
  assert.equal(esEmailValido("a@b"), false);
  assert.equal(normalizarEmail("  Admin@NexoWeb.CO "), "admin@nexoweb.co");
  assert.equal(ipValida("190.1.2.3, 10.0.0.1"), "190.1.2.3");
  assert.equal(ipValida("no-es-ip"), null);
  assert.equal(construirUrlWhatsApp("+57 300 000 0000", "Hola & adiós"), "https://wa.me/573000000000?text=Hola%20%26%20adi%C3%B3s");
  assert.equal(construirUrlWhatsApp("", "Hola"), null);
  assert.equal(textoLimpio("  hola\u0000 mundo  ", 100), "hola mundo");
});
