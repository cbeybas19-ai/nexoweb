/* Panel interno NexoWeb · FASE 1 · sin dependencias.
   Habla SOLO con las Edge Functions (nunca con la base de datos directamente).
   Todos los textos del servidor se pintan con textContent (anti-XSS). */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var cfg = window.PANEL_CONFIG || {};
  var CLAVE_TOKEN = "nw-panel-token";
  var CLAVE_USUARIO = "nw-panel-usuario";
  var ESTADOS = ["nuevo", "contactado", "cotizado", "cerrado", "perdido"];

  var estado = { token: null, usuario: null, vista: "leads" };

  function apiBase() {
    return String(cfg.apiBase || "").replace(/\/+$/, "");
  }

  function api(accion, datos) {
    var cuerpo = Object.assign({ action: accion }, datos || {});
    return fetch(apiBase() + "/panel-api", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + (estado.token || "") },
      body: JSON.stringify(cuerpo)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, json: j || {} }; });
    });
  }

  function crear(etiqueta, clase, texto) {
    var el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto !== undefined && texto !== null) el.textContent = String(texto);
    return el;
  }

  function fechaBonita(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("es-CO", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  }

  function mostrarErrorApp(msg) {
    var e = $("app-error");
    if (!msg) { e.hidden = true; e.textContent = ""; return; }
    e.hidden = false; e.textContent = msg;
  }

  // ---------------- Sesión ----------------
  function guardarSesion(token, usuario) {
    estado.token = token;
    estado.usuario = usuario;
    try {
      sessionStorage.setItem(CLAVE_TOKEN, token);
      sessionStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario));
    } catch (e) { /* modo privado */ }
  }

  function cerrarSesion(mensaje) {
    estado.token = null;
    estado.usuario = null;
    try { sessionStorage.removeItem(CLAVE_TOKEN); sessionStorage.removeItem(CLAVE_USUARIO); } catch (e) { /* nada */ }
    $("vista-app").hidden = true;
    $("barra-usuario").hidden = true;
    $("vista-login").hidden = false;
    $("login-password").value = "";
    var le = $("login-error");
    if (mensaje) { le.hidden = false; le.textContent = mensaje; } else { le.hidden = true; le.textContent = ""; }
  }

  function iniciarApp() {
    var u = estado.usuario;
    $("vista-login").hidden = true;
    $("vista-app").hidden = false;
    $("barra-usuario").hidden = false;
    $("usuario-nombre").textContent = u.nombre;
    $("usuario-rol").textContent = u.rol;

    // Pestañas según rol
    var tabs = document.querySelectorAll(".tab");
    for (var i = 0; i < tabs.length; i++) {
      var roles = tabs[i].getAttribute("data-roles");
      tabs[i].hidden = !!(roles && roles.split(",").indexOf(u.rol) === -1);
    }
    $("nota-rol").textContent = u.rol === "lectura"
      ? "Rol lectura: solo consulta. Los datos de contacto se muestran enmascarados."
      : (u.rol === "comercial" ? "Rol comercial: puedes ver los leads y cambiar su estado." : "Rol administrador: acceso completo, incluida la auditoría.");

    mostrarVista("leads");
  }

  function mostrarVista(nombre) {
    estado.vista = nombre;
    var vistas = ["leads", "clientes", "auditoria"];
    for (var i = 0; i < vistas.length; i++) {
      var sec = $("vista-" + vistas[i]);
      if (sec) sec.hidden = vistas[i] !== nombre;
    }
    var tabs = document.querySelectorAll(".tab");
    for (var t = 0; t < tabs.length; t++) tabs[t].classList.toggle("activo", tabs[t].getAttribute("data-vista") === nombre);
    if (nombre === "leads") cargarLeads();
    else if (nombre === "clientes") cargarClientes();
    else if (nombre === "auditoria") cargarAuditoria();
  }

  // ---------------- Tablas ----------------
  function pintarTabla(tabla, columnas, filas, vacioTexto) {
    tabla.textContent = "";
    var thead = document.createElement("thead");
    var tr = document.createElement("tr");
    columnas.forEach(function (c) { tr.appendChild(crear("th", "", c)); });
    thead.appendChild(tr);
    tabla.appendChild(thead);

    var tbody = document.createElement("tbody");
    if (!filas.length) {
      var trV = document.createElement("tr");
      var tdV = crear("td", "vacio", vacioTexto || "Sin registros.");
      tdV.colSpan = columnas.length;
      trV.appendChild(tdV);
      tbody.appendChild(trV);
    } else {
      filas.forEach(function (f) {
        var trf = document.createElement("tr");
        columnas.forEach(function (_, idx) {
          var celda = document.createElement("td");
          var contenido = f[idx];
          if (contenido && contenido.nodeType === 1) celda.appendChild(contenido);
          else celda.textContent = contenido === null || contenido === undefined || contenido === "" ? "—" : String(contenido);
          trf.appendChild(celda);
        });
        tbody.appendChild(trf);
      });
    }
    tabla.appendChild(tbody);
  }

  function pintarFicha(contenedor, titulo, pares, alCerrar) {
    contenedor.textContent = "";
    contenedor.hidden = false;
    contenedor.appendChild(crear("h3", "", titulo));
    var dl = document.createElement("dl");
    pares.forEach(function (p) {
      dl.appendChild(crear("dt", "", p[0]));
      dl.appendChild(crear("dd", "", p[1] === null || p[1] === undefined || p[1] === "" ? "—" : p[1]));
    });
    contenedor.appendChild(dl);
    var btn = crear("button", "btn-mini ficha__cerrar", "Cerrar ficha");
    btn.type = "button";
    btn.addEventListener("click", function () { contenedor.hidden = true; contenedor.textContent = ""; if (alCerrar) alCerrar(); });
    contenedor.appendChild(btn);
  }

  // ---------------- Leads ----------------
  var leadsActuales = [];

  function cargarLeads() {
    mostrarErrorApp("");
    api("leads.list").then(function (r) {
      if (r.status === 401) return cerrarSesion("Tu sesión expiró. Vuelve a iniciar sesión.");
      if (!r.json.ok) return mostrarErrorApp("No se pudieron cargar los leads.");
      leadsActuales = r.json.leads || [];
      var puedeEditar = estado.usuario.rol === "admin" || estado.usuario.rol === "comercial";
      var filas = leadsActuales.map(function (l) {
        var controlEstado;
        if (puedeEditar) {
          controlEstado = document.createElement("select");
          controlEstado.className = "estado";
          controlEstado.setAttribute("aria-label", "Estado del lead de " + (l.cliente.nombre || ""));
          ESTADOS.forEach(function (e) {
            var op = document.createElement("option");
            op.value = e; op.textContent = e;
            if (e === l.estado) op.selected = true;
            controlEstado.appendChild(op);
          });
          controlEstado.addEventListener("change", function () { cambiarEstado(l.id, controlEstado.value, controlEstado); });
        } else {
          controlEstado = l.estado;
        }
        var btnVer = crear("button", "btn-mini", "Ver ficha");
        btnVer.type = "button";
        btnVer.addEventListener("click", function () { verLead(l.id); });
        return [
          fechaBonita(l.fecha),
          (l.cliente.nombre || "—") + (l.cliente.negocio ? " · " + l.cliente.negocio : ""),
          l.telefono || "—",
          l.plan || "—",
          (l.mensaje || "").length > 70 ? l.mensaje.slice(0, 70) + "…" : (l.mensaje || "—"),
          controlEstado,
          btnVer
        ];
      });
      pintarTabla($("tabla-leads"), ["Fecha", "Cliente", "Teléfono", "Plan", "Mensaje", "Estado", ""], filas, "Todavía no hay leads.");
    }).catch(function () { mostrarErrorApp("Sin conexión con el servidor."); });
  }

  function cambiarEstado(id, estadoNuevo, select) {
    select.disabled = true;
    api("leads.estado", { id: id, estado: estadoNuevo }).then(function (r) {
      select.disabled = false;
      if (r.status === 401) return cerrarSesion("Tu sesión expiró.");
      if (!r.json.ok) { mostrarErrorApp("No se pudo cambiar el estado."); cargarLeads(); }
    }).catch(function () { select.disabled = false; mostrarErrorApp("Sin conexión con el servidor."); });
  }

  function verLead(id) {
    api("leads.ver", { id: id }).then(function (r) {
      if (r.status === 401) return cerrarSesion("Tu sesión expiró.");
      if (r.json.ok && r.json.lead) {
        var l = r.json.lead, c = l.cliente || {};
        pintarFicha($("detalle-lead"), "Ficha del lead", [
          ["Fecha", fechaBonita(l.fecha)],
          ["Estado", l.estado],
          ["Nombre", c.nombre],
          ["Negocio", c.negocio],
          ["Teléfono", l.telefono],
          ["Correo", c.email],
          ["Plan de interés", l.plan || c.plan_interes],
          ["Mensaje", l.mensaje],
          ["Origen", c.origen],
          ["Consentimiento", c.consentimiento === true ? "Sí (" + fechaBonita(c.consentimiento_fecha) + ")" : "No"]
        ]);
      } else {
        mostrarErrorApp("No se pudo abrir la ficha del lead.");
      }
    }).catch(function () { mostrarErrorApp("Sin conexión con el servidor."); });
  }

  // ---------------- Clientes (admin) ----------------
  function cargarClientes() {
    mostrarErrorApp("");
    api("clientes.list").then(function (r) {
      if (r.status === 401) return cerrarSesion("Tu sesión expiró.");
      if (r.status === 403) return mostrarErrorApp("Tu rol no tiene acceso a Clientes.");
      if (!r.json.ok) return mostrarErrorApp("No se pudieron cargar los clientes.");
      var filas = (r.json.clientes || []).map(function (c) {
        var btn = crear("button", "btn-mini", "Abrir ficha");
        btn.type = "button";
        btn.addEventListener("click", function () { verCliente(c.id); });
        return [fechaBonita(c.fecha), c.nombre || "—", c.negocio || "—", c.plan_interes || "—", c.origen || "—", c.telefono || "—", c.email || "—", btn];
      });
      pintarTabla($("tabla-clientes"), ["Fecha", "Nombre", "Negocio", "Plan", "Origen", "Teléfono", "Correo", ""], filas, "Todavía no hay clientes.");
    }).catch(function () { mostrarErrorApp("Sin conexión con el servidor."); });
  }

  function verCliente(id) {
    api("clientes.ver", { id: id }).then(function (r) {
      if (r.status === 401) return cerrarSesion("Tu sesión expiró.");
      if (r.json.ok && r.json.cliente) {
        var c = r.json.cliente;
        pintarFicha($("ficha-cliente"), "Ficha del cliente (datos descifrados)", [
          ["Nombre", c.nombre],
          ["Negocio", c.negocio],
          ["Teléfono", c.telefono],
          ["Correo", c.email],
          ["Plan de interés", c.plan_interes],
          ["Origen", c.origen],
          ["Consentimiento (Ley 1581)", c.consentimiento === true ? "Sí — " + fechaBonita(c.consentimiento_fecha) : "No"],
          ["Alta", fechaBonita(c.created_at)],
          ["Última actualización", fechaBonita(c.updated_at)]
        ]);
      } else {
        mostrarErrorApp("No se pudo abrir la ficha del cliente.");
      }
    }).catch(function () { mostrarErrorApp("Sin conexión con el servidor."); });
  }

  // ---------------- Auditoría (admin) ----------------
  function cargarAuditoria() {
    mostrarErrorApp("");
    api("auditoria.list").then(function (r) {
      if (r.status === 401) return cerrarSesion("Tu sesión expiró.");
      if (r.status === 403) return mostrarErrorApp("Tu rol no tiene acceso a Auditoría.");
      if (!r.json.ok) return mostrarErrorApp("No se pudo cargar la auditoría.");
      var filas = (r.json.registros || []).map(function (a) {
        return [fechaBonita(a.fecha), a.usuario, a.accion, a.tabla || "—", a.registro_id || "—", a.ip || "—"];
      });
      pintarTabla($("tabla-auditoria"), ["Fecha", "Usuario", "Acción", "Tabla", "Registro", "IP"], filas, "Sin registros de auditoría.");
    }).catch(function () { mostrarErrorApp("Sin conexión con el servidor."); });
  }

  // ---------------- Login ----------------
  $("form-login").addEventListener("submit", function (e) {
    e.preventDefault();
    var email = String($("login-email").value || "").trim();
    var password = String($("login-password").value || "");
    var err = $("login-error");
    var boton = $("login-btn");
    err.hidden = true;

    if (!email || !password) {
      err.hidden = false; err.textContent = "Escribe tu correo y contraseña."; return;
    }
    if (!apiBase()) {
      err.hidden = false; err.textContent = "El panel no está configurado todavía (falta apiBase en panel/config.js)."; return;
    }

    boton.disabled = true; boton.textContent = "Entrando…";
    fetch(apiBase() + "/panel-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email, password: password })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, json: j || {} }; });
    }).then(function (r) {
      boton.disabled = false; boton.textContent = "Entrar";
      if (r.json.ok && r.json.token) {
        guardarSesion(r.json.token, r.json.usuario);
        iniciarApp();
      } else if (r.status === 401) {
        err.hidden = false; err.textContent = "Correo o contraseña incorrectos.";
      } else {
        err.hidden = false; err.textContent = "No se pudo iniciar sesión. Inténtalo de nuevo.";
      }
    }).catch(function () {
      boton.disabled = false; boton.textContent = "Entrar";
      err.hidden = false; err.textContent = "Sin conexión con el servidor.";
    });
  });

  // ---------------- Eventos generales ----------------
  $("btn-salir").addEventListener("click", function () { cerrarSesion(""); });
  $("btn-recargar-leads").addEventListener("click", cargarLeads);
  $("btn-recargar-clientes").addEventListener("click", cargarClientes);
  $("btn-recargar-auditoria").addEventListener("click", cargarAuditoria);

  var listaTabs = document.querySelectorAll(".tab");
  for (var i = 0; i < listaTabs.length; i++) {
    listaTabs[i].addEventListener("click", function () {
      if (this.hidden) return;
      mostrarVista(this.getAttribute("data-vista"));
    });
  }

  // ---------------- Arranque ----------------
  (function arranque() {
    if (!apiBase()) {
      $("vista-login").hidden = false;
      var err = $("login-error");
      err.hidden = false;
      err.textContent = "Panel pendiente de configurar: falta apiBase en panel/config.js (se llena cuando exista el proyecto Supabase).";
      $("login-btn").disabled = true;
      return;
    }
    var token = null, usuario = null;
    try {
      token = sessionStorage.getItem(CLAVE_TOKEN);
      usuario = JSON.parse(sessionStorage.getItem(CLAVE_USUARIO) || "null");
    } catch (e) { token = null; usuario = null; }
    if (token && usuario && usuario.rol) {
      estado.token = token; estado.usuario = usuario;
      iniciarApp();
    } else {
      $("vista-login").hidden = false;
    }
  })();
})();
