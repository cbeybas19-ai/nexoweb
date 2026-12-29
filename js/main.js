/* ============================================================
   ⚡ Página de Ventas — Comportamiento (§4: F1–F6)
   Sin dependencias. Sin analítica hasta aceptar cookies (F4).
   ============================================================ */

(function () {
  "use strict";

  // Red de seguridad (§6): si cualquier parte del script falla,
  // se retira la clase .js y TODO el contenido queda visible.
  function mostrarTodo() {
    var raiz = document.documentElement;
    raiz.classList.remove("js");
    raiz.classList.add("no-js");
    var todos = document.querySelectorAll(".reveal");
    for (var i = 0; i < todos.length; i++) todos[i].classList.add("visible");
  }

  try {

  // Marca que hay JS activo (el contenido se ve sin JS — §6)
  document.documentElement.classList.remove("no-js");
  document.documentElement.classList.add("js");

  var $ = function (id) { return document.getElementById(id); };

  // ---------- Año del pie ----------
  var pieAno = $("pie-ano");
  if (pieAno) pieAno.textContent = new Date().getFullYear();

  // ---------- Menú móvil (F3) ----------
  var burger = $("nav-burger");
  var links = $("nav-links");

  if (burger && links) {
    burger.addEventListener("click", function () {
      var abierto = links.classList.toggle("abierto");
      burger.setAttribute("aria-expanded", String(abierto));
    });
    links.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        links.classList.remove("abierto");
        burger.setAttribute("aria-expanded", "false");
      }
    });
  }

  // ---------- Reveal al scroll (§5: IntersectionObserver) ----------
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add("visible");
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("visible"); });
  }

  // ---------- Formulario → WhatsApp (F2 + F5) ----------
  var form = $("form-contacto");
  if (form) {
    var mostrarError = function (campo, mostrar) {
      var err = form.querySelector('[data-error="' + campo + '"]');
      if (err) err.hidden = !mostrar;
      var input = form.elements[campo];
      if (input && input.classList) input.classList.toggle("campo-invalido", mostrar);
    };

    form.addEventListener("submit", function (e) {
      e.preventDefault();

      var nombre = String(form.elements.nombre.value || "").trim();
      var telefono = String(form.elements.telefono.value || "").trim();
      var negocio = String(form.elements.negocio.value || "").trim();
      var plan = String(form.elements.plan.value || "").trim();
      var mensaje = String(form.elements.mensaje.value || "").trim();
      var privacidad = form.elements.privacidad.checked;

      var digitos = telefono.replace(/\D/g, "");
      var okNombre = nombre.length >= 2;
      var okTel = digitos.length >= 7;
      var okPriv = privacidad;

      mostrarError("nombre", !okNombre);
      mostrarError("telefono", !okTel);
      mostrarError("privacidad", !okPriv);

      if (!okNombre || !okTel || !okPriv) {
        var primerInvalido = form.querySelector(".campo-invalido, input[name='privacidad']:not(:checked)");
        if (primerInvalido) primerInvalido.focus();
        return;
      }

      var texto =
        "Hola, soy " + nombre + "." +
        (negocio ? "\nNegocio: " + negocio : "") +
        "\nTeléfono: " + telefono +
        (plan ? "\nPlan de interés: " + plan : "") +
        (mensaje ? "\n\n" + mensaje : "") +
        "\n\n(Enviado desde la página web)";

      // F2: nunca recarga la página
      window.open("https://wa.me/57000000000?text=" + encodeURIComponent(texto), "_blank", "noopener");
      form.reset();
      mostrarError("nombre", false);
      mostrarError("telefono", false);
      mostrarError("privacidad", false);
    });

    // Limpiar errores al escribir
    ["nombre", "telefono"].forEach(function (campo) {
      var input = form.elements[campo];
      if (input) input.addEventListener("input", function () { mostrarError(campo, false); });
    });
    form.elements.privacidad.addEventListener("change", function () { mostrarError("privacidad", false); });
  }

  // ---------- F4: Banner de cookies ----------
  // Sin cookies analíticas antes de aceptar (§4/§6). Fase 1: no hay analítica.
  var CLAVE = "pv-consentimiento-cookies";
  var banner = $("cookies-banner");
  var config = $("cookies-config");

  function guardarConsentimiento(valor) {
    try { localStorage.setItem(CLAVE, JSON.stringify(valor)); } catch (e) { /* modo privado */ }
    if (banner) banner.hidden = true;
    // Fase 2: aquí se carga Google Analytics SOLO si analiticas === true
    if (valor && valor.analiticas === true) {
      // POR DEFINIR: ID de Google Analytics (§11 D5/analítica)
    }
  }

  if (banner) {
    var guardado = null;
    try { guardado = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { guardado = null; }

    if (!guardado) banner.hidden = false; // primera visita

    banner.addEventListener("click", function (e) {
      var accion = e.target && e.target.getAttribute("data-cookies");
      if (!accion) return;

      if (accion === "aceptar") guardarConsentimiento({ necesarias: true, analiticas: true, fecha: Date.now() });
      else if (accion === "rechazar") guardarConsentimiento({ necesarias: true, analiticas: false, fecha: Date.now() });
      else if (accion === "configurar" && config) config.hidden = !config.hidden;
      else if (accion === "guardar") {
        var chk = $("cookies-analiticas");
        guardarConsentimiento({ necesarias: true, analiticas: !!(chk && chk.checked), fecha: Date.now() });
      }
    });
  }

  } catch (err) {
    // Fallo inesperado: nunca dejar la página vacía (§6)
    mostrarTodo();
  }
})();
