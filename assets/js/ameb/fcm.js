export const CONCEPTS = [
  { id: 'NR', name: 'Número de robots', kind: 'arch' },
  { id: 'TC', name: 'Tipo de comportamiento', kind: 'arch' },
  { id: 'ID', name: 'Interacción directa', kind: 'arch' },
  { id: 'II', name: 'Interacción indirecta', kind: 'arch' },
  { id: 'MA', name: 'Mecanismo de agregación', kind: 'arch' },
  { id: 'CR', name: 'Componente reactivo', kind: 'arch' },
  { id: 'CC', name: 'Componente cognitivo', kind: 'arch' },
  { id: 'CE', name: 'Componente emocional', kind: 'arch' },
  { id: 'CS', name: 'Componente social', kind: 'arch' },
  { id: 'TE', name: 'Tipo de emoción', kind: 'arch' },
  { id: 'D', name: 'Densidad', kind: 'emergent' },
  { id: 'DI', name: 'Diversidad', kind: 'emergent' },
  { id: 'S', name: 'Síntesis', kind: 'emergent' },
  { id: 'IN', name: 'Independencia', kind: 'emergent' },
  { id: 'E', name: 'Emotividad', kind: 'emergent' },
  { id: 'AO', name: 'Auto-organización', kind: 'emergent' },
  { id: 'EM', name: 'Emergencia', kind: 'emergent' }
];

const INDEX = Object.fromEntries(CONCEPTS.map((c, i) => [c.id, i]));

const RELATIONS = {
  TE: ['CE', 'TC', 'E'],
  CS: ['AO', 'EM'],
  MA: ['D', 'S', 'IN', 'AO', 'EM'],
  CR: ['ID', 'II', 'EM', 'AO'],
  CC: ['AO'],
  CE: ['ID', 'II', 'E'],
  NR: ['MA', 'TC', 'ID', 'II', 'D', 'DI', 'AO', 'EM'],
  TC: ['CS', 'CR', 'CC', 'CE', 'DI', 'E', 'EM'],
  ID: ['CS', 'MA', 'TC', 'D', 'DI', 'IN', 'AO'],
  II: ['CS', 'MA', 'CR', 'TC', 'D', 'DI', 'S', 'IN', 'EM'],
  D: ['EM'],
  DI: ['AO', 'EM'],
  S: ['AO', 'EM'],
  IN: ['AO', 'EM']
};

export const DEFAULT_WEIGHT = 0.5;

export const EDGES = Object.entries(RELATIONS).flatMap(([from, tos]) =>
  tos.map((to) => ({ from: INDEX[from], to: INDEX[to], w: DEFAULT_WEIGHT }))
);

const ARCH_ORDER = ['TE', 'CS', 'MA', 'CR', 'CC', 'CE', 'NR', 'TC', 'ID', 'II'];

function presetFrom(values) {
  const v = new Array(CONCEPTS.length).fill(0);
  ARCH_ORDER.forEach((id, k) => {
    v[INDEX[id]] = values[k];
  });
  return v;
}

export const PRESETS = {
  cooperation: {
    label: 'escenario de cooperación (tabla 4.8 de la tesis)',
    caption: 'Escenario de cooperación de la tesis (tabla 4.8): robots que transportan juntos un objeto, como las hormigas.',
    initial: presetFrom([0.25, 0.95, 0.5, 0.95, 0.5, 0.25, 0.95, 0.25, 0.1, 0.95]),
    thesis: { TE: 0.5, CS: 0.88, MA: 0.9, CR: 0.85, CC: 0.72, CE: 0.81, NR: 0.6, TC: 0.97, ID: 0.76, II: 0.86, D: 0.82, DI: 0.84, S: 0.76, IN: 0.82, E: 0.83, AO: 0.97, EM: 0.98 }
  },
  consensus: {
    label: 'escenario de consenso social (tabla 4.9 de la tesis)',
    caption: 'Escenario de consenso social de la tesis (tabla 4.9): robots que recolectan néctar para recargarse, como las abejas.',
    initial: presetFrom([0.95, 0.95, 0.1, 0.95, 0.1, 0.95, 0.5, 0.95, 0.95, 0.1]),
    thesis: { TE: 0.8, CS: 0.81, MA: 0.9, CR: 0.85, CC: 0.73, CE: 0.81, NR: 0.61, TC: 0.98, ID: 0.87, II: 0.76, D: 0.87, DI: 0.88, S: 0.8, IN: 0.86, E: 0.86, AO: 0.99, EM: 1 }
  }
};

export function sigmoid(x, lambda = 1) {
  return 1 / (1 + Math.exp(-lambda * x));
}

export function runFcm(initial, { lambda = 1, maxIterations = 80, epsilon = 1e-4 } = {}) {
  let current = initial.slice();
  const history = [current.slice()];
  let iterations = 0;
  let converged = false;
  while (iterations < maxIterations) {
    const input = current.slice();
    for (const e of EDGES) input[e.to] += current[e.from] * e.w;
    const next = input.map((x) => sigmoid(x, lambda));
    iterations++;
    let delta = 0;
    for (let i = 0; i < next.length; i++) delta = Math.max(delta, Math.abs(next[i] - current[i]));
    current = next;
    history.push(current.slice());
    if (delta < epsilon) {
      converged = true;
      break;
    }
  }
  return { values: current, history, iterations, converged };
}

export function zoneOf(v) {
  if (v >= 2 / 3) return 'alto';
  if (v >= 1 / 3) return 'medio';
  return 'bajo';
}

export function conceptIndex(id) {
  return INDEX[id];
}
