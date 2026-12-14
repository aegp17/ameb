import { EMOTIONS, EMOTION_COLOR, EMOTION_LABEL, EMOTION_CLASS, BEHAVIOR_TYPE_LABEL, LEVELS, LEVEL_LABEL, SUBSTATES, SUBSTATE_CODE, levelOf } from '../ameb/emotion.js';
import { atomicPattern, recognize, ATOMIC_PATTERNS, DESCRIPTORS } from '../ameb/ar2p.js';
import { CONCEPTS, PRESETS, runFcm, zoneOf, conceptIndex } from '../ameb/fcm.js';
import { MESSAGE_KIND_LABEL } from '../ameb/collective.js';
import { BEHAVIOR_LABEL } from '../sim/robot.js';
import { FLOW_TYPES } from './architecture-view.js';

const TYPE_COLOR = { reactive: EMOTION_COLOR.anger, cognitive: EMOTION_COLOR.sadness, imitative: EMOTION_COLOR.joy, neutral: EMOTION_COLOR.neutral };
const RAIL = `linear-gradient(90deg, ${EMOTION_COLOR.anger} 0%, ${EMOTION_COLOR.rejection} 30%, ${EMOTION_COLOR.neutral} 50%, ${EMOTION_COLOR.sadness} 70%, ${EMOTION_COLOR.joy} 100%)`;
const SUBSTATE_NAME = { battery: 'batería', operation: 'operación', risk: 'seguridad', interaction: 'interacción' };

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function num(x, d = 2) {
  return Number(x).toLocaleString('es', { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function renderLegends() {
  const emo = EMOTIONS.slice().reverse().map((e) => `<span class="key"><span class="swatch" style="background:${EMOTION_COLOR[e]}"></span>${EMOTION_LABEL[e]}</span>`).join('');
  const marks = [
    ['#338ced', 'nido'],
    ['#0aac23', 'zona de carga'],
    ['#9887ef', 'refugio'],
    ['#e24d8b', 'flor'],
    ['#d28e05', 'objeto, presa, alimento y feromona']
  ].map(([c, l]) => `<span class="key"><span class="swatch" style="background:transparent;border:2px solid ${c}"></span>${l}</span>`).join('');
  document.getElementById('emotion-legend').innerHTML = `${emo}<span class="key" style="color:#7f8da8">·</span>${marks}`;
  document.getElementById('emotion-legend-2').innerHTML = emo;
  document.getElementById('flow-legend').innerHTML = Object.values(FLOW_TYPES).map((f) => `<span class="key"><span class="line" style="background:${f.color}"></span>${f.label}</span>`).join('');
  document.getElementById('interaction-legend').innerHTML = `<span class="key"><span class="line" style="background:#9887ef"></span>mensajes enviados/s</span><span class="key"><span class="line" style="background:#e24d8b"></span>dirigidos con AR2P/s</span>`;
}

export function renderAxisFigure(el) {
  const pos = (v) => `${((v + 1) / 2) * 100}%`;
  const labels = [
    ['ira', -0.76, 'reactivo'],
    ['rechazo', -0.31, 'cognitivo'],
    ['neutral', 0, '—'],
    ['tristeza', 0.31, 'cognitivo'],
    ['alegría', 0.76, 'imitativo']
  ];
  el.innerHTML = `<div class="rail" style="background:${RAIL}"></div>
    ${[-0.525, -0.1, 0.1, 0.525].map((v) => `<span class="div" style="left:${pos(v)}"></span>`).join('')}
    ${labels.map(([l, v, b]) => `<span class="lbl" style="left:${pos(v)}">${l}</span><span class="beh" style="left:${pos(v)}">${b}</span>`).join('')}`;
}

export function renderKpis(el, world) {
  const s = world.latest;
  if (!s) return;
  const k = s.kpi;
  const n = world.robots.length;
  const rate = s.rates.messages;
  let tiles;
  if (world.scenario.id === 'transport') {
    tiles = [
      ['Objetos entregados', String(k.delivered), `${world.objects.length} objeto${world.objects.length > 1 ? 's' : ''} en juego · cada uno pide ${world.objects[0].need}`],
      ['Empujando / esperando', `${k.pushing} / ${k.waiting}`, 'robots pegados a un objeto'],
      ['Tiempo medio de entrega', k.deliveryTime ? `${Math.round(k.deliveryTime)} s` : '—', 'desde que aparece el objeto'],
      ['Mensajes por segundo', num(rate, 1), `colisiones ${num(s.rates.collisions, 1)}/s`]
    ];
  } else if (world.scenario.id === 'hunt') {
    const preys = world.preys.length;
    tiles = [
      ['Presas capturadas', String(k.captures), `${preys} presa${preys > 1 ? 's' : ''} en juego · cada una pide ${world.preys[0].need} robots alrededor`],
      ['Persiguiendo / en contacto', `${k.chasing} / ${k.contacts}`, 'robots tras una presa · robots que la tocan'],
      ['Tiempo medio de captura', k.captureTime ? `${Math.round(k.captureTime)} s` : '—', 'desde que aparece la presa'],
      ['Mensajes dirigidos / globales', `${world.counters.targeted} / ${world.counters.global}`, world.opts.ar2p ? 'AR2P avisa a los alegres' : 'AR2P apagado: todo es global']
    ];
  } else if (world.scenario.id === 'routes') {
    tiles = [
      ['Viajes completados', String(k.trips), 'nido → alimento → nido'],
      ['Viajes por minuto', num(k.tripsPerMinute, 1), `sube cuando el rastro se forma · longitud media ${k.tripLength ? Math.round(k.tripLength) : '—'}`],
      ['Robots sobre el rastro', `${Math.round(k.onTrail * 100)} %`, 'feromona por encima del umbral'],
      ['Interacción indirecta', `${Math.round(s.rates.indirect)}/s`, 'estigmergia: marcas y feromona']
    ];
  } else {
    tiles = [
      ['Energía media', `${Math.round(k.battery * 100)} %`, `${k.alive} de ${n} robots con energía`],
      ['Recargas', String(k.recharges), `${world.zones.filter((z) => z.type === 'flower' && z.active).length} flores activas`],
      ['Mensajes dirigidos / globales', `${world.counters.targeted} / ${world.counters.global}`, world.opts.ar2p ? 'AR2P elige a los tristes' : 'AR2P apagado: todo es global'],
      ['Roles', `${k.roles.exploradora || 0} · ${k.roles.observadora || 0} · ${k.roles.empleada || 0}`, 'exploradoras · observadoras · empleadas']
    ];
  }
  el.innerHTML = tiles.map(([label, value, sub]) => `<div class="kpi"><div class="k-label">${label}</div><div class="k-value">${value}</div><div class="k-sub">${sub}</div></div>`).join('');
}

export function renderBehaviorBars(el, world) {
  const s = world.latest;
  if (!s) return;
  const n = world.robots.length;
  const rows = ['imitative', 'cognitive', 'reactive', 'neutral'].map((t) => {
    const v = s.types[t];
    return { name: BEHAVIOR_TYPE_LABEL[t], w: (v / n) * 100, val: `${Math.round((v / n) * 100)} %`, color: TYPE_COLOR[t] };
  });
  const d = s.rates.direct;
  const i = s.rates.indirect;
  const tot = Math.max(1e-6, d + i);
  rows.push({ name: 'interacción directa', w: (d / tot) * 100, val: `${num(d, 1)}/s`, color: '#9887ef' });
  rows.push({ name: 'interacción indirecta', w: (i / tot) * 100, val: `${Math.round(i)}/s`, color: '#e76624' });
  el.innerHTML = rows.map((r) => `<div class="bar-row"><span class="name">${r.name}</span><span class="track"><span class="fill" style="display:block;width:${r.w.toFixed(1)}%;background:${r.color}"></span></span><span class="val">${r.val}</span></div>`).join('');
}

export class FcmPanel {
  constructor(el, noteEl, captionEl) {
    this.el = el;
    this.noteEl = noteEl;
    this.captionEl = captionEl;
    this.mode = 'live';
    this.clock = 0;
    this.result = null;
    this.input = null;
  }

  setMode(mode, world) {
    this.mode = mode;
    this.clock = 0;
    this.update(world, 0);
  }

  update(world, dt) {
    this.clock -= dt;
    if (this.clock > 0 && this.result) return;
    this.clock = 2;
    let initial;
    if (this.mode === 'live') {
      const inp = world.latest?.fcmInput;
      if (!inp) return;
      initial = CONCEPTS.map((c) => (c.kind === 'arch' ? inp[c.id] ?? 0 : 0));
    } else {
      initial = PRESETS[this.mode].initial.slice();
    }
    this.input = initial;
    this.result = runFcm(initial);
    this.render();
  }

  render() {
    const { values, iterations, converged } = this.result;
    const thesis = this.mode === 'live' ? null : PRESETS[this.mode].thesis;
    const rows = CONCEPTS.filter((c) => c.kind === 'emergent').map((c) => {
      const v = values[conceptIndex(c.id)];
      const t = thesis ? thesis[c.id] : null;
      const mark = t !== null && t !== undefined ? `<span class="fcm-thesis" style="left:calc(${(t * 100).toFixed(1)}% - 1px)" title="tesis: ${num(t)}"></span>` : '';
      return `<div class="fcm-row"><span class="name">${c.name}</span><span class="fcm-track"><span class="fcm-fill" style="width:${(v * 100).toFixed(1)}%"></span>${mark}</span><span class="val">${num(v)}</span><span class="zone">${zoneOf(v)}</span></div>`;
    }).join('');
    const inputs = CONCEPTS.filter((c) => c.kind === 'arch').map((c) => `<span title="${esc(c.name)}">${c.id} ${num(this.input[conceptIndex(c.id)])}</span>`).join('');
    this.el.innerHTML = `${rows}<div class="fcm-sep"></div><div class="fcm-inputs">${inputs}</div>`;
    if (this.captionEl) this.captionEl.textContent = this.mode === 'live' ? 'Datos de la simulación en curso: ¿la arquitectura produce comportamiento emergente?' : PRESETS[this.mode].caption;
    const src = this.mode === 'live' ? 'Entrada medida en la simulación cada 2 s.' : `Parte de los valores iniciales del ${PRESETS[this.mode].label}; la marca ámbar es el valor final que reporta la tesis.`;
    this.noteEl.textContent = `${src} ${converged ? 'Converge' : 'Se detiene'} en ${iterations} iteraciones (regla de actualización del MCD, ecuación 4.1, con sigmoide y pesos 0,5 supuestos). Bandas: bajo < 1/3 ≤ medio < 2/3 ≤ alto.`;
  }
}

function tuple(m) {
  if (!m) return '—';
  const kind = MESSAGE_KIND_LABEL[m.I.kind] || m.I.kind;
  const where = m.I.x !== undefined ? ` (${Math.round(m.I.x)}, ${Math.round(m.I.y)})` : '';
  return `⟨I: ${kind}${where}, Sf: ${m.Sf}, Ee: ${EMOTION_LABEL[m.Ee] || m.Ee}, Er: ${m.Er ? EMOTION_LABEL[m.Er] : 'nulo (global)'}⟩`;
}

export function renderInspector(el, world, id) {
  const r = world.robots[id];
  if (!r) {
    el.innerHTML = '<p class="empty">Haz clic en un robot del entorno para ver su estado mental EM = ⟨C, E, M⟩, sus subestados, cómo lo reconocen los demás con AR2P y los mensajes que intercambia.</p>';
    return;
  }
  const sub = r.substates();
  const pattern = atomicPattern(sub);
  const best = world.memory.lastRecognition[r.id];
  const module = best ? world.modules.find((m) => m.name === best.name) : null;
  const detail = module ? recognize(module, pattern) : null;
  const pos = ((r.si + 1) / 2) * 100;
  const emotion = world.opts.emotions ? r.emotion : r.trueEmotion;
  const substates = SUBSTATES.map((k) => {
    const v = sub[k];
    return `<div class="substate"><div class="s-code">${SUBSTATE_CODE[k]} · ${SUBSTATE_NAME[k]}</div><div class="s-val">${num(v)}</div><div class="s-lvl">${LEVEL_LABEL[LEVELS[levelOf(v)]]}</div></div>`;
  }).join('');
  const ar2pRows = DESCRIPTORS.map((d, i) => {
    const isKey = detail && detail.keys.includes(i);
    return `<tr><td>${d}</td><td>${ATOMIC_PATTERNS[i][pattern[i]]}</td><td class="${isKey ? 'key' : ''}">${detail ? num(detail.weights[i]) : '—'}${isKey ? ' clave' : ''}</td></tr>`;
  }).join('');
  const recognition = detail
    ? `Reconocido como <strong>${EMOTION_LABEL[detail.name]}</strong>: señales clave ${num(detail.keyScore)} ${detail.byKey ? '≥' : '<'} ΔU1 ${num(module.u1)} · mapeo parcial ${num(detail.partialScore)} ${detail.byPartial ? '≥' : '<'} ΔU2 ${num(module.u2)}`
    : 'Sin reconocer todavía.';
  const role = r.role ? ` · rol: ${r.role}` : '';
  el.innerHTML = `
    <div class="insp-row">
      <span class="insp-tag"><span class="swatch" style="width:10px;height:10px;border-radius:50%;background:${EMOTION_COLOR[emotion]}"></span>${EMOTION_LABEL[emotion]} · ${EMOTION_CLASS[emotion]}</span>
      <span class="insp-tag">${BEHAVIOR_TYPE_LABEL[r.behaviorType]}</span>
      <span class="insp-tag">${BEHAVIOR_LABEL[r.behavior] || r.behavior}${role}</span>
    </div>
    <div class="si-axis" aria-label="Índice de satisfacción ${num(r.si)}"><div class="rail" style="background:${RAIL}"></div><div class="marker" style="left:${pos.toFixed(1)}%;background:${EMOTION_COLOR[r.trueEmotion]}"></div><div class="ticks"><span>−1 insatisfacción</span><span>SI ${num(r.si)}</span><span>satisfacción +1</span></div></div>
    <div class="substates">${substates}</div>
    <div class="insp-mono">Fe = ${num(r.factor(world))} → velocidad ×${num(r.factor(world))}, alcance del sensor ×${num(r.factor(world))}${world.opts.emotions ? '' : ' (emociones apagadas)'}</div>
    <div class="insp-mono">EM = ⟨C: {${r.options.join(', ')}}, E: ${EMOTION_LABEL[emotion]}, M: {${r.goals.join(', ')}}⟩</div>
    <div><strong>AR2P</strong> · ${recognition}</div>
    <table class="ar2p-table"><thead><tr><th>Señal</th><th>Patrón X1</th><th>Peso en el módulo</th></tr></thead><tbody>${ar2pRows}</tbody></table>
    <div class="insp-mono">Envió ${r.sent} · recibió ${r.received} · colisiones ${r.collisions} · fallas ${r.failures}</div>
    <div class="insp-mono">Último enviado: ${esc(tuple(r.lastMessage))}</div>
    <div class="insp-mono">Último recibido: ${esc(tuple(r.lastReceived))}</div>
    <div class="insp-mono">BR ${r.br.length} · BC ${r.bc.size} · BI ${r.bi.length}</div>`;
}
