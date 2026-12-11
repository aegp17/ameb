import { World } from './world.js';

const SIZES = [100, 200, 400, 800, 1200, 1600, 2000, 2500, 3000];

export const HARD_MAX = 3000;
export const BUDGET_MS = 11;

function timeSteps(world, steps) {
  const t0 = performance.now();
  for (let i = 0; i < steps; i++) world.step(1 / 30);
  return (performance.now() - t0) / steps;
}

function timeRender(view, world, frames) {
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) view.render(world, -1, true);
  return (performance.now() - t0) / frames;
}

export async function measureCapacity(view, scenario = 'transport') {
  const points = [];
  for (const n of SIZES) {
    const world = new World({ scenario, count: n, seed: 3 });
    timeSteps(world, 90);
    const step = timeSteps(world, 30);
    const render = view ? timeRender(view, world, 4) : 0;
    const cost = step + render;
    points.push({ n, step, render, cost });
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (cost > BUDGET_MS) break;
  }
  let max = 10;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.cost <= BUDGET_MS) {
      max = p.n;
      continue;
    }
    const prev = points[i - 1] || { n: 10, cost: 0 };
    const k = (BUDGET_MS - prev.cost) / Math.max(1e-6, p.cost - prev.cost);
    max = Math.round(prev.n + k * (p.n - prev.n));
    break;
  }
  max = Math.max(10, Math.min(HARD_MAX, Math.floor(max / 10) * 10));
  return { max, points };
}
