import { EMOTIONS, RULES, UTILITY, SCORE_LIMITS, levelOf } from './emotion.js';

export const DESCRIPTORS = ['BS', 'OS', 'SS', 'IS'];
export const ATOMIC_PATTERNS = [
  ['LBP', 'NBP', 'HBP'],
  ['LOP', 'NOP', 'HOP'],
  ['LSP', 'NSP', 'HSP'],
  ['LIP', 'NIP', 'HIP']
];

export function createModule(name, weights, u1, u2) {
  return { name, weights, u1, u2 };
}

export function recognize(module, pattern, present = [true, true, true, true]) {
  const w = pattern.map((level, d) => module.weights[d][level]);
  const n = w.length;
  const average = w.reduce((a, b) => a + b, 0) / n;
  const keys = [];
  for (let d = 0; d < n; d++) if (w[d] >= average - 1e-9) keys.push(d);
  const keyHits = keys.filter((d) => present[d]);
  const keyScore = keyHits.reduce((a, d) => a + w[d], 0) / keys.length;
  const partialScore = w.reduce((a, x, d) => a + (present[d] ? x : 0), 0) / n;
  const byKey = keyScore >= module.u1 - 1e-9;
  const byPartial = partialScore >= module.u2 - 1e-9;
  return {
    name: module.name,
    weights: w,
    average,
    keys,
    keyScore,
    partialScore,
    byKey,
    byPartial,
    recognized: byKey || byPartial
  };
}

export function atomicPattern(values) {
  return [levelOf(values.battery), levelOf(values.operation), levelOf(values.risk), levelOf(values.interaction)];
}

export function prototypeScores() {
  const limits = SCORE_LIMITS.map((x) => x - 1e-3);
  const mu = new Array(5);
  mu[2] = (limits[1] + limits[2]) / 2;
  for (let k = 3; k < 5; k++) mu[k] = 2 * limits[k - 1] - mu[k - 1];
  for (let k = 1; k >= 0; k--) mu[k] = 2 * limits[k] - mu[k + 1];
  return mu;
}

function levelsOfRule(index) {
  return [Math.floor(index / 27), Math.floor(index / 9) % 3, Math.floor(index / 3) % 3, index % 3];
}

export function learnModules() {
  const mu = prototypeScores();
  const keys = ['battery', 'operation', 'risk', 'interaction'];
  const raw = mu.map((m) => keys.map((k) => UTILITY[k].map((u) => 2 * m * u - (m * m) / 4)));
  const flat = raw.flat(2);
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  const scale = (v) => 0.05 + (0.9 * (v - lo)) / (hi - lo);
  const modules = EMOTIONS.map((name, e) => createModule(name, raw[e].map((row) => row.map(scale)), 0, 0));
  const u1 = modules.map(() => Infinity);
  const u2 = modules.map(() => Infinity);
  for (let index = 0; index < 81; index++) {
    const e = RULES[index];
    const r = recognize(modules[e], levelsOfRule(index));
    u1[e] = Math.min(u1[e], r.keyScore);
    u2[e] = Math.min(u2[e], r.partialScore);
  }
  modules.forEach((m, e) => {
    m.u1 = Math.floor(u1[e] * 1000) / 1000;
    m.u2 = Math.floor(u2[e] * 1000) / 1000;
  });
  return modules;
}

export function recognizeEmotion(modules, pattern) {
  let best = null;
  for (const m of modules) {
    const r = recognize(m, pattern);
    if (!r.recognized) continue;
    if (!best || r.partialScore > best.partialScore + 1e-9 || (Math.abs(r.partialScore - best.partialScore) < 1e-9 && r.keyScore > best.keyScore)) best = r;
  }
  return best;
}

export const THESIS_SADNESS = createModule(
  'sadness',
  [
    [0.8, 0.5, 0.1],
    [0.7, 0.5, 0.1],
    [0.1, 0.7, 0.8],
    [0.9, 0.5, 0.1]
  ],
  0.85,
  0.75
);
