// ============================================================
// ECHO DUNGEON — Global Config
// ============================================================

export const CONFIG = {
  // Rendering
  INTERNAL_WIDTH:  480,
  INTERNAL_HEIGHT: 270,
  TARGET_FPS:       60,

  // Tile
  TILE_SIZE: 16,

  // Player
  PLAYER_SPEED:        90,   // px/s at internal res
  PLAYER_HEALTH:        3,
  PLAYER_IFRAMES:    1200,   // ms invincibility after hit
  LANTERN_RADIUS:      52,   // px
  LANTERN_FLICKER:   0.08,

  // Sonar pulses
  PULSE: {
    WHISPER: { radius: 90,  speed: 120, life: 1.4, noise: 0.25, color: 'rgba(54,217,245,' },
    NORMAL:  { radius: 150, speed: 150, life: 1.6, noise: 0.60, color: 'rgba(138,104,199,' },
    SCREAM:  { radius: 260, speed: 200, life: 2.0, noise: 1.00, color: 'rgba(227,75,85,' },
  },
  PULSE_COOLDOWNS: { whisper: 500, normal: 1000, scream: 3000 },
  SCREAM_CHARGES: 3,          // screams per floor

  // Noise / alert
  NOISE_DECAY:    0.0006,  // noise meter decay per ms
  NOISE_RANGE:    260,     // px a noise of intensity 1.0 carries for a listener
  ENEMY_HEAR_DIST: { listener: 200, stalker: 130, screamer: 90, skitter: 180, warden: 150 },

  // Enemies
  LISTENER_SPEED:  45,
  STALKER_SPEED:   55,
  SCREAMER_SPEED:  38,
  MIMIC_SPEED:    100,
  SKITTER_SPEED:   78,
  WARDEN_SPEED:    30,

  // Stones
  STONE_SPEED:     200,
  STONE_NOISE:     0.8,
  STONE_LIFE:      800,    // ms before disappears
  STONE_RANGE:     130,

  // Visibility
  REVEAL_DURATION:  3000,  // ms tiles remain revealed
  ENEMY_REVEAL:     2500,

  // Dungeon gen
  DUNGEON: {
    MIN_ROOM_SIZE: 5,
    MAX_ROOM_SIZE: 10,
    MIN_ROOMS:     7,
    MAX_ROOMS:    14,
    CORRIDOR_W:    2,
  },

  // Colors
  COLOR: {
    BG:            '#090B12',
    SLATE:         '#15202D',
    SONAR:         '#36D9F5',
    DANGER:        '#E34B55',
    PURPLE:        '#8A68C7',
    TEXT:          '#E8EDF5',
    TEXT_DIM:      '#7A8FA6',
    GOLD:          '#F5C842',
    WALL:          '#1E2F3D',
    WALL_LIT:      '#2A4055',
    FLOOR:         '#111820',
    FLOOR_LIT:     '#16232E',
    FLOOR_MEM:     '#0E1A22',
  },

  // Scores
  SCORE: {
    FLOOR_CLEAR:   1000,
    ENEMY_AVOID:    200,
    COLLECTIBLE:    150,
    TIME_BONUS:    5000,  // divided by seconds taken
    NOISE_PENALTY:   25,  // per unit of noise
  },

  // Demo mode shortcuts
  DEMO_MODE: false,  // enabled at runtime with ?demo=1
};
