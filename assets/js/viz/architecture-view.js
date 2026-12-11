import { FLOW, FLOW_COUNT } from '../ameb/trace.js';
import { ACTION_RULES, CHANNELS } from '../ameb/collective.js';
import { EMOTIONS, EMOTION_COLOR, EMOTION_LABEL } from '../ameb/emotion.js';

export const FLOW_TYPES = {
  stimulus: { label: 'estímulo sensorial', color: '#338ced' },
  indirect: { label: 'interacción indirecta', color: '#e76624' },
  knowledge: { label: 'conocimiento', color: '#00a888' },
  action: { label: 'regla y acción', color: '#d28e05' },
  emotion: { label: 'emoción y file_robot', color: '#e24d8b' },
  message: { label: 'mensaje directo', color: '#9887ef' }
};

const EDGES = [
  { flow: FLOW.ENV_PER, type: 'stimulus', d: 'M46,284 L74,284' },
  { flow: FLOW.PER_CON, type: 'stimulus', d: 'M186,268 C202,262 214,262 228,262 L338,262 C348,262 346,292 356,292' },
  { flow: FLOW.PER_AFF, type: 'emotion', d: 'M186,290 C202,290 202,316 216,316' },
  { flow: FLOW.PER_INT, type: 'indirect', d: 'M74,264 C67,264 63,260 63,252 L63,84 C63,77 67,74 74,74' },
  { flow: FLOW.INT_ACT, type: 'indirect', d: 'M162,96 L162,116' },
  { flow: FLOW.INT_MSG, type: 'message', d: 'M250,74 L268,74' },
  { flow: FLOW.MSG_CH, type: 'message', d: 'M396,74 L412,74' },
  { flow: FLOW.CH_ENV, type: 'message', d: 'M480,52 C480,30 466,16 446,16 L46,16' },
  { flow: FLOW.AR2P_MSG, type: 'emotion', d: 'M380,116 C380,106 332,108 332,96' },
  { flow: FLOW.ACT_CON, type: 'action', d: 'M210,200 C210,240 390,236 390,274' },
  { flow: FLOW.AFF_SEL, type: 'emotion', d: 'M273,344 L273,358' },
  { flow: FLOW.AFF_SEL, type: 'emotion', d: 'M273,406 L273,466' },
  { flow: FLOW.LAY_SEL, type: 'action', d: 'M356,336 C349,336 346,342 346,350 L346,482 C346,489 340,491 330,491' },
  { flow: FLOW.SEL_ACT, type: 'action', d: 'M216,494 C202,494 200,510 186,510' },
  { flow: FLOW.ACT_ENV, type: 'action', d: 'M74,510 L46,510' },
  { flow: FLOW.CON_MEM, type: 'knowledge', d: 'M536,431 C562,431 562,330 580,330' },
  { flow: FLOW.MEM_CON, type: 'knowledge', d: 'M580,250 C556,250 560,380 536,380' },
  { flow: FLOW.AFF_MEM, type: 'emotion', d: 'M273,514 L273,526 Q273,532 279,532 L690,532 Q696,532 696,526 L696,350' },
  { flow: FLOW.MEM_AR2P, type: 'emotion', d: 'M690,230 C690,180 620,158 548,158' },
  { flow: FLOW.MEM_AGG, type: 'knowledge', d: 'M598,330 C598,312 688,312 688,330 C688,348 598,348 598,330' }
];

const NODES = [
  { id: 'per', label: 'Percepción', sub: 'sensores · Fe', x: 74, y: 256, w: 112, h: 44, flows: [FLOW.ENV_PER] },
  { id: 'act', label: 'Actuación', sub: 'motores · Fe', x: 74, y: 488, w: 112, h: 44, flows: [FLOW.SEL_ACT] },
  { id: 'int', label: 'Gestor de interacciones', sub: '⟨data, sensor_fuente, Ri⟩', x: 74, y: 52, w: 176, h: 44, flows: [FLOW.PER_INT] },
  { id: 'msg', label: 'Gestor de mensajes', sub: '⟨I, Sf, Ee, Er⟩', x: 268, y: 52, w: 128, h: 44, flows: [FLOW.INT_MSG], rateAt: 'sub' },
  { id: 'ch', label: 'Gestor de canal', sub: '', x: 412, y: 52, w: 136, h: 44, flows: [FLOW.MSG_CH] },
  { id: 'rules', label: 'Gestor de acciones', sub: '', x: 74, y: 116, w: 252, h: 84, flows: [FLOW.INT_ACT] },
  { id: 'ar2p', label: 'Reconocimiento AR2P', sub: '', x: 342, y: 116, w: 206, h: 84, flows: [FLOW.MEM_AR2P] },
  { id: 'model', label: 'Modelo emocional', sub: 'BS · OS · SS · IS', x: 216, y: 296, w: 114, h: 48, flows: [FLOW.PER_AFF], kind: 'affect', rateAt: 'bottom' },
  { id: 'fuzzy', label: 'Difuso → SI', sub: '81 reglas', x: 216, y: 358, w: 114, h: 48, flows: [FLOW.AFF_SEL], kind: 'affect', rateAt: 'bottom' },
  { id: 'sel', label: 'Selector', sub: 'comportamiento', x: 216, y: 466, w: 114, h: 48, flows: [FLOW.LAY_SEL], kind: 'affect', rateAt: 'bottom' },
  { id: 'reactive', label: 'Capa reactiva', sub: '', x: 356, y: 274, w: 180, h: 36, flows: [FLOW.PER_CON] },
  { id: 'cognitive', label: 'Capa cognitiva', sub: '', x: 356, y: 318, w: 180, h: 36, flows: [] },
  { id: 'social', label: 'Capa social', sub: '', x: 356, y: 362, w: 180, h: 36, flows: [FLOW.MEM_CON] },
  { id: 'kb', label: 'Base de conocimiento', sub: '', x: 356, y: 406, w: 180, h: 50, flows: [] },
  { id: 'mem', label: 'Memoria compartida', sub: '(nube)', x: 580, y: 230, w: 126, h: 120, flows: [FLOW.CON_MEM], kind: 'knowledge', rateAt: 'sub' }
];

const RATE_Y = {
  top: () => 13,
  sub: () => 29,
  bottom: (n) => n.h - 5
};

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function nodeSvg(n) {
  const kind = n.kind ? ` ${n.kind}` : '';
  const sub = n.sub ? `<text class="sub" x="${n.x + 8}" y="${n.y + 29}" data-sub="${n.id}">${esc(n.sub)}</text>` : `<text class="sub" x="${n.x + 8}" y="${n.y + 29}" data-sub="${n.id}"></text>`;
  return `<g class="node${kind}" data-node="${n.id}">
    <rect class="box" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="7"></rect>
    <text class="label" x="${n.x + 8}" y="${n.y + 16}">${esc(n.label)}</text>
    ${sub}
    <text class="rate" x="${n.x + n.w - 6}" y="${n.y + RATE_Y[n.rateAt || 'top'](n)}" text-anchor="end" data-rate="${n.id}"></text>
  </g>`;
}

function buildSvg() {
  const chips = ACTION_RULES.map((r, i) => {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const x = 84 + col * 48;
    const y = 150 + row * 24;
    return `<g class="chip" data-rule="${i}"><title>${esc(`${r.id} · ${r.stimulus}: ${r.rule}. Acción: ${r.action}`)}</title><rect x="${x}" y="${y}" width="44" height="18" rx="4"></rect><text x="${x + 22}" y="${y + 12.5}" text-anchor="middle">${r.id}</text></g>`;
  }).join('');
  const ar2pBars = EMOTIONS.map((e, i) => {
    const x = 354 + i * 38;
    return `<g><rect data-ar2p="${i}" x="${x}" y="186" width="28" height="0" rx="2" fill="${EMOTION_COLOR[e]}"></rect><text class="sub" x="${x + 14}" y="196" text-anchor="middle" style="font-size:7.5px">${esc(EMOTION_LABEL[e])}</text></g>`;
  }).join('');
  const edges = EDGES.map((e, i) => `<path class="edge" data-edge="${i}" d="${e.d}"></path>`).join('');
  const nodes = NODES.map(nodeSvg).join('');
  return `<svg class="arch-svg" viewBox="0 0 720 560" role="img" aria-label="Modelo de la arquitectura AMEB: entorno, nivel colectivo, nivel individual y nivel de conocimiento, con el flujo de información entre sus componentes">
    <rect class="node env" x="8" y="10" width="38" height="540" rx="8" style="fill:#0e2530;stroke:#1f5563"></rect>
    <text x="27" y="280" text-anchor="middle" transform="rotate(-90 27 280)" style="font:600 10px Inter,sans-serif;letter-spacing:0.18em;fill:#8fdcf3">ENTORNO · SUELO · RADIO · OBJETOS</text>
    <rect class="band" x="58" y="24" width="504" height="190" rx="10"></rect>
    <text class="band-title" x="72" y="40">NIVEL COLECTIVO · COORDINACIÓN EMERGENTE</text>
    <rect class="band" x="58" y="226" width="504" height="324" rx="10"></rect>
    <text class="band-title" x="72" y="243">NIVEL INDIVIDUAL</text>
    <rect class="band" x="574" y="10" width="138" height="540" rx="10" style="fill:#0d1f1d;stroke:#1d4a40"></rect>
    <text class="band-title" x="584" y="30">NIVEL DE</text>
    <text class="band-title" x="584" y="43">CONOCIMIENTO Y</text>
    <text class="band-title" x="584" y="56">APRENDIZAJE</text>
    <text class="edge-label" x="584" y="80">BR · BC · BI de cada</text>
    <text class="edge-label" x="584" y="92">robot ↔ memoria</text>
    <text class="edge-label" x="584" y="104">colectiva en la nube</text>
    <rect class="container" x="200" y="252" width="348" height="286" rx="9"></rect>
    <text class="band-title" x="540" y="266" text-anchor="end">MÓDULO CONDUCTUAL</text>
    <rect x="208" y="274" width="130" height="250" rx="8" style="fill:#1a1430;stroke:#352a55"></rect>
    <text class="band-title" x="216" y="289">CAPA AFECTIVA</text>
    ${edges}
    ${nodes}
    ${chips}
    ${ar2pBars}
    <text class="edge-label" x="584" y="370">socialización ↑</text>
    <text class="edge-label" x="584" y="382">(bottom-up)</text>
    <text class="edge-label" x="584" y="402">apropiación ↓</text>
    <text class="edge-label" x="584" y="414">(top-down)</text>
    <text class="edge-label" x="470" y="523" text-anchor="end">file_robot</text>
    <text class="edge-label" x="300" y="8">mensaje por radio</text>
    <text class="sub" x="588" y="276" data-mem="0"></text>
    <text class="sub" x="588" y="289" data-mem="1"></text>
    <text class="sub" x="588" y="302" data-mem="2"></text>
    <text class="edge-label" x="643" y="333" text-anchor="middle">agregación</text>
    <text class="sub" x="364" y="444" data-kb="0"></text>
  </svg>`;
}

export class ArchitectureView {
  constructor(container) {
    this.container = container;
    container.innerHTML = buildSvg();
    this.svg = container.querySelector('svg');
    this.canvas = document.createElement('canvas');
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.edges = EDGES.map((e, i) => {
      const path = this.svg.querySelector(`[data-edge="${i}"]`);
      const length = path.getTotalLength();
      const samples = [];
      const n = Math.max(8, Math.ceil(length / 6));
      for (let k = 0; k <= n; k++) {
        const p = path.getPointAtLength((k / n) * length);
        samples.push(p.x, p.y);
      }
      return { ...e, path, length, samples, n, acc: 0 };
    });
    this.nodeEls = new Map(NODES.map((n) => [n.id, {
      def: n,
      box: this.svg.querySelector(`[data-node="${n.id}"] rect.box`),
      rate: this.svg.querySelector(`[data-rate="${n.id}"]`),
      sub: this.svg.querySelector(`[data-sub="${n.id}"]`)
    }]));
    this.chips = [...this.svg.querySelectorAll('[data-rule]')].map((g) => ({ rect: g.querySelector('rect'), text: g.querySelector('text') }));
    this.ar2pBars = [...this.svg.querySelectorAll('[data-ar2p]')];
    this.memLines = [...this.svg.querySelectorAll('[data-mem]')];
    this.kbLine = this.svg.querySelector('[data-kb="0"]');
    this.rates = new Float64Array(FLOW_COUNT);
    this.last = new Float64Array(FLOW_COUNT);
    this.ruleRates = new Float64Array(ACTION_RULES.length);
    this.lastRules = new Float64Array(ACTION_RULES.length);
    this.particles = [];
    this.mode = 'global';
    this.textClock = 0;
  }

  reset() {
    this.rates.fill(0);
    this.last.fill(0);
    this.ruleRates.fill(0);
    this.lastRules.fill(0);
    this.particles.length = 0;
  }

  setMode(mode, world) {
    this.mode = mode;
    this.particles.length = 0;
    const src = mode === 'focus' ? world.trace.focus : world.trace.global;
    this.last.set(src);
    this.lastRules.set(mode === 'focus' ? world.trace.focusRules : world.trace.rules);
    this.rates.fill(0);
    this.ruleRates.fill(0);
  }

  resize() {
    const rect = this.container.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (w !== this.canvas.width || h !== this.canvas.height) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dpr = dpr;
    this.scale = Math.min(w / 720, h / 560);
    this.ox = (w - 720 * this.scale) / 2;
    this.oy = (h - 560 * this.scale) / 2;
  }

  update(world, dt, simRunning) {
    if (dt <= 0) return;
    const focus = this.mode === 'focus';
    const src = focus ? world.trace.focus : world.trace.global;
    const rules = focus ? world.trace.focusRules : world.trace.rules;
    const alpha = Math.min(1, dt / 0.8);
    for (let f = 0; f < FLOW_COUNT; f++) {
      const delta = src[f] - this.last[f];
      this.last[f] = src[f];
      this.rates[f] += ((delta / dt) - this.rates[f]) * alpha;
    }
    for (let k = 0; k < rules.length; k++) {
      const delta = rules[k] - this.lastRules[k];
      this.lastRules[k] = rules[k];
      this.ruleRates[k] += ((delta / dt) - this.ruleRates[k]) * alpha;
    }
    if (simRunning) {
      const cap = focus ? 16 : 26;
      const gain = focus ? 5 : 3.2;
      for (const e of this.edges) {
        const r = this.rates[e.flow];
        if (r <= 0.01) continue;
        e.acc += Math.min(cap, gain * Math.log2(1 + r)) * dt;
        while (e.acc >= 1 && this.particles.length < 700) {
          e.acc -= 1;
          this.particles.push({ e, t: 0, dur: Math.max(0.35, e.length / 170) });
        }
        if (e.acc > 1) e.acc = 1;
      }
    }
    for (const p of this.particles) p.t += dt / p.dur;
    this.particles = this.particles.filter((p) => p.t < 1);
    this.textClock -= dt;
    if (this.textClock <= 0) {
      this.textClock = 0.25;
      this.updateText(world);
    }
  }

  updateText(world) {
    const fmt = (x) => (x >= 9950 ? `${Math.round(x / 1000)}k` : x >= 1000 ? `${(x / 1000).toFixed(1)}k` : x >= 10 ? Math.round(x).toString() : x.toFixed(1));
    for (const [, n] of this.nodeEls) {
      const total = n.def.flows.reduce((a, f) => a + this.rates[f], 0);
      if (n.rate) n.rate.textContent = n.def.flows.length ? `${fmt(total)}/s` : '';
      const intensity = Math.min(1, Math.log2(1 + total) / 7);
      n.box.style.stroke = intensity > 0.05 ? `rgba(79,163,240,${0.25 + 0.6 * intensity})` : '';
    }
    const latest = world.latest;
    const types = latest ? latest.types : { reactive: 0, cognitive: 0, imitative: 0 };
    const sel = world.robots[world.trace.focusId];
    const focus = this.mode === 'focus' && sel;
    const set = (id, text) => {
      const el = this.nodeEls.get(id).sub;
      if (el) el.textContent = text;
    };
    if (focus) {
      set('reactive', sel.behaviorType === 'reactive' ? 'activa: lidera la decisión' : 'en espera (prioridad ante choque)');
      set('cognitive', sel.behaviorType === 'cognitive' ? 'activa' : '—');
      set('social', sel.behaviorType === 'imitative' ? 'activa' : '—');
    } else {
      set('reactive', `${types.reactive} robots · prioridad ante choque`);
      set('cognitive', `${types.cognitive} robots`);
      set('social', `${types.imitative} robots`);
    }
    set('ch', CHANNELS[world.opts.channel].label);
    set('rules', 'reglas estímulo → acción (R1–R9) y de tarea (T)');
    set('ar2p', world.opts.ar2p ? `aciertos ${latest && latest.ar2p !== null ? Math.round(latest.ar2p * 100) + ' %' : '—'}` : 'desactivado: difusión global');
    const counts = [0, 0, 0, 0, 0];
    for (const v of world.memory.recognized) if (v >= 0) counts[v] += 1;
    const max = Math.max(1, ...counts);
    this.ar2pBars.forEach((bar, i) => {
      const h = (counts[i] / max) * 30;
      bar.setAttribute('y', String(176 - h + 6));
      bar.setAttribute('height', String(h));
    });
    const mem = world.memory;
    const confirmed = mem.entries.filter((e) => e.confidence >= 0.75).length;
    this.memLines[0].textContent = `file_robot  ${world.robots.length}`;
    this.memLines[1].textContent = `recursos  ${mem.entries.length}`;
    this.memLines[2].textContent = `confirmados  ${confirmed}`;
    let bc = 0;
    let bi = 0;
    let br = 0;
    if (focus) {
      bc = sel.bc.size;
      bi = sel.bi.length;
      br = sel.br.length;
    } else {
      for (const r of world.robots) {
        bc += r.bc.size;
        bi += r.bi.length;
        br += r.br.length;
      }
    }
    this.kbLine.textContent = `BR ${br} · BC ${bc} · BI ${bi}${focus ? '' : ' (todos)'}`;
    const maxRule = Math.max(0.5, ...this.ruleRates);
    this.chips.forEach((c, i) => {
      const k = Math.min(1, this.ruleRates[i] / maxRule);
      c.rect.style.fill = k > 0.02 ? `rgba(210,142,5,${0.15 + 0.6 * k})` : '';
      c.rect.style.stroke = k > 0.02 ? '#d28e05' : '';
      c.text.style.fill = k > 0.4 ? '#0b1120' : '';
    });
    for (const e of this.edges) {
      const r = this.rates[e.flow];
      const k = Math.min(1, Math.log2(1 + r) / 6);
      e.path.style.stroke = k > 0.03 ? FLOW_TYPES[e.type].color : '';
      e.path.style.strokeOpacity = k > 0.03 ? String(0.2 + 0.45 * k) : '';
    }
  }

  render() {
    this.resize();
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const s = this.scale;
    const r = Math.max(1.6, 2.4 * s);
    ctx.save();
    ctx.translate(this.ox, this.oy);
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const e = p.e;
      const pos = p.t * e.n;
      const k = Math.min(e.n - 1, Math.floor(pos));
      const f = pos - k;
      const x = e.samples[2 * k] + (e.samples[2 * k + 2] - e.samples[2 * k]) * f;
      const y = e.samples[2 * k + 1] + (e.samples[2 * k + 3] - e.samples[2 * k + 1]) * f;
      const fade = p.t < 0.1 ? p.t / 0.1 : p.t > 0.85 ? (1 - p.t) / 0.15 : 1;
      ctx.globalAlpha = 0.9 * fade;
      ctx.fillStyle = FLOW_TYPES[e.type].color;
      ctx.beginPath();
      ctx.arc(x * s, y * s, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.25 * fade;
      ctx.beginPath();
      ctx.arc(x * s, y * s, r * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

