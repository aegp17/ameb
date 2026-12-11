import { EMOTIONS, EMOTION_COLOR, EMOTION_LABEL } from '../ameb/emotion.js';

const AXIS = '#2a3a5c';
const GRID = '#18233d';
const TEXT = '#7f8da8';

function setupCanvas(container) {
  const canvas = document.createElement('canvas');
  container.appendChild(canvas);
  return canvas;
}

function fit(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w, h, dpr };
}

export class EmotionChart {
  constructor(container, tooltip) {
    this.container = container;
    this.canvas = setupCanvas(container);
    this.ctx = this.canvas.getContext('2d');
    this.tooltip = tooltip;
    this.hover = null;
    this.history = [];
    this.canvas.addEventListener('pointermove', (ev) => this.onMove(ev));
    this.canvas.addEventListener('pointerleave', () => {
      this.hover = null;
      this.tooltip.hidden = true;
    });
  }

  onMove(ev) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / rect.width;
    if (!this.history.length) return;
    const i = Math.max(0, Math.min(this.history.length - 1, Math.round(x * (this.history.length - 1))));
    this.hover = i;
    const s = this.history[i];
    const total = s.emotions.reduce((a, b) => a + b, 0) || 1;
    const rows = EMOTIONS.slice().reverse().map((e) => {
      const v = s.emotions[EMOTIONS.indexOf(e)];
      return `<div class="t-row"><span class="swatch" style="width:9px;height:9px;border-radius:50%;background:${EMOTION_COLOR[e]}"></span>${EMOTION_LABEL[e]}<span class="t-val">${v} · ${Math.round((v / total) * 100)} %</span></div>`;
    }).join('');
    this.tooltip.innerHTML = `<div style="color:#9aa8c2;margin-bottom:4px">t = ${s.t.toFixed(0)} s</div>${rows}`;
    this.tooltip.hidden = false;
    this.tooltip.style.left = `${Math.min(window.innerWidth - 270, ev.clientX + 14)}px`;
    this.tooltip.style.top = `${ev.clientY + 14}px`;
  }

  render(history) {
    this.history = history;
    const { w, h, dpr } = fit(this.canvas);
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    const pad = { l: 26 * dpr, r: 6 * dpr, t: 6 * dpr, b: 18 * dpr };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    ctx.strokeStyle = GRID;
    ctx.lineWidth = 1;
    ctx.fillStyle = TEXT;
    ctx.font = `${10 * dpr}px Inter, sans-serif`;
    ctx.textAlign = 'right';
    for (const f of [0, 0.5, 1]) {
      const y = pad.t + ph * (1 - f);
      ctx.beginPath();
      ctx.moveTo(pad.l, Math.round(y) + 0.5);
      ctx.lineTo(w - pad.r, Math.round(y) + 0.5);
      ctx.stroke();
      ctx.fillText(`${Math.round(f * 100)}%`, pad.l - 4 * dpr, y + 3 * dpr);
    }
    const n = history.length;
    if (n < 2) return;
    const xs = (i) => pad.l + (pw * i) / (n - 1);
    const totals = history.map((s) => s.emotions.reduce((a, b) => a + b, 0) || 1);
    let lower = new Array(n).fill(0);
    for (let e = 0; e < EMOTIONS.length; e++) {
      const upper = lower.map((v, i) => v + history[i].emotions[e] / totals[i]);
      ctx.beginPath();
      for (let i = 0; i < n; i++) ctx.lineTo(xs(i), pad.t + ph * (1 - upper[i]));
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(xs(i), pad.t + ph * (1 - lower[i]));
      ctx.closePath();
      ctx.fillStyle = EMOTION_COLOR[EMOTIONS[e]];
      ctx.fill();
      ctx.strokeStyle = '#111a2e';
      ctx.lineWidth = 1.5 * dpr;
      ctx.beginPath();
      for (let i = 0; i < n; i++) ctx.lineTo(xs(i), pad.t + ph * (1 - upper[i]));
      ctx.stroke();
      lower = upper;
    }
    ctx.fillStyle = TEXT;
    ctx.textAlign = 'left';
    ctx.fillText(`${history[0].t.toFixed(0)} s`, pad.l, h - 4 * dpr);
    ctx.textAlign = 'right';
    ctx.fillText(`${history[n - 1].t.toFixed(0)} s`, w - pad.r, h - 4 * dpr);
    if (this.hover !== null && this.hover < n) {
      const x = xs(this.hover);
      ctx.strokeStyle = '#e7edf7';
      ctx.lineWidth = 1 * dpr;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph);
      ctx.stroke();
    }
  }
}

export class LineChart {
  constructor(container, series, tooltip, unit) {
    this.canvas = setupCanvas(container);
    this.ctx = this.canvas.getContext('2d');
    this.series = series;
    this.tooltip = tooltip;
    this.unit = unit;
    this.hover = null;
    this.history = [];
    this.canvas.addEventListener('pointermove', (ev) => this.onMove(ev));
    this.canvas.addEventListener('pointerleave', () => {
      this.hover = null;
      this.tooltip.hidden = true;
    });
  }

  onMove(ev) {
    const rect = this.canvas.getBoundingClientRect();
    if (!this.history.length) return;
    const i = Math.max(0, Math.min(this.history.length - 1, Math.round(((ev.clientX - rect.left) / rect.width) * (this.history.length - 1))));
    this.hover = i;
    const s = this.history[i];
    const rows = this.series.map((se) => `<div class="t-row"><span style="width:14px;height:3px;border-radius:2px;background:${se.color}"></span>${se.label}<span class="t-val">${se.get(s).toFixed(1)} ${this.unit}</span></div>`).join('');
    this.tooltip.innerHTML = `<div style="color:#9aa8c2;margin-bottom:4px">t = ${s.t.toFixed(0)} s</div>${rows}`;
    this.tooltip.hidden = false;
    this.tooltip.style.left = `${Math.min(window.innerWidth - 270, ev.clientX + 14)}px`;
    this.tooltip.style.top = `${ev.clientY + 14}px`;
  }

  render(history) {
    this.history = history;
    const { w, h, dpr } = fit(this.canvas);
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    const pad = { l: 30 * dpr, r: 6 * dpr, t: 6 * dpr, b: 6 * dpr };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const n = history.length;
    let max = 1;
    for (const s of history) for (const se of this.series) max = Math.max(max, se.get(s));
    max = max <= 2 ? 2 : max <= 10 ? Math.ceil(max) : Math.ceil(max / 5) * 5;
    ctx.strokeStyle = GRID;
    ctx.fillStyle = TEXT;
    ctx.font = `${10 * dpr}px Inter, sans-serif`;
    ctx.textAlign = 'right';
    for (const f of [0, 0.5, 1]) {
      const y = pad.t + ph * (1 - f);
      ctx.beginPath();
      ctx.moveTo(pad.l, Math.round(y) + 0.5);
      ctx.lineTo(w - pad.r, Math.round(y) + 0.5);
      ctx.stroke();
      const v = max * f;
      ctx.fillText(Number.isInteger(v) ? String(v) : v.toFixed(1), pad.l - 4 * dpr, y + 3 * dpr);
    }
    if (n < 2) return;
    const xs = (i) => pad.l + (pw * i) / (n - 1);
    for (const se of this.series) {
      ctx.strokeStyle = se.color;
      ctx.lineWidth = 2 * dpr;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < n; i++) ctx.lineTo(xs(i), pad.t + ph * (1 - se.get(history[i]) / max));
      ctx.stroke();
    }
    if (this.hover !== null && this.hover < n) {
      const x = xs(this.hover);
      ctx.strokeStyle = AXIS;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ph);
      ctx.stroke();
      for (const se of this.series) {
        ctx.fillStyle = se.color;
        ctx.beginPath();
        ctx.arc(x, pad.t + ph * (1 - se.get(history[this.hover]) / max), 4 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
