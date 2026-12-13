// Lantern Tide content tables: every species, lure and upgrade is original to this game.

export const SPECIES = [
  { id: 'minnow',   name: 'Paper Minnow',    depth: 0.15, weight: [0.1, 0.5],  value: 3,   fight: 0.25, rarity: 0.30, body: '#b8c9c4', fin: '#7fa39a', stripe: '#e8f0e9', blurb: 'Folds itself through the reeds like a note passed in class.' },
  { id: 'perch',    name: 'Copper Perch',    depth: 0.35, weight: [0.4, 1.6],  value: 9,   fight: 0.45, rarity: 0.24, body: '#c97e3f', fin: '#8a4f24', stripe: '#f2c184', blurb: 'Its scales ring faintly against the bucket, like small change.' },
  { id: 'koi',      name: 'Lantern Koi',     depth: 0.45, weight: [0.8, 3.2],  value: 26,  fight: 0.55, rarity: 0.13, body: '#e8e3d5', fin: '#c94f38', stripe: '#c94f38', blurb: 'Carries a warm glow under the skin. The market pays for the light.' },
  { id: 'eel',      name: 'Silt Eel',        depth: 0.85, weight: [0.6, 2.8],  value: 18,  fight: 0.8,  rarity: 0.12, body: '#4a5d4f', fin: '#2e3d33', stripe: '#93a98b', blurb: 'Ties itself in a knot, then argues about the knot.' },
  { id: 'sturgeon', name: 'Bell Sturgeon',   depth: 0.95, weight: [4, 14],     value: 74,  fight: 1.15, rarity: 0.05, body: '#5d6b7a', fin: '#39434f', stripe: '#c8b280', blurb: 'Old enough to remember when the dock was one plank and a promise.' },
  { id: 'moth',     name: 'Moon Mothfish',   depth: 0.25, weight: [0.3, 1.1],  value: 41,  fight: 0.65, rarity: 0.07, body: '#cfd6ea', fin: '#8d9cc4', stripe: '#f4ead2', blurb: 'Only surfaces when the lanterns are lit. Wing-fins, no apology.' },
  { id: 'crab',     name: 'Ledger Crab',     depth: 1.0,  weight: [0.5, 1.9],  value: 22,  fight: 0.7,  rarity: 0.09, body: '#a84a3a', fin: '#7c3226', stripe: '#e0a184', blurb: 'Counts its own legs twice a day and files the difference.' },
];

export const LURES = [
  { id: 'crumb',  name: 'Bread Crumb',    cost: 0,   depthBias: 0.1,  rareBoost: 0,    note: 'Honest. Shallow. Gone in one bite.' },
  { id: 'spoon',  name: 'Tin Spoon',      cost: 35,  depthBias: 0.45, rareBoost: 0.04, note: 'Flashes like a dropped coin. Perch cannot resist.' },
  { id: 'glow',   name: 'Glow Moth',      cost: 90,  depthBias: 0.3,  rareBoost: 0.12, note: 'A patient light for koi and moon mothfish.' },
  { id: 'sinker', name: 'Bell Sinker',    cost: 160, depthBias: 0.95, rareBoost: 0.1,  note: 'Rings once on the bottom. Sturgeon answer.' },
];

export const UPGRADES = [
  { id: 'rod',  name: 'Split-Cane Rod',  tiers: [0, 60, 150, 320], note: 'Longer casts, gentler tension spikes.' },
  { id: 'line', name: 'Waxed Line',      tiers: [0, 50, 130, 280], note: 'Raises the tension ceiling before it snaps.' },
  { id: 'box',  name: 'Cold Box',        tiers: [0, 45, 110, 240], note: 'Every catch sells for more at the night market.' },
  { id: 'lamp', name: 'Dock Lantern',    tiers: [0, 40, 100, 220], note: 'Draws rare fish closer and stretches the bite window.' },
];

export const QUESTS = [
  { id: 'q1', text: 'Land 5 fish before the market bell', goal: 5, reward: 30 },
  { id: 'q2', text: 'Earn 150 coins in one day', goal: 150, reward: 60 },
  { id: 'q3', text: 'Catch a fish over 3 kg', goal: 3, reward: 80 },
];

export const WEATHER = [
  { id: 'calm',  name: 'Glass calm',   biteRate: 1.0,  tint: 'rgba(255,214,150,0.05)' },
  { id: 'breeze', name: 'Reed breeze', biteRate: 1.15, tint: 'rgba(180,220,255,0.05)' },
  { id: 'drizzle', name: 'Warm drizzle', biteRate: 1.35, tint: 'rgba(140,170,220,0.12)' },
];
