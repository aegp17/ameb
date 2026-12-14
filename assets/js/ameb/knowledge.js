import { EMOTIONS } from './emotion.js';
import { recognizeEmotion } from './ar2p.js';

const MERGE_RADIUS = 55;

export class SharedMemory {
  constructor(count, modules) {
    this.modules = modules;
    this.patterns = new Int8Array(count * 4);
    this.recognized = new Int8Array(count).fill(-1);
    this.truth = new Int8Array(count).fill(-1);
    this.lastRecognition = new Array(count).fill(null);
    this.reports = [];
    this.entries = [];
    this.nextId = 1;
    this.window = { recognitions: 0, correct: 0, reports: 0, merged: 0 };
  }

  publishState(robotId, pattern, emotion) {
    const base = robotId * 4;
    for (let d = 0; d < 4; d++) this.patterns[base + d] = pattern[d];
    const truth = EMOTIONS.indexOf(emotion);
    this.truth[robotId] = truth;
    const best = recognizeEmotion(this.modules, pattern);
    const index = best ? EMOTIONS.indexOf(best.name) : -1;
    this.recognized[robotId] = index;
    this.lastRecognition[robotId] = best;
    this.window.recognitions += 1;
    if (index === truth) this.window.correct += 1;
    return best;
  }

  socialize(report) {
    this.reports.push(report);
  }

  findEntry(report) {
    if (report.type === 'object' || report.type === 'prey') return this.entries.find((e) => e.type === report.type && e.ref === report.ref) || null;
    let best = null;
    let bestD = MERGE_RADIUS;
    for (const e of this.entries) {
      if (e.type !== report.type) continue;
      const d = Math.hypot(e.x - report.x, e.y - report.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  aggregate(time) {
    const processed = this.reports.length;
    for (const r of this.reports) {
      const entry = this.findEntry(r);
      if (r.negative) {
        if (entry) entry.confidence -= 0.5;
        continue;
      }
      if (!entry) {
        this.entries.push({
          id: this.nextId++,
          type: r.type,
          ref: r.ref ?? null,
          x: r.x,
          y: r.y,
          n: 1,
          reporters: new Set([r.robot]),
          confidence: 0.5,
          seen: time
        });
        continue;
      }
      if (r.type === 'object' || r.type === 'prey') {
        entry.x = r.x;
        entry.y = r.y;
      } else {
        entry.x = (entry.x * entry.n + r.x) / (entry.n + 1);
        entry.y = (entry.y * entry.n + r.y) / (entry.n + 1);
      }
      entry.n += 1;
      entry.reporters.add(r.robot);
      entry.confidence = Math.min(1, 0.25 + 0.25 * entry.reporters.size);
      entry.seen = time;
      this.window.merged += 1;
    }
    this.window.reports += processed;
    this.reports.length = 0;
    for (const e of this.entries) {
      if (time - e.seen > 40) e.confidence -= 0.02;
    }
    this.entries = this.entries.filter((e) => e.confidence > 0.05);
    return processed;
  }

  best(type, x, y, minConfidence, exclude = null) {
    let best = null;
    let bestScore = Infinity;
    for (const e of this.entries) {
      if (e.type !== type || e.confidence < minConfidence) continue;
      if (exclude && exclude(e.x, e.y)) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestScore) {
        bestScore = d;
        best = e;
      }
    }
    return best;
  }

  quality() {
    if (this.entries.length === 0) return 0;
    const confirmed = this.entries.filter((e) => e.confidence >= 0.75).length;
    return confirmed / this.entries.length;
  }

  takeWindow() {
    const w = this.window;
    this.window = { recognitions: 0, correct: 0, reports: 0, merged: 0 };
    return w;
  }
}
