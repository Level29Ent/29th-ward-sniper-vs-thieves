const KEY = "ward29-sniper-thieves-v1";

export const RANKS = [
  { name: "Street Lookout", min: 0 },
  { name: "Bayou Runner", min: 4000 },
  { name: "Ward Lieutenant", min: 12000 },
  { name: "Vault Ghost", min: 28000 },
  { name: "Level 29 Legend", min: 55000 },
];

export const UPGRADE_DEFS = {
  reload: {
    name: "Faster Reload",
    blurb: "Cycle the bolt and refill the mag sooner.",
    max: 4,
    costs: [800, 1600, 2800, 4200],
  },
  scope: {
    name: "Steadier Scope",
    blurb: "Cut rooftop sway and recover breath faster.",
    max: 4,
    costs: [700, 1500, 2600, 4000],
  },
  mag: {
    name: "Bigger Mag",
    blurb: "Carry more rounds before a reload.",
    max: 4,
    costs: [900, 1800, 3000, 4500],
  },
  ap: {
    name: "Armor-Piercing",
    blurb: "Punch through plated vests on later waves.",
    max: 3,
    costs: [1200, 2500, 4000],
  },
};

const DEFAULTS = {
  cash: 0,
  lifetime: 0,
  sniperBest: 0,
  thiefBest: 0,
  mute: false,
  upgrades: { reload: 0, scope: 0, mag: 0, ap: 0 },
  seenHowto: false,
};

function clone(data) {
  return {
    ...DEFAULTS,
    ...data,
    upgrades: { ...DEFAULTS.upgrades, ...(data.upgrades || {}) },
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return clone(DEFAULTS);
    return clone(JSON.parse(raw));
  } catch {
    return clone(DEFAULTS);
  }
}

export function writeSave(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* private mode or quota */
  }
}

export function rankFor(lifetime) {
  let rank = RANKS[0];
  for (const entry of RANKS) {
    if (lifetime >= entry.min) rank = entry;
  }
  return rank.name;
}

export function magSize(upgrades) {
  return 5 + upgrades.mag;
}

export function boltTime(upgrades) {
  return Math.max(0.42, 0.92 - upgrades.reload * 0.1);
}

export function reloadTime(upgrades) {
  return Math.max(0.85, 2.15 - upgrades.reload * 0.28);
}

export function swayAmount(upgrades) {
  return Math.max(0.28, 1 - upgrades.scope * 0.16);
}

export function breathRegen(upgrades) {
  return 0.28 + upgrades.scope * 0.05;
}
