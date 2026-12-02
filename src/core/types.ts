/**
 * Mission Control — shared domain types.
 * Everything in src/core is pure TypeScript with no React / DOM dependency so the
 * exact same rules can run in the browser (solo play) and on the server (team play).
 */

export type Difficulty = 'cadet' | 'engineer' | 'director';

export type RoleId = 'architect' | 'engineer' | 'science' | 'flight';

export type Phase = 'brief' | 'orbit' | 'bus' | 'payload' | 'ops' | 'review' | 'flight' | 'debrief';

export type ScienceCategory =
  | 'imaging'
  | 'spectroscopy'
  | 'atmosphere'
  | 'particles'
  | 'fields'
  | 'radar'
  | 'gravity'
  | 'astro'
  | 'relay';

export type BusSlot =
  | 'structure'
  | 'array'
  | 'battery'
  | 'adcs'
  | 'computer'
  | 'comms'
  | 'propulsion'
  | 'thermal';

export type OrbitClass = 'leo' | 'meo' | 'geo' | 'heo' | 'lunar' | 'deep' | 'mars';

export interface Orbit {
  id: string;
  name: string;
  short: string;
  klass: OrbitClass;
  altitudeKm: number;
  /** One-way distance used for the link budget. */
  rangeKm: number;
  /** Fraction of the orbit spent in sunlight (drives solar power). */
  sunlight: number;
  /** Longest continuous eclipse, hours (drives battery sizing). */
  eclipseHours: number;
  /** 0..1 radiation severity — rad-hard parts and shielding matter here. */
  radiation: number;
  /** Atmospheric drag / decay pressure, 0..1 — shortens life without propulsion. */
  decay: number;
  /** Multiplier applied to a launcher's LEO payload capacity. */
  capacityFactor: number;
  /** Fraction of the target body that can be observed over a month, 0..1. */
  coverage: number;
  /** Average hours between observations of the same target. */
  revisitHours: number;
  /** Minutes per day a single ground station can see the spacecraft. */
  passMinutes: number;
  /** One-way light time, seconds. */
  lightDelaySec: number;
  /** Delta-v needed for station keeping, m/s per year. */
  stationKeeping: number;
  /** Per-category science efficiency in this orbit. */
  fit: Partial<Record<ScienceCategory, number>>;
  blurb: string;
  teach: string;
  pros: string[];
  cons: string[];
}

export interface Launcher {
  id: string;
  name: string;
  family: string;
  /** Payload to a 400 km LEO, kg. Other destinations scale by orbit.capacityFactor. */
  leoCapacityKg: number;
  costM: number;
  reliability: number;
  /** Extra months of schedule waiting for a slot. */
  scheduleMonths: number;
  maxClass: OrbitClass[];
  /** If set, the ride is only offered to this orbit. */
  lockedOrbit?: string;
  blurb: string;
  teach: string;
}

export interface BusPart {
  id: string;
  slot: BusSlot;
  name: string;
  tier: 1 | 2 | 3;
  massKg: number;
  /** Watts drawn continuously (negative for generators). */
  powerW: number;
  costM: number;
  /** Watts produced at 1 AU in full sun (arrays / RTG). */
  genW?: number;
  /** True if output does not depend on sunlight. */
  sunIndependent?: boolean;
  batteryWh?: number;
  /** Pointing accuracy in degrees (smaller = better). */
  pointingDeg?: number;
  /** Onboard processing: fraction of raw data that can be discarded safely. */
  processing?: number;
  /** Mbps at the system's reference range. */
  linkMbps?: number;
  /** Range at which full rate is delivered, km. */
  linkRangeKm?: number;
  /** Fraction of passes lost to weather (optical links). */
  weatherLoss?: number;
  deltaV?: number;
  /** Extra watts consumed while thrusting. */
  thrustW?: number;
  /** 0..1 how well the part survives radiation. */
  radTolerance?: number;
  /** 0..1 thermal protection quality. */
  thermal?: number;
  /** 0..1 contribution to spacecraft reliability. */
  quality: number;
  /** Max instrument mass this structure can carry. */
  payloadLimitKg?: number;
  requires?: string[];
  blurb: string;
  teach: string;
}

export interface Instrument {
  id: string;
  name: string;
  category: ScienceCategory;
  tier: 1 | 2 | 3;
  massKg: number;
  powerW: number;
  costM: number;
  /** Gigabytes of raw data per day at full duty cycle. */
  dataGB: number;
  /** Science points per day at full duty cycle in a perfectly matched orbit. */
  science: number;
  /** Fraction of the day the instrument can realistically operate. */
  duty: number;
  needsPointingDeg?: number;
  needsCryo?: boolean;
  needsBoom?: boolean;
  onlyClasses?: OrbitClass[];
  blurb: string;
  teach: string;
}

export interface GroundNetwork {
  id: string;
  name: string;
  costPerYearM: number;
  setupCostM: number;
  /** Multiplier on daily contact minutes. */
  contactFactor: number;
  deepSpace: boolean;
  blurb: string;
  teach: string;
}

export interface Scenario {
  id: string;
  name: string;
  tagline: string;
  agency: string;
  emoji: string;
  /** Target science points per category to call the objective met. */
  targets: Partial<Record<ScienceCategory, number>>;
  budgetM: number;
  minLifetimeYears: number;
  maxLifetimeYears: number;
  requiredClasses?: OrbitClass[];
  minCoverage?: number;
  maxRevisitHours?: number;
  maxPointingDeg?: number;
  difficultyNote: string;
  brief: string;
  goals: string[];
  teach: string;
  accent: string;
}

export interface OpsPlan {
  network: string;
  staffing: 'lean' | 'standard' | 'round-the-clock';
  /** Percent of the budget spent on testing / qualification. */
  testingPct: number;
  /** Percent of the budget held back as an in-flight contingency reserve. */
  reservePct: number;
  dataPolicy: 'raw' | 'balanced' | 'curated';
  lifetimeYears: number;
}

export interface Design {
  scenarioId: string;
  difficulty: Difficulty;
  missionName: string;
  orbitId: string | null;
  launcherId: string | null;
  bus: Record<BusSlot, string | null>;
  instruments: string[];
  ops: OpsPlan;
}

export interface Player {
  id: string;
  name: string;
  role: RoleId;
  color: string;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
  joinedAt: number;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  color: string;
  text: string;
  at: number;
  kind: 'chat' | 'system';
}

/* ------------------------------------------------------------------ */
/* Derived engineering                                                  */
/* ------------------------------------------------------------------ */

export interface CheckResult {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  teach: string;
  role: RoleId;
}

export interface Derived {
  massKg: number;
  busMassKg: number;
  payloadMassKg: number;
  capacityKg: number;
  massMarginPct: number;
  powerGenW: number;
  powerLoadW: number;
  powerMarginW: number;
  powerMarginPct: number;
  batteryWh: number;
  batteryNeedWh: number;
  batteryOk: boolean;
  dataGenGB: number;
  downlinkGB: number;
  dataMarginGB: number;
  returnedFraction: number;
  linkMbps: number;
  contactMinutes: number;
  pointingDeg: number;
  costBuildM: number;
  costLaunchM: number;
  costOpsM: number;
  costTestingM: number;
  costReserveM: number;
  costTotalM: number;
  budgetM: number;
  budgetLeftM: number;
  sciencePerDay: number;
  scienceByCategory: Record<ScienceCategory, number>;
  reliability: number;
  launchSuccess: number;
  deltaVHave: number;
  deltaVNeed: number;
  scheduleMonths: number;
  coverage: number;
  revisitHours: number;
  checks: CheckResult[];
  ready: boolean;
  blockers: number;
  warnings: number;
  objectiveFit: number;
  payloadLimitKg: number;
}

/* ------------------------------------------------------------------ */
/* Flight simulation                                                    */
/* ------------------------------------------------------------------ */

export interface SimEventOption {
  id: string;
  label: string;
  detail: string;
  costM: number;
  /** Multiplier applied to science output while the response is in effect. */
  scienceFactor: number;
  healthDelta: number;
  riskDelta: number;
  downtimeMonths: number;
  requiresReserve: boolean;
  /** 0..1 — how sound this engineering judgement was, used for the decision score. */
  wisdom: number;
}

export interface SimEventDef {
  id: string;
  title: string;
  narrative: string;
  severity: 'info' | 'warning' | 'critical';
  /** Relative likelihood weight. */
  weight: number;
  /** Conditions expressed as tags evaluated by the simulator. */
  when: string[];
  teach: string;
  options: SimEventOption[];
}

export interface ActiveEvent {
  defId: string;
  month: number;
  resolved: boolean;
  chosenOption?: string;
}

export interface SimLogEntry {
  month: number;
  kind: 'info' | 'science' | 'event' | 'decision' | 'failure' | 'milestone';
  text: string;
}

export interface SimState {
  seed: number;
  month: number;
  totalMonths: number;
  status: 'idle' | 'launching' | 'cruise' | 'operating' | 'complete' | 'failed';
  health: number;
  reserveM: number;
  spentM: number;
  scienceBank: Record<ScienceCategory, number>;
  dataReturnedGB: number;
  dataLostGB: number;
  backlogGB: number;
  log: SimLogEntry[];
  history: { month: number; science: number; health: number; power: number; data: number }[];
  pendingEvent: ActiveEvent | null;
  pastEvents: ActiveEvent[];
  launchOutcome: 'success' | 'partial' | 'failure' | null;
  failureReason: string | null;
  anomalies: number;
  decisionsMade: number;
  goodDecisions: number;
  cruiseMonths: number;
  milestones: string[];
}

export interface ScoreLine {
  id: string;
  label: string;
  points: number;
  max: number;
  detail: string;
}

export interface MissionReport {
  total: number;
  grade: string;
  title: string;
  lines: ScoreLine[];
  badges: { id: string; name: string; detail: string; icon: string }[];
  objectiveResults: {
    category: ScienceCategory;
    target: number;
    achieved: number;
    pct: number;
    met: boolean;
  }[];
  objectivesMet: number;
  objectivesTotal: number;
  summary: string;
  lessons: string[];
  strengths: string[];
}

export interface RoomState {
  code: string;
  mode: 'solo' | 'team';
  sandbox: boolean;
  /** When set, the objective, difficulty and random seed are fixed for fair competition. */
  challenge: import('./challenge').Challenge | null;
  hostId: string;
  players: Player[];
  phase: Phase;
  design: Design;
  sim: SimState | null;
  chat: ChatMessage[];
  createdAt: number;
  revision: number;
  /** Roles that have signed off on the current design revision. */
  lockedIn: RoleId[];
  /** When true (team play) each design area can only be edited by its owning role. */
  strictRoles: boolean;
  report: MissionReport | null;
}

export type Action =
  | { type: 'setName'; playerId: string; name: string }
  | { type: 'setRole'; playerId: string; role: RoleId }
  | { type: 'patchDesign'; playerId: string; patch: Partial<Design> }
  | { type: 'setBus'; playerId: string; slot: BusSlot; partId: string | null }
  | { type: 'toggleInstrument'; playerId: string; instrumentId: string }
  | { type: 'setOps'; playerId: string; patch: Partial<OpsPlan> }
  | { type: 'setPhase'; playerId: string; phase: Phase }
  | { type: 'lockIn'; playerId: string; value: boolean }
  | { type: 'chat'; playerId: string; text: string }
  | { type: 'startMission'; playerId: string }
  | { type: 'advance'; playerId: string; months?: number }
  | { type: 'resolveEvent'; playerId: string; optionId: string }
  | { type: 'restart'; playerId: string }
  | { type: 'newDesign'; playerId: string }
  | { type: 'loadDesign'; playerId: string; design: Design }
  | { type: 'setStrictRoles'; playerId: string; value: boolean };

export interface LeaderboardEntry {
  id: string;
  missionName: string;
  scenarioId: string;
  scenarioName: string;
  difficulty: Difficulty;
  score: number;
  grade: string;
  teamSize: number;
  crew: string[];
  sandbox: boolean;
  /** Set when the mission was flown as a competitive challenge. */
  challengeCode?: string;
  at: number;
}
