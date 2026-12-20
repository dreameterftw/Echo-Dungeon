// ============================================================
// ECHO DUNGEON — Story content
// ============================================================

export const STORY = {
  hero: 'Elias Marrow',
  wife: 'Lena',

  prologue: [
    'A transmission reached you three nights ago.',
    'It was your own voice. It said: "Come down. Please. Before I answer."',
    'You have never spoken those words.',
  ],

  // Intro cutscene: each scene is drawn procedurally by ui/Cutscene.js
  cutscene: [
    { scene: 'cottage', lines: [
      'My name is Elias Marrow.',
      'I dig gems for a living. Rubies, if I\'m lucky. Emeralds, if I\'m luckier.',
    ] },
    { scene: 'name', lines: [
      'Before I left, my wife pressed her hand to my lantern.',
      '"If you get lost down there, say my name. The dark remembers names."',
      'Her name is LENA. I will not forget it.',
    ] },
    { scene: 'mine', lines: [
      'The old Hollowdeep mine was sealed forty years ago.',
      'They say the walls still glitter. They say something down there still listens.',
    ] },
    { scene: 'collapse', lines: [
      'I swung once. The rock answered.',
      'The tunnel behind me folded shut like a mouth.',
    ] },
    { scene: 'dark', lines: [
      'My lamp is almost dry. There is no way back up.',
      'Only down. I can hear my way, if I listen.',
    ] },
  ],

  // Memory flashes between floors: the dungeon eats his memories of Lena.
  // glitch 0..1 = how badly the memory is already corrupted.
  memories: [
    { scene: 'memory', variant: 'kitchen', glitch: 0.1, lines: [
      'A flash, warm as bread: Lena in our kitchen, flour on her nose.',
      '"You\'ll be home before the loaf cools, Elias. Promise me."',
      'I blink, and it is dark again. The memory felt... thinner than it should.',
    ] },
    { scene: 'memory', variant: 'wedding', glitch: 0.35, lines: [
      'The day we married, under the old ash tree. Petals in her hair.',
      'She laughed at something I said. I cannot remember what I said.',
      'Her face keeps slipping. The dungeon is feeding on what I love. I have to hurry.',
    ] },
    { scene: 'memory', variant: 'window', glitch: 0.6, lines: [
      'Lena by the window, humming. The song has no tune anymore.',
      'Which window? Which house? The walls down here are learning my life.',
      'Faster. If I stay too long, there will be nothing left to go home to.',
    ] },
    { scene: 'memory', variant: 'name', glitch: 0.85, lines: [
      'Everything is going. Her voice. Her hands on the lantern.',
      'But not her name. I will carry her name if I carry nothing else.',
      'The last door is close. It will ask. I must remember.',
    ] },
  ],

  gate: {
    title: 'THE LAST DOOR',
    lines: [
      'The door has no lock. Only a mouth carved in the stone.',
      '"Who waits for you above?"',
    ],
    wrong: 'The stone shrieks. That is not her name.',
    hint:  'You remember her hand on the lantern... four letters. It begins with L.',
  },

  floors: [
    {
      intro: 'The Forgotten Entry',
      subtitle: 'If anyone finds this, don\'t answer the echoes.',
      transmission: '...static... "Floor one. Keep the lantern low." ...static...',
      notes: [
        'If anyone finds this, don\'t answer the echoes.',
        'Expedition log, day 2: The crystals hum when we speak near them. Oren says they are recording.',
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
    'You say her name, and the last door remembers it too.',
    'Stone grinds open. Above, impossibly, there is wind.',
    'Elias Marrow climbs out of Hollowdeep as the mine folds shut behind him.',
    'Lena is waiting at the treeline with a lantern of her own.',
  ],
  endingGem: 'In his fist, still warm, a gem the colour of {gem}. Worth every echo.',
  endingNoGem: 'His pockets are empty. He has never been richer.',

  credits: [
    'ECHO DUNGEON',
    'A two-person student game project.',
    'All art, audio and code generated procedurally in the browser.',
    'No external assets. No trackers. No servers.',
  ],
};
