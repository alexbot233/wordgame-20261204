// Boot and main loop for VoltWord.
// Fixed-timestep update, renders every frame. Handles keyboard + mouse/touch input.
// Supports ?shot=start|play|end&seed=N for deterministic screenshots.

import { STEP, BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createGame, PHASE_TITLE, PHASE_PLAY, PHASE_PAUSED, PHASE_OVER } from './game.js';
import { ACTION_START, ACTION_PAUSE, ACTION_LEFT, ACTION_RIGHT, ACTION_HELP, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* ignore */ }
}

function announce(msg) { status.textContent = msg; }

function runShot(name) {
  stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game.state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let prevPhase = game.state.phase;
  let prevScore = -1;

  function syncBest() {
    if (game.state.score > best) {
      best = game.state.score;
      saveBest(best);
      return true;
    }
    return false;
  }

  function handleStartAction() {
    const st = game.state;
    if (st.showHelp) {
      st.showHelp = false;
      announce('Help closed.');
      return;
    }
    const p = st.phase;
    if (p === PHASE_TITLE || p === PHASE_OVER) {
      if (p === PHASE_OVER) syncBest();
      game.start();
      announce(`Playing VoltWord. Word: ${game.state.current.toUpperCase()}. ${Math.ceil(game.state.timeLeft)} seconds.`);
    } else if (p === PHASE_PAUSED) {
      game.togglePause();
      announce('Resumed.');
    } else if (p === PHASE_PLAY) {
      // Enter during play restarts a fresh round (handy, but not accidental from typing)
      // no-op; keep play going. Restart is offered on end screen.
    }
  }

  function handlePauseAction() {
    const st = game.state;
    if (st.showHelp) {
      st.showHelp = false;
      announce('Help closed.');
      return;
    }
    const p = st.phase;
    if (p === PHASE_PLAY) {
      game.togglePause();
      announce('Paused. Press P or click Resume to continue.');
    } else if (p === PHASE_PAUSED) {
      game.togglePause();
      announce('Resumed.');
    } else if (p === PHASE_TITLE) {
      // Title already shows the rules; no-op.
      announce('How to play is shown on the start screen. Press Enter to start.');
    } else if (p === PHASE_OVER) {
      game.toggleHelp();
      announce(game.state.showHelp ? 'How to play opened. Press H or Esc to close.' : 'Help closed.');
    }
  }

  function handleHelpAction() {
    // Title screen already shows the full how-to-play panel.
    if (game.state.phase === PHASE_TITLE) {
      game.state.showHelp = false;
      announce('How to play is shown on the start screen. Press Enter to start.');
      return;
    }
    game.toggleHelp();
    announce(game.state.showHelp ? 'How to play opened. Press H or Esc to close.' : 'Help closed.');
  }

  function handlePointer() {
    const p = input.takePointer();
    if (!p) return;
    const f = renderer.toField(p.x, p.y, p.w, p.h);
    const hit = renderer.pickAtField(f.x, f.y, game.state);
    if (!hit) return;
    if (hit.type === 'start') { handleStartAction(); return; }
    if (hit.type === 'resume') { handlePauseAction(); return; }
    if (hit.type === 'pause') { handlePauseAction(); return; }
    if (hit.type === 'help') { handleHelpAction(); return; }
    if (hit.type === 'close-help') { game.closeHelp(); announce('Help closed.'); return; }
    if (hit.type === 'restart') {
      syncBest();
      game.start();
      announce(`New round. Word: ${game.state.current.toUpperCase()}.`);
      return;
    }
    if (hit.type === 'slot') { game.selectSlot(hit.index); return; }
    if (hit.type === 'key') {
      if (game.state.showHelp) {
        game.closeHelp();
        announce('Help closed.');
        return;
      }
      if (game.state.phase === PHASE_PLAY) {
        const result = game.tryLetter(hit.letter);
        if (result.ok) announce(`${game.state.current.toUpperCase()}. Score ${game.state.score}.`);
        else announce(game.state.message);
      } else if (game.state.phase === PHASE_TITLE || game.state.phase === PHASE_OVER) {
        handleStartAction();
      } else if (game.state.phase === PHASE_PAUSED) {
        handlePauseAction();
      }
      return;
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_HELP) handleHelpAction();
    if (actions & ACTION_START) handleStartAction();
    if (actions & ACTION_PAUSE) handlePauseAction();
    if (game.state.phase === PHASE_PLAY && !game.state.showHelp) {
      if (actions & ACTION_LEFT) game.moveSelection(-1);
      if (actions & ACTION_RIGHT) game.moveSelection(1);
    }
    if (game.state.phase !== PHASE_PLAY || game.state.showHelp) {
      // discard navigation/typed noise from non-play phases or while help is open
      input.clearTyped();
    }
  }

  function handleTyped() {
    const letters = input.takeTyped();
    if (game.state.phase !== PHASE_PLAY || game.state.showHelp) {
      // Don't let stray keypresses leak into the next round.
      if (letters.length) input.clearTyped();
      return;
    }
    for (const ch of letters) {
      const result = game.tryLetter(ch);
      if (result.ok) announce(`${game.state.current.toUpperCase()}. Score ${game.state.score}.`);
      else announce(game.state.message);
    }
  }

  function tick(dt) {
    if (game.state.phase === PHASE_PLAY) {
      game.tick(dt);
      if (game.state.phase === PHASE_OVER) {
        syncBest();
        announce(`Round over. ${game.state.endReason} Score ${game.state.score}. Chain ${game.state.chain.length} words.`);
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    handleActions();
    handleTyped();
    handlePointer();

    if (game.state.phase === PHASE_PLAY && !game.state.showHelp) {
      while (accumulator >= STEP) {
        tick(STEP);
        accumulator -= STEP;
        if (game.state.phase !== PHASE_PLAY || game.state.showHelp) { accumulator = 0; break; }
      }
    } else {
      accumulator = 0;
    }

    // keep best in sync during play for display
    syncBest();

    renderer.draw(game.state, best);

    if (game.state.phase !== prevPhase) {
      prevPhase = game.state.phase;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state.phase === PHASE_PLAY && !game.state.showHelp) {
      game.togglePause();
      announce('Paused.');
    }
  });

  window.addEventListener('blur', () => {
    if (game.state.phase === PHASE_PLAY && !game.state.showHelp) {
      game.togglePause();
      announce('Paused.');
    }
  });

  announce('VoltWord. Morph a 4-letter word one letter at a time. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
