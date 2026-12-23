// Court layout in metres (FIBA half court). The basket the player shoots at is at -z.
export const HOOP = { x: 0, y: 3.05, z: -5.25 };
export const RIM_R = 0.2286, RIM_TUBE = 0.0095, BALL_R = 0.121;
export const BOARD = { z: -5.625, w: 1.83, h: 1.07, y0: 2.9 };
export const BASELINE_Z = -6.825, HALF_Z = 7.175, G = -9.81, THREE_R = 6.75;

export const SPOTS = [
  { name: 'Free Throw', short: 'FT', x: 0, z: -0.95 },
  { name: 'Left Corner 3', short: 'L CORNER', x: -6.85, z: -4.85 },
  { name: 'Left Wing 3', short: 'L WING', x: -5.3, z: -0.75 },
  { name: 'Top of Key 3', short: 'TOP', x: 0, z: 1.75 },
  { name: 'Right Wing 3', short: 'R WING', x: 5.3, z: -0.75 },
  { name: 'Right Corner 3', short: 'R CORNER', x: 6.85, z: -4.85 },
  { name: 'Deep Logo 3', short: 'LOGO', x: 0, z: 4.35 }
];

// Fictional players. shot = which captured jump shot they use.
export const CAST = [
  { id: 'jay', name: 'Jay', role: 'Guard', num: 23, sex: 'm', h: 1.05, shot: 'shotB', color: '#d64a12', hair: 0, style: 'High-flying leaper' },
  { id: 'marcus', name: 'Marcus', role: 'Center', num: 34, sex: 'm', h: 1.12, shot: 'shotB', color: '#6b34bd', hair: 0, style: 'Power jumper' },
  { id: 'dre', name: 'Dre', role: 'Forward', num: 8, sex: 'm', h: 1.08, shot: 'shotA', color: '#c9a64e', hair: 1, style: 'Smooth catch-and-shoot' },
  { id: 'aarav', name: 'Aarav', role: 'Guard', num: 11, sex: 'm', h: 1.03, shot: 'shotA', color: '#1d5fd6', hair: 1, style: 'Quick set shot' },
  { id: 'liam', name: 'Liam', role: 'Shooter', num: 30, sex: 'm', h: 1.07, shot: 'shotA', color: '#17904d', hair: 0, style: 'Textbook form' },
  { id: 'sofia', name: 'Sofia', role: 'Wing', num: 7, sex: 'f', h: 1.03, shot: 'shotA', color: '#0c9a94', hair: 0, style: 'Fluid jumper' },
  { id: 'mei', name: 'Mei', role: 'Guard', num: 88, sex: 'f', h: 0.99, shot: 'shotA', color: '#cf2233', hair: 1, style: 'Lightning release' },
  { id: 'maya', name: 'Maya', role: 'Forward', num: 5, sex: 'f', h: 1.05, shot: 'shotB', color: '#e34a63', hair: 1, style: 'Big elevation' }
];
export const castById = id => CAST.find(c => c.id === id) || CAST[0];
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
