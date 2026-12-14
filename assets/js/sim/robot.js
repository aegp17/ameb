import { satisfaction, emotionOf, emotionalFactor, BEHAVIOR_TYPE } from '../ameb/emotion.js';
import { atomicPattern } from '../ameb/ar2p.js';
import { FLOW } from '../ameb/trace.js';
import { RULE } from '../ameb/collective.js';
import { wrapAngle, closestOnRect } from './space.js';

const PROBES = [0, 0.35, 0.7, 1.05, 1.45, 1.9, 2.5];
const ANTENNAE = [-0.6, 0, 0.6];
const CALM = new Set(['approach', 'seek', 'dance', 'home', 'refuge', 'follow', 'encircle', 'intercept', 'track']);
const HUNTING = new Set(['chase', 'encircle', 'intercept']);

export const BEHAVIOR_LABEL = {
  explore: 'explorar',
  evade: 'evasión',
  follow: 'persecución',
  refuge: 'refugio',
  confront: 'enfrentamiento',
  recharge: 'recargar',
  seek: 'buscar recarga',
  trail: 'seguir rastro',
  carry: 'transportar',
  wait: 'esperar ayuda',
  approach: 'ir al objeto',
  home: 'volver al nido',
  observe: 'observar en la colmena',
  dance: 'comunicar la fuente',
  negotiate: 'negociar turno',
  chase: 'perseguir la presa',
  encircle: 'cercar la presa',
  intercept: 'interceptar la presa',
  track: 'rastrear la presa',
  failure: 'falla'
};

const OPTIONS_BY_EMOTION = {
  joy: ['explorar', 'persecución', 'recargar'],
  sadness: ['refugio', 'recargar'],
  neutral: ['explorar', 'recargar'],
  rejection: ['refugio', 'evasión'],
  anger: ['evasión', 'enfrentamiento']
};

export class Robot {
  constructor(id, x, y, heading, radius, rng) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.heading = heading;
    this.desiredHeading = heading;
    this.r = radius;
    this.speed = 0;
    this.speedFrac = 0.8;
    this.battery = 0.55 + rng() * 0.45;
    this.operation = 0.55 + rng() * 0.2;
    this.riskAcc = 0;
    this.interactionAcc = 0.5 + rng() * 0.3;
    this.si = 0.5;
    this.emotion = 'joy';
    this.trueEmotion = 'joy';
    this.fe = 1;
    this.behaviorType = 'imitative';
    this.behavior = 'explore';
    this.role = '';
    this.goals = [];
    this.options = [];
    this.thinkTimer = rng() * 0.2;
    this.affectTimer = rng() * 0.6;
    this.lastThinkDt = 0.18;
    this.side = rng() < 0.5 ? -1 : 1;
    this.wanderTimer = 0;
    this.wanderAngle = heading;
    this.bc = new Map();
    this.br = [];
    this.bi = [];
    this.target = null;
    this.waitTimer = 0;
    this.nextHelp = 0;
    this.ignoreObjectUntil = 0;
    this.failureTimer = 0;
    this.collisionCooldown = 0;
    this.carrying = null;
    this.slot = 0;
    this.hasFood = false;
    this.foundLength = 0;
    this.tripLength = 0;
    this.tripTime = 0;
    this.leader = -1;
    this.followTimer = 0;
    this.charging = null;
    this.dance = null;
    this.observeUntil = 0;
    this.observing = false;
    this.refugeTime = 0;
    this.negotiateTime = 0;
    this.lastMessage = null;
    this.lastReceived = null;
    this.inbox = [];
    this.emotionChanges = 0;
    this.collisions = 0;
    this.failures = 0;
    this.sent = 0;
    this.received = 0;
    this.depleted = false;
    this.stuckClock = 0;
    this.stuckX = x;
    this.stuckY = y;
    this.stuck = 0;
    this.appropriateAt = rng() * 4;
    this.socializeAt = 0;
    this.lastZone = null;
    this.badSpots = [];
    this.sense = {
      count: 0,
      obstacle: false,
      obsDist: Infinity,
      limit: false,
      robot: -1,
      robotDist: Infinity,
      zone: null,
      object: null,
      prey: null,
      pherMax: 0,
      neighbors: []
    };
  }

  get riskLevel() {
    return 1 - Math.exp(-this.riskAcc);
  }

  get interactionLevel() {
    return 1 - Math.exp(-this.interactionAcc);
  }

  substates() {
    return { battery: this.battery, operation: this.operation, risk: this.riskLevel, interaction: this.interactionLevel };
  }

  factor(world) {
    return world.opts.emotions ? this.fe : 1;
  }

  mode(world) {
    return world.opts.emotions ? this.behaviorType : 'neutral';
  }

  chargeThreshold(world) {
    const base = world.scenario.id === 'nectar' ? 0.5 : 0.42;
    return world.opts.emotions && this.emotion === 'sadness' ? base + 0.1 : base;
  }

  update(world, dt) {
    const moving = this.speed / world.vmax;
    if (!this.charging) this.battery = Math.max(0, this.battery - dt * world.scenario.drain * (0.0055 + 0.0075 * moving));
    if (this.battery <= 0.001 && !this.depleted) {
      this.depleted = true;
      this.failures += 1;
      this.riskAcc += 0.6;
    }
    if (this.battery > 0.1) this.depleted = false;
    this.riskAcc *= Math.exp(-dt / 10);
    this.interactionAcc *= Math.exp(-dt / 16);
    this.collisionCooldown -= dt;
    this.tripTime += dt;
    if (this.charging) this.chargeStep(world, dt);
    if (this.failureTimer > 0) {
      this.failureTimer -= dt;
      this.speedFrac = 0;
      this.behavior = 'failure';
      this.updateOperation(dt, false);
      return;
    }
    if (world.rng() < world.opts.failureRate * dt) this.fail(world);
    this.affectTimer -= dt;
    if (this.affectTimer <= 0) {
      this.affect(world);
      this.affectTimer += 0.6;
    }
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.lastThinkDt = 0.18 / this.factor(world);
      this.think(world);
      this.thinkTimer += this.lastThinkDt;
    }
    this.updateStuck(world, dt);
    this.updateOperation(dt, this.isActive(world));
  }

  isActive(world) {
    if (this.charging) return true;
    if (this.carrying) return this.carrying.moving;
    if (this.behavior === 'wait' || this.behavior === 'observe' || this.behavior === 'negotiate' || this.behavior === 'failure') return false;
    return this.speed > 0.3 * world.vmax && this.stuck < 1;
  }

  updateOperation(dt, active) {
    this.operation += ((active ? 1 : 0) - this.operation) * (dt / 14);
  }

  updateStuck(world, dt) {
    this.stuckClock += dt;
    if (this.stuckClock < 1.5) return;
    const moved = Math.hypot(this.x - this.stuckX, this.y - this.stuckY);
    const wants = this.speedFrac > 0.2 && !this.carrying && !this.charging;
    if (wants && moved < 6) {
      this.stuck += 1;
      this.side = -this.side;
      this.wanderAngle = this.heading + this.side * (1.2 + world.rng());
      this.wanderTimer = 1.2;
    } else {
      this.stuck = 0;
    }
    this.stuckClock = 0;
    this.stuckX = this.x;
    this.stuckY = this.y;
  }

  fail(world) {
    this.failureTimer = 3;
    this.failures += 1;
    this.riskAcc += 0.8;
    if (this.carrying) world.detach(this);
    if (this.charging) world.releaseSlot(this);
    world.sendMessage(this, { kind: 'failure', x: this.x, y: this.y }, 'diagnóstico', null);
  }

  affect(world) {
    const sub = this.substates();
    const { si } = satisfaction(sub);
    const emotion = emotionOf(si);
    this.si = si;
    if (emotion !== this.trueEmotion) this.emotionChanges += 1;
    this.trueEmotion = emotion;
    if (world.opts.emotions) {
      this.emotion = emotion;
      this.fe = emotionalFactor(si);
    } else {
      this.emotion = 'neutral';
      this.fe = 1;
    }
    this.behaviorType = BEHAVIOR_TYPE[this.emotion];
    world.trace.hit(FLOW.PER_AFF, this.id);
    world.trace.hit(FLOW.AFF_SEL, this.id);
    world.trace.hit(FLOW.AFF_MEM, this.id);
    world.trace.hit(FLOW.MEM_AR2P, this.id);
    world.memory.publishState(this.id, atomicPattern(sub), emotion);
    this.updateMentalState(world);
  }

  updateMentalState(world) {
    const goals = [];
    if (this.battery < 0.45 || this.riskLevel > 0.45) goals.push('Sobrevivir');
    if (this.emotion === 'joy') goals.push('Socializar');
    if (this.emotion === 'anger' && (this.battery < 0.45 || this.charging)) goals.push('Competir');
    if (this.behavior === 'negotiate') goals.push('Negociar');
    goals.push(world.scenario.goal);
    this.goals = goals;
    const task = { transport: 'transportar', routes: 'seguir rastro', nectar: 'recolectar', hunt: 'cazar' }[world.scenario.id];
    this.options = [...OPTIONS_BY_EMOTION[this.emotion], task];
  }

  perceive(world, fe) {
    const s = this.sense;
    s.count = 0;
    s.obstacle = false;
    s.obsDist = Infinity;
    s.limit = false;
    s.robot = -1;
    s.robotDist = Infinity;
    s.zone = null;
    s.object = null;
    s.prey = null;
    s.pherMax = 0;
    s.neighbors.length = 0;
    const range = world.proxRange * fe;
    const band = this.r + 8 * fe;
    if (this.x < band || this.y < band || this.x > world.width - band || this.y > world.height - band) {
      s.limit = true;
      s.count++;
    }
    const hx = Math.cos(this.heading);
    const hy = Math.sin(this.heading);
    for (const o of world.obstacles) {
      const [cx, cy] = closestOnRect(this.x, this.y, o);
      const dx = cx - this.x;
      const dy = cy - this.y;
      const d = Math.hypot(dx, dy) - this.r;
      if (d < range && d < s.obsDist && (dx * hx + dy * hy) / (d + this.r + 1e-6) > 0.3) {
        s.obstacle = true;
        s.obsDist = d;
      }
    }
    if (s.obstacle) s.count++;
    const self = this.id;
    const robots = world.robots;
    world.hash.query(this.x, this.y, range, (j) => {
      if (j === self) return;
      const o = robots[j];
      const dx = o.x - this.x;
      const dy = o.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d > range) return;
      if (s.neighbors.length < 8) s.neighbors.push(j);
      if (d < s.robotDist && (dx * hx + dy * hy) / (d + 1e-6) > 0.4) {
        s.robot = j;
        s.robotDist = d;
      }
    });
    if (s.robot >= 0) s.count++;
    const floor = this.r * 0.4 + 6 * fe;
    let best = Infinity;
    for (const z of world.zones) {
      if (!z.active) continue;
      const d = Math.hypot(z.x - this.x, z.y - this.y) - z.r;
      if (d < floor && d < best) {
        best = d;
        s.zone = z;
      }
    }
    if (s.zone) s.count++;
    let bestObj = Infinity;
    for (const ob of world.objects) {
      const d = Math.hypot(ob.x - this.x, ob.y - this.y) - ob.r - this.r;
      if (d < range && d < bestObj) {
        bestObj = d;
        s.object = ob;
      }
    }
    if (s.object) s.count++;
    if (world.preys.length) {
      const sight = world.preyRange * fe;
      let bestPrey = Infinity;
      for (const p of world.preys) {
        const d = Math.hypot(p.x - this.x, p.y - this.y) - p.r - this.r;
        if (d < sight && d < bestPrey) {
          bestPrey = d;
          s.prey = p;
        }
      }
      if (s.prey) s.count++;
    }
    if (world.opts.pheromones && world.food) {
      const L = this.r * 2.5 + 12;
      for (const off of ANTENNAE) {
        const a = this.heading + off;
        const v = world.food.sample(this.x + Math.cos(a) * L, this.y + Math.sin(a) * L);
        if (v > s.pherMax) s.pherMax = v;
      }
      if (s.pherMax > 0.05) s.count++;
    }
    s.count += this.inbox.length;
  }

  think(world) {
    const fe = this.factor(world);
    const tr = world.trace;
    const id = this.id;
    this.perceive(world, fe);
    const s = this.sense;
    tr.hit(FLOW.ENV_PER, id, s.count + 1);
    tr.hit(FLOW.PER_AFF, id);
    if (this.followTimer > 0) this.followTimer -= this.lastThinkDt;
    let reactive = null;
    if (s.limit) {
      world.fireRule(this, RULE.R3);
      tr.hit(FLOW.PER_CON, id);
      reactive = 'limit';
    }
    if (s.obstacle && s.obsDist < this.r * 1.6) {
      world.fireRule(this, RULE.R4);
      tr.hit(FLOW.PER_CON, id);
      reactive = reactive || 'obstacle';
    }
    if (s.robot >= 0 && s.robotDist < this.r * 2.4 && !this.carrying && !this.charging) {
      world.fireRule(this, RULE.R5);
      this.interactionAcc += 0.02;
      tr.hit(FLOW.PER_CON, id);
      reactive = reactive || 'robot';
    }
    if (s.zone) this.onMark(world, s.zone);
    else this.lastZone = null;
    if (world.opts.pheromones && world.food && s.pherMax > 0.05) {
      world.fireRule(this, s.pherMax >= world.pherHigh ? RULE.R7 : RULE.R6);
    }
    this.readMessages(world);
    this.select(world, reactive);
    tr.hit(FLOW.LAY_SEL, id);
    tr.hit(FLOW.SEL_ACT, id);
    tr.hit(FLOW.ACT_ENV, id);
  }

  readMessages(world) {
    if (this.inbox.length === 0) return;
    const mode = this.mode(world);
    for (const m of this.inbox) {
      const specific = m.Er !== null;
      world.fireRule(this, specific ? RULE.R9 : RULE.R8, false);
      this.interactionAcc += 0.22;
      this.received += 1;
      this.lastReceived = m;
      const I = m.I;
      if (I.kind === 'help' || I.kind === 'prey') {
        const free = !this.carrying && !this.charging && this.battery > 0.4 && (!world.opts.emotions || this.emotion !== 'anger');
        const willing = specific || mode === 'imitative' || mode === 'neutral' || world.rng() < 0.35;
        if (free && willing && world.time >= this.ignoreObjectUntil) {
          const kind = I.kind === 'help' ? 'object' : 'prey';
          this.target = { kind, x: I.x, y: I.y, ref: I.ref, t: world.time };
          this.learn(world, kind, I.x, I.y, I.ref, false);
        }
      } else if (I.kind === 'charger' || I.kind === 'flower' || I.kind === 'refuge') {
        this.learn(world, I.kind, I.x, I.y, I.ref, false);
      } else if (I.kind === 'failure') {
        this.br.push({ x: I.x, y: I.y, t: world.time });
        if (this.br.length > 12) this.br.shift();
      }
    }
    this.inbox.length = 0;
  }

  learn(world, type, x, y, ref, socialize) {
    const key = type === 'object' || type === 'prey' ? type : `${type}:${Math.round(x / 40)}:${Math.round(y / 40)}`;
    const isNew = !this.bc.has(key);
    this.bc.set(key, { type, x, y, ref, t: world.time });
    if (socialize && (isNew || world.time >= this.socializeAt)) {
      world.memory.socialize({ type, x, y, ref, robot: this.id });
      world.trace.hit(FLOW.CON_MEM, this.id);
      this.socializeAt = world.time + 1.5;
    }
    return isNew;
  }

  forget(world, type, x, y, ref) {
    this.badSpots.push({ x, y, until: world.time + 20 });
    if (this.badSpots.length > 8) this.badSpots.shift();
    for (const [k, v] of this.bc) {
      if (v.type === type && Math.hypot(v.x - x, v.y - y) < 40) this.bc.delete(k);
    }
    world.memory.socialize({ type, x, y, ref, robot: this.id, negative: true });
    world.trace.hit(FLOW.CON_MEM, this.id);
  }

  isBadSpot(world, x, y) {
    for (const b of this.badSpots) if (b.until > world.time && Math.hypot(b.x - x, b.y - y) < 45) return true;
    return false;
  }

  bestKnown(type, world = null) {
    let best = null;
    let bestD = Infinity;
    for (const v of this.bc.values()) {
      if (v.type !== type) continue;
      if (world && this.isBadSpot(world, v.x, v.y)) continue;
      const d = Math.hypot(v.x - this.x, v.y - this.y);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  appropriate(world, type, minConfidence) {
    const e = world.memory.best(type, this.x, this.y, minConfidence, (x, y) => this.isBadSpot(world, x, y));
    world.trace.hit(FLOW.MEM_CON, this.id);
    if (!e) return null;
    this.learn(world, type, e.x, e.y, e.ref, false);
    return this.bestKnown(type, world);
  }

  onMark(world, z) {
    const first = this.lastZone !== z;
    this.lastZone = z;
    if (z.type === 'charger' || z.type === 'flower' || (z.type === 'nest' && z.charger)) {
      if (first) world.fireRule(this, RULE.R1);
      const kind = z.type === 'flower' ? 'flower' : z.type === 'nest' ? 'nest' : 'charger';
      const isNew = this.learn(world, kind, z.x, z.y, z.id, true);
      if (isNew && kind !== 'nest') {
        world.sendMessage(this, { kind, x: z.x, y: z.y, ref: z.id, quality: z.nectar ?? 1 }, 'infrarrojo', 'sadness');
        const explorer = !world.opts.emotions || this.emotion === 'joy' || this.emotion === 'neutral';
        if (kind === 'flower' && explorer && this.battery > 0.35) this.dance = { x: z.x, y: z.y, ref: z.id, quality: z.nectar };
      }
      if (!this.charging && this.battery < this.chargeThreshold(world) + 0.05) this.tryCharge(world, z);
    } else if (z.type === 'refuge') {
      if (first) world.fireRule(this, RULE.R2);
      const isNew = this.learn(world, 'refuge', z.x, z.y, z.id, true);
      if (isNew) world.sendMessage(this, { kind: 'refuge', x: z.x, y: z.y, ref: z.id }, 'infrarrojo', null);
    } else if (z.type === 'target') {
      if (first) world.fireRule(this, RULE.R1);
      this.learn(world, 'target', z.x, z.y, z.id, true);
      if (!this.hasFood) {
        this.hasFood = true;
        this.foundLength = Math.max(200, this.tripLength);
        this.heading += Math.PI;
        this.desiredHeading = this.heading;
        this.wanderAngle = this.heading;
      }
    }
    if (z.type === 'nest' && this.hasFood) {
      world.tripCompleted(this);
      this.hasFood = false;
      this.heading += Math.PI;
      this.desiredHeading = this.heading;
      this.wanderAngle = this.heading;
    }
    if (z.type === 'nest' && !this.hasFood) {
      this.tripLength = 0;
      this.tripTime = 0;
    }
    if (first && z.type === 'hive') this.tripTime = 0;
  }

  tryCharge(world, z) {
    if (world.requestSlot(z, this)) {
      this.charging = z;
      this.negotiateTime = 0;
      return true;
    }
    if (world.opts.emotions && this.emotion === 'anger') {
      if (world.confront(this, z)) {
        this.charging = z;
        this.behavior = 'confront';
        return true;
      }
    }
    return false;
  }

  chargeStep(world, dt) {
    const z = this.charging;
    if (!z.active) {
      world.releaseSlot(this);
      return;
    }
    let amount = Math.min(0.24 * dt, 1 - this.battery);
    if (z.type === 'flower') {
      amount = Math.min(amount, z.nectar);
      z.nectar -= amount;
      if (z.nectar <= 0.001) world.depleteFlower(z);
    }
    this.battery += amount;
    if (this.battery >= 0.97) world.releaseSlot(this);
  }

  select(world, reactive) {
    const mode = this.mode(world);
    this.role = '';
    if (this.charging) {
      this.behavior = this.behavior === 'confront' && this.speed > 1 ? 'confront' : 'recharge';
      this.speedFrac = 0;
      return;
    }
    if (this.carrying && this.carryLogic(world)) return;
    if (reactive === 'robot' && this.speed > 0.35 * world.vmax && !CALM.has(this.behavior)) {
      const o = world.robots[this.sense.robot];
      const away = Math.atan2(this.y - o.y, this.x - o.x);
      this.desiredHeading = this.steer(world, away + this.side * 0.6);
      this.speedFrac = mode === 'reactive' ? 0.9 : 0.55;
      this.behavior = 'evade';
      return;
    }
    if (mode === 'reactive') return this.reactiveLayer(world);
    if (mode === 'cognitive') return this.cognitiveLayer(world);
    if (mode === 'imitative') return this.socialLayer(world);
    return this.neutralLayer(world);
  }

  needsCharge(world) {
    return this.battery < this.chargeThreshold(world);
  }

  reactiveLayer(world) {
    if (this.needsCharge(world)) {
      const k = this.bestKnown(world.scenario.chargerType);
      if (k) return this.seekCharge(world, 'reactive');
    }
    if (world.scenario.id === 'routes' && this.hasFood) return this.taskRoutes(world, 'reactive');
    const prey = this.sense.prey;
    if (prey && this.battery > 0.3) {
      world.fireRule(this, RULE.T);
      return this.goTo(world, prey.x, prey.y, 1, 'chase');
    }
    this.wander(world, 1, 'evade');
  }

  cognitiveLayer(world) {
    const critical = this.battery < 0.22;
    if (world.opts.emotions && this.emotion === 'rejection' && this.riskLevel > 0.45 && !critical) {
      if (this.seekRefuge(world)) return;
    }
    if (this.needsCharge(world)) return this.seekCharge(world, 'cognitive');
    this.task(world, 'cognitive');
  }

  socialLayer(world) {
    if (this.battery < 0.25) return this.seekCharge(world, 'imitative');
    if (world.time >= this.appropriateAt) {
      this.appropriateAt = world.time + 4;
      const type = { transport: 'object', routes: 'target', nectar: 'flower', hunt: 'prey' }[world.scenario.id];
      this.appropriate(world, type, 0.75);
    }
    this.task(world, 'imitative');
  }

  neutralLayer(world) {
    if (this.needsCharge(world)) return this.seekCharge(world, 'neutral');
    this.task(world, 'neutral');
  }

  task(world, mode) {
    if (world.scenario.id === 'transport') return this.taskTransport(world, mode);
    if (world.scenario.id === 'routes') return this.taskRoutes(world, mode);
    if (world.scenario.id === 'hunt') return this.taskHunt(world, mode);
    return this.taskNectar(world, mode);
  }

  carryLogic(world) {
    const ob = this.carrying;
    const t = world.time;
    if (this.battery < 0.25 || (world.opts.emotions && this.emotion === 'anger')) {
      world.detach(this);
      this.ignoreObjectUntil = t + 6;
      return false;
    }
    if (ob.moving) {
      this.behavior = 'carry';
      this.speedFrac = 0;
      this.waitTimer = this.waitLimit(world);
      return true;
    }
    this.behavior = 'wait';
    this.speedFrac = 0;
    this.waitTimer -= this.lastThinkDt;
    if (world.opts.pheromones && world.food) {
      const a = this.slot + (world.rng() - 0.5) * 1.2;
      const d = ob.r + 24 + world.rng() * 50;
      world.food.deposit(ob.x + Math.cos(a) * d, ob.y + Math.sin(a) * d, 0.9);
      world.fireRule(this, RULE.R6);
    }
    if (t >= this.nextHelp) {
      world.sendMessage(this, { kind: 'help', x: ob.x, y: ob.y, ref: ob.ref }, 'proximidad', 'joy');
      this.nextHelp = t + 6;
    }
    if (this.waitTimer <= 0) {
      world.detach(this);
      this.ignoreObjectUntil = t + 8;
      this.wanderAngle = Math.atan2(this.y - ob.y, this.x - ob.x);
      this.wanderTimer = 2;
      return false;
    }
    return true;
  }

  waitLimit(world) {
    if (!world.opts.emotions) return world.opts.waitLimit;
    if (this.emotion === 'joy') return world.opts.waitLimit * 1.3;
    if (this.emotion === 'sadness' || this.emotion === 'rejection') return world.opts.waitLimit * 0.75;
    return world.opts.waitLimit;
  }

  taskTransport(world, mode) {
    const s = this.sense;
    const t = world.time;
    const canHelp = mode !== 'reactive';
    if (s.object && canHelp && t >= this.ignoreObjectUntil && this.battery > 0.3) {
      const ob = s.object;
      world.fireRule(this, RULE.T);
      this.learn(world, 'object', ob.x, ob.y, ob.ref, true);
      const d = Math.hypot(ob.x - this.x, ob.y - this.y) - ob.r - this.r;
      if (d < 7 && ob.pushers.length < ob.maxPushers) {
        world.attach(this, ob);
        this.waitTimer = this.waitLimit(world);
        this.nextHelp = t + 1.5;
        this.target = null;
        this.behavior = ob.moving ? 'carry' : 'wait';
        this.speedFrac = 0;
        return;
      }
      this.goTo(world, ob.x, ob.y, 0.75, 'approach');
      return;
    }
    if (this.target && this.target.kind === 'object') {
      const d = Math.hypot(this.target.x - this.x, this.target.y - this.y);
      if (d < 26) {
        this.forget(world, 'object', this.target.x, this.target.y, this.target.ref);
        this.target = null;
      } else {
        this.goTo(world, this.target.x, this.target.y, 0.9, 'approach');
        return;
      }
    }
    if (mode === 'imitative') {
      if (s.pherMax >= world.pherHigh && t >= this.ignoreObjectUntil) return this.antennaWalk(world, world.food, 2, 0, null, 'trail', 0.9);
      if (this.follow(world, (o) => o.behavior === 'approach' || o.behavior === 'carry')) return;
    }
    if (mode === 'cognitive' && t >= this.ignoreObjectUntil) {
      let k = this.bestKnown('object');
      if (!k || t - k.t > 25) k = this.appropriate(world, 'object', 0.5);
      if (k) {
        this.target = { kind: 'object', x: k.x, y: k.y, ref: k.ref };
        this.goTo(world, k.x, k.y, 0.8, 'approach');
        return;
      }
    }
    this.wander(world, mode === 'imitative' ? 0.95 : 0.75, 'explore');
  }

  taskRoutes(world, mode) {
    const nest = world.nest;
    if (this.hasFood) {
      const alpha = mode === 'reactive' ? 0.3 : 1.5;
      return this.antennaWalk(world, world.home, alpha, 1.6, nest, 'home', 0.85);
    }
    let known = this.bestKnown('target');
    if (!known && mode === 'cognitive') known = this.appropriate(world, 'target', 0.5);
    const p = { imitative: [2, 0.3], cognitive: [1, 2], reactive: [0, 0], neutral: [1.2, 0.6] }[mode];
    const scent = world.opts.pheromones ? this.sense.pherMax : 0;
    if (scent < 0.15 && !(known && mode === 'cognitive')) return this.wander(world, mode === 'reactive' ? 1 : 0.85, 'explore');
    const behavior = scent >= world.pherHigh ? 'trail' : 'explore';
    this.antennaWalk(world, world.food, p[0], known ? p[1] : 0, known, behavior, mode === 'reactive' ? 1 : 0.85);
  }

  taskHunt(world, mode) {
    const s = this.sense;
    const t = world.time;
    const prey = s.prey;
    if (prey && this.battery > 0.3) {
      world.fireRule(this, RULE.T);
      this.learn(world, 'prey', prey.x, prey.y, prey.ref, true);
      this.target = null;
      if (t >= this.nextHelp) {
        world.sendMessage(this, { kind: 'prey', x: prey.x, y: prey.y, ref: prey.ref }, 'visión', 'joy');
        this.nextHelp = t + 4;
      }
      if (mode === 'cognitive') return this.intercept(world, prey);
      return this.encircle(world, prey);
    }
    if (this.target && this.target.kind === 'prey') {
      const d = Math.hypot(this.target.x - this.x, this.target.y - this.y);
      if (d < 80 || t - this.target.t > 10) this.target = null;
      else return this.goTo(world, this.target.x, this.target.y, 0.9, 'track');
    }
    if (mode !== 'cognitive' && world.opts.pheromones && s.pherMax >= world.pherHigh) return this.antennaWalk(world, world.food, 2, 0, null, 'trail', 0.9);
    if (mode === 'imitative' && this.follow(world, (o) => HUNTING.has(o.behavior))) return;
    if (mode === 'cognitive') {
      const seen = this.recentPrey(world);
      if (seen) return this.goTo(world, seen.x, seen.y, 0.8, 'track');
    }
    this.wander(world, mode === 'imitative' ? 0.95 : 0.75, 'explore');
  }

  encircle(world, prey) {
    const contact = prey.r + this.r + 3;
    const dx = this.x - prey.x;
    const dy = this.y - prey.y;
    const d = Math.hypot(dx, dy);
    const own = Math.atan2(dy, dx);
    const sep = (Math.PI * 2) / Math.max(3, prey.need);
    let push = 0;
    for (const o of prey.ring) {
      if (o.id === this.id) continue;
      const delta = wrapAngle(own - o.a);
      const gap = Math.abs(delta);
      if (gap < sep) push += (delta === 0 ? (this.id % 2 ? 1 : -1) : Math.sign(delta)) * (sep - gap);
    }
    const phi = own + Math.max(-0.9, Math.min(0.9, push * 0.6));
    const radius = Math.max(contact, Math.min(d - 35, d * 0.6));
    this.goTo(world, prey.x + Math.cos(phi) * radius, prey.y + Math.sin(phi) * radius, d < contact + 14 ? 0.55 : 0.95, 'encircle');
  }

  intercept(world, prey) {
    const d = Math.hypot(prey.x - this.x, prey.y - this.y);
    if (d < 90) return this.encircle(world, prey);
    const lead = Math.min(2, d / (world.vmax * 0.8));
    this.goTo(world, prey.x + prey.vx * lead, prey.y + prey.vy * lead, 0.85, 'intercept');
  }

  recentPrey(world) {
    let best = null;
    let bestD = Infinity;
    for (const e of world.memory.entries) {
      if (e.type !== 'prey' || e.confidence < 0.25 || world.time - e.seen > 10) continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    world.trace.hit(FLOW.MEM_CON, this.id);
    return best && bestD > 30 ? best : null;
  }

  taskNectar(world, mode) {
    const hive = world.hive;
    if (this.dance) {
      const d = Math.hypot(hive.x - this.x, hive.y - this.y);
      if (d < hive.r) {
        const f = this.dance;
        world.sendMessage(this, { kind: 'flower', x: f.x, y: f.y, ref: f.ref, quality: f.quality }, 'infrarrojo', 'sadness');
        this.dance = null;
        this.behavior = 'dance';
        this.speedFrac = 0.3;
        return;
      }
      this.role = 'exploradora';
      return this.goTo(world, hive.x, hive.y, 0.95, 'dance');
    }
    if (mode === 'imitative' || mode === 'neutral') {
      this.role = 'exploradora';
      const out = Math.atan2(this.y - hive.y, this.x - hive.x);
      return this.wander(world, 0.9, 'explore', out);
    }
    this.wander(world, mode === 'reactive' ? 1 : 0.7, mode === 'reactive' ? 'evade' : 'explore');
  }

  seekCharge(world, mode) {
    const type = world.scenario.chargerType;
    let k = this.bestKnown(type, world);
    if (!k && mode !== 'reactive') k = this.appropriate(world, type, 0.5);
    if (k) {
      const d = Math.hypot(k.x - this.x, k.y - this.y);
      const zone = world.zoneAt(k.x, k.y, type);
      if (d < 30 && !zone) {
        this.forget(world, type, k.x, k.y, k.ref);
        k = null;
      }
    }
    if (k) {
      const d = Math.hypot(k.x - this.x, k.y - this.y);
      const zone = world.zoneAt(k.x, k.y, type);
      if (zone && d < zone.r + 6 && !this.charging) {
        if (this.tryCharge(world, zone)) {
          this.behavior = 'recharge';
          this.speedFrac = 0;
          return;
        }
        this.negotiateTime += this.lastThinkDt;
        if (this.negotiateTime > 6) {
          this.bc.delete(`${type}:${Math.round(k.x / 40)}:${Math.round(k.y / 40)}`);
          this.negotiateTime = 0;
        }
        this.behavior = 'negotiate';
        this.speedFrac = 0.1;
        this.desiredHeading = this.heading + 0.4;
        return;
      }
      if (world.scenario.id === 'nectar') this.role = 'empleada';
      if (world.scenario.id === 'routes') return this.antennaWalk(world, world.home, 1.2, 1.8, k, 'seek', 0.85);
      return this.goTo(world, k.x, k.y, 0.85, 'seek');
    }
    if (world.scenario.id === 'nectar' && mode !== 'reactive') return this.observe(world);
    this.wander(world, 0.8, 'seek');
  }

  observe(world) {
    const hive = world.hive;
    const t = world.time;
    this.role = 'observadora';
    if (!this.observing && t < this.observeUntil) return this.wander(world, 0.8, 'seek');
    const d = Math.hypot(hive.x - this.x, hive.y - this.y);
    if (d > hive.r * 0.75) {
      this.observing = false;
      return this.goTo(world, hive.x, hive.y, 0.85, 'seek');
    }
    if (!this.observing) {
      this.observing = true;
      this.observeUntil = t + 14;
    }
    if (t > this.observeUntil) {
      this.observing = false;
      this.observeUntil = t + 8;
      return this.wander(world, 0.8, 'seek');
    }
    this.behavior = 'observe';
    this.speedFrac = 0.05;
    this.desiredHeading = this.heading + 0.2;
  }

  seekRefuge(world) {
    let k = this.bestKnown('refuge');
    if (!k) k = this.appropriate(world, 'refuge', 0.5);
    if (!k) return false;
    const d = Math.hypot(k.x - this.x, k.y - this.y);
    const zone = world.zoneAt(k.x, k.y, 'refuge');
    if (zone && d < zone.r * 0.7) {
      this.refugeTime += this.lastThinkDt;
      this.behavior = 'refuge';
      this.speedFrac = 0.05;
      return true;
    }
    this.refugeTime = 0;
    this.goTo(world, k.x, k.y, 0.8, 'refuge');
    return true;
  }

  follow(world, predicate) {
    if (this.followTimer > 0 && this.leader >= 0) {
      const o = world.robots[this.leader];
      if (o && predicate(o)) {
        this.goTo(world, o.x, o.y, 0.9, 'follow');
        return true;
      }
    }
    for (const j of this.sense.neighbors) {
      const o = world.robots[j];
      if (!predicate(o)) continue;
      this.leader = j;
      this.followTimer = 2.5;
      this.interactionAcc += 0.06;
      this.bi.push({ leader: j, behavior: o.behavior, t: world.time });
      if (this.bi.length > 12) this.bi.shift();
      this.goTo(world, o.x, o.y, 0.9, 'follow');
      return true;
    }
    return false;
  }

  goTo(world, x, y, speedFrac, behavior) {
    const a = Math.atan2(y - this.y, x - this.x);
    this.desiredHeading = this.steer(world, a);
    this.speedFrac = speedFrac;
    this.behavior = behavior;
  }

  wander(world, speedFrac, behavior, bias = null) {
    this.wanderTimer -= this.lastThinkDt;
    if (this.wanderTimer <= 0) {
      let a = this.heading + (world.rng() - 0.5) * 1.8;
      if (bias !== null) a = a + wrapAngle(bias - a) * 0.35;
      this.wanderAngle = a;
      this.wanderTimer = 1 + world.rng() * 2;
    }
    const chosen = this.steer(world, this.wanderAngle);
    if (Math.abs(wrapAngle(chosen - this.wanderAngle)) > 0.6) this.wanderAngle = chosen;
    this.desiredHeading = chosen;
    this.speedFrac = speedFrac;
    this.behavior = behavior;
  }

  antennaWalk(world, grid, alpha, beta, goal, behavior, speedFrac) {
    const L = this.r * 2.5 + 12;
    const weights = [0, 0, 0];
    let total = 0;
    const goalAngle = goal ? Math.atan2(goal.y - this.y, goal.x - this.x) : 0;
    for (let k = 0; k < 3; k++) {
      const a = this.heading + ANTENNAE[k];
      const px = this.x + Math.cos(a) * L;
      const py = this.y + Math.sin(a) * L;
      if (world.blocked(px, py, this.r)) continue;
      const tau = world.opts.pheromones && grid ? grid.sample(px, py) : 0;
      const eta = goal ? 1 + Math.cos(wrapAngle(goalAngle - a)) : 1;
      let w = Math.pow(tau + 0.05, alpha) * Math.pow(eta + 0.05, beta);
      if (k === 1) w *= 1.6;
      weights[k] = w;
      total += w;
    }
    let chosen = this.heading;
    if (total > 0) {
      let pick = world.rng() * total;
      for (let k = 0; k < 3; k++) {
        pick -= weights[k];
        if (pick <= 0) {
          chosen = this.heading + ANTENNAE[k];
          break;
        }
      }
    }
    if (world.rng() < 0.06) chosen += (world.rng() - 0.5) * 1.6;
    this.desiredHeading = this.steer(world, chosen);
    this.speedFrac = speedFrac;
    this.behavior = behavior;
  }

  steer(world, desired) {
    const L = Math.max(this.r * 3.2, 26);
    for (const off of PROBES) {
      for (const sign of off === 0 ? [1] : [this.side, -this.side]) {
        const a = desired + off * sign;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        if (world.blocked(this.x + ca * L, this.y + sa * L, this.r) || world.blocked(this.x + ca * L * 0.5, this.y + sa * L * 0.5, this.r)) continue;
        return a;
      }
    }
    return desired + Math.PI;
  }

  move(world, dt) {
    if (this.carrying) return;
    const fe = this.factor(world);
    const maxTurn = 5 * fe * dt;
    const d = wrapAngle(this.desiredHeading - this.heading);
    this.heading = wrapAngle(this.heading + (d > maxTurn ? maxTurn : d < -maxTurn ? -maxTurn : d));
    const target = world.vmax * this.speedFrac * fe * (this.depleted ? 0.3 : 1);
    this.speed += (target - this.speed) * Math.min(1, dt * 6);
    const step = this.speed * dt;
    this.x += Math.cos(this.heading) * step;
    this.y += Math.sin(this.heading) * step;
    this.tripLength += step;
    if (world.scenario.id === 'routes' && world.opts.pheromones && step > 0) {
      if (this.hasFood) world.food.deposit(this.x, this.y, (world.opts.q / this.foundLength) * step);
      else if (this.tripTime < 40) world.home.deposit(this.x, this.y, 0.05 * (1 - this.tripTime / 40) * step);
    }
    if (world.preys.length && world.opts.pheromones && step > 0 && HUNTING.has(this.behavior)) world.food.deposit(this.x, this.y, 0.6 * step);
  }
}
