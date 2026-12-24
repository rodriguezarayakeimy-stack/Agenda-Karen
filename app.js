"use strict";

const $ = (id) => document.getElementById(id);
const CLAVE = "mi-agenda";
const NOMBRES = { pendiente: "Pendiente", nota: "Nota importante", recordatorio: "Recordatorio" };
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

let items = leer();
let mesVisible = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let diaElegido = null;   // "2027-01-20" o null para ver todo
let editando = null;     // { id } si existe, { tipo } si es nuevo
let registro = null;     // service worker

/* ---------- Guardado en el dispositivo ---------- */
function leer() {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE));
    return Array.isArray(datos) ? datos : [];
  } catch { return []; }
}

function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(items)); }
  catch { mensaje("No se pudo guardar. Revisa el espacio o sal del modo incógnito."); }
}

/* ---------- Fechas ---------- */
const dos = (n) => String(n).padStart(2, "0");
const aTexto = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const momento = (item) => new Date(`${item.fecha}T${item.hora}:00`);
const momentoAviso = (item) => new Date(momento(item).getTime() - Number(item.aviso) * 60000);

function fechaBonita(item) {
  const fecha = momento(item).toLocaleDateString("es-CR", { weekday: "short", day: "numeric", month: "short" });
  const hora = momento(item).toLocaleTimeString("es-CR", { hour: "numeric", minute: "2-digit" });
  return `${fecha}, ${hora}`;
}

/* ---------- Pantalla ---------- */
function pintar() {
  pintarCalendario();
  pintarListas();
}

function pintarCalendario() {
  const anio = mesVisible.getFullYear();
  const mes = mesVisible.getMonth();
  const hoy = aTexto(new Date());
  $("nombreMes").textContent = `${MESES[mes]} ${anio}`;

  const caja = $("dias");
  caja.replaceChildren();
  const vacios = (new Date(anio, mes, 1).getDay() + 6) % 7; // la semana empieza en lunes
  const total = new Date(anio, mes + 1, 0).getDate();

  for (let i = 0; i < vacios; i++) {
    const hueco = document.createElement("div");
    hueco.className = "dia";
    caja.append(hueco);
  }
  for (let n = 1; n <= total; n++) {
    const fecha = `${anio}-${dos(mes + 1)}-${dos(n)}`;
    const delDia = items.filter((i) => i.fecha === fecha && !i.hecho);
    const boton = document.createElement("button");
    boton.className = "dia";
    boton.textContent = n;
    boton.classList.toggle("hoy", fecha === hoy);
    boton.classList.toggle("elegido", fecha === diaElegido);
    boton.setAttribute("aria-pressed", fecha === diaElegido);
    boton.setAttribute("aria-label", `${n} de ${MESES[mes]}${delDia.length ? `, ${delDia.length} por hacer` : ""}`);

    const puntos = document.createElement("span");
    puntos.className = "puntos";
    for (const tipo of Object.keys(NOMBRES)) {
      if (delDia.some((i) => i.tipo === tipo)) {
        const punto = document.createElement("i");
        punto.className = tipo;
        puntos.append(punto);
      }
    }
    boton.append(puntos);
    boton.onclick = () => {
      diaElegido = diaElegido === fecha ? null : fecha;
      pintar();
    };
    caja.append(boton);
  }

  $("verTodo").hidden = !diaElegido;
  $("filtroTexto").textContent = diaElegido
    ? new Date(`${diaElegido}T12:00:00`).toLocaleDateString("es-CR", { weekday: "long", day: "numeric", month: "long" })
    : "Mostrando todo";
}

function pintarListas() {
  document.querySelectorAll(".panel").forEach((panel) => {
    const lista = panel.querySelector("ul");
    lista.replaceChildren();
    items
      .filter((i) => i.tipo === panel.dataset.tipo && (!diaElegido || i.fecha === diaElegido))
      .sort((a, b) => a.hecho - b.hecho || momento(a) - momento(b))
      .forEach((item) => lista.append(crearFila(item)));
  });
}

function crearFila(item) {
  const li = document.createElement("li");
  li.classList.toggle("hecho", item.hecho);

  const casilla = document.createElement("input");
  casilla.type = "checkbox";
  casilla.checked = item.hecho;
  casilla.setAttribute("aria-label", `Marcar como hecho: ${item.texto}`);
  casilla.onchange = () => {
    item.hecho = casilla.checked;
    guardar();
    pintar();
  };

  const boton = document.createElement("button");
  boton.className = "item";
  const texto = document.createElement("b");
  texto.textContent = item.texto;
  const info = document.createElement("small");
  info.textContent = fechaBonita(item) + (item.aviso === "no" ? " · sin aviso" : "");
  info.classList.toggle("vencido", !item.hecho && momento(item) < new Date());
  boton.append(texto, info);
  if (item.detalle) {
    const detalle = document.createElement("small");
    detalle.textContent = item.detalle;
    boton.append(detalle);
  }
  boton.onclick = () => abrirVentana(item);

  li.append(casilla, boton);
  return li;
}

function mensaje(texto) {
  const div = document.createElement("div");
  div.className = "mensaje";
  div.textContent = texto;
  $("mensajes").append(div);
  setTimeout(() => div.remove(), 7000);
}

/* ---------- Crear y editar ---------- */
function abrirVentana(item) {
  const existe = Boolean(item.id);
  editando = item;
  const siguiente = new Date(Date.now() + 3600000);
  siguiente.setMinutes(0);

  $("ventanaTitulo").textContent = `${existe ? "Editar" : "Agregar"}: ${NOMBRES[item.tipo].toLowerCase()}`;
  $("fTexto").value = item.texto || "";
  $("fDetalle").value = item.detalle || "";
  $("fFecha").value = item.fecha || diaElegido || aTexto(siguiente);
  $("fHora").value = item.hora || `${dos(siguiente.getHours())}:00`;
  $("fAviso").value = item.aviso || "0";
  $("eliminar").hidden = !existe;
  $("alCalendario").hidden = !existe;
  $("ventana").showModal();
}

$("formulario").onsubmit = (e) => {
  e.preventDefault();
  const texto = $("fTexto").value.trim();
  if (!texto) { $("fTexto").value = ""; $("fTexto").reportValidity(); return; }

  const cambios = {
    texto,
    detalle: $("fDetalle").value.trim(),
    fecha: $("fFecha").value,
    hora: $("fHora").value,
    aviso: $("fAviso").value
  };

  if (editando.id) {
    const cambioHora = ["fecha", "hora", "aviso"].some((c) => editando[c] !== cambios[c]);
    Object.assign(editando, cambios);
    if (cambioHora) editando.avisado = false;
  } else {
    items.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, tipo: editando.tipo, hecho: false, avisado: false, ...cambios });
    document.querySelector(`[data-tipo="${editando.tipo}"] .rapido input`).value = "";
  }
  guardar();
  $("ventana").close();
  pintar();
  if (cambios.aviso !== "no") pedirPermiso();
  revisarAvisos();
};

$("cancelar").onclick = () => $("ventana").close();
$("eliminar").onclick = () => {
  if (!confirm("¿Eliminar esto de tu agenda?")) return;
  items = items.filter((i) => i.id !== editando.id);
  guardar();
  $("ventana").close();
  pintar();
};
$("alCalendario").onclick = () => pasarAlCalendario(editando);

document.querySelectorAll(".panel").forEach((panel) => {
  panel.querySelector(".rapido").onsubmit = (e) => {
    e.preventDefault();
    abrirVentana({ tipo: panel.dataset.tipo, texto: panel.querySelector(".rapido input").value.trim() });
  };
});

function moverMes(n) {
  mesVisible = new Date(mesVisible.getFullYear(), mesVisible.getMonth() + n, 1);
  pintarCalendario();
}
$("mesAnterior").onclick = () => moverMes(-1);
$("mesSiguiente").onclick = () => moverMes(1);
$("verTodo").onclick = () => { diaElegido = null; pintar(); };
$("irHoy").onclick = () => {
  const hoy = new Date();
  mesVisible = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  diaElegido = aTexto(hoy);
  pintar();
};

/* ---------- Notificaciones ---------- */
const hayNotificaciones = "Notification" in window;

async function pedirPermiso() {
  if (hayNotificaciones && Notification.permission === "default") {
    await Notification.requestPermission();
    if (Notification.permission === "granted") notificar("¡Listo!", "Las notificaciones están activadas.", "prueba");
  }
  mostrarAvisoPermiso();
}

function mostrarAvisoPermiso() {
  const caja = $("avisoPermiso");
  const esIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  $("activar").hidden = true;
  caja.hidden = false;

  if (!window.isSecureContext) {
    $("avisoTexto").textContent = "Para recibir notificaciones abre la agenda con Live Server o desde un enlace https.";
  } else if (!hayNotificaciones) {
    $("avisoTexto").textContent = esIphone
      ? "En iPhone: toca Compartir, luego “Agregar a inicio”, y abre la agenda desde ese ícono para activar las notificaciones."
      : "Este navegador no permite notificaciones. Prueba con Chrome o Edge.";
  } else if (Notification.permission === "default") {
    $("avisoTexto").textContent = "Activa las notificaciones para que nada se te olvide.";
    $("activar").hidden = false;
  } else if (Notification.permission === "denied") {
    $("avisoTexto").textContent = "Las notificaciones están bloqueadas. Actívalas en los permisos del sitio.";
  } else {
    caja.hidden = true;
  }
}
$("activar").onclick = pedirPermiso;

async function notificar(titulo, cuerpo, etiqueta) {
  if (!hayNotificaciones || Notification.permission !== "granted") return;
  const opciones = { body: cuerpo, tag: etiqueta, icon: "icono-192.png", vibrate: [200, 100, 200] };
  try {
    if (registro) await registro.showNotification(titulo, opciones); // necesario en Android
    else new Notification(titulo, opciones);
  } catch (error) { console.warn("No se pudo mostrar la notificación", error); }
}

function revisarAvisos() {
  const ahora = new Date();
  const listos = items.filter((i) => !i.hecho && !i.avisado && i.aviso !== "no" && momentoAviso(i) <= ahora);
  if (!listos.length) return;
  for (const item of listos) {
    item.avisado = true;
    const titulo = `${NOMBRES[item.tipo]}: ${item.texto}`;
    notificar(titulo, [fechaBonita(item), item.detalle].filter(Boolean).join("\n"), item.id);
    mensaje(titulo);
  }
  guardar();
  pintarListas();
}

/* ---------- Pasar al calendario del dispositivo (avisa con la agenda cerrada) ---------- */
function pasarAlCalendario(item) {
  const inicio = momento(item);
  const fin = new Date(inicio.getTime() + 30 * 60000);
  const utc = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");

  if (/Android/.test(navigator.userAgent)) {
    const datos = new URLSearchParams({ action: "TEMPLATE", text: item.texto, details: item.detalle, dates: `${utc(inicio)}/${utc(fin)}` });
    window.open(`https://calendar.google.com/calendar/render?${datos}`, "_blank", "noopener");
    return;
  }

  const limpio = (t) => t.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  const lineas = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mi Agenda//ES", "BEGIN:VEVENT",
    `UID:${item.id}@mi-agenda`, `DTSTAMP:${utc(new Date())}`, `DTSTART:${utc(inicio)}`, `DTEND:${utc(fin)}`,
    `SUMMARY:${limpio(item.texto)}`, `DESCRIPTION:${limpio(item.detalle)}`
  ];
  if (item.aviso !== "no") lineas.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${limpio(item.texto)}`, `TRIGGER:-PT${item.aviso}M`, "END:VALARM");
  lineas.push("END:VEVENT", "END:VCALENDAR");

  const archivo = new File([lineas.join("\r\n") + "\r\n"], "agenda.ics", { type: "text/calendar" });
  if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [archivo] })) {
    navigator.share({ files: [archivo] }).catch(() => {});
    return;
  }
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = archivo.name;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 10000);
  mensaje("Abre el archivo agenda.ics para agregarlo a tu calendario.");
}

/* ---------- Inicio ---------- */
async function iniciar() {
  pintar();
  mostrarAvisoPermiso();
  if ("serviceWorker" in navigator && window.isSecureContext) {
    try {
      await navigator.serviceWorker.register("sw.js");
      registro = await navigator.serviceWorker.ready;
    } catch (error) { console.warn("Service worker no disponible", error); }
  }
  revisarAvisos();
  setInterval(revisarAvisos, 10000);
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) { pintar(); mostrarAvisoPermiso(); revisarAvisos(); }
});
// Si la agenda está abierta en dos pestañas, se mantienen iguales
window.addEventListener("storage", (e) => {
  if (e.key === CLAVE && !$("ventana").open) { items = leer(); pintar(); }
});

iniciar();
