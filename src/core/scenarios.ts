import type { Scenario, Difficulty, RoleId } from './types';

export const SCENARIOS: Scenario[] = [
  {
    id: 'wildfire',
    name: 'Wildfire Rapid Response',
    tagline: 'See the fire before it spreads',
    agency: 'Civil Protection Agency',
    emoji: '🔥',
    targets: { imaging: 470, atmosphere: 1390 },
    budgetM: 185,
    minLifetimeYears: 2,
    maxLifetimeYears: 5,
    requiredClasses: ['leo'],
    minCoverage: 0.8,
    maxRevisitHours: 14,
    difficultyNote: 'Best starting mission — a small satellite in low Earth orbit.',
    brief:
      'Fire seasons are getting longer. Your agency needs a satellite that can spot new ignitions and map burn scars, with images delivered quickly enough to be useful to crews on the ground. It must cover the whole globe and revisit any point at least twice a day.',
    goals: [
      'Return at least 470 points of imaging science',
      'Return at least 1,390 points of atmospheric science',
      'Global coverage of 80% or better',
      'Revisit any target within 14 hours',
      'Operate for at least 2 years',
    ],
    teach:
      'This is a classic small-satellite mission: modest instruments in a sun-synchronous orbit. The interesting trade is data volume versus downlink — cameras make far more data than a cheap radio can send home.',
    accent: '#fb923c',
  },
  {
    id: 'climate',
    name: 'Climate Watch Observatory',
    tagline: 'Measure the ice, the ocean and the air',
    agency: 'Earth Science Directorate',
    emoji: '🧊',
    targets: { imaging: 700, atmosphere: 2740, gravity: 1720 },
    budgetM: 580,
    minLifetimeYears: 4,
    maxLifetimeYears: 8,
    requiredClasses: ['leo', 'meo', 'geo'],
    minCoverage: 0.9,
    difficultyNote: 'Three instrument families must fit on one spacecraft.',
    brief:
      'Ice sheets are losing mass and nobody can agree on how fast. Build an observatory that images the poles, sounds the atmosphere, and measures ice height precisely enough to detect centimetre-scale change over years. Long life is essential — climate records need continuity.',
    goals: [
      'Imaging ≥ 700, Atmosphere ≥ 2,740, Geodesy ≥ 1,720 points',
      'Coverage of 90% or better including the poles',
      'Operate for at least 4 years',
      'Keep the mission inside the budget',
    ],
    teach:
      'Three instrument families compete for mass, power and downlink at once. There is no single right answer: a big spacecraft on a heavy rocket, or a lean one with clever onboard processing, can both succeed.',
    accent: '#22d3ee',
  },
  {
    id: 'lunar-ice',
    name: 'Lunar Ice Hunter',
    tagline: 'Find water at the south pole',
    agency: 'Lunar Exploration Program',
    emoji: '🌗',
    targets: { spectroscopy: 940, imaging: 630, gravity: 910 },
    budgetM: 440,
    minLifetimeYears: 1,
    maxLifetimeYears: 4,
    requiredClasses: ['lunar'],
    difficultyNote: 'Getting there is half the problem — only 30% of launch capacity survives.',
    brief:
      'Permanently shadowed craters at the lunar south pole may hold billions of tonnes of water ice — propellant, drinking water and oxygen for future crews. Map it. You need a neutron spectrometer to detect buried hydrogen, a camera to map the terrain, and gravity data to understand the basin.',
    goals: [
      'Spectroscopy ≥ 940, Imaging ≥ 630, Geodesy ≥ 910 points',
      'Reach and hold a lunar polar orbit',
      'Survive at least 1 year of operations',
      'Carry enough delta-v for lunar orbit maintenance',
    ],
    teach:
      'Lunar orbits are unstable because of mass concentrations under the surface. Without propulsion the spacecraft crashes. The launch vehicle also delivers only 30% of its LEO capacity to the Moon.',
    accent: '#cbd5e1',
  },
  {
    id: 'space-weather',
    name: 'Space Weather Sentinel',
    tagline: 'Warn Earth before the storm hits',
    agency: 'Space Environment Center',
    emoji: '☀️',
    targets: { particles: 3650, fields: 1530 },
    budgetM: 415,
    minLifetimeYears: 4,
    maxLifetimeYears: 8,
    requiredClasses: ['meo', 'geo', 'heo', 'deep'],
    difficultyNote: 'Radiation is the enemy — your own instruments prove it.',
    brief:
      'A severe solar storm can knock out power grids, satellites and GPS in minutes. Fly a sentinel that measures the solar wind and magnetic fields continuously, far enough from Earth to give real warning. It must survive the very storms it is watching.',
    goals: [
      'Particles ≥ 3,650 and Fields ≥ 1,530 science points',
      'Fly outside low Earth orbit\'s magnetic shelter',
      'Survive 4 years in a high-radiation environment',
      'Keep operating through at least one major solar storm',
    ],
    teach:
      'Space weather missions live in the radiation belts or the open solar wind. Radiation-hardened parts and shielding cost mass and money, but a cheap computer here will reboot every time the Sun sneezes.',
    accent: '#fbbf24',
  },
  {
    id: 'cosmic',
    name: 'Cosmic Origins Observatory',
    tagline: 'Look back to the first galaxies',
    agency: 'Astrophysics Division',
    emoji: '🔭',
    targets: { astro: 6230, spectroscopy: 2120 },
    budgetM: 1045,
    minLifetimeYears: 5,
    maxLifetimeYears: 10,
    requiredClasses: ['deep', 'geo'],
    maxPointingDeg: 0.005,
    difficultyNote: 'Flagship class. Pointing, cooling and patience all matter.',
    brief:
      'The first galaxies formed within a few hundred million years of the Big Bang. Their light arrives as faint infrared, which Earth\'s atmosphere and warm telescopes completely swamp. Build a cold, extremely stable observatory and stare for years.',
    goals: [
      'Astrophysics ≥ 6,230 and Spectroscopy ≥ 2,120 points',
      'Pointing stability of 0.005° or better',
      'Cryogenic cooling for the detectors',
      'Operate for at least 5 years',
    ],
    teach:
      'A flagship observatory is a chain of dependencies: the telescope needs cryogenic cooling, which needs power, which needs big arrays, which need mass, which needs a heavy launcher and a distant stable orbit.',
    accent: '#c084fc',
  },
  {
    id: 'mars-relay',
    name: 'Mars Relay & Recon',
    tagline: 'Be the link between two worlds',
    agency: 'Mars Exploration Program',
    emoji: '🔴',
    targets: { relay: 1920, imaging: 1360, atmosphere: 2000 },
    budgetM: 905,
    minLifetimeYears: 4,
    maxLifetimeYears: 8,
    requiredClasses: ['mars'],
    difficultyNote: 'The hardest flight: cruise, insertion burn, and a 4-minute light delay.',
    brief:
      'Two rovers are driving on Mars and their aging relay orbiter is failing. Replace it: carry a relay transponder to return their data, a camera to scout landing sites, and instruments to track dust storms. Everything must survive a months-long cruise and a must-work orbit insertion burn.',
    goals: [
      'Relay ≥ 1,920, Imaging ≥ 1,360, Atmosphere ≥ 2,000 points',
      'Successfully insert into Mars orbit',
      'Return data across interplanetary distance for 4 years',
      'Handle emergencies autonomously — Earth is minutes away',
    ],
    teach:
      'Interplanetary missions are dominated by distance: sunlight is 43% as strong, the radio link is millions of times weaker, and help takes minutes to arrive. Autonomy and margin are everything.',
    accent: '#f87171',
  },
];

export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];

export interface DifficultyConfig {
  id: Difficulty;
  name: string;
  tagline: string;
  budgetFactor: number;
  eventRate: number;
  severityFactor: number;
  maxTier: 1 | 2 | 3;
  marginForgiveness: number;
  scienceFactor: number;
  teach: string;
  color: string;
}

export const DIFFICULTIES: DifficultyConfig[] = [
  {
    id: 'cadet',
    name: 'Cadet',
    tagline: 'Beginner / youth',
    budgetFactor: 1.45,
    eventRate: 0.45,
    severityFactor: 0.6,
    maxTier: 3,
    marginForgiveness: 0.12,
    scienceFactor: 1.15,
    teach: 'Generous budget, gentle anomalies and clear guidance. Designed for first-time mission designers.',
    color: '#34d399',
  },
  {
    id: 'engineer',
    name: 'Engineer',
    tagline: 'Intermediate',
    budgetFactor: 1,
    eventRate: 1,
    severityFactor: 1,
    maxTier: 3,
    marginForgiveness: 0.04,
    scienceFactor: 1,
    teach: 'Realistic budgets and a realistic rate of surprises. The intended experience.',
    color: '#38bdf8',
  },
  {
    id: 'director',
    name: 'Flight Director',
    tagline: 'Expert',
    budgetFactor: 0.78,
    eventRate: 1.6,
    severityFactor: 1.35,
    maxTier: 3,
    marginForgiveness: 0,
    scienceFactor: 0.92,
    teach: 'Tight money, hostile space, and no forgiveness for thin margins. For teams who want to be tested.',
    color: '#f472b6',
  },
];

export const difficultyConfig = (id: Difficulty) => DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];

export interface RoleMeta {
  id: RoleId;
  name: string;
  short: string;
  color: string;
  icon: string;
  owns: string;
  phases: string[];
  teach: string;
}

export const ROLES: RoleMeta[] = [
  {
    id: 'architect',
    name: 'Mission Architect',
    short: 'Architect',
    color: '#38bdf8',
    icon: 'target',
    owns: 'Objective, orbit and launch vehicle',
    phases: ['brief', 'orbit'],
    teach: 'Decides what the mission is for, where it flies and how it gets there. Every other decision inherits these choices.',
  },
  {
    id: 'engineer',
    name: 'Spacecraft Engineer',
    short: 'Engineer',
    color: '#fbbf24',
    icon: 'wrench',
    owns: 'Bus, power, structure, thermal and propulsion',
    phases: ['bus'],
    teach: 'Builds the vehicle that carries the science. Owns mass, power and reliability.',
  },
  {
    id: 'science',
    name: 'Science Lead',
    short: 'Science',
    color: '#a78bfa',
    icon: 'flask',
    owns: 'Instrument payload and data policy',
    phases: ['payload'],
    teach: 'Chooses the instruments that deliver the objectives — and must live with the mass, power and data they demand.',
  },
  {
    id: 'flight',
    name: 'Flight Director',
    short: 'Flight',
    color: '#34d399',
    icon: 'radio',
    owns: 'Comms, ground network, budget reserve and in-flight decisions',
    phases: ['ops', 'flight'],
    teach: 'Owns the link home, the operating budget and every decision once the spacecraft is on its own.',
  },
];

export const roleMeta = (id: RoleId) => ROLES.find((r) => r.id === id) ?? ROLES[0];

export const PLAYER_COLORS = ['#38bdf8', '#fbbf24', '#a78bfa', '#34d399'];
