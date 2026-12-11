export function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TWO_PI = Math.PI * 2;

export function wrapAngle(a) {
  while (a > Math.PI) a -= TWO_PI;
  while (a < -Math.PI) a += TWO_PI;
  return a;
}

export class Grid {
  constructor(width, height, cell) {
    this.cell = cell;
    this.cols = Math.ceil(width / cell);
    this.rows = Math.ceil(height / cell);
    this.data = new Float32Array(this.cols * this.rows);
    this.max = 12;
  }

  index(x, y) {
    const c = Math.floor(x / this.cell);
    const r = Math.floor(y / this.cell);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  sample(x, y) {
    const i = this.index(x, y);
    return i < 0 ? 0 : this.data[i];
  }

  deposit(x, y, amount) {
    const i = this.index(x, y);
    if (i < 0) return;
    const v = this.data[i] + amount;
    this.data[i] = v > this.max ? this.max : v;
  }

  evaporate(factor) {
    const d = this.data;
    for (let i = 0; i < d.length; i++) d[i] *= factor;
  }

  clear() {
    this.data.fill(0);
  }
}

export class SpatialHash {
  constructor(width, height, cell, capacity) {
    this.cell = cell;
    this.cols = Math.ceil(width / cell);
    this.rows = Math.ceil(height / cell);
    this.heads = new Int32Array(this.cols * this.rows);
    this.next = new Int32Array(capacity);
  }

  rebuild(robots) {
    this.heads.fill(-1);
    for (let i = 0; i < robots.length; i++) {
      const r = robots[i];
      let c = Math.floor(r.x / this.cell);
      let w = Math.floor(r.y / this.cell);
      if (c < 0) c = 0;
      if (w < 0) w = 0;
      if (c >= this.cols) c = this.cols - 1;
      if (w >= this.rows) w = this.rows - 1;
      const k = w * this.cols + c;
      this.next[i] = this.heads[k];
      this.heads[k] = i;
    }
  }

  query(x, y, radius, visit) {
    const c0 = Math.max(0, Math.floor((x - radius) / this.cell));
    const c1 = Math.min(this.cols - 1, Math.floor((x + radius) / this.cell));
    const r0 = Math.max(0, Math.floor((y - radius) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.floor((y + radius) / this.cell));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        let i = this.heads[r * this.cols + c];
        while (i !== -1) {
          visit(i);
          i = this.next[i];
        }
      }
    }
  }
}

export function pointInRect(x, y, o, margin) {
  return x > o.x - margin && x < o.x + o.w + margin && y > o.y - margin && y < o.y + o.h + margin;
}

export function closestOnRect(x, y, o) {
  const cx = x < o.x ? o.x : x > o.x + o.w ? o.x + o.w : x;
  const cy = y < o.y ? o.y : y > o.y + o.h ? o.y + o.h : y;
  return [cx, cy];
}
