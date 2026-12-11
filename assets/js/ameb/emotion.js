export const EMOTIONS = ['anger', 'rejection', 'neutral', 'sadness', 'joy'];

export const EMOTION_LABEL = {
  anger: 'ira',
  rejection: 'rechazo',
  neutral: 'neutral',
  sadness: 'tristeza',
  joy: 'alegría'
};

export const EMOTION_COLOR = {
  anger: '#F2645F',
  rejection: '#A84A2E',
  neutral: '#858C9C',
  sadness: '#3466CC',
  joy: '#4FA3F0'
};

export const EMOTION_CLASS = {
  anger: 'altamente negativa',
  rejection: 'ligeramente negativa',
  neutral: 'sin emoción',
  sadness: 'ligeramente positiva',
  joy: 'altamente positiva'
};

export const BEHAVIOR_TYPE = {
  anger: 'reactive',
  rejection: 'cognitive',
  neutral: 'neutral',
  sadness: 'cognitive',
  joy: 'imitative'
};

export const BEHAVIOR_TYPE_LABEL = {
  reactive: 'reactivo',
  cognitive: 'cognitivo',
  imitative: 'imitativo',
  neutral: 'sin preferencia'
};

export const LEVELS = ['low', 'normal', 'high'];
export const LEVEL_LABEL = { low: 'bajo', normal: 'normal', high: 'alto' };
export const SUBSTATES = ['battery', 'operation', 'risk', 'interaction'];
export const SUBSTATE_CODE = { battery: 'BS', operation: 'OS', risk: 'SS', interaction: 'IS' };

export const UTILITY = {
  battery: [-1.6, 0, 0.8],
  operation: [-0.5, 0.2, 0.5],
  risk: [0.4, -0.2, -1.2],
  interaction: [-0.3, 0.2, 0.5]
};

export const SCORE_LIMITS = [-1.6, -0.3, 0.4, 1.1];

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function inputMemberships(x) {
  const v = clamp01(x);
  const low = v <= 0.2 ? 1 : v >= 0.5 ? 0 : (0.5 - v) / 0.3;
  const normal = v <= 0.2 || v >= 0.8 ? 0 : v <= 0.5 ? (v - 0.2) / 0.3 : (0.8 - v) / 0.3;
  const high = v <= 0.5 ? 0 : v >= 0.8 ? 1 : (v - 0.5) / 0.3;
  return [low, normal, high];
}

export function levelOf(x) {
  const m = inputMemberships(x);
  let best = 0;
  for (let k = 1; k < 3; k++) if (m[k] > m[best]) best = k;
  return best;
}

function outputMembership(set, y) {
  switch (set) {
    case 0: return y <= -0.75 ? 1 : y >= -0.45 ? 0 : (-0.45 - y) / 0.3;
    case 1: return y <= -0.6 || y >= 0 ? 0 : y <= -0.3 ? (y + 0.6) / 0.3 : -y / 0.3;
    case 2: return y <= -0.15 || y >= 0.15 ? 0 : y <= 0 ? (y + 0.15) / 0.15 : (0.15 - y) / 0.15;
    case 3: return y <= 0 || y >= 0.6 ? 0 : y <= 0.3 ? y / 0.3 : (0.6 - y) / 0.3;
    default: return y <= 0.45 ? 0 : y >= 0.75 ? 1 : (y - 0.45) / 0.3;
  }
}

const SAMPLES = 81;
const SAMPLE_Y = new Float64Array(SAMPLES);
const SAMPLE_MU = Array.from({ length: 5 }, () => new Float64Array(SAMPLES));
for (let k = 0; k < SAMPLES; k++) {
  const y = -1 + (2 * k) / (SAMPLES - 1);
  SAMPLE_Y[k] = y;
  for (let s = 0; s < 5; s++) SAMPLE_MU[s][k] = outputMembership(s, y);
}

export function ruleScore(b, o, s, i) {
  return UTILITY.battery[b] + UTILITY.operation[o] + UTILITY.risk[s] + UTILITY.interaction[i];
}

export function consequentOf(score) {
  let k = 0;
  while (k < SCORE_LIMITS.length && score >= SCORE_LIMITS[k]) k++;
  return k;
}

export const RULES = (() => {
  const table = new Uint8Array(81);
  for (let b = 0; b < 3; b++)
    for (let o = 0; o < 3; o++)
      for (let s = 0; s < 3; s++)
        for (let i = 0; i < 3; i++) table[b * 27 + o * 9 + s * 3 + i] = consequentOf(ruleScore(b, o, s, i));
  return table;
})();

export function describeRule(index) {
  const b = Math.floor(index / 27);
  const o = Math.floor(index / 9) % 3;
  const s = Math.floor(index / 3) % 3;
  const i = index % 3;
  const lv = (k) => LEVEL_LABEL[LEVELS[k]];
  return `Si BS es ${lv(b)} y OS es ${lv(o)} y SS es ${lv(s)} y IS es ${lv(i)}, entonces SI es ${EMOTION_LABEL[EMOTIONS[RULES[index]]]}`;
}

export function satisfaction(state) {
  const mb = inputMemberships(state.battery);
  const mo = inputMemberships(state.operation);
  const ms = inputMemberships(state.risk);
  const mi = inputMemberships(state.interaction);
  const strength = [0, 0, 0, 0, 0];
  for (let b = 0; b < 3; b++) {
    if (mb[b] === 0) continue;
    for (let o = 0; o < 3; o++) {
      if (mo[o] === 0) continue;
      const wbo = Math.min(mb[b], mo[o]);
      for (let s = 0; s < 3; s++) {
        if (ms[s] === 0) continue;
        const wbos = Math.min(wbo, ms[s]);
        for (let i = 0; i < 3; i++) {
          if (mi[i] === 0) continue;
          const w = Math.min(wbos, mi[i]);
          const k = RULES[b * 27 + o * 9 + s * 3 + i];
          if (w > strength[k]) strength[k] = w;
        }
      }
    }
  }
  let num = 0;
  let den = 0;
  for (let k = 0; k < SAMPLES; k++) {
    let mu = 0;
    for (let s = 0; s < 5; s++) {
      if (strength[s] === 0) continue;
      const v = Math.min(strength[s], SAMPLE_MU[s][k]);
      if (v > mu) mu = v;
    }
    num += mu * SAMPLE_Y[k];
    den += mu;
  }
  return { si: den > 0 ? num / den : 0, strength };
}

export function emotionOf(si) {
  let best = 0;
  let bestMu = -1;
  for (let s = 0; s < 5; s++) {
    const mu = outputMembership(s, si);
    if (mu > bestMu) {
      bestMu = mu;
      best = s;
    }
  }
  return EMOTIONS[best];
}

export function emotionalFactor(si) {
  return 1 + 0.3 * si;
}

export function outputSetPoints(set, steps = 60) {
  const pts = [];
  for (let k = 0; k <= steps; k++) {
    const y = -1 + (2 * k) / steps;
    pts.push([y, outputMembership(set, y)]);
  }
  return pts;
}
