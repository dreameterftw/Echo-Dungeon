// ============================================================
// ECHO DUNGEON — StorySystem
// Story notes, transmissions, talking walls, floor intros
// ============================================================
import { STORY } from '../data/story.js';

export class StorySystem {
  constructor(audio) {
    this.audio = audio;

    this._activeMessage   = null;  // { text, timer, type }
    this._messageQueue    = [];
    this._collectedNotes  = new Set();
    this._comedyTimer     = 0;
    this._comedyCooldown  = 45000; // 45s min between comedy events
    this._talkingWalls    = [];
    this._comedyMessages  = [
      "Nice ping.",
      "Please stop screaming. I'm trying to sleep.",
      "Have you tried turning the dungeon off and on again?",
      "The echo on aisle 3 is broken. We're sorry for the inconvenience.",
      "Warning: Excessive sonar use may attract echoes.",
    ];
  }

  update(dt, floorNumber, timeMs) {
    this._comedyTimer += dt;

    // Process message queue
    if (!this._activeMessage && this._messageQueue.length > 0) {
      this._activeMessage = this._messageQueue.shift();
    }

    // Age current message
    if (this._activeMessage) {
      this._activeMessage.timer -= dt;
      if (this._activeMessage.timer <= 0) {
        this._activeMessage = null;
      }
    }

    // Random comedy events
    if (this._comedyTimer > this._comedyCooldown && Math.random() < 0.0001) {
      this._comedyTimer = 0;
      const msg = this._comedyMessages[Math.floor(Math.random() * this._comedyMessages.length)];
      this.showWallMessage(msg);
    }
  }

  showFloorIntro(floorNumber) {
    const floor = STORY.floors[floorNumber - 1];
    if (floor) {
      this.queueMessage({
        text:    floor.intro,
        subtext: floor.subtitle || '',
        type:    'floor_intro',
        timer:   4000,
      });
    }
  }

  showStoryNote(noteIndex, floorNumber) {
    const key = `${floorNumber}_${noteIndex}`;
    if (this._collectedNotes.has(key)) return;
    this._collectedNotes.add(key);

    const notes = STORY.floors[floorNumber - 1]?.notes || [];
    const note  = notes[noteIndex % notes.length];
    if (note) {
      this.queueMessage({ text: note, type: 'note', timer: 5000 });
      if (this.audio) this.audio.playPickup();
    }
  }

  showWallMessage(text) {
    this.queueMessage({ text: `[WALL]: "${text}"`, type: 'wall', timer: 4000 });
    if (this.audio) this.audio.playEcho(200);
  }

  showTransmission(text) {
    this.queueMessage({ text, type: 'transmission', timer: 5000 });
    if (this.audio) this.audio.playEcho(300);
  }

  triggerComedyEvent(type = 'duck') {
    switch (type) {
      case 'duck':
        this.queueMessage({ text: '🦆 *squeak*', type: 'comedy', timer: 2000 });
        if (this.audio) this.audio.playRubberDuck();
        break;
      case 'cat':
        this.queueMessage({ text: '🐈 *meow*', type: 'comedy', timer: 2000 });
        if (this.audio) this.audio.playCatMeow();
        break;
      case 'wall_hi':
        this.showWallMessage('...hi');
        break;
    }
  }

  queueMessage(msg) {
    // Limit queue to prevent spam
    if (this._messageQueue.length < 5) {
      this._messageQueue.push(msg);
    }
  }

  get activeMessage() { return this._activeMessage; }

  render(ctx, canvasW, canvasH) {
    if (!this._activeMessage) return;

    const msg    = this._activeMessage;
    const alpha  = Math.min(1, msg.timer / 400);
    const bottom = canvasH - 30;

    ctx.save();
    ctx.globalAlpha = alpha;

    if (msg.type === 'floor_intro') {
      this._renderFloorIntro(ctx, msg, canvasW, canvasH);
    } else if (msg.type === 'transmission') {
      this._renderTransmission(ctx, msg, canvasW, bottom);
    } else if (msg.type === 'wall') {
      this._renderWallMsg(ctx, msg, canvasW, bottom);
    } else if (msg.type === 'comedy') {
      this._renderComedyMsg(ctx, msg, canvasW, canvasH);
    } else {
      this._renderNote(ctx, msg, canvasW, bottom);
    }

    ctx.restore();
  }

  _renderFloorIntro(ctx, msg, w, h) {
    // Dark overlay
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(0, h * 0.3, w, h * 0.4);

    ctx.textAlign = 'center';
    ctx.font      = 'bold 16px Courier New';
    ctx.fillStyle = '#36D9F5';
    ctx.fillText(msg.text, w / 2, h * 0.47);

    if (msg.subtext) {
      ctx.font      = '10px Courier New';
      ctx.fillStyle = 'rgba(232,237,245,0.6)';
      ctx.fillText(msg.subtext, w / 2, h * 0.56);
    }
    ctx.textAlign = 'left';
  }

  _renderTransmission(ctx, msg, w, y) {
    ctx.font      = 'bold 8px Courier New';
    ctx.fillStyle = '#36D9F5';
    ctx.textAlign = 'center';
    ctx.fillText(`📡 ${msg.text}`, w / 2, y);
    ctx.textAlign = 'left';
  }

  _renderWallMsg(ctx, msg, w, y) {
    ctx.font      = '8px Courier New';
    ctx.fillStyle = 'rgba(138,104,199,0.9)';
    ctx.textAlign = 'center';
    ctx.fillText(msg.text, w / 2, y);
    ctx.textAlign = 'left';
  }

  _renderNote(ctx, msg, w, y) {
    const boxW = Math.min(w - 20, 300);
    const boxX = (w - boxW) / 2;
    const boxY = y - 24;

    ctx.fillStyle = 'rgba(10,15,25,0.9)';
    ctx.fillRect(boxX, boxY, boxW, 22);
    ctx.strokeStyle = 'rgba(245,200,66,0.6)';
    ctx.lineWidth   = 1;
    ctx.strokeRect(boxX, boxY, boxW, 22);

    ctx.font      = '7px Courier New';
    ctx.fillStyle = '#F5C842';
    ctx.textAlign = 'center';
    ctx.fillText(`📜 ${msg.text}`, w / 2, boxY + 14);
    ctx.textAlign = 'left';
  }

  _renderComedyMsg(ctx, msg, w, h) {
    ctx.font      = '20px Courier New';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#E8EDF5';
    ctx.fillText(msg.text, w / 2, h * 0.3);
    ctx.textAlign = 'left';
  }
}
