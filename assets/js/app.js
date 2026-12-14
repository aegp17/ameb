import { World } from './sim/world.js';
import { SCENARIOS } from './sim/scenarios.js';
import { measureCapacity } from './sim/bench.js';
import { ArenaView } from './viz/arena-view.js';
import { ArchitectureView } from './viz/architecture-view.js';
import { EmotionChart, LineChart } from './viz/charts.js';
import { FcmPanel, renderLegends, renderAxisFigure, renderKpis, renderBehaviorBars, renderInspector } from './viz/panels.js';

const STEP = 1 / 30;
const $ = (id) => document.getElementById(id);

const state = {
  scenario: 'transport',
  count: 60,
  speed: 1,
  running: true,
  selected: -1,
  flow: 'global',
  max: 400,
  opts: { emotions: true, ar2p: true, pheromones: true, channel: 'xbee' }
};

const tooltip = $('tooltip');
const arena = new ArenaView($('arena'));
const arch = new ArchitectureView($('arch-box'));
const emotionChart = new EmotionChart($('chart-emotions'), tooltip);
const interactionChart = new LineChart(
  $('chart-interactions'),
  [
    { label: 'mensajes enviados', color: '#9887ef', get: (s) => s.rates.messages },
    { label: 'dirigidos con AR2P', color: '#e24d8b', get: (s) => s.rates.targeted }
  ],
  tooltip,
  '/s'
);
const fcm = new FcmPanel($('fcm'), $('fcm-note'), $('fcm-caption'));

let world = null;
let acc = 0;
let last = performance.now();
let panelClock = 0;
let chartClock = 0;
let fps = 60;
let rebuildTimer = null;

function build() {
  world = new World({ scenario: state.scenario, count: state.count, seed: (Math.random() * 1e9) >>> 0, ...state.opts });
  acc = 0;
  state.selected = -1;
  world.trace.setFocus(-1);
  arch.reset();
  if (state.flow === 'focus') setFlow('global');
  updateFocusButton();
  fcm.setMode(fcm.mode, world);
  describeScenario();
  refreshPanels();
}

function describeScenario() {
  const sc = SCENARIOS[state.scenario];
  $('scenario-title').textContent = sc.label;
  $('scenario-tag').textContent = sc.tag || `${sc.inspiration} · sección ${sc.sections}`;
  $('scenario-summary').textContent = sc.summary;
}

function scheduleRebuild() {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(build, 220);
}

function setRadio(group, attr, value) {
  for (const b of document.querySelectorAll(`[${attr}]`)) {
    if (!group.contains(b)) continue;
    b.setAttribute('aria-checked', String(b.getAttribute(attr) === value));
  }
}

function setFlow(mode) {
  state.flow = mode;
  setRadio($('arch-box').parentElement, 'data-flow', mode);
  arch.setMode(mode, world);
}

function select(id) {
  state.selected = id;
  world.trace.setFocus(id);
  arch.setMode(state.flow, world);
  updateFocusButton();
  refreshPanels();
}

function updateFocusButton() {
  $('flow-focus').textContent = state.selected >= 0 ? `Robot #${state.selected}` : 'Un robot';
  $('inspector-title').textContent = state.selected >= 0 ? `Robot #${state.selected}` : 'Robot seleccionado';
  $('inspector-hint').textContent = state.selected >= 0 ? 'estado en vivo' : 'clic en el entorno';
}

function refreshPanels() {
  renderKpis($('kpis'), world);
  renderBehaviorBars($('behavior-bars'), world);
  renderInspector($('inspector-body'), world, state.selected);
  const t = world.time;
  const mm = Math.floor(t / 60).toString().padStart(2, '0');
  const ss = Math.floor(t % 60).toString().padStart(2, '0');
  $('hud').textContent = `t ${mm}:${ss} · ${world.robots.length} robots · ${Math.round(fps)} fps${state.running ? '' : ' · en pausa'}`;
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (dt > 0) fps += (1 / dt - fps) * 0.05;
  if (state.running && world) {
    acc += dt * state.speed;
    let steps = 0;
    while (acc >= STEP && steps < 8) {
      world.step(STEP);
      acc -= STEP;
      steps++;
    }
    if (steps === 8) acc = 0;
  }
  if (world) {
    arch.update(world, dt, state.running);
    arena.render(world, state.selected, true);
    arch.render();
    panelClock -= dt;
    if (panelClock <= 0) {
      panelClock = 0.25;
      refreshPanels();
    }
    chartClock -= dt;
    if (chartClock <= 0) {
      chartClock = 0.5;
      emotionChart.render(world.history);
      interactionChart.render(world.history);
      if (state.running) fcm.update(world, 0.5);
    }
  }
  requestAnimationFrame(frame);
}

function wire() {
  const scenarioGroup = document.querySelector('[aria-label="Escenario"]');
  scenarioGroup.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-scenario]');
    if (!b) return;
    state.scenario = b.dataset.scenario;
    setRadio(scenarioGroup, 'data-scenario', state.scenario);
    build();
  });
  const count = $('robot-count');
  count.addEventListener('input', () => {
    state.count = Number(count.value);
    $('robot-count-out').textContent = count.value;
    scheduleRebuild();
  });
  $('btn-play').addEventListener('click', () => {
    state.running = !state.running;
    $('btn-play').textContent = state.running ? 'Pausa' : 'Reanudar';
    $('btn-play').setAttribute('aria-pressed', String(!state.running));
  });
  $('btn-reset').addEventListener('click', build);
  $('speed').addEventListener('change', (ev) => {
    state.speed = Number(ev.target.value);
  });
  for (const key of ['emotions', 'ar2p', 'pheromones']) {
    $(`opt-${key}`).addEventListener('change', (ev) => {
      state.opts[key] = ev.target.checked;
      world.setOption(key, ev.target.checked);
    });
  }
  $('opt-channel').addEventListener('change', (ev) => {
    state.opts.channel = ev.target.value;
    world.setOption('channel', ev.target.value);
  });
  $('arena').addEventListener('click', (ev) => {
    const id = arena.pick(world, ev.clientX, ev.clientY);
    select(id);
    if (id >= 0 && state.flow !== 'focus') setFlow('focus');
    if (id < 0 && state.flow === 'focus') setFlow('global');
  });
  const flowGroup = $('arch-box').parentElement;
  flowGroup.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-flow]');
    if (!b) return;
    if (b.dataset.flow === 'focus' && state.selected < 0) select(Math.floor(Math.random() * world.robots.length));
    setFlow(b.dataset.flow);
  });
  const fcmGroup = document.querySelector('[aria-label="Estado inicial del mapa"]');
  fcmGroup.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-fcm]');
    if (!b) return;
    setRadio(fcmGroup, 'data-fcm', b.dataset.fcm);
    fcm.setMode(b.dataset.fcm, world);
  });
  window.addEventListener('resize', () => {
    emotionChart.render(world.history);
    interactionChart.render(world.history);
  });
}

async function calibrate() {
  const wasRunning = state.running;
  state.running = false;
  const { max, points } = await measureCapacity(arena);
  state.max = max;
  const count = $('robot-count');
  count.max = String(max);
  if (state.count > max) {
    state.count = max;
    count.value = String(max);
    $('robot-count-out').textContent = String(max);
  }
  const p = points[points.length - 1];
  $('capacity-hint').textContent = `máx. ${max}, medido en este equipo`;
  $('capacity-hint').title = points.map((q) => `${q.n} robots: ${q.step.toFixed(2)} ms de simulación + ${q.render.toFixed(2)} ms de dibujo`).join('\n');
  document.body.dataset.capacity = String(max);
  document.body.dataset.capacityLast = p ? `${p.n}:${p.cost.toFixed(2)}` : '';
  state.running = wasRunning;
  build();
}

renderLegends();
renderAxisFigure($('axis-figure'));
wire();
build();
requestAnimationFrame((t) => {
  last = t;
  requestAnimationFrame(frame);
});
setTimeout(calibrate, 400);
