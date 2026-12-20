// ============================================================
// ECHO DUNGEON — Floor definitions
// Each floor: title card, visual identity, objective, challenge
// ============================================================

export const FLOORS = [
  {
    id: 1,
    chests: 1,
    name: 'The Forgotten Entry',
    subtitle: 'Floor 1',
    objective: 'Find the key, unlock the sealed door, descend.',
    challenge: 'Learn to see with sound.',
    palette: {
      floor: '#121A24', floorDark: '#0C121A', floorLight: '#19242F',
      wallTop: '#1E2B3A', wallFace: '#162130', wallFaceDark: '#0E1722', wallEdge: '#2D4055',
    },
    enemies:  { listener: 3 },
    crystals: 1,
    features: { tutorial: true },
    lanternMult: 1.1,
  },
  {
    id: 2,
    chests: 2,
    name: 'The Echo Halls',
    subtitle: 'Floor 2',
    objective: 'Find the key. Crystals repeat your pulses — use them.',
    challenge: 'Resonance crystals reflect sound. Not every echo is yours.',
    palette: {
      floor: '#15121F', floorDark: '#0E0C16', floorLight: '#1D1929',
      wallTop: '#241D36', wallFace: '#1B1529', wallFaceDark: '#110D1C', wallEdge: '#3B2F59',
    },
    enemies:  { listener: 3, skitter: 1, mimic: 1 },
    crystals: 4,
    features: { crystalsResonate: true, misleadingEchoes: true },
    lanternMult: 1.0,
  },
  {
    id: 3,
    chests: 2,
    switches: 2,
    name: 'The Shifting Maze',
    subtitle: 'Floor 3',
    objective: 'Find the key. Do not trust your memory.',
    challenge: 'Walls move. Your remembered map will lie to you.',
    palette: {
      floor: '#0F1A18', floorDark: '#0A1311', floorLight: '#152320',
      wallTop: '#1A2D29', wallFace: '#13221F', wallFaceDark: '#0B1614', wallEdge: '#2A4A43',
    },
    enemies:  { listener: 2, stalker: 2, skitter: 1, mimic: 1 },
    crystals: 2,
    features: { crystalsResonate: true, shiftingWalls: true },
    lanternMult: 1.0,
  },
  {
    id: 4,
    chests: 2,
    name: 'The Silent Depths',
    subtitle: 'Floor 4',
    objective: 'Find the key. Sound dies in the dead zones.',
    challenge: 'Dead zones swallow sonar. Screamers raise the alarm.',
    palette: {
      floor: '#0E1116', floorDark: '#090B0F', floorLight: '#13171E',
      wallTop: '#191E27', wallFace: '#12161D', wallFaceDark: '#0A0D12', wallEdge: '#282F3B',
    },
    enemies:  { listener: 2, stalker: 1, screamer: 2, warden: 1, skitter: 1, mimic: 1 },
    crystals: 2,
    features: { crystalsResonate: true, deadZones: 4 },
    lanternMult: 0.9,
  },
  {
    id: 5,
    chests: 1,
    name: 'The Resonance Chamber',
    subtitle: 'Floor 5',
    objective: 'Reach the chamber. Silence The Resonance with its own crystals.',
    challenge: 'It copies every sound you make.',
    palette: {
      floor: '#18101A', floorDark: '#100A12', floorLight: '#211624',
      wallTop: '#2A1730', wallFace: '#1F1124', wallFaceDark: '#140A18', wallEdge: '#4A2752',
    },
    enemies:  { listener: 2, stalker: 1, warden: 1, skitter: 1, mimic: 1 },
    crystals: 0,
    features: { crystalsResonate: true, boss: true, misleadingEchoes: true },
    lanternMult: 0.95,
  },
];
