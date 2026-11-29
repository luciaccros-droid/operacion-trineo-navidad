import { descifrar, normalizar } from './cripto.js';
import * as W from './widgets.js';

const { el } = W;
const CLAVE_LS = 'archivo-trineo-v1';
const app = document.getElementById('app');

/* ---------- Estado ---------- */
const vacio = () => ({ visto: false, hechos: {}, secretos: {}, premios: {}, inv: [], claves: [], pistas: {}, regTitulo: null, maestra: null, final: null });
function cargar() {
  try { return Object.assign(vacio(), JSON.parse(localStorage.getItem(CLAVE_LS)) || {}); } catch { return vacio(); }
}
let P = cargar();
const guardar = () => { try { localStorage.setItem(CLAVE_LS, JSON.stringify(P)); } catch { /* sin almacenamiento */ } };

const cache = {};
function reiniciar() {
  try { localStorage.removeItem(CLAVE_LS); } catch { /* sin almacenamiento */ }
  P = vacio();
  for (const k in cache) delete cache[k];
}

const params = new URLSearchParams(location.search);
if (params.has('prueba')) sessionStorage.setItem('modo-prueba', '1');
const prueba = () => sessionStorage.getItem('modo-prueba') === '1';
if (params.has('reiniciar')) { reiniciar(); history.replaceState(null, '', location.pathname + (prueba() ? '?prueba' : '')); }

/* ---------- Fechas ---------- */
let D = null;
const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: D.zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function fechaDia(n) {
  const [a, m, d] = D.inicio.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n - 1)).toISOString().slice(0, 10);
}
const fechaOk = (n) => prueba() || hoy() >= fechaDia(n);
const tieneLlave = (n) => n === 1 || Boolean(P.secretos[n]);
const numHechos = () => Object.keys(P.hechos).filter((n) => Number(n) <= 23).length;
const diaTexto = (n) => Number(fechaDia(n).slice(8)) + ' dic';

/* ---------- Contenido ---------- */
async function cuerpo(n) {
  if (cache[n]) return cache[n];
  const d = D.dias[n - 1];
  cache[n] = n === 1 ? d.c : await descifrar(d.e, P.secretos[n]);
  return cache[n];
}

function aplicarPremio(n, premio) {
  P.hechos[n] = true;
  if (premio.siguiente) P.secretos[n + 1] = premio.siguiente;
  const { siguiente, ...resto } = premio;
  P.premios[n] = resto;
  for (const it of premio.inventario || []) if (!P.inv.some((x) => x.id === it.id)) P.inv.push(it);
  for (const c of premio.claves || []) if (!P.claves.includes(c)) P.claves.push(c);
  if (premio.registroTitulo) P.regTitulo = premio.registroTitulo;
  guardar();
}

/* ---------- Estructura ---------- */
function barraPrueba() {
  if (!prueba()) return null;
  return el('div', { class: 'barra-prueba' },
    el('strong', {}, 'MODO PRUEBA \u00B7 fechas ignoradas'),
    el('button', { type: 'button', class: 'btn btn-mini', onclick: (e) => {
      const b = e.currentTarget;
      if (b.dataset.seguro !== '1') { b.dataset.seguro = '1'; b.textContent = '\u00BFSeguro? Pulsa otra vez'; setTimeout(() => { b.dataset.seguro = ''; b.textContent = 'Reiniciar progreso'; }, 4000); return; }
      reiniciar(); panel();
    } }, 'Reiniciar progreso'),
    el('button', { type: 'button', class: 'btn btn-mini', onclick: () => { sessionStorage.removeItem('modo-prueba'); location.href = location.pathname; } }, 'Salir'));
}

function marco(contenido, pestana) {
  app.replaceChildren();
  app.classList.toggle('ancho', pestana === 'registro');
  const b = barraPrueba();
  if (b) app.append(b);
  const nav = el('nav', { class: 'nav', 'aria-label': 'Secciones' });
  [['expedientes', 'Expedientes', panel], ['objetos', 'Objetos', objetos], ['claves', 'Claves', claves], ['registro', 'Registro de campo', () => registro()]]
    .forEach(([id, txt, fn]) => nav.append(el('button', { type: 'button', class: 'nav-btn' + (pestana === id ? ' activo' : ''), 'aria-current': pestana === id ? 'page' : 'false', onclick: () => fn() }, txt)));
  app.append(el('div', { class: 'guirnalda', 'aria-hidden': 'true' }),
    el('header', { class: 'cabecera' },
      el('div', { class: 'logo' }, el('span', { class: 'logo-sub' }, 'ARCHIVO CENTRAL'), el('h1', {}, 'OPERACI\u00D3N TRINEO')),
      el('div', { class: 'progreso' }, el('span', {}, 'Expedientes'), el('strong', {}, `${numHechos()}/23`))),
    nav, el('main', { class: 'contenido' }, contenido));
  window.scrollTo(0, 0);
}

/* ---------- Bienvenida ---------- */
function bienvenida() {
  app.replaceChildren(el('section', { class: 'bienvenida' },
    el('div', { class: 'sello' }, 'CONFIDENCIAL'),
    el('p', { class: 'logo-sub' }, 'Archivo confidencial de fin de a\u00F1o'),
    el('h1', {}, 'OPERACI\u00D3N TRINEO'),
    el('p', {}, 'Se ha detectado actividad inusual en el archivo de fin de a\u00F1o. La informaci\u00F3n est\u00E1 fragmentada y protegida por varios niveles de seguridad.'),
    el('p', {}, 'Tu misi\u00F3n: recuperar los expedientes, conectar las pruebas y reconstruir el archivo final. Hay una cita importante antes de que termine el a\u00F1o. El objetivo exacto permanece clasificado.'),
    el('p', {}, 'Cada d\u00EDa se desbloquea un expediente nuevo. Resu\u00E9lvelo para poder abrir el siguiente.'),
    el('button', { type: 'button', class: 'btn btn-grande', onclick: () => { P.visto = true; guardar(); panel(); } }, 'Acceder al archivo')));
}

/* ---------- Panel ---------- */
function panel() {
  const rejilla = el('div', { class: 'casillas' });
  for (let n = 1; n <= 24; n++) {
    let estado, etiqueta;
    if (n === 24) {
      estado = P.final ? 'hecho' : (fechaOk(24) && P.hechos[23] ? 'abierto' : 'sellado');
      etiqueta = P.final ? 'DESCLASIFICADO' : (estado === 'abierto' ? 'LISTO' : 'ARCHIVO FINAL');
    } else if (P.hechos[n]) { estado = 'hecho'; etiqueta = 'RECUPERADO'; }
    else if (!fechaOk(n)) { estado = 'sellado'; etiqueta = 'Sellado \u00B7 ' + diaTexto(n); }
    else if (!tieneLlave(n)) { estado = 'cadena'; etiqueta = 'Falta el anterior'; }
    else { estado = 'abierto'; etiqueta = 'DISPONIBLE'; }
    const abrible = estado === 'hecho' || estado === 'abierto';
    rejilla.append(el('button', {
      type: 'button', class: `casilla ${estado}${n === 24 ? ' final' : ''}`, 'aria-disabled': abrible ? 'false' : 'true',
      'aria-label': `Expediente ${n}: ${etiqueta}`,
      onclick: () => { if (abrible) (n === 24 ? archivoFinal() : expediente(n)); else avisar(estado, n); }
    }, el('span', { class: 'casilla-num' }, String(n).padStart(2, '0')), el('span', { class: 'casilla-estado' }, (estado === 'hecho' ? '\u2713 ' : estado === 'abierto' ? '' : '\uD83D\uDD12 ') + etiqueta)));
  }
  const aviso = el('p', { class: 'aviso', 'aria-live': 'polite' });
  function avisar(estado, n) {
    aviso.textContent = estado === 'cadena' ? 'Antes tienes que recuperar el expediente anterior.' : (n === 24 ? 'El archivo todav\u00EDa no est\u00E1 listo para abrirse.' : `Expediente sellado hasta el ${diaTexto(n)}.`);
  }
  marco(el('div', {}, el('h2', {}, 'Expedientes'), rejilla, aviso), 'expedientes');
}

/* ---------- Expediente ---------- */
async function expediente(n) {
  marco(el('p', { class: 'cargando' }, 'Descifrando expediente\u2026'), 'expedientes');
  let c;
  try { c = await cuerpo(n); } catch { marco(el('p', {}, 'No se ha podido abrir este expediente.'), 'expedientes'); return; }
  const hecho = Boolean(P.hechos[n]);
  const nivel = () => P.pistas[n] || 0;
  const zona = el('article', { class: 'expediente' });
  zona.append(
    el('button', { type: 'button', class: 'btn btn-mini volver', onclick: panel }, '\u2190 Volver a expedientes'),
    el('p', { class: 'exp-id' }, `EXP-${String(n).padStart(2, '0')} \u00B7 ${diaTexto(n)}`),
    el('h2', {}, c.titulo),
    ...(hecho ? [el('div', { class: 'sello sello-ok' }, 'EXPEDIENTE RECUPERADO')] : []),
    el('p', { class: 'narrativa' }, c.texto));

  let widget = null, ranuras = null;
  if (c.widget) {
    const t = c.widget.tipo;
    if (t === 'rueda') widget = W.rueda();
    else if (t === 'linterna') widget = W.linterna(c.widget);
    else if (t === 'luces') widget = W.luces(c.widget);
    else if (t === 'zoom') widget = W.zoom(c.widget, hecho ? 99 : nivel());
    else if (t === 'audio') widget = W.audio(c.widget);
    else if (t === 'simon') widget = W.simon(c.widget, hecho);
    else if (t === 'ranuras') ranuras = W.ranuras(c.widget);
    else if (t === 'rejilla') widget = W.rejillaWidget(c.widget);
    else if (t === 'voltear') widget = W.voltear();
    else if (t === 'espejo') widget = W.espejo(c.widget);
    if (widget) zona.append(widget);
  }
  if (c.enunciado) zona.append(el('div', { class: 'enunciado' }, c.enunciado));

  const resultado = el('div', { class: 'resultado', 'aria-live': 'polite' });
  const mostrarPremio = (premio) => {
    resultado.replaceChildren(el('p', { class: 'exito' }, premio.texto || 'Expediente recuperado.'));
    if (premio.widget?.tipo === 'linterna') resultado.append(W.linterna(premio.widget));
    if (n < 23) resultado.append(el('p', { class: 'nota' }, 'Este dato volver\u00E1 a ser \u00FAtil.'));
  };

  if (hecho) {
    if (P.premios[n]) mostrarPremio(P.premios[n]);
  } else if (c.tipo === 'archivo') {
    zona.append(el('button', { type: 'button', class: 'btn btn-grande', onclick: () => { aplicarPremio(n, c.premio); expediente(n); } }, 'Archivar expediente'));
  } else {
    const campo = el('input', { type: 'text', class: 'campo', id: 'respuesta', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    const boton = el('button', { type: 'submit', class: 'btn btn-grande' }, 'Validar');
    const form = el('form', { class: 'formulario' });
    if (ranuras) form.append(el('p', { class: 'etiqueta' }, 'Respuesta'), ranuras);
    else form.append(el('label', { for: 'respuesta', class: 'etiqueta' }, 'Respuesta'), campo);
    form.append(boton);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const intento = normalizar(ranuras ? ranuras.valor() : campo.value);
      if (!intento) return;
      boton.disabled = true; boton.textContent = 'Verificando\u2026';
      let premio = null;
      for (const caja of D.dias[n - 1].cajas) {
        try { premio = await descifrar(caja, intento); break; } catch { /* no coincide */ }
      }
      boton.disabled = false; boton.textContent = 'Validar';
      if (!premio) { resultado.replaceChildren(el('p', { class: 'error' }, 'C\u00F3digo no reconocido. El archivo sigue cerrado. Puedes intentarlo las veces que quieras.')); return; }
      aplicarPremio(n, premio);
      expediente(n);
    });
    zona.append(form);
  }

  if (c.pistas?.length && !hecho) {
    const caja = el('div', { class: 'pistas' });
    const pintar = () => {
      caja.replaceChildren(el('h3', {}, 'Ayuda'));
      c.pistas.slice(0, nivel()).forEach((p, i) => caja.append(el('p', { class: 'pista' }, el('strong', {}, `Pista ${i + 1}: `), p)));
      if (nivel() < c.pistas.length) caja.append(el('button', { type: 'button', class: 'btn btn-mini', onclick: () => { P.pistas[n] = nivel() + 1; guardar(); pintar(); widget?.fijar?.(nivel()); } }, `Solicitar pista ${nivel() + 1}`));
    };
    pintar();
    zona.append(caja);
  }
  zona.append(resultado);
  marco(zona, 'expedientes');
}

/* ---------- Archivo final ---------- */
function confeti() {
  const capa = el('div', { class: 'confeti', 'aria-hidden': 'true' });
  const colores = ['#c8323a', '#e9b949', '#1f5c3d', '#a9bcd8', '#ffffff', '#ff8fa3'];
  for (let i = 0; i < 90; i++) {
    const p = el('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colores[i % colores.length];
    p.style.animationDelay = (Math.random() * 1.2) + 's';
    p.style.animationDuration = (2.6 + Math.random() * 2.4) + 's';
    p.style.setProperty('--giro', (Math.random() * 720 - 360) + 'deg');
    p.style.setProperty('--deriva', (Math.random() * 30 - 15) + 'vw');
    if (i % 3 === 0) p.style.borderRadius = '50%';
    capa.append(p);
  }
  document.body.append(capa);
  setTimeout(() => capa.remove(), 6500);
}

function vistaFinal(f) {
  return el('article', { class: 'expediente revelacion' },
    el('button', { type: 'button', class: 'btn btn-mini volver', onclick: panel }, '\u2190 Volver a expedientes'),
    el('div', { class: 'sello sello-ok sello-grande' }, 'ACCESO CONCEDIDO'),
    el('p', { class: 'exp-id' }, 'ARCHIVO FINAL \u00B7 DESCLASIFICADO'),
    ...(f.imagen ? [el('figure', { class: 'polaroid' },
      el('img', { src: f.imagen, alt: 'Los dos operativos disfrazados en la salida de la San Silvestre' }),
      el('figcaption', {}, '31 \u00B7 12 \u00B7 MISI\u00D3N SAN SILVESTRE'))] : []),
    el('blockquote', { class: 'mensaje-final' }, f.mensaje),
    el('p', { class: 'cierre' }, f.cierre),
    el('button', { type: 'button', class: 'btn btn-grande', onclick: () => registro() }, 'Abrir el registro de campo'));
}

function revelar(f) {
  const barra = el('i');
  const pantalla = el('article', { class: 'expediente descifrando' },
    el('p', { class: 'exp-id' }, 'ARCHIVO FINAL'),
    el('h2', {}, 'Descifrando\u2026'),
    el('div', { class: 'progreso-final' }, barra),
    el('p', { class: 'nota', 'aria-live': 'polite' }, 'Verificando clave maestra \u00B7 Reuniendo expedientes \u00B7 Abriendo archivo'));
  marco(pantalla, 'expedientes');
  requestAnimationFrame(() => { barra.style.width = '100%'; });
  setTimeout(() => { marco(vistaFinal(f), 'expedientes'); confeti(); }, 2300);
}

function archivoFinal() {
  if (P.final) { marco(vistaFinal(P.final), 'expedientes'); return; }
  const campo = el('input', { type: 'text', class: 'campo', id: 'maestra', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  const resultado = el('div', { class: 'resultado', 'aria-live': 'polite' });
  const boton = el('button', { type: 'submit', class: 'btn btn-grande' }, 'Abrir archivo');
  const form = el('form', { class: 'formulario' }, el('label', { for: 'maestra', class: 'etiqueta' }, 'Clave maestra'), campo, boton);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const intento = normalizar(campo.value);
    if (!intento) return;
    boton.disabled = true; boton.textContent = 'Verificando\u2026';
    try {
      const f = await descifrar(D.dias[23].final, intento);
      P.final = f; P.maestra = intento; guardar();
      revelar(f);
    } catch {
      boton.disabled = false; boton.textContent = 'Abrir archivo';
      resultado.replaceChildren(el('p', { class: 'error' }, 'Clave no reconocida. Revisa el orden de las palabras y la firma.'));
    }
  });
  marco(el('article', { class: 'expediente' },
    el('button', { type: 'button', class: 'btn btn-mini volver', onclick: panel }, '\u2190 Volver a expedientes'),
    el('p', { class: 'exp-id' }, 'ARCHIVO FINAL \u00B7 24 dic'),
    el('h2', {}, 'Ha llegado el momento'),
    el('p', { class: 'narrativa' }, 'Introduce la clave maestra: las cuatro palabras de cap\u00EDtulo en orden y la firma.'),
    form, resultado), 'expedientes');
}

/* ---------- Objetos y claves ---------- */
function objetos() {
  const lista = el('div', { class: 'objetos' });
  if (!P.inv.length) lista.append(el('p', { class: 'nota' }, 'Todav\u00EDa no has recuperado ning\u00FAn objeto.'));
  for (const it of P.inv) {
    const tarjeta = el('section', { class: 'objeto' }, el('h3', {}, it.nombre));
    if (it.tipo === 'rueda') tarjeta.append(W.rueda());
    if (it.tipo === 'rejilla') tarjeta.append(W.rejilla(it));
    if (it.texto) tarjeta.append(el('p', { class: 'objeto-texto' }, it.texto));
    lista.append(tarjeta);
  }
  marco(el('div', {}, el('h2', {}, 'Objetos recuperados'), el('p', { class: 'nota' }, 'No todos los objetos del inventario son lo que parecen.'), lista), 'objetos');
}

function claves() {
  const lista = el('ul', { class: 'claves' });
  if (!P.claves.length) lista.append(el('li', { class: 'nota' }, 'A\u00FAn no hay claves.'));
  for (const c of P.claves) lista.append(el('li', {}, c));
  marco(el('div', {}, el('h2', {}, 'Claves encontradas'), lista), 'claves');
}

/* ---------- Registro de campo ---------- */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fechaLarga = (f) => new Date(f + 'T12:00:00Z').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

function tarjetaRegistro(e, d) {
  const t = el('section', { class: 'registro-entrada', id: 'reg-' + e.fecha }, el('p', { class: 'exp-id' }, fechaLarga(e.fecha).toUpperCase()));
  const dl = el('dl', { class: 'registro-datos' });
  for (const [k, v] of d.filas || []) if (v) dl.append(el('dt', {}, k), el('dd', {}, v));
  t.append(el('div', { class: 'reg-cuerpo' + (d.foto ? '' : ' sin-foto') },
    ...(d.foto ? [el('img', { src: d.foto, alt: 'Fotograf\u00EDa del ' + fechaLarga(e.fecha), class: 'registro-foto' })] : []),
    dl));
  if (d.nota) t.append(el('p', { class: 'registro-nota' }, d.nota));
  return t;
}

function calendario(entradas, alElegir) {
  const dias = new Set(entradas.map((e) => e.fecha));
  const fechas = [...dias].sort();
  const caja = el('div', { class: 'calendarios' });
  let [a, m] = fechas[0].split('-').map(Number);
  const [af, mf] = fechas[fechas.length - 1].split('-').map(Number);
  while (a < af || (a === af && m <= mf)) {
    const mes = el('div', { class: 'cal-mes' }, el('h3', {}, `${MESES[m - 1]} ${a}`));
    const rejilla = el('div', { class: 'cal-rejilla' });
    for (const l of ['L', 'M', 'X', 'J', 'V', 'S', 'D']) rejilla.append(el('span', { class: 'cal-cab' }, l));
    const primero = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
    const total = new Date(Date.UTC(a, m, 0)).getUTCDate();
    for (let k = 0; k < primero; k++) rejilla.append(el('span'));
    for (let d = 1; d <= total; d++) {
      const f = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (dias.has(f)) rejilla.append(el('button', { type: 'button', class: 'cal-dia con-registro', 'aria-label': 'Ver entrenamiento del ' + fechaLarga(f), onclick: (ev) => alElegir(f, ev.currentTarget) }, String(d), el('i', { class: 'punto' })));
      else rejilla.append(el('span', { class: 'cal-dia' }, String(d)));
    }
    mes.append(rejilla);
    caja.append(mes);
    m++; if (m > 12) { m = 1; a++; }
  }
  return caja;
}

async function registro(vistaPrivada) {
  const abierto = Boolean(P.final) || Boolean(vistaPrivada);
  const clave = vistaPrivada || P.maestra;
  const titulo = P.final ? P.final.registroTitulo : (vistaPrivada ? 'REGISTRO DE CAMPO \u00B7 VISTA PRIVADA' : (P.regTitulo || 'REGISTRO DE CAMPO \u2014 OPERATIVO DESCONOCIDO'));
  const zona = el('div', {}, el('h2', {}, titulo));
  marco(zona, 'registro');
  let R = { entradas: [] }, sinConexion = false;
  try { const r = await fetch('data/registro.json', { cache: 'no-store' }); if (r.ok) R = await r.json(); else sinConexion = true; } catch { sinConexion = true; }
  if (sinConexion) { zona.append(el('p', { class: 'error' }, 'No se ha podido cargar el registro. Comprueba la conexi\u00F3n a internet y vuelve a intentarlo.')); return; }
  const entradas = [...R.entradas].sort((x, y) => x.fecha.localeCompare(y.fecha));
  if (!entradas.length) { zona.append(el('p', { class: 'nota' }, 'Sin registros archivados por ahora.')); return; }

  if (!abierto) {
    zona.append(el('p', { class: 'nota' }, 'Nuevos archivos recibidos. La preparaci\u00F3n contin\u00FAa. Quiz\u00E1 estos documentos tengan m\u00E1s importancia de la que parece.'));
    entradas.forEach((e, i) => zona.append(el('section', { class: 'registro-entrada clasificada' },
      el('p', { class: 'exp-id' }, `ARCHIVO CLASIFICADO ${i + 1}`),
      el('p', { class: 'clasificado' }, 'CONTENIDO CLASIFICADO'))));
    return;
  }

  const datos = [];
  for (const e of entradas) { try { datos.push([e, await descifrar(e.d, clave)]); } catch { /* entrada ilegible */ } }
  const fila = (d, k) => Object.fromEntries(d.filas || [])[k] || '';
  const kmDe = (d) => parseFloat(String(fila(d, 'Distancia')).replace(',', '.')) || 0;
  const segDe = (d) => { const p = String(fila(d, 'Tiempo')).split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : 0; };
  const hms = (x) => { x = Math.round(x); const h = Math.floor(x / 3600), m = Math.floor(x % 3600 / 60), s2 = x % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s2).padStart(2, '0'); };
  const resumen = (lista) => { const km = lista.reduce((a, [, d]) => a + kmDe(d), 0); const t = lista.reduce((a, [, d]) => a + segDe(d), 0); return { n: lista.length, km, t, ritmo: km ? hms(t / km) : '\u2014' }; };
  const ir = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const total = resumen(datos);
  const principal = el('div', { class: 'reg-principal' });
  principal.append(el('div', { class: 'reg-resumen', id: 'reg-inicio' },
    el('div', {}, el('b', {}, String(total.n)), el('span', {}, 'entrenamientos')),
    el('div', {}, el('b', {}, total.km.toFixed(2).replace('.', ',')), el('span', {}, 'km recorridos'))));
  const detalle = el('div', { class: 'reg-detalle', 'aria-live': 'polite' }, el('p', { class: 'nota' }, 'Toca un d\u00EDa con punto para ver ese entrenamiento.'));
  principal.append(calendario(entradas, (f, boton) => {
    zona.querySelectorAll('.cal-dia.activo').forEach((b) => b.classList.remove('activo'));
    boton.classList.add('activo');
    const par = datos.find(([e]) => e.fecha === f);
    detalle.replaceChildren(par ? tarjetaRegistro(...par) : el('p', { class: 'nota' }, 'No se ha podido abrir este registro.'));
    detalle.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }), detalle);

  const meses = new Map();
  for (const par of datos) { const k = par[0].fecha.slice(0, 7); if (!meses.has(k)) meses.set(k, []); meses.get(k).push(par); }
  const indice = el('nav', { class: 'reg-indice', 'aria-label': '\u00CDndice del registro' }, el('p', { class: 'reg-indice-tit' }, '\u00CDNDICE'));
  for (const [k, lista] of meses) {
    const nombre = MESES[Number(k.slice(5)) - 1];
    const r = resumen(lista);
    indice.append(el('button', { type: 'button', class: 'reg-indice-mes', onclick: () => ir('res-' + k) }, 'Resumen ' + nombre));
    for (const [e] of lista) indice.append(el('button', { type: 'button', class: 'reg-indice-dia', onclick: () => ir('reg-' + e.fecha) }, 'D\u00EDa ' + Number(e.fecha.slice(8))));
    principal.append(el('section', { class: 'reg-mes', id: 'res-' + k },
      el('h3', {}, `Resumen de ${nombre}`),
      el('div', { class: 'reg-mes-datos' },
        el('div', {}, el('b', {}, String(r.n)), el('span', {}, 'entrenos')),
        el('div', {}, el('b', {}, r.km.toFixed(2).replace('.', ',')), el('span', {}, 'km')),
        el('div', {}, el('b', {}, hms(r.t)), el('span', {}, 'tiempo total')),
        el('div', {}, el('b', {}, r.ritmo), el('span', {}, 'ritmo medio/km')))));
    for (const par of lista) principal.append(tarjetaRegistro(...par));
  }
  zona.append(el('div', { class: 'reg-layout' }, indice, principal));
}

/* ---------- Arranque ---------- */
(async function iniciar() {
  try {
    D = await (await fetch('data/expedientes.json', { cache: 'no-store' })).json();
  } catch {
    app.replaceChildren(el('p', { class: 'error' }, 'No se ha podido cargar el archivo. Comprueba la conexi\u00F3n.'));
    return;
  }
  const ver = params.get('ver');
  if (ver) {
    try {
      const R = await (await fetch('data/registro.json', { cache: 'no-store' })).json();
      await descifrar(R.v, normalizar(ver));
      registro(normalizar(ver));
      return;
    } catch { /* clave incorrecta: seguimos normal */ }
  }
  if (P.visto) panel(); else bienvenida();
})();
