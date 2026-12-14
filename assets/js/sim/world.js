import { Robot } from './robot.js';
import { SCENARIOS } from './scenarios.js';
import { Grid, SpatialHash, createRng, pointInRect, closestOnRect, wrapAngle } from './space.js';
import { SharedMemory } from '../ameb/knowledge.js';
import { learnModules } from '../ameb/ar2p.js';
import { Trace, FLOW } from '../ameb/trace.js';
import { CHANNELS, ACTION_RULES } from '../ameb/collective.js';
import { EMOTIONS } from '../ameb/emotion.js';

export const DEFAULTS = {
  scenario: 'transport',
  count: 40,
  seed: 7,
  emotions: true,
  ar2p: true,
  pheromones: true,
  channel: 'xbee',
  failureRate: 0.0015,
  waitLimit: 10,
  q: 900
};

export const MODULES = learnModules();

const OBJECT_PROBES = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.8, -1.8];

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function entropy(counts) {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  let h = 0;
  for (const c of counts) if (c > 0) h -= (c / total) * Math.log(c / total);
  return h / Math.log(counts.length);
}

function largestGap(angles) {
  if (angles.length < 2) return Math.PI * 2;
  angles.sort((a, b) => a - b);
  let gap = angles[0] + Math.PI * 2 - angles[angles.length - 1];
  for (let i = 1; i < angles.length; i++) gap = Math.max(gap, angles[i] - angles[i - 1]);
  return gap;
}

function mean(xs) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

export class World {
  constructor(options = {}) {
    this.opts = { ...DEFAULTS, ...options };
    this.width = 1200;
    this.height = 760;
    this.vmax = 70;
    this.rng = createRng(this.opts.seed);
    this.time = 0;
    this.scenario = SCENARIOS[this.opts.scenario];
    this.trace = new Trace();
    this.zones = [];
    this.obstacles = [];
    this.objects = [];
    this.preys = [];
    this.nextRef = 1;
    this.food = this.scenario.id === 'nectar' ? null : new Grid(this.width, this.height, 10);
    this.home = this.scenario.id === 'routes' ? new Grid(this.width, this.height, 10) : null;
    this.pherHigh = 1;
    this.modules = MODULES;
    this.memory = new SharedMemory(this.opts.count, MODULES);
    this.queue = [];
    this.effects = [];
    this.counters = { direct: 0, indirect: 0, messages: 0, targeted: 0, global: 0, deliveries: 0, collisions: 0, delivered: 0, trips: 0, recharges: 0, changes: 0, captures: 0 };
    this.lastCounters = { ...this.counters };
    this.tripLengths = [];
    this.deliveryTimes = [];
    this.captureTimes = [];
    this.accuracy = [];
    this.history = [];
    this.latest = null;
    this.timers = { evaporate: 0, aggregate: 0, sample: 0 };
    this.robotRadius = Math.max(3.2, Math.min(9, 9 * Math.sqrt(60 / this.opts.count)));
    this.proxRange = Math.max(40, this.robotRadius * 6);
    this.preyRange = 170;
    this.scenario.build(this);
    this.nest = this.zones.find((z) => z.type === 'nest') || null;
    this.hive = this.zones.find((z) => z.type === 'hive') || null;
    this.goal = this.zones.find((z) => z.type === 'target') || null;
    this.hash = new SpatialHash(this.width, this.height, 48, this.opts.count);
    this.robots = [];
    for (let i = 0; i < this.opts.count; i++) {
      let p = this.scenario.spawn(this);
      for (let k = 0; k < 30 && this.blocked(p[0], p[1], this.robotRadius + 2); k++) p = this.scenario.spawn(this);
      const r = new Robot(i, p[0], p[1], this.rng() * Math.PI * 2, this.robotRadius, this.rng);
      if (this.nest && this.nest.charger) r.learn(this, 'nest', this.nest.x, this.nest.y, this.nest.id, false);
      this.robots.push(r);
    }
    this.hash.rebuild(this.robots);
    this.sample();
  }

  addZone(z) {
    const zone = { id: this.nextRef++, active: true, occupants: new Set(), capacity: Infinity, ...z };
    this.zones.push(zone);
    return zone;
  }

  addObstacle(o) {
    this.obstacles.push(o);
  }

  addFlower() {
    const zone = this.addZone({ type: 'flower', label: 'Flor', x: 0, y: 0, r: 24, capacity: 4, nectar: 8, maxNectar: 8 });
    this.placeFlower(zone);
    return zone;
  }

  placeFlower(zone) {
    const hive = this.zones.find((z) => z.type === 'hive');
    for (let k = 0; k < 200; k++) {
      const [x, y] = this.randomFreePoint(40);
      if (hive && Math.hypot(x - hive.x, y - hive.y) < 260) continue;
      if (this.zones.some((z) => z !== zone && z.active && Math.hypot(z.x - x, z.y - y) < z.r + zone.r + 50)) continue;
      zone.x = x;
      zone.y = y;
      return;
    }
  }

  addObject(need) {
    const ob = { id: this.objects.length, ref: this.nextRef++, x: 0, y: 0, r: 24, need, maxPushers: need + 3, pushers: [], moving: false, heading: 0, spawnedAt: 0, side: 1 };
    this.placeObject(ob);
    this.objects.push(ob);
    return ob;
  }

  placeObject(ob) {
    for (let k = 0; k < 300; k++) {
      const [x, y] = this.randomFreePoint(ob.r + 30);
      if (this.nest && Math.hypot(x - this.nest.x, y - this.nest.y) < 420) continue;
      if (this.zones.some((z) => Math.hypot(z.x - x, z.y - y) < z.r + ob.r + 30)) continue;
      if (this.objects.some((o) => o !== ob && Math.hypot(o.x - x, o.y - y) < 120)) continue;
      ob.x = x;
      ob.y = y;
      return;
    }
  }

  addPrey(need) {
    const prey = { id: this.preys.length, ref: this.nextRef++, x: 0, y: 0, r: 13, need, heading: this.rng() * Math.PI * 2, speed: 0, maxSpeed: this.vmax * 0.9, vx: 0, vy: 0, stamina: 1, side: 1, wanderAngle: 0, wanderTimer: 0, sense: 150, ring: [], contacts: 0, spawnedAt: 0 };
    prey.wanderAngle = prey.heading;
    this.placePrey(prey);
    this.preys.push(prey);
    return prey;
  }

  placePrey(prey) {
    for (let k = 0; k < 300; k++) {
      const [x, y] = this.randomFreePoint(prey.r + 30);
      if (this.zones.some((z) => Math.hypot(z.x - x, z.y - y) < z.r + prey.r + 40)) continue;
      if (this.preys.some((o) => o !== prey && Math.hypot(o.x - x, o.y - y) < 200)) continue;
      if (k < 200 && this.robotNear(x, y, 140)) continue;
      prey.x = x;
      prey.y = y;
      return;
    }
  }

  robotNear(x, y, range) {
    if (!this.hash || !this.robots) return false;
    let found = false;
    this.hash.query(x, y, range, (j) => {
      const r = this.robots[j];
      if (!found && Math.hypot(r.x - x, r.y - y) < range) found = true;
    });
    return found;
  }

  randomFreePoint(margin) {
    for (let k = 0; k < 400; k++) {
      const x = margin + this.rng() * (this.width - 2 * margin);
      const y = margin + this.rng() * (this.height - 2 * margin);
      if (!this.blocked(x, y, margin)) return [x, y];
    }
    return [this.width / 2, this.height / 2];
  }

  blocked(x, y, margin) {
    if (x < margin || y < margin || x > this.width - margin || y > this.height - margin) return true;
    for (const o of this.obstacles) if (pointInRect(x, y, o, margin)) return true;
    return false;
  }

  zoneAt(x, y, type) {
    for (const z of this.zones) {
      if (!z.active || z.type !== type) continue;
      if (Math.hypot(z.x - x, z.y - y) < 30) return z;
    }
    return null;
  }

  setOption(key, value) {
    this.opts[key] = value;
    if (key === 'pheromones' && !value) {
      if (this.food) this.food.clear();
      if (this.home) this.home.clear();
    }
  }

  fireRule(robot, index, indirect = ACTION_RULES[index].kind === 'indirect') {
    const tr = this.trace;
    tr.rule(index, robot.id);
    tr.hit(FLOW.PER_INT, robot.id);
    tr.hit(FLOW.INT_ACT, robot.id);
    tr.hit(FLOW.ACT_CON, robot.id);
    if (indirect) this.counters.indirect += 1;
    else this.counters.direct += 1;
  }

  sendMessage(sender, I, sensor, Er) {
    const tr = this.trace;
    const id = sender.id;
    const ch = CHANNELS[this.opts.channel];
    const targeted = Boolean(Er) && this.opts.ar2p;
    const msg = { I, Sf: sensor, Ee: sender.emotion, Er: targeted ? Er : null, from: id, t: this.time };
    tr.hit(FLOW.INT_MSG, id);
    tr.hit(FLOW.MSG_CH, id);
    tr.hit(FLOW.CH_ENV, id);
    if (targeted) tr.hit(FLOW.AR2P_MSG, id);
    const wanted = targeted ? EMOTIONS.indexOf(Er) : -2;
    const recipients = [];
    const recognized = this.memory.recognized;
    const consider = (j) => {
      if (j === id) return;
      if (targeted && recognized[j] !== wanted) return;
      recipients.push(j);
    };
    if (ch.range === Infinity) {
      for (let j = 0; j < this.robots.length; j++) consider(j);
    } else {
      const range2 = ch.range * ch.range;
      this.hash.query(sender.x, sender.y, ch.range, (j) => {
        const o = this.robots[j];
        const dx = o.x - sender.x;
        const dy = o.y - sender.y;
        if (dx * dx + dy * dy <= range2) consider(j);
      });
    }
    let delivered = 0;
    for (const j of recipients) {
      if (this.rng() < ch.loss) continue;
      this.queue.push({ at: this.time + ch.latency * (0.7 + 0.6 * this.rng()), to: j, msg });
      delivered++;
    }
    sender.interactionAcc += 0.25;
    sender.sent += 1;
    sender.lastMessage = msg;
    this.counters.messages += 1;
    this.counters.direct += 1;
    if (targeted) this.counters.targeted += 1;
    else this.counters.global += 1;
    this.counters.deliveries += delivered;
    if (this.effects.length < 140) {
      this.effects.push({
        x: sender.x,
        y: sender.y,
        t0: this.time,
        kind: targeted ? 'specific' : 'global',
        from: id,
        range: Math.min(ch.range, 220),
        targets: recipients.slice(0, 30)
      });
    }
    return delivered;
  }

  deliver() {
    if (this.queue.length === 0) return;
    const keep = [];
    for (const q of this.queue) {
      if (q.at <= this.time) this.robots[q.to].inbox.push(q.msg);
      else keep.push(q);
    }
    this.queue = keep;
  }

  requestSlot(zone, robot) {
    if (zone.occupants.has(robot.id)) return true;
    if (zone.occupants.size >= zone.capacity) return false;
    zone.occupants.add(robot.id);
    return true;
  }

  releaseSlot(robot) {
    const z = robot.charging;
    if (!z) return;
    z.occupants.delete(robot.id);
    robot.charging = null;
    this.counters.recharges += 1;
  }

  confront(robot, zone) {
    for (const id of zone.occupants) {
      const other = this.robots[id];
      if (other.emotion === 'anger') continue;
      zone.occupants.delete(id);
      other.charging = null;
      other.riskAcc += 0.45;
      other.collisions += 1;
      robot.riskAcc += 0.3;
      robot.collisions += 1;
      this.counters.collisions += 2;
      zone.occupants.add(robot.id);
      return true;
    }
    return false;
  }

  depleteFlower(zone) {
    zone.active = false;
    zone.nectar = 0;
    zone.respawnAt = this.time + 5;
    for (const id of [...zone.occupants]) {
      const r = this.robots[id];
      if (r.charging === zone) this.releaseSlot(r);
    }
    zone.occupants.clear();
  }

  attach(robot, ob) {
    if (!ob.pushers.includes(robot)) ob.pushers.push(robot);
    robot.carrying = ob;
    robot.slot = Math.atan2(robot.y - ob.y, robot.x - ob.x);
    robot.interactionAcc += 0.2;
  }

  detach(robot) {
    const ob = robot.carrying;
    if (!ob) return;
    ob.pushers = ob.pushers.filter((r) => r !== robot);
    robot.carrying = null;
  }

  tripCompleted(robot) {
    this.counters.trips += 1;
    this.tripLengths.push(robot.tripLength);
    if (this.tripLengths.length > 30) this.tripLengths.shift();
    robot.tripLength = 0;
    robot.tripTime = 0;
  }

  step(dt) {
    this.time += dt;
    this.deliver();
    this.hash.rebuild(this.robots);
    for (const r of this.robots) r.update(this, dt);
    for (const r of this.robots) r.move(this, dt);
    this.updateObjects(dt);
    this.hash.rebuild(this.robots);
    this.updatePreys(dt);
    this.resolve();
    this.timers.evaporate += dt;
    if (this.timers.evaporate >= 0.25) {
      const k = this.timers.evaporate;
      if (this.food) this.food.evaporate(Math.exp(-(this.scenario.evaporation ?? 0.15) * k));
      if (this.home) this.home.evaporate(Math.exp(-(this.scenario.homeEvaporation ?? 0.05) * k));
      this.timers.evaporate = 0;
    }
    this.timers.aggregate += dt;
    if (this.timers.aggregate >= 1.5) {
      const n = this.memory.aggregate(this.time);
      if (n > 0) this.trace.hit(FLOW.MEM_AGG, -1, n);
      this.timers.aggregate = 0;
    }
    for (const z of this.zones) {
      if (z.type === 'flower' && !z.active && this.time >= z.respawnAt) {
        z.id = this.nextRef++;
        this.placeFlower(z);
        z.nectar = z.maxNectar;
        z.active = true;
      }
    }
    if (this.effects.length) this.effects = this.effects.filter((e) => this.time - e.t0 < 1);
    this.timers.sample += dt;
    if (this.timers.sample >= 0.5) {
      this.timers.sample = 0;
      this.sample();
    }
  }

  updateObjects(dt) {
    const nest = this.nest;
    for (const ob of this.objects) {
      ob.pushers = ob.pushers.filter((r) => r.carrying === ob);
      ob.moving = ob.pushers.length >= ob.need;
      let speed = 0;
      if (ob.moving && nest) {
        const desired = Math.atan2(nest.y - ob.y, nest.x - ob.x);
        const dir = this.steerObject(ob, desired);
        const fe = mean(ob.pushers.map((r) => r.factor(this)));
        speed = 20 * Math.min(1.8, 1 + 0.18 * (ob.pushers.length - ob.need)) * fe;
        ob.x += Math.cos(dir) * speed * dt;
        ob.y += Math.sin(dir) * speed * dt;
        ob.heading = dir;
        if (Math.hypot(nest.x - ob.x, nest.y - ob.y) < nest.r - 6) {
          this.deliverObject(ob);
          continue;
        }
      }
      for (const r of ob.pushers) {
        const d = ob.r + r.r + 0.5;
        r.x = ob.x + Math.cos(r.slot) * d;
        r.y = ob.y + Math.sin(r.slot) * d;
        r.heading = ob.moving ? ob.heading : Math.atan2(ob.y - r.y, ob.x - r.x);
        r.desiredHeading = r.heading;
        r.speed = speed;
      }
    }
  }

  updatePreys(dt) {
    for (const p of this.preys) {
      p.ring.length = 0;
      const touching = [];
      let fx = 0;
      let fy = 0;
      let near = 0;
      const reach = p.r + this.robotRadius + 6;
      this.hash.query(p.x, p.y, p.sense, (j) => {
        const r = this.robots[j];
        const dx = p.x - r.x;
        const dy = p.y - r.y;
        const d = Math.hypot(dx, dy);
        if (d > p.sense || d < 1e-6) return;
        fx += dx / (d * d);
        fy += dy / (d * d);
        near += 1;
        const a = Math.atan2(-dy, -dx);
        if (d < reach) touching.push({ robot: r, a });
        if (p.ring.length < 32) p.ring.push({ id: j, a });
      });
      p.contacts = touching.length;
      if (touching.length >= p.need && this.cornered(p, touching)) {
        this.capturePrey(p, touching);
        continue;
      }
      p.stamina = clamp01(p.stamina + dt * (near > 0 ? -1 / 22 : 1 / 12));
      let desired;
      if (near > 0) {
        desired = Math.atan2(fy, fx);
      } else {
        p.wanderTimer -= dt;
        if (p.wanderTimer <= 0) {
          p.wanderAngle = p.heading + (this.rng() - 0.5) * 1.6;
          p.wanderTimer = 1 + this.rng() * 2;
        }
        desired = p.wanderAngle;
      }
      const dir = this.steerObject(p, desired);
      const turn = wrapAngle(dir - p.heading);
      const maxTurn = 6 * dt;
      p.heading = wrapAngle(p.heading + (turn > maxTurn ? maxTurn : turn < -maxTurn ? -maxTurn : turn));
      const target = near > 0 ? p.maxSpeed * (0.5 + 0.5 * p.stamina) : p.maxSpeed * 0.35;
      p.speed += (target - p.speed) * Math.min(1, dt * 4);
      p.vx = Math.cos(p.heading) * p.speed;
      p.vy = Math.sin(p.heading) * p.speed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  cornered(p, touching) {
    const angles = touching.map((t) => (t.a < 0 ? t.a + Math.PI * 2 : t.a));
    const d = p.r + 12;
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      if (this.blocked(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 2)) angles.push(a);
    }
    return largestGap(angles) < Math.PI;
  }

  capturePrey(p, touching) {
    this.counters.captures += 1;
    this.captureTimes.push(this.time - p.spawnedAt);
    if (this.captureTimes.length > 20) this.captureTimes.shift();
    if (this.effects.length < 140) this.effects.push({ x: p.x, y: p.y, t0: this.time, kind: 'capture', from: -1, range: 70, targets: [] });
    for (const { robot } of touching) {
      robot.interactionAcc += 0.5;
      robot.target = null;
      robot.bc.delete('prey');
      robot.wanderAngle = Math.atan2(robot.y - p.y, robot.x - p.x);
      robot.wanderTimer = 2;
    }
    const reporter = touching[0].robot;
    this.memory.socialize({ type: 'prey', x: p.x, y: p.y, ref: p.ref, robot: reporter.id, negative: true });
    this.trace.hit(FLOW.CON_MEM, reporter.id);
    p.ref = this.nextRef++;
    p.spawnedAt = this.time;
    p.stamina = 1;
    p.speed = 0;
    p.contacts = 0;
    p.ring.length = 0;
    this.placePrey(p);
  }

  steerObject(ob, desired) {
    const L = ob.r + 26;
    for (const off of OBJECT_PROBES) {
      const a = desired + off * ob.side;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      if (this.blocked(ob.x + ca * L, ob.y + sa * L, ob.r) || this.blocked(ob.x + ca * L * 0.5, ob.y + sa * L * 0.5, ob.r)) continue;
      return a;
    }
    ob.side = -ob.side;
    return desired;
  }

  deliverObject(ob) {
    this.counters.delivered += 1;
    this.deliveryTimes.push(this.time - ob.spawnedAt);
    if (this.deliveryTimes.length > 20) this.deliveryTimes.shift();
    const nest = this.nest;
    const reporter = ob.pushers[0];
    for (const r of ob.pushers) {
      r.carrying = null;
      r.ignoreObjectUntil = this.time + 4;
      r.wanderAngle = Math.atan2(r.y - nest.y, r.x - nest.x) + (this.rng() - 0.5);
      r.wanderTimer = 2.5;
      r.target = null;
      r.bc.delete('object');
    }
    if (reporter) {
      this.memory.socialize({ type: 'object', x: ob.x, y: ob.y, ref: ob.ref, robot: reporter.id, negative: true });
      this.trace.hit(FLOW.CON_MEM, reporter.id);
    }
    ob.pushers = [];
    ob.moving = false;
    ob.ref = this.nextRef++;
    ob.spawnedAt = this.time;
    this.placeObject(ob);
  }

  collide(r) {
    if (r.collisionCooldown > 0) return;
    r.collisionCooldown = 2;
    r.riskAcc += 0.25;
    r.collisions += 1;
    this.counters.collisions += 1;
  }

  resolve() {
    const robots = this.robots;
    const n = robots.length;
    for (let i = 0; i < n; i++) {
      const a = robots[i];
      this.hash.query(a.x, a.y, a.r * 2 + 2, (j) => {
        if (j <= i) return;
        const b = robots[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) return;
        let d = Math.sqrt(d2);
        if (d < 1e-6) {
          dx = 1;
          dy = 0;
          d = 1;
        }
        const nx = dx / d;
        const ny = dy / d;
        const overlap = min - (d2 < 1e-12 ? 0 : d);
        const aFixed = Boolean(a.carrying || a.charging);
        const bFixed = Boolean(b.carrying || b.charging);
        if (aFixed && bFixed) return;
        const wa = aFixed ? 0 : bFixed ? 1 : 0.5;
        const wb = bFixed ? 0 : aFixed ? 1 : 0.5;
        a.x -= nx * overlap * wa;
        a.y -= ny * overlap * wa;
        b.x += nx * overlap * wb;
        b.y += ny * overlap * wb;
        const va = a.speed * (Math.cos(a.heading) * nx + Math.sin(a.heading) * ny);
        const vb = -b.speed * (Math.cos(b.heading) * nx + Math.sin(b.heading) * ny);
        if (va + vb > 30) {
          if (va > 15) this.collide(a);
          if (vb > 15) this.collide(b);
        }
      });
    }
    for (const r of robots) {
      if (r.carrying) continue;
      for (const o of this.obstacles) {
        const [cx, cy] = closestOnRect(r.x, r.y, o);
        let dx = r.x - cx;
        let dy = r.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r.r * r.r) continue;
        if (d2 < 1e-9) {
          const left = r.x - o.x;
          const right = o.x + o.w - r.x;
          const top = r.y - o.y;
          const bottom = o.y + o.h - r.y;
          const m = Math.min(left, right, top, bottom);
          if (m === left) r.x = o.x - r.r;
          else if (m === right) r.x = o.x + o.w + r.r;
          else if (m === top) r.y = o.y - r.r;
          else r.y = o.y + o.h + r.r;
        } else {
          const d = Math.sqrt(d2);
          dx /= d;
          dy /= d;
          r.x += dx * (r.r - d);
          r.y += dy * (r.r - d);
          if (r.speed > 25 && -(Math.cos(r.heading) * dx + Math.sin(r.heading) * dy) > 0.5) this.collide(r);
        }
      }
      for (const ob of this.objects) {
        if (r.carrying === ob) continue;
        const dx = r.x - ob.x;
        const dy = r.y - ob.y;
        const d = Math.hypot(dx, dy);
        const min = ob.r + r.r;
        if (d < min && d > 1e-6) {
          r.x = ob.x + (dx / d) * min;
          r.y = ob.y + (dy / d) * min;
        }
      }
      if (r.x < r.r) r.x = r.r;
      if (r.y < r.r) r.y = r.r;
      if (r.x > this.width - r.r) r.x = this.width - r.r;
      if (r.y > this.height - r.r) r.y = this.height - r.r;
    }
    for (const p of this.preys) this.resolvePrey(p);
  }

  resolvePrey(p) {
    this.hash.query(p.x, p.y, p.r + this.robotRadius + 2, (j) => {
      const r = this.robots[j];
      let dx = r.x - p.x;
      let dy = r.y - p.y;
      const min = p.r + r.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) return;
      let d = Math.sqrt(d2);
      if (d < 1e-6) {
        dx = 1;
        dy = 0;
        d = 1;
      }
      const overlap = min - d;
      const fixed = Boolean(r.charging);
      const wp = fixed ? 1 : 0.5;
      p.x -= (dx / d) * overlap * wp;
      p.y -= (dy / d) * overlap * wp;
      if (!fixed) {
        r.x += (dx / d) * overlap * 0.5;
        r.y += (dy / d) * overlap * 0.5;
      }
    });
    for (const o of this.obstacles) {
      const [cx, cy] = closestOnRect(p.x, p.y, o);
      const dx = p.x - cx;
      const dy = p.y - cy;
      const d = Math.hypot(dx, dy);
      if (d >= p.r) continue;
      if (d < 1e-6) {
        p.y = p.y < o.y + o.h / 2 ? o.y - p.r : o.y + o.h + p.r;
        continue;
      }
      p.x += (dx / d) * (p.r - d);
      p.y += (dy / d) * (p.r - d);
    }
    p.x = Math.min(this.width - p.r, Math.max(p.r, p.x));
    p.y = Math.min(this.height - p.r, Math.max(p.r, p.y));
  }

  sample() {
    const robots = this.robots;
    const n = robots.length;
    const emotions = [0, 0, 0, 0, 0];
    const types = { reactive: 0, cognitive: 0, imitative: 0, neutral: 0 };
    const roles = { exploradora: 0, observadora: 0, empleada: 0 };
    let battery = 0;
    let changes = 0;
    let onTrail = 0;
    let pushing = 0;
    let waiting = 0;
    let chasing = 0;
    let alive = 0;
    for (const r of robots) {
      emotions[EMOTIONS.indexOf(r.emotion)] += 1;
      types[r.behaviorType] += 1;
      battery += r.battery;
      changes += r.emotionChanges;
      if (r.battery > 0.05) alive += 1;
      if (r.role) roles[r.role] = (roles[r.role] || 0) + 1;
      if (r.carrying) {
        if (r.carrying.moving) pushing += 1;
        else waiting += 1;
      }
      if (r.behavior === 'chase' || r.behavior === 'encircle' || r.behavior === 'intercept') chasing += 1;
      if (this.food && this.scenario.id === 'routes' && this.food.sample(r.x, r.y) >= this.pherHigh) onTrail += 1;
    }
    const span = Math.max(1e-6, this.history.length ? this.time - this.history[this.history.length - 1].t : 0.5);
    const c = this.counters;
    const l = this.lastCounters;
    const rate = (k) => (c[k] - l[k]) / span;
    const changeRate = (changes - (this.lastChanges || 0)) / span;
    this.lastChanges = changes;
    const prev = this.latest ? this.latest.rates : null;
    const smooth = (k) => (prev ? prev[k] + (rate(k) - prev[k]) * 0.3 : rate(k));
    const rates = {
      direct: smooth('direct'),
      indirect: smooth('indirect'),
      messages: smooth('messages'),
      targeted: smooth('targeted'),
      global: smooth('global'),
      collisions: smooth('collisions')
    };
    this.lastCounters = { ...c };
    const win = this.memory.takeWindow();
    if (win.recognitions > 0) {
      this.accuracy.push([win.correct, win.recognitions]);
      if (this.accuracy.length > 20) this.accuracy.shift();
    }
    const acc = this.accuracy.reduce((a, [ok, all]) => [a[0] + ok, a[1] + all], [0, 0]);
    const perRobot = (x) => x / Math.max(1, n);
    const typeCounts = [types.reactive, types.cognitive, types.imitative, types.neutral];
    const fcmInput = {
      NR: clamp01(Math.log10(n / 3) / 2),
      TC: entropy(typeCounts),
      ID: clamp01(perRobot(rates.direct) / 0.12),
      II: clamp01(perRobot(rates.indirect) / 3),
      MA: this.memory.quality(),
      CR: types.reactive / n,
      CC: types.cognitive / n,
      CE: this.opts.emotions ? clamp01((perRobot(changeRate) * 10) / 5) : 0,
      CS: clamp01(0.6 * (types.imitative / n) + 0.4 * clamp01(perRobot(rates.direct) / 0.12)),
      TE: this.opts.emotions ? entropy(emotions) : 0
    };
    const back = this.history.length >= 120 ? this.history[this.history.length - 120] : this.history[0];
    const minutes = back ? Math.max(1e-6, (this.time - back.t) / 60) : 0;
    const kpi = {
      tripsPerMinute: back && minutes > 0.1 ? (c.trips - back.kpi.trips) / minutes : 0,
      delivered: c.delivered,
      pushing,
      waiting,
      deliveryTime: mean(this.deliveryTimes),
      captures: c.captures,
      chasing,
      contacts: this.preys.reduce((a, p) => a + p.contacts, 0),
      captureTime: mean(this.captureTimes),
      trips: c.trips,
      tripLength: mean(this.tripLengths.slice(-12)),
      onTrail: onTrail / n,
      battery: battery / n,
      alive,
      recharges: c.recharges,
      roles,
      knowledge: this.memory.entries.length
    };
    const sample = {
      t: this.time,
      emotions,
      types,
      rates,
      kpi,
      ar2p: acc[1] ? acc[0] / acc[1] : null,
      targeted: c.targeted,
      global: c.global,
      fcmInput
    };
    this.history.push(sample);
    if (this.history.length > 240) this.history.shift();
    this.latest = sample;
  }
}
