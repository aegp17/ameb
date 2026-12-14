import { EMOTIONS, EMOTION_COLOR } from '../ameb/emotion.js';

const ZONE_STYLE = {
  nest: { stroke: '#338ced', fill: 'rgba(51,140,237,0.08)' },
  charger: { stroke: '#0aac23', fill: 'rgba(10,172,35,0.12)' },
  refuge: { stroke: '#9887ef', fill: 'rgba(152,135,239,0.12)' },
  target: { stroke: '#d28e05', fill: 'rgba(210,142,5,0.14)' },
  hive: { stroke: '#d28e05', fill: 'rgba(210,142,5,0.08)' },
  flower: { stroke: '#e24d8b', fill: 'rgba(226,77,139,0.18)' }
};

export class ArenaView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = 1;
    this.dpr = 1;
    this.pher = document.createElement('canvas');
    this.pherCtx = this.pher.getContext('2d');
    this.pherImage = null;
    this.grid = document.createElement('canvas');
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (w === this.canvas.width && h === this.canvas.height) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.dpr = dpr;
    this.scale = w / 1200;
    this.grid.width = w;
    this.grid.height = h;
    const g = this.grid.getContext('2d');
    g.fillStyle = '#0a1222';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#131d35';
    g.lineWidth = 1;
    const step = 40 * this.scale;
    g.beginPath();
    for (let x = 0; x <= w; x += step) {
      g.moveTo(Math.round(x) + 0.5, 0);
      g.lineTo(Math.round(x) + 0.5, h);
    }
    for (let y = 0; y <= h; y += step) {
      g.moveTo(0, Math.round(y) + 0.5);
      g.lineTo(w, Math.round(y) + 0.5);
    }
    g.stroke();
  }

  pick(world, clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * world.width;
    const y = ((clientY - rect.top) / rect.height) * world.height;
    let best = -1;
    let bestD = Math.max(14, world.robotRadius * 2.5);
    for (const r of world.robots) {
      const d = Math.hypot(r.x - x, r.y - y);
      if (d < bestD) {
        bestD = d;
        best = r.id;
      }
    }
    return best;
  }

  drawPheromones(world) {
    const food = world.food;
    if (!food || !world.opts.pheromones) return;
    const home = world.home;
    if (this.pher.width !== food.cols || this.pher.height !== food.rows) {
      this.pher.width = food.cols;
      this.pher.height = food.rows;
      this.pherImage = this.pherCtx.createImageData(food.cols, food.rows);
    }
    const px = this.pherImage.data;
    const fd = food.data;
    const hd = home ? home.data : null;
    for (let i = 0; i < fd.length; i++) {
      const f = fd[i] < 0.25 ? 0 : Math.min(1, (fd[i] - 0.25) / 3.5);
      const h = hd && hd[i] > 0.1 ? Math.min(1, hd[i] / 2) * 0.35 : 0;
      const a = Math.max(f, h);
      const o = i * 4;
      if (a < 0.01) {
        px[o + 3] = 0;
        continue;
      }
      const wf = f / (f + h + 1e-6);
      px[o] = 210 * wf + 51 * (1 - wf);
      px[o + 1] = 142 * wf + 140 * (1 - wf);
      px[o + 2] = 5 * wf + 237 * (1 - wf);
      px[o + 3] = Math.round(a * 200);
    }
    this.pherCtx.putImageData(this.pherImage, 0, 0);
    const ctx = this.ctx;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.pher, 0, 0, food.cols * food.cell * this.scale, food.rows * food.cell * this.scale);
    ctx.restore();
  }

  drawZone(z) {
    const ctx = this.ctx;
    const s = this.scale;
    const st = ZONE_STYLE[z.type];
    if (!z.active) return;
    const x = z.x * s;
    const y = z.y * s;
    const r = z.r * s;
    ctx.save();
    ctx.lineWidth = 1.5 * this.dpr;
    ctx.strokeStyle = st.stroke;
    ctx.fillStyle = st.fill;
    if (z.type === 'refuge') {
      ctx.beginPath();
      ctx.roundRect(x - r, y - r, 2 * r, 2 * r, 10 * s);
      ctx.fill();
      ctx.stroke();
    } else if (z.type === 'hive') {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + (k * Math.PI) / 3;
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (z.type === 'flower') {
      ctx.fillStyle = st.fill;
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (z.nectar / z.maxNectar));
      ctx.stroke();
      ctx.fillStyle = '#d28e05';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      if (z.type === 'nest') ctx.setLineDash([5 * this.dpr, 4 * this.dpr]);
      ctx.stroke();
      ctx.setLineDash([]);
      if (z.type === 'charger' || (z.type === 'nest' && z.charger)) {
        ctx.beginPath();
        const b = r * 0.32;
        ctx.moveTo(x + b * 0.2, y - b);
        ctx.lineTo(x - b * 0.5, y + b * 0.1);
        ctx.lineTo(x + b * 0.1, y + b * 0.1);
        ctx.lineTo(x - b * 0.2, y + b);
        ctx.lineTo(x + b * 0.5, y - b * 0.1);
        ctx.lineTo(x - b * 0.1, y - b * 0.1);
        ctx.closePath();
        ctx.fillStyle = z.type === 'charger' ? '#0aac23' : '#338ced';
        ctx.globalAlpha = 0.7;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    ctx.font = `500 ${Math.round(11 * this.dpr)}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = '#c9d3e6';
    ctx.textAlign = 'center';
    let label = z.label;
    if (z.type === 'charger' && Number.isFinite(z.capacity)) label = `${z.label} ${z.occupants.size}/${z.capacity}`;
    ctx.fillText(label, x, y - r - 6 * this.dpr);
    ctx.restore();
  }

  render(world, selectedId, showMessages = true) {
    this.resize();
    const ctx = this.ctx;
    const s = this.scale;
    ctx.drawImage(this.grid, 0, 0);
    this.drawPheromones(world);
    for (const z of world.zones) this.drawZone(z);
    ctx.fillStyle = '#26344f';
    ctx.strokeStyle = '#3a4a6c';
    ctx.lineWidth = 1 * this.dpr;
    for (const o of world.obstacles) {
      ctx.beginPath();
      ctx.roundRect(o.x * s, o.y * s, o.w * s, o.h * s, 3 * s);
      ctx.fill();
      ctx.stroke();
    }
    for (const ob of world.objects) {
      const x = ob.x * s;
      const y = ob.y * s;
      const r = ob.r * s;
      ctx.fillStyle = ob.moving ? 'rgba(210,142,5,0.45)' : 'rgba(210,142,5,0.25)';
      ctx.strokeStyle = '#d28e05';
      ctx.lineWidth = 2 * this.dpr;
      ctx.beginPath();
      ctx.roundRect(x - r, y - r, 2 * r, 2 * r, 6 * s);
      ctx.fill();
      ctx.stroke();
      ctx.font = `600 ${Math.round(11 * this.dpr)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#f5d48e';
      ctx.textAlign = 'center';
      ctx.fillText(`${ob.pushers.length}/${ob.need}`, x, y + 4 * this.dpr);
    }
    for (const p of world.preys) this.drawPrey(p);
    if (showMessages) this.drawEffects(world);
    this.drawRobots(world, selectedId);
  }

  drawPrey(p) {
    const ctx = this.ctx;
    const s = this.scale;
    const x = p.x * s;
    const y = p.y * s;
    const r = p.r * s;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.heading);
    ctx.beginPath();
    ctx.moveTo(r * 1.3, 0);
    ctx.lineTo(-r * 0.9, r * 0.9);
    ctx.lineTo(-r * 0.45, 0);
    ctx.lineTo(-r * 0.9, -r * 0.9);
    ctx.closePath();
    ctx.fillStyle = '#f5d48e';
    ctx.strokeStyle = '#d28e05';
    ctx.lineWidth = 2 * this.dpr;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.font = `600 ${Math.round(11 * this.dpr)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#f5d48e';
    ctx.textAlign = 'center';
    const above = y - r - 8 * this.dpr;
    ctx.fillText(`${p.contacts}/${p.need}`, x, above > 14 * this.dpr ? above : y + r + 16 * this.dpr);
  }

  drawEffects(world) {
    const ctx = this.ctx;
    const s = this.scale;
    for (const e of world.effects) {
      const age = world.time - e.t0;
      const k = age / 1;
      const alpha = Math.max(0, 1 - k);
      const color = e.kind === 'specific' ? '152,135,239' : e.kind === 'capture' ? '245,212,142' : '201,211,230';
      ctx.strokeStyle = `rgba(${color},${0.55 * alpha})`;
      ctx.lineWidth = 1.5 * this.dpr;
      ctx.beginPath();
      ctx.arc(e.x * s, e.y * s, Math.max(1, e.range * Math.min(1, k * 1.4) * s), 0, Math.PI * 2);
      ctx.stroke();
      if (e.kind === 'specific' && e.targets.length) {
        ctx.strokeStyle = `rgba(${color},${0.5 * alpha})`;
        ctx.beginPath();
        for (const j of e.targets) {
          const r = world.robots[j];
          ctx.moveTo(e.x * s, e.y * s);
          ctx.lineTo(r.x * s, r.y * s);
        }
        ctx.stroke();
      }
    }
  }

  drawRobots(world, selectedId) {
    const ctx = this.ctx;
    const s = this.scale;
    const rr = Math.max(2.2 * this.dpr, world.robotRadius * s);
    const groups = new Map(EMOTIONS.map((e) => [e, []]));
    for (const r of world.robots) groups.get(r.emotion).push(r);
    for (const [emotion, list] of groups) {
      if (!list.length) continue;
      ctx.fillStyle = EMOTION_COLOR[emotion];
      ctx.beginPath();
      for (const r of list) {
        ctx.moveTo(r.x * s + rr, r.y * s);
        ctx.arc(r.x * s, r.y * s, rr, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(10,18,34,0.9)';
    ctx.lineWidth = Math.max(1, rr * 0.28);
    ctx.beginPath();
    for (const r of world.robots) {
      const x = r.x * s;
      const y = r.y * s;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(r.heading) * rr, y + Math.sin(r.heading) * rr);
    }
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1 * this.dpr;
    ctx.beginPath();
    for (const r of world.robots) {
      if (r.failureTimer > 0) {
        const x = r.x * s;
        const y = r.y * s;
        const k = rr * 0.9;
        ctx.moveTo(x - k, y - k);
        ctx.lineTo(x + k, y + k);
        ctx.moveTo(x + k, y - k);
        ctx.lineTo(x - k, y + k);
      }
    }
    ctx.stroke();
    if (selectedId >= 0 && world.robots[selectedId]) {
      const r = world.robots[selectedId];
      const x = r.x * s;
      const y = r.y * s;
      ctx.strokeStyle = 'rgba(231,237,247,0.9)';
      ctx.lineWidth = 2 * this.dpr;
      ctx.beginPath();
      ctx.arc(x, y, rr + 5 * this.dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(231,237,247,0.22)';
      ctx.setLineDash([4 * this.dpr, 4 * this.dpr]);
      ctx.beginPath();
      ctx.arc(x, y, world.proxRange * r.factor(world) * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (r.target) {
        ctx.strokeStyle = 'rgba(152,135,239,0.6)';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(r.target.x * s, r.target.y * s);
        ctx.stroke();
      }
    }
  }
}
