export const FLOW = {
  ENV_PER: 0,
  PER_CON: 1,
  PER_AFF: 2,
  PER_INT: 3,
  INT_ACT: 4,
  INT_MSG: 5,
  AR2P_MSG: 6,
  MSG_CH: 7,
  CH_ENV: 8,
  ACT_CON: 9,
  AFF_SEL: 10,
  LAY_SEL: 11,
  SEL_ACT: 12,
  ACT_ENV: 13,
  CON_MEM: 14,
  MEM_CON: 15,
  AFF_MEM: 16,
  MEM_AR2P: 17,
  MEM_AGG: 18
};

export const FLOW_COUNT = 19;

export class Trace {
  constructor() {
    this.global = new Float64Array(FLOW_COUNT);
    this.focus = new Float64Array(FLOW_COUNT);
    this.focusId = -1;
    this.rules = new Float64Array(10);
    this.focusRules = new Float64Array(10);
  }

  hit(flow, robotId, n = 1) {
    this.global[flow] += n;
    if (robotId === this.focusId) this.focus[flow] += n;
  }

  rule(index, robotId) {
    this.rules[index] += 1;
    if (robotId === this.focusId) this.focusRules[index] += 1;
  }

  setFocus(id) {
    this.focusId = id;
    this.focus.fill(0);
    this.focusRules.fill(0);
  }
}
