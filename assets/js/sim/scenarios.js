function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export const SCENARIOS = {
  transport: {
    id: 'transport',
    label: 'Transporte cooperativo',
    short: 'Transporte',
    inspiration: 'hormigas',
    sections: '4.1.1 · 4.2.1.2 · 4.3.3.2',
    goal: 'Transportar el objeto al nido',
    chargerType: 'charger',
    drain: 1,
    summary:
      'Un objeto pesado solo se mueve si lo empujan varios robots a la vez. Quien lo encuentra intenta moverlo; si no puede, espera, deja marcas y pide ayuda a los robots alegres. Nadie coordina: el transporte emerge.',
    build(world) {
      world.addZone({ type: 'nest', label: 'Nido', x: 110, y: 380, r: 74 });
      world.addZone({ type: 'charger', label: 'Carga', x: 610, y: 84, r: 34, capacity: 4 });
      world.addZone({ type: 'charger', label: 'Carga', x: 660, y: 680, r: 34, capacity: 4 });
      world.addZone({ type: 'refuge', label: 'Refugio', x: 1110, y: 110, r: 44 });
      world.addObstacle({ x: 330, y: 150, w: 130, h: 22 });
      world.addObstacle({ x: 330, y: 590, w: 130, h: 22 });
      world.addObstacle({ x: 830, y: 300, w: 22, h: 170 });
      world.addObstacle({ x: 960, y: 560, w: 130, h: 22 });
      const n = world.opts.count;
      const objects = clamp(Math.floor(n / 40) + 1, 1, 6);
      const need = clamp(Math.round(n / 16), 3, 6);
      for (let i = 0; i < objects; i++) world.addObject(need);
    },
    spawn(world) {
      return world.randomFreePoint(20);
    }
  },
  routes: {
    id: 'routes',
    label: 'Búsqueda de rutas',
    short: 'Rutas',
    inspiration: 'hormigas',
    sections: '4.1.2 · ecuaciones 2.1 y 2.2',
    goal: 'Encontrar la ruta más corta al alimento',
    chargerType: 'nest',
    drain: 0.6,
    evaporation: 0.06,
    homeEvaporation: 0.05,
    summary:
      'Los robots salen del nido sin mapa. Al volver con alimento depositan feromona en proporción a Q/L: los viajes cortos dejan más. La feromona se evapora, el rastro se refuerza y el paso corto del muro acaba con más feromona que el largo.',
    build(world) {
      world.addZone({ type: 'nest', label: 'Nido', x: 110, y: 380, r: 62, capacity: Infinity, charger: true });
      world.addZone({ type: 'target', label: 'Alimento', x: 1090, y: 380, r: 50 });
      world.addObstacle({ x: 410, y: 0, w: 22, h: 300 });
      world.addObstacle({ x: 410, y: 372, w: 22, h: 200 });
      world.addObstacle({ x: 770, y: 210, w: 22, h: 550 });
      world.addObstacle({ x: 560, y: 110, w: 70, h: 70 });
      world.addObstacle({ x: 930, y: 540, w: 80, h: 80 });
      world.addObstacle({ x: 230, y: 610, w: 90, h: 24 });
    },
    spawn(world) {
      const a = world.rng() * Math.PI * 2;
      const d = 20 + world.rng() * 55;
      return [110 + Math.cos(a) * d, 380 + Math.sin(a) * d];
    }
  },
  nectar: {
    id: 'nectar',
    label: 'Recolección de néctar',
    short: 'Néctar',
    inspiration: 'abejas',
    sections: '4.2.1.3 · 4.3.3.1',
    goal: 'Recolectar néctar (recargar energía)',
    chargerType: 'flower',
    drain: 1.2,
    summary:
      'Las flores son fuentes de recarga escondidas que se agotan y reaparecen. Las exploradoras alegres las buscan y vuelven a la colmena a comunicarlas a los robots tristes, que esperan allí. Con AR2P el mensaje solo va a quien lo necesita.',
    build(world) {
      world.addZone({ type: 'hive', label: 'Colmena', x: 300, y: 380, r: 74 });
      world.addZone({ type: 'refuge', label: 'Refugio', x: 300, y: 96, r: 40 });
      world.addObstacle({ x: 700, y: 190, w: 26, h: 150 });
      world.addObstacle({ x: 860, y: 520, w: 150, h: 26 });
      const n = world.opts.count;
      const flowers = clamp(4 + Math.floor(n / 20), 4, 16);
      for (let i = 0; i < flowers; i++) world.addFlower();
    },
    spawn(world) {
      const a = world.rng() * Math.PI * 2;
      const d = 20 + world.rng() * 60;
      return [300 + Math.cos(a) * d, 380 + Math.sin(a) * d];
    }
  },
  hunt: {
    id: 'hunt',
    label: 'Cacería cooperativa',
    short: 'Cacería',
    inspiration: 'lobos',
    sections: '1.7 · 1.8 · 7.1',
    tag: 'extensión · lobos · secciones 1.7, 1.8 y 7.1',
    goal: 'Capturar las presas en grupo',
    chargerType: 'charger',
    drain: 1,
    evaporation: 1.5,
    summary:
      'Extensión: la tesis cita la cacería cooperativa (1.7 y 1.8) y define la persecución (7.1), pero no la verifica. Las presas huyen y se cansan. Quien ve una presa la persigue y avisa a los alegres; cada robot se abre hacia el hueco libre y el cerco emerge sin que nadie reparta posiciones.',
    build(world) {
      const n = world.opts.count;
      const capacity = clamp(Math.round(n / 25), 4, 12);
      world.addZone({ type: 'charger', label: 'Carga', x: 600, y: 380, r: 34, capacity });
      world.addZone({ type: 'charger', label: 'Carga', x: 1110, y: 680, r: 34, capacity });
      world.addZone({ type: 'refuge', label: 'Refugio', x: 90, y: 90, r: 44 });
      world.addObstacle({ x: 300, y: 200, w: 160, h: 22 });
      world.addObstacle({ x: 300, y: 540, w: 160, h: 22 });
      world.addObstacle({ x: 760, y: 140, w: 22, h: 160 });
      world.addObstacle({ x: 760, y: 460, w: 22, h: 160 });
      world.addObstacle({ x: 980, y: 360, w: 120, h: 22 });
      const preys = clamp(Math.floor(n / 50) + 1, 1, 5);
      const need = clamp(Math.round(n / 20), 3, 4);
      for (let i = 0; i < preys; i++) world.addPrey(need);
    },
    spawn(world) {
      return world.randomFreePoint(20);
    }
  }
};
