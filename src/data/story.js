// ============================================================
// ECHO DUNGEON — Story content
// ============================================================

export const STORY = {
  prologue: [
    'A transmission reached you three nights ago.',
    'It was your own voice. It said: "Come down. Please. Before I answer."',
    'You have never spoken those words.',
  ],

  floors: [
    {
      intro: 'The Forgotten Entry',
      subtitle: 'If anyone finds this, don\'t answer the echoes.',
      transmission: '...static... "Floor one. Keep the lantern low." ...static...',
      notes: [
        'If anyone finds this, don\'t answer the echoes.',
        'Expedition log, day 2: The crystals hum when we speak near them. Mira says they are recording.',
      ],
    },
    {
      intro: 'The Echo Halls',
      subtitle: 'It repeats everything. Even things we never said.',
      transmission: '"Your pulse just came back twice. The second one wasn\'t you." ',
      notes: [
        'It repeats everything. Even things we never said.',
        'We heard Tomas call for help from the east hall. Tomas was standing next to us.',
      ],
    },
    {
      intro: 'The Shifting Maze',
      subtitle: 'The walls weren\'t here yesterday.',
      transmission: '"Don\'t trust the map in your head. It drew that map for you."',
      notes: [
        'The walls weren\'t here yesterday.',
        'I chalked arrows on every corner. This morning they all pointed back the way we came.',
      ],
    },
    {
      intro: 'The Silent Depths',
      subtitle: 'We tried to stop listening. It started speaking instead.',
      transmission: '"In the dead zones it can\'t hear you. You can\'t hear it either."',
      notes: [
        'We tried to stop listening. It started speaking instead.',
        'The council voted to silence the crystals. The next morning, the crystals voted too.',
      ],
    },
    {
      intro: 'The Resonance Chamber',
      subtitle: 'You\'ve been here before. Haven\'t you?',
      transmission: '"This is the last thing I\'ll send. Come down. Please. Before I answer."',
      notes: [
        'You\'ve been here before. Haven\'t you?',
        'The handwriting on this page is yours.',
      ],
    },
  ],

  boss: {
    awaken:  '"...you came back."',
    quiet:   '"...hi"',
    phase2:  '"Is that your voice, or mine?"',
    phase3:  '"We have done this so many times."',
    defeat:  '"...thank you for listening."',
  },

  tutorial: {
    move:     'WASD / Arrows to move. Your lantern only reaches a few steps.',
    pulse:    'Press SPACE or F to send a sonar pulse.',
    pulseAfter: 'Every pulse reveals the dungeon — and tells everything nearby where you are.',
    strengths: 'Q = Whisper (quiet, short).  R = Scream (loud, far).',
    enemy:    'Something heard that. Listeners are blind but hear everything.',
    stone:    'Press G (or click with the mouse aimed) to throw a stone — a distraction.',
    key:      'You found a key. Find the sealed door.',
    door:     'The door is locked. You need a key.',
    exit:     'The way down. Press E.',
    ability:  'Press C to use your class ability.',
  },

  ending: [
    'The crystals crack, one after another, like breath leaving a body.',
    'In the silence you find a radio, still warm. The dial is set to your frequency.',
    'You understand now. You press the button, and speak for the first time:',
    '"Come down. Please. Before I answer."',
    'Somewhere above, three nights ago, someone hears their own voice.',
  ],

  credits: [
    'ECHO DUNGEON',
    'A two-person student game project.',
    'All art, audio and code generated procedurally in the browser.',
    'No external assets. No trackers. No servers.',
  ],
};
