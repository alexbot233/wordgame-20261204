// Drawing for VoltWord. Renders the full game: background, HUD, word tiles,
// on-screen keyboard with charge meters, chain trail, messages, and overlays
// for title/how-to, pause, and game over.
// All layout is in a fixed 1280x720 field scaled to the window.

import { FIELD, PALETTE, FONT, MONO, ROUND_SECONDS, TRAIL_SHOW, VOWELS } from './config.js';
import { PHASE_TITLE, PHASE_PLAY, PHASE_PAUSED, PHASE_OVER } from './game.js';

export { PHASE_TITLE, PHASE_PLAY, PHASE_PAUSED, PHASE_OVER };

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const w = Math.round(window.innerWidth * ratio);
    const h = Math.round(window.innerHeight * ratio);
    canvas.width = w;
    canvas.height = h;
    view.scale = Math.min(w / FIELD.width, h / FIELD.height);
    view.x = (w - FIELD.width * view.scale) / 2;
    view.y = (h - FIELD.height * view.scale) / 2;
  }

  // Map a pointer event (in CSS pixels relative to canvas element) to field coords.
  function toField(px, py, rectW, rectH) {
    // px/py are in CSS pixels of the canvas element. Canvas internal pixels = css * dpr.
    const ratio = window.devicePixelRatio || 1;
    const cx = px * ratio;
    const cy = py * ratio;
    return {
      x: (cx - view.x) / view.scale,
      y: (cy - view.y) / view.scale,
    };
  }

  const fonts = new Map();
  function font(size, weight = 600, family = FONT) {
    const key = `${weight}:${size}:${family}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${family}`);
    ctx.font = fonts.get(key);
  }

  function text(str, x, y, size, color, align = 'left', baseline = 'alphabetic', weight = 600, family = FONT) {
    font(size, weight, family);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(str, x, y);
  }

  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawBackground(state) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.bgTop);
    g.addColorStop(1, PALETTE.bgBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    // subtle grid
    ctx.strokeStyle = '#ffffff08';
    ctx.lineWidth = 1;
    for (let x = 0; x < FIELD.width; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, FIELD.height); ctx.stroke();
    }
    for (let y = 0; y < FIELD.height; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(FIELD.width, y); ctx.stroke();
    }

    // soft glow behind the word area
    const glow = ctx.createRadialGradient(FIELD.width * 0.38, 300, 40, FIELD.width * 0.38, 300, 360);
    glow.addColorStop(0, '#7cf4c612');
    glow.addColorStop(1, '#7cf4c600');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawTopBar(state, best = 0) {
    // Title
    text('VOLT', 40, 52, 34, PALETTE.accent, 'left', 'alphabetic', 800);
    text('WORD', 132, 52, 34, PALETTE.text, 'left', 'alphabetic', 800);
    text('one-letter morphs  \u00b7  limited letter battery', 40, 78, 15, PALETTE.muted, 'left', 'alphabetic', 500);

    // Score box
    drawStatBox(740, 20, 120, 64, 'SCORE', String(state.score), PALETTE.gold);
    // Best box
    drawStatBox(875, 20, 105, 64, 'BEST', String(best), PALETTE.accent);
    // Time box
    const secs = Math.max(0, Math.ceil(state.timeLeft));
    const timeColor = secs <= 10 ? PALETTE.danger : (secs <= 20 ? PALETTE.gold : PALETTE.accent2);
    drawStatBox(995, 20, 120, 64, 'TIME', String(secs) + 's', timeColor);
    // Chain box
    const chainLen = state.chain.length;
    drawStatBox(1130, 20, 110, 64, 'CHAIN', String(chainLen), PALETTE.accent2);
  }

  function drawStatBox(x, y, w, h, label, value, color) {
    roundRect(x, y, w, h, 10);
    ctx.fillStyle = '#141c2fdd';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(label, x + w / 2, y + 20, 12, PALETTE.muted, 'center', 'alphabetic', 700);
    text(value, x + w / 2, y + 50, 28, color, 'center', 'alphabetic', 800);
  }

  // Word tiles layout
  const TILE = { size: 96, gap: 18, y: 210, startX: 0 };
  function tileX(i) {
    const total = 4 * TILE.size + 3 * TILE.gap;
    const start = (FIELD.width * 0.52) - total / 2;
    return start + i * (TILE.size + TILE.gap);
  }

  function drawWordTiles(state) {
    const word = state.current;
    const shakeX = state.shake > 0 ? Math.sin(state.shake * 90) * 6 : 0;
    for (let i = 0; i < 4; i++) {
      const x = tileX(i) + (state.messageKind === 'bad' ? shakeX : 0);
      const y = TILE.y;
      const selected = (state.phase === PHASE_PLAY || state.phase === PHASE_PAUSED) && state.selected === i;
      const justChanged = state.lastChange === i && state.flash > 0;

      // tile shadow/glow
      if (selected) {
        ctx.save();
        ctx.shadowColor = PALETTE.accent;
        ctx.shadowBlur = 24;
        roundRect(x, y, TILE.size, TILE.size, 14);
        ctx.fillStyle = PALETTE.tileActive;
        ctx.fill();
        ctx.restore();
      }

      // success pulse ring
      if (justChanged) {
        ctx.save();
        ctx.globalAlpha = clamp(state.flash / 0.35, 0, 1) * 0.35;
        roundRect(x - 4, y - 4, TILE.size + 8, TILE.size + 8, 18);
        ctx.fillStyle = PALETTE.accent;
        ctx.fill();
        ctx.restore();
      }

      roundRect(x, y, TILE.size, TILE.size, 14);
      ctx.fillStyle = selected ? PALETTE.tileActive : PALETTE.tile;
      ctx.fill();
      ctx.lineWidth = selected ? 3 : 2;
      ctx.strokeStyle = justChanged ? PALETTE.accent : (selected ? PALETTE.accent2 : PALETTE.tileBorder);
      ctx.stroke();

      // letter
      const ch = (word[i] || ' ').toUpperCase();
      const color = justChanged ? PALETTE.accent : PALETTE.text;
      text(ch, x + TILE.size / 2, y + TILE.size / 2 + 10, 54, color, 'center', 'alphabetic', 800, MONO);

      // index hint below
      const labels = ['slot 1', 'slot 2', 'slot 3', 'slot 4'];
      text(labels[i], x + TILE.size / 2, y + TILE.size + 20, 11, selected ? PALETTE.accent2 : '#6a7a96', 'center', 'alphabetic', 600);
    }

    // selection arrows hint
    if (state.phase === PHASE_PLAY) {
      const sx = tileX(state.selected) + TILE.size / 2;
      text('\u25b2', sx, TILE.y - 12, 18, PALETTE.accent2, 'center', 'alphabetic', 700);
      text('\u25bc type a letter', sx, TILE.y + TILE.size + 42, 13, PALETTE.muted, 'center', 'alphabetic', 500);
    }

    // Instruction line
    const instrY = TILE.y + TILE.size + 66;
    text('Pick a slot (\u2190 \u2192 or click), then type a letter to morph ONE letter into a new word.',
      FIELD.width * 0.52, instrY, 15, PALETTE.muted, 'center', 'alphabetic', 500);
  }

  function drawMessage(state) {
    const y = 396;
    let color = PALETTE.muted;
    let prefix = '';
    if (state.messageKind === 'good') { color = PALETTE.good; prefix = '\u2714 '; }
    else if (state.messageKind === 'bad') { color = PALETTE.danger; prefix = '\u2718 '; }
    // pill background
    font(20, 700);
    const msg = prefix + (state.message || '');
    const mw = Math.min(ctx.measureText(msg).width, 760);
    const px = FIELD.width * 0.52 - mw / 2 - 22;
    const pw = mw + 44;
    roundRect(px, y - 26, pw, 40, 20);
    ctx.fillStyle = state.messageKind === 'bad' ? '#3a1f28dd' : (state.messageKind === 'good' ? '#1a332cdd' : '#1a2236dd');
    ctx.fill();
    ctx.strokeStyle = state.messageKind === 'bad' ? '#8a3f4a' : (state.messageKind === 'good' ? '#3f8a6a' : PALETTE.panelBorder);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // clip long messages gracefully
    ctx.save();
    roundRect(px + 8, y - 26, pw - 16, 40, 10);
    ctx.clip();
    text(msg, FIELD.width * 0.52, y, 20, color, 'center', 'alphabetic', 700);
    ctx.restore();
  }

  // On-screen keyboard layout
  const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const KEY = { w: 52, h: 58, gap: 8, startY: 470 };

  function keyLayout() {
    const layout = [];
    KEY_ROWS.forEach((row, r) => {
      const rowW = row.length * KEY.w + (row.length - 1) * KEY.gap;
      const startX = (FIELD.width * 0.52) - rowW / 2;
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        layout.push({
          ch,
          x: startX + i * (KEY.w + KEY.gap),
          y: KEY.startY + r * (KEY.h + KEY.gap),
          w: KEY.w,
          h: KEY.h,
        });
      }
    });
    return layout;
  }

  const KEY_LAYOUT = keyLayout();

  function drawKeyboard(state) {
    text('LETTER BATTERY  \u2014  each letter has limited charges (pips). Spent letters go dark.',
      FIELD.width * 0.52, KEY.startY - 18, 13, PALETTE.muted, 'center', 'alphabetic', 500);

    for (const k of KEY_LAYOUT) {
      const charge = state.charges[k.ch] || 0;
      const max = VOWELS.has(k.ch) ? 3 : 2;
      const dead = charge <= 0;

      roundRect(k.x, k.y, k.w, k.h, 8);
      ctx.fillStyle = dead ? PALETTE.keyDead : PALETTE.keyBg;
      ctx.fill();
      ctx.strokeStyle = dead ? '#222a3a' : PALETTE.tileBorder;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // letter
      text(k.ch.toUpperCase(), k.x + k.w / 2, k.y + 24, 20, dead ? PALETTE.keyDeadText : PALETTE.keyText, 'center', 'alphabetic', 700, MONO);

      // pips
      const pipW = 8;
      const pipH = 6;
      const pipGap = 4;
      const totalPipW = max * pipW + (max - 1) * pipGap;
      const pipStartX = k.x + (k.w - totalPipW) / 2;
      const pipY = k.y + 38;
      for (let p = 0; p < max; p++) {
        roundRect(pipStartX + p * (pipW + pipGap), pipY, pipW, pipH, 2);
        ctx.fillStyle = p < charge ? PALETTE.pip : PALETTE.pipEmpty;
        ctx.fill();
      }
    }
  }

  function drawChainPanel(state) {
    const x = 40;
    const y = 120;
    const w = 280;
    const h = 560;
    roundRect(x, y, w, h, 14);
    ctx.fillStyle = '#141c2fcc';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    text('WORD CHAIN', x + 20, y + 32, 14, PALETTE.accent2, 'left', 'alphabetic', 800);
    text(`${state.chain.length} word${state.chain.length === 1 ? '' : 's'}`, x + w - 20, y + 32, 13, PALETTE.muted, 'right', 'alphabetic', 600);

    // draw chain words, most recent at bottom
    const words = state.chain;
    const show = words.slice(-12);
    const startIdx = words.length - show.length;
    const lineH = 36;
    let yy = y + 68;
    for (let i = 0; i < show.length; i++) {
      const globalIdx = startIdx + i;
      const word = show[i].toUpperCase();
      const isCurrent = globalIdx === words.length - 1;
      const isFirst = globalIdx === 0;

      // connector
      if (i > 0) {
        ctx.strokeStyle = '#3a4a72';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 38, yy - lineH + 14);
        ctx.lineTo(x + 38, yy - 8);
        ctx.stroke();
      }

      // dot
      ctx.beginPath();
      ctx.arc(x + 38, yy + 2, isCurrent ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = isCurrent ? PALETTE.accent : (isFirst ? PALETTE.gold : PALETTE.accent2);
      ctx.fill();

      // word
      text(word, x + 62, yy + 8, isCurrent ? 26 : 20, isCurrent ? PALETTE.text : PALETTE.muted, 'left', 'alphabetic', isCurrent ? 800 : 600, MONO);

      // step number
      text(String(globalIdx + 1), x + w - 24, yy + 6, 12, '#5c6a86', 'right', 'alphabetic', 600);

      // show changed letter highlight for current? small badge
      if (isCurrent && state.morphs > 0) {
        text('NOW', x + w - 52, yy + 6, 10, PALETTE.accent, 'right', 'alphabetic', 800);
      } else if (isFirst) {
        text('START', x + w - 52, yy + 6, 10, PALETTE.gold, 'right', 'alphabetic', 700);
      }
      yy += lineH;
    }

    // tip at bottom
    const tipY = y + h - 24;
    ctx.strokeStyle = '#2a3550';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 16, tipY - 22); ctx.lineTo(x + w - 16, tipY - 22); ctx.stroke();
    text('No reusing words. Each letter has', x + 20, tipY - 2, 11, '#70809e', 'left', 'alphabetic', 500);
    text('limited charges \u2014 spend them wisely.', x + 20, tipY + 14, 11, '#70809e', 'left', 'alphabetic', 500);
  }

  function drawStreakBar(state) {
    // streak indicator above keyboard
    const x = FIELD.width * 0.52;
    const y = 440;
    if (state.streak > 1 && state.streakTimer > 0) {
      const pct = clamp(state.streakTimer / 6, 0, 1);
      const w = 220;
      const h = 8;
      roundRect(x - w / 2, y, w, h, 4);
      ctx.fillStyle = '#1a2236';
      ctx.fill();
      roundRect(x - w / 2, y, w * pct, h, 4);
      ctx.fillStyle = PALETTE.gold;
      ctx.fill();
      text(`STREAK x${state.streak}`, x, y - 6, 12, PALETTE.gold, 'center', 'alphabetic', 800);
    }
  }

  function drawBottomBar(state) {
    const y = FIELD.height - 24;
    const extra = (state.phase === PHASE_PLAY || state.phase === PHASE_PAUSED)
      ? '   \u00b7   Restart button: new round'
      : '';
    text('Controls:  \u2190 \u2192 / Tab select slot   \u00b7   A-Z type letter   \u00b7   P/Esc pause   \u00b7   H help   \u00b7   Enter start/confirm' + extra,
      FIELD.width / 2, y, 13, '#7b8aa6', 'center', 'alphabetic', 500);
  }

  function drawOverlay(title, lines, prompt, accentColor) {
    // dim background
    ctx.fillStyle = '#0b1020bb';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    const w = 860;
    const lineH = 30;
    const h = 170 + lines.length * lineH + 80;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;

    roundRect(x, y, w, h, 18);
    ctx.fillStyle = '#151d30f2';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    // accent bar
    roundRect(x, y, w, 6, 3);
    ctx.fillStyle = accentColor || PALETTE.accent;
    ctx.fill();

    text(title, FIELD.width / 2, y + 72, 52, PALETTE.text, 'center', 'alphabetic', 800);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const isHeading = line.startsWith('## ');
      const isBullet = line.startsWith('- ');
      const content = isHeading ? line.slice(3) : (isBullet ? line.slice(2) : line);
      const ly = y + 130 + i * lineH;
      if (isHeading) {
        text(content, x + 60, ly, 17, PALETTE.accent2, 'left', 'alphabetic', 800);
      } else if (isBullet) {
        ctx.fillStyle = PALETTE.accent;
        ctx.beginPath(); ctx.arc(x + 68, ly - 5, 4, 0, Math.PI * 2); ctx.fill();
        text(content, x + 84, ly, 18, PALETTE.muted, 'left', 'alphabetic', 500);
      } else {
        text(content, FIELD.width / 2, ly, 18, PALETTE.muted, 'center', 'alphabetic', 500);
      }
    }

    // prompt button
    const btnW = 420;
    const btnH = 52;
    const btnX = FIELD.width / 2 - btnW / 2;
    const btnY = y + h - 78;
    roundRect(btnX, btnY, btnW, btnH, 12);
    ctx.fillStyle = '#223152';
    ctx.fill();
    ctx.strokeStyle = accentColor || PALETTE.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(prompt, FIELD.width / 2, btnY + 33, 22, PALETTE.text, 'center', 'alphabetic', 700);
  }

  const HELP_LINES = [
    '## THE TWIST (what makes it different)',
    '- Every letter of the alphabet has a limited battery (the pips under each key).',
    '- Morph the 4-letter word by changing ONE letter at a time to make a new real word.',
    '- Each move spends 1 charge of the letter you typed. Reused letters drain fast!',
    '- You cannot reuse a word. Chain as many morphs as you can before time or moves run out.',
    '## CONTROLS',
    '- Keyboard: Left/Right (or Tab / Shift+Tab) picks a slot. Type A-Z to place a letter.',
    '- Mouse/Touch: Click a slot, then click a letter on the on-screen keyboard.',
    '- P or Esc pauses. H or ? opens this help. Enter starts/restarts a round.',
  ];

  const TITLE_LINES = HELP_LINES;

  function drawTitleOverlay(state, best = 0) {
    drawOverlay('VOLTWORD', TITLE_LINES, 'Press Enter or Click to Start', PALETTE.accent);
    // small footer note
    text('A fresh word-chain puzzle: route your path before your letters run out of juice.',
      FIELD.width / 2, (FIELD.height / 2) + 286, 14, '#8a96b2', 'center', 'alphabetic', 500);
    if (best > 0) {
      text(`Best score to beat: ${best}`, FIELD.width / 2, (FIELD.height / 2) - 214, 16, PALETTE.gold, 'center', 'alphabetic', 700);
    }
  }

  function drawHelpOverlay() {
    drawOverlay('How to Play', HELP_LINES, 'Press H / Enter or Click to Close', PALETTE.accent2);
  }

  function drawPauseOverlay() {
    drawOverlay('Paused', [
      'Your chain is safe. Take a breath.',
      '',
      'Tip: Watch which letters are running low on the keyboard.',
      'Plan a route that uses common consonants sparingly.',
      '',
      'Press H for full rules, or Enter/P to resume.',
    ], 'Press P / Enter or Click to Resume', PALETTE.accent2);
  }

  function drawOverOverlay(state, best = 0) {
    const isNewBest = state.score > 0 && state.score >= best;
    const bestLine = best > 0 ? `    |    Best: ${best}` : '';
    const headline = isNewBest ? `New best! ${state.score} points${bestLine}` : `Final score: ${state.score}${bestLine}`;
    const reason = state.endReason || 'Round over.';
    const lines = [
      reason,
      '',
      headline,
      `Chain length: ${state.chain.length} words    |    Morphs: ${state.morphs}`,
      `Start: ${(state.chain[0] || '').toUpperCase()}    \u2192    Final: ${(state.current || '').toUpperCase()}`,
      '',
      'Tip: Save vowel charges and avoid reusing the same consonant.',
      'Press H to review the rules, or Enter to play again.',
    ];
    drawOverlay('Round Complete', lines, 'Press Enter or Click to Play Again', PALETTE.gold);
  }

  // Hit testing for mouse/touch interaction
  function hitTestWordSlots(fx, fy) {
    for (let i = 0; i < 4; i++) {
      const x = tileX(i);
      const y = TILE.y;
      if (fx >= x && fx <= x + TILE.size && fy >= y && fy <= y + TILE.size) return { type: 'slot', index: i };
    }
    return null;
  }

  function hitTestKeyboard(fx, fy) {
    for (const k of KEY_LAYOUT) {
      if (fx >= k.x && fx <= k.x + k.w && fy >= k.y && fy <= k.y + k.h) {
        return { type: 'key', letter: k.ch };
      }
    }
    return null;
  }

  function hitTestOverlayButton(fx, fy, linesCount) {
    // approximate button position based on overlay layout
    const w = 860;
    const lineH = 30;
    const h = 170 + linesCount * lineH + 80;
    const y = (FIELD.height - h) / 2;
    const btnW = 420;
    const btnH = 52;
    const btnX = FIELD.width / 2 - btnW / 2;
    const btnY = y + h - 78;
    if (fx >= btnX && fx <= btnX + btnW && fy >= btnY && fy <= btnY + btnH) return true;
    // also allow clicking anywhere on the overlay panel as confirm for convenience
    const panelX = (FIELD.width - w) / 2;
    if (fx >= panelX && fx <= panelX + w && fy >= y && fy <= y + h) return true;
    return false;
  }

  function hitTestPauseButton(fx, fy) {
    // Pause button
    return fx >= 244 && fx <= 338 && fy >= 24 && fy <= 58;
  }

  function hitTestHelpButton(fx, fy) {
    return fx >= 346 && fx <= 430 && fy >= 24 && fy <= 58;
  }

  function hitTestRestartButton(fx, fy) {
    return fx >= 438 && fx <= 528 && fy >= 24 && fy <= 58;
  }

  function drawPauseButton(state) {
    // Pause/Resume button
    const x = 244, y = 24, w = 94, h = 34;
    roundRect(x, y, w, h, 8);
    ctx.fillStyle = '#1f2940';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const label = state.phase === PHASE_PAUSED ? '\u25B6 Resume' : '\u23F8 Pause';
    text(label, x + w / 2, y + 22, 13, PALETTE.muted, 'center', 'alphabetic', 700);

    // Help button (always reachable)
    const hx = 346, hy = 24, hw = 84, hh = 34;
    roundRect(hx, hy, hw, hh, 8);
    ctx.fillStyle = state.showHelp ? '#2a3a5a' : '#1f2940';
    ctx.fill();
    ctx.strokeStyle = state.showHelp ? PALETTE.accent2 : PALETTE.panelBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text('? Help', hx + hw / 2, hy + 22, 13, state.showHelp ? PALETTE.text : PALETTE.muted, 'center', 'alphabetic', 700);

    // Restart button (visible during play/pause)
    if (state.phase === PHASE_PLAY || state.phase === PHASE_PAUSED) {
      const rx = 438, ry = 24, rw = 90, rh = 34;
      roundRect(rx, ry, rw, rh, 8);
      ctx.fillStyle = '#1f2940';
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      text('\u21BB Restart', rx + rw / 2, ry + 22, 13, PALETTE.muted, 'center', 'alphabetic', 700);
    }
  }

  /**
   * Main draw. Returns nothing; hitTest helpers are exposed separately.
   */
  function draw(state, best = 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.bgTop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawBackground(state);
    drawTopBar(state, best);
    drawChainPanel(state);
    drawWordTiles(state);
    drawStreakBar(state);
    drawMessage(state);
    drawKeyboard(state);
    drawPauseButton(state);
    drawBottomBar(state);

    if (state.phase === PHASE_TITLE) drawTitleOverlay(state, best);
    else if (state.phase === PHASE_PAUSED) drawPauseOverlay();
    else if (state.phase === PHASE_OVER) drawOverOverlay(state, best);

    // Help can be opened from any phase (including during play/pause) and sits on top.
    if (state.showHelp && state.phase !== PHASE_TITLE) {
      drawHelpOverlay();
    }
  }

  // expose hit test that takes field coords
  function pickAtField(fx, fy, state) {
    // Help overlay takes priority when shown over non-title phases.
    if (state.showHelp && state.phase !== PHASE_TITLE) {
      if (hitTestOverlayButton(fx, fy, HELP_LINES.length)) return { type: 'close-help' };
      return { type: 'close-help' };
    }
    if (state.phase === PHASE_TITLE) {
      // Top-bar help is redundant on title (rules already shown), but don't misfire.
      if (hitTestHelpButton(fx, fy)) return { type: 'start' };
      if (hitTestPauseButton(fx, fy)) return { type: 'start' };
      if (hitTestOverlayButton(fx, fy, TITLE_LINES.length)) return { type: 'start' };
      return { type: 'start' }; // click anywhere on title to start
    }
    if (state.phase === PHASE_OVER) {
      if (hitTestHelpButton(fx, fy)) return { type: 'help' };
      if (hitTestRestartButton(fx, fy)) return { type: 'start' };
      if (hitTestPauseButton(fx, fy)) return { type: 'start' };
      if (hitTestOverlayButton(fx, fy, 9)) return { type: 'start' };
      return { type: 'start' };
    }
    if (state.phase === PHASE_PAUSED) {
      if (hitTestHelpButton(fx, fy)) return { type: 'help' };
      if (hitTestRestartButton(fx, fy)) return { type: 'restart' };
      if (hitTestPauseButton(fx, fy)) return { type: 'resume' };
      if (hitTestOverlayButton(fx, fy, 6)) return { type: 'resume' };
      return { type: 'resume' };
    }
    // play phase
    if (hitTestPauseButton(fx, fy)) return { type: 'pause' };
    if (hitTestHelpButton(fx, fy)) return { type: 'help' };
    if (hitTestRestartButton(fx, fy)) return { type: 'restart' };
    const slot = hitTestWordSlots(fx, fy);
    if (slot) return slot;
    const key = hitTestKeyboard(fx, fy);
    if (key) return key;
    return null;
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField, pickAtField };
}
