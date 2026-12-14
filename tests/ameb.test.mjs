import { test } from 'node:test';
import assert from 'node:assert/strict';
import { satisfaction, emotionOf, RULES, EMOTIONS } from '../assets/js/ameb/emotion.js';
import { THESIS_SADNESS, recognize, learnModules, recognizeEmotion } from '../assets/js/ameb/ar2p.js';
import { PRESETS, runFcm, conceptIndex, zoneOf } from '../assets/js/ameb/fcm.js';
import { World } from '../assets/js/sim/world.js';
import { Robot } from '../assets/js/sim/robot.js';

function run(options, seconds) {
  const world = new World(options);
  for (let i = 0; i < seconds * 30; i++) world.step(1 / 30);
  return world;
}

test('the annex A example (BS 0.98, OS 0.5, SS 0.02, IS 0.98) gives joy', () => {
  const { si } = satisfaction({ battery: 0.98, operation: 0.5, risk: 0.02, interaction: 0.98 });
  assert.equal(emotionOf(si), 'joy');
  assert.ok(si > 0.6);
});

test('the worst internal state gives anger', () => {
  const { si } = satisfaction({ battery: 0.02, operation: 0.05, risk: 0.95, interaction: 0.05 });
  assert.equal(emotionOf(si), 'anger');
});

test('more battery never lowers satisfaction beyond the centroid ripple', () => {
  for (const operation of [0.1, 0.5, 0.9]) {
    for (const risk of [0.05, 0.5, 0.95]) {
      let previous = -Infinity;
      for (let battery = 0; battery <= 1.0001; battery += 0.05) {
        const { si } = satisfaction({ battery, operation, risk, interaction: 0.5 });
        assert.ok(si >= previous - 0.02, `battery ${battery.toFixed(2)} op ${operation} risk ${risk}`);
        previous = si;
      }
    }
  }
});

test('AR2P reproduces the sadness example of table 4.11', () => {
  const r = recognize(THESIS_SADNESS, [0, 0, 2, 0]);
  assert.deepEqual(r.keys, [0, 2, 3]);
  assert.ok(Math.abs(r.average - 0.8) < 1e-9);
  assert.ok(Math.abs(r.keyScore - 0.8333) < 1e-3);
  assert.equal(r.byKey, false);
  assert.ok(Math.abs(r.partialScore - 0.8) < 1e-9);
  assert.equal(r.byPartial, true);
  assert.equal(r.recognized, true);
});

test('the learned AR2P modules recognize the rule base', () => {
  const modules = learnModules();
  let correct = 0;
  for (let index = 0; index < 81; index++) {
    const pattern = [Math.floor(index / 27), Math.floor(index / 9) % 3, Math.floor(index / 3) % 3, index % 3];
    const best = recognizeEmotion(modules, pattern);
    if (best && best.name === EMOTIONS[RULES[index]]) correct++;
  }
  assert.ok(correct >= 78, `${correct} of 81`);
});

test('the FCM of table 4.8 converges with emergence and self-organization high', () => {
  const result = runFcm(PRESETS.cooperation.initial);
  assert.equal(result.converged, true);
  assert.equal(zoneOf(result.values[conceptIndex('EM')]), 'alto');
  assert.equal(zoneOf(result.values[conceptIndex('AO')]), 'alto');
});

test('transport: the swarm delivers objects to the nest', () => {
  const world = run({ scenario: 'transport', count: 40, seed: 5 }, 150);
  assert.ok(world.counters.delivered >= 2, `delivered ${world.counters.delivered}`);
});

test('routes: the trail forms and the short gap gets more pheromone than the long one', () => {
  const world = run({ scenario: 'routes', count: 60, seed: 11 }, 300);
  assert.ok(world.counters.trips >= 30, `trips ${world.counters.trips}`);
  assert.ok(world.latest.kpi.onTrail > 0.3, `on trail ${world.latest.kpi.onTrail}`);
  const sum = (x0, x1, y0, y1) => {
    let total = 0;
    for (let x = x0; x < x1; x += 10) for (let y = y0; y < y1; y += 10) total += world.food.sample(x, y);
    return total;
  };
  const shortGap = sum(380, 470, 300, 372);
  const longGap = sum(380, 470, 572, 760);
  assert.ok(shortGap > longGap, `${shortGap.toFixed(0)} vs ${longGap.toFixed(0)}`);
});

test('routes: with pheromones off nothing is deposited', () => {
  const world = run({ scenario: 'routes', count: 60, seed: 11, pheromones: false }, 120);
  assert.equal(world.latest.kpi.onTrail, 0);
  assert.equal(world.food.data.reduce((a, b) => a + b, 0), 0);
});

test('nectar: AR2P sends most messages only to sad robots', () => {
  const world = run({ scenario: 'nectar', count: 40, seed: 9 }, 200);
  assert.ok(world.counters.targeted > world.counters.global, `${world.counters.targeted} vs ${world.counters.global}`);
  assert.ok(world.latest.kpi.battery > 0.4, `battery ${world.latest.kpi.battery}`);
  const off = run({ scenario: 'nectar', count: 40, seed: 9, ar2p: false }, 60);
  assert.equal(off.counters.targeted, 0);
});

test('hunt: the pack captures prey, and never with fewer robots than it needs', () => {
  const world = run({ scenario: 'hunt', count: 60, seed: 7 }, 120);
  assert.ok(world.counters.captures >= 10, `captures ${world.counters.captures}`);
  assert.ok(world.preys.every((p) => p.need >= 3));
  assert.ok(world.latest.kpi.battery > 0.4, `battery ${world.latest.kpi.battery}`);
});

test('hunt: a prey is caught only when surrounded, and walls close the circle', () => {
  const world = new World({ scenario: 'hunt', count: 20, seed: 1 });
  const prey = world.preys[0];
  const touching = (angles) => angles.map((a) => ({ a }));
  prey.x = 600;
  prey.y = 150;
  assert.equal(world.cornered(prey, touching([0, 0.6, 1.2])), false);
  assert.equal(world.cornered(prey, touching([0, (2 * Math.PI) / 3, (4 * Math.PI) / 3])), true);
  prey.x = prey.r + 4;
  prey.y = 380;
  assert.equal(world.cornered(prey, touching([-1.1, 0, 1.1])), true);
});

test('hunt: spreading toward the free gap catches more prey than straight pursuit', () => {
  const total = () => [[20, 1], [40, 2], [60, 3]].reduce((sum, [count, seed]) => sum + run({ scenario: 'hunt', count, seed }, 180).counters.captures, 0);
  const encircling = total();
  const original = Robot.prototype.encircle;
  Robot.prototype.encircle = function (world, prey) {
    this.goTo(world, prey.x, prey.y, 0.95, 'encircle');
  };
  let straight;
  try {
    straight = total();
  } finally {
    Robot.prototype.encircle = original;
  }
  assert.ok(encircling > straight * 1.2, `${encircling} vs ${straight}`);
});

test('with emotions off every robot is neutral with factor 1', () => {
  const world = run({ scenario: 'transport', count: 30, seed: 2, emotions: false }, 20);
  for (const r of world.robots) {
    assert.equal(r.emotion, 'neutral');
    assert.equal(r.factor(world), 1);
  }
});
