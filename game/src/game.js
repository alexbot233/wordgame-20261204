// Core game state and rules for VoltWord. No drawing, no DOM.
// The player morphs a 4-letter word by changing one letter at a time.
// Each alphabet letter has limited "charges" (battery). Using a letter spends 1 charge.
// Words cannot be reused. Score points per valid morph, with a streak bonus for quick chains.
(function (V) {
  const { BASE_CHARGE, VOWEL_CHARGE, VOWELS, ROUND_SECONDS, SCORE_PER_WORD, STREAK_WINDOW, STREAK_BONUS } = V;
  const { isWord, pickSeed, neighborsOf } = V;

  V.PHASE_TITLE = 'title';
  V.PHASE_PLAY = 'play';
  V.PHASE_PAUSED = 'paused';
  V.PHASE_OVER = 'over';

  V.freshCharges = function freshCharges() {
    const c = {};
    for (let i = 97; i <= 122; i++) {
      const ch = String.fromCharCode(i);
      c[ch] = VOWELS.has(ch) ? VOWEL_CHARGE : BASE_CHARGE;
    }
    return c;
  };

  V.createGame = function createGame(random) {
    const state = {
      phase: V.PHASE_TITLE,
      current: 'volt', // will be set on start
      selected: 1, // which letter index is selected (0-3)
      charges: V.freshCharges(),
      used: new Set(),
      chain: [], // list of words in order
      score: 0,
      bestChain: 0,
      morphs: 0,
      streak: 0,
      streakTimer: 0,
      timeLeft: ROUND_SECONDS,
      // feedback
      message: 'Pick a slot, type a letter to morph the word.',
      messageKind: 'info', // info | good | bad
      messageAge: 0,
      flash: 0, // success flash timer
      shake: 0, // error shake timer
      lastChange: -1, // index of last changed letter
      // for end screen
      bestWord: '',
      endReason: '',
      showHelp: false,
    };

    function reset() {
      state.phase = V.PHASE_TITLE;
      state.current = pickSeed(random);
      state.selected = 1;
      state.charges = V.freshCharges();
      state.used = new Set([state.current]);
      state.chain = [state.current];
      state.score = 0;
      state.bestChain = 1;
      state.morphs = 0;
      state.streak = 0;
      state.streakTimer = 0;
      state.timeLeft = ROUND_SECONDS;
      state.message = 'Pick a slot, type a letter to morph the word.';
      state.messageKind = 'info';
      state.messageAge = 0;
      state.flash = 0;
      state.shake = 0;
      state.lastChange = -1;
      state.bestWord = state.current;
      state.endReason = '';
      state.showHelp = false;
    }

    function start() {
      state.current = pickSeed(random);
      state.selected = 1;
      state.charges = V.freshCharges();
      state.used = new Set([state.current]);
      state.chain = [state.current];
      state.score = 0;
      state.bestChain = 1;
      state.morphs = 0;
      state.streak = 0;
      state.streakTimer = 0;
      state.timeLeft = ROUND_SECONDS;
      state.message = 'Change one letter to form a new word.';
      state.messageKind = 'info';
      state.messageAge = 0;
      state.flash = 0;
      state.shake = 0;
      state.lastChange = -1;
      state.bestWord = state.current;
      state.endReason = '';
      state.showHelp = false;
      state.phase = V.PHASE_PLAY;
    }

    function setMessage(text, kind) {
      state.message = text;
      state.messageKind = kind;
      state.messageAge = 0;
    }

    function moveSelection(dir) {
      if (state.phase !== V.PHASE_PLAY) return;
      state.selected = (state.selected + dir + 4) % 4;
    }

    function selectSlot(index) {
      if (state.phase !== V.PHASE_PLAY) return;
      if (index >= 0 && index < 4) state.selected = index;
    }

    function tryLetter(letter) {
      if (state.phase !== V.PHASE_PLAY) return { ok: false };
      const ch = letter.toLowerCase();
      if (ch < 'a' || ch > 'z') return { ok: false };
      const idx = state.selected;
      const cur = state.current;
      if (cur[idx] === ch) {
        setMessage(`"${ch.toUpperCase()}" is already there. Pick a different letter.`, 'bad');
        state.shake = 0.25;
        return { ok: false, reason: 'same' };
      }
      if ((state.charges[ch] || 0) <= 0) {
        setMessage(`No charge left for "${ch.toUpperCase()}". Try another letter.`, 'bad');
        state.shake = 0.25;
        return { ok: false, reason: 'nocharge' };
      }
      const candidate = cur.slice(0, idx) + ch + cur.slice(idx + 1);
      if (!isWord(candidate)) {
        setMessage(`"${candidate.toUpperCase()}" is not in the word list.`, 'bad');
        state.shake = 0.25;
        return { ok: false, reason: 'notword', candidate };
      }
      if (state.used.has(candidate)) {
        setMessage(`"${candidate.toUpperCase()}" was already used in this chain.`, 'bad');
        state.shake = 0.25;
        return { ok: false, reason: 'used', candidate };
      }
      // Commit the morph.
      state.charges[ch] -= 1;
      state.current = candidate;
      state.used.add(candidate);
      state.chain.push(candidate);
      state.morphs += 1;
      state.lastChange = idx;
      state.flash = 0.35;

      // streak
      if (state.streakTimer > 0) state.streak += 1;
      else state.streak = 1;
      state.streakTimer = STREAK_WINDOW;
      const streakLevel = Math.min(state.streak, STREAK_BONUS.length - 1);
      const bonus = STREAK_BONUS[streakLevel];
      const gained = SCORE_PER_WORD + bonus;
      state.score += gained;
      if (state.chain.length > state.bestChain) state.bestChain = state.chain.length;

      const bonusText = bonus > 0 ? ` +${bonus} streak!` : '';
      setMessage(`${candidate.toUpperCase()}! +${SCORE_PER_WORD}${bonusText}`, 'good');
      return { ok: true, word: candidate, gained };
    }

    function anyMovesLeft() {
      return neighborsOf(state.current, state.used, state.charges).length > 0;
    }

    function tick(dt) {
      if (state.phase !== V.PHASE_PLAY) return;
      if (state.showHelp) {
        // Don't drain time or streak while reading help, but let visual effects settle.
        if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
        if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
        return;
      }
      state.timeLeft -= dt;
      state.messageAge += dt;
      if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
      if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
      if (state.streakTimer > 0) {
        state.streakTimer -= dt;
        if (state.streakTimer <= 0) {
          state.streakTimer = 0;
          state.streak = 0;
        }
      }
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        endRound('Time is up!');
        return;
      }
      if (!anyMovesLeft()) {
        endRound('No more moves - the battery is drained!');
      }
    }

    function endRound(reason) {
      state.phase = V.PHASE_OVER;
      state.endReason = reason;
      state.showHelp = false;
      // pick a "best word" to show - just the last one or longest chain note
      state.bestWord = state.current;
    }

    function togglePause() {
      if (state.phase === V.PHASE_PLAY) {
        state.phase = V.PHASE_PAUSED;
        state.showHelp = false;
        setMessage('Paused.', 'info');
      } else if (state.phase === V.PHASE_PAUSED) {
        state.showHelp = false;
        state.phase = V.PHASE_PLAY;
        setMessage('Back in - keep the chain going!', 'info');
      }
    }

    function toggleHelp() {
      // Help is available from any phase. During play it acts like a soft pause overlay.
      state.showHelp = !state.showHelp;
    }

    function closeHelp() {
      state.showHelp = false;
    }

    // For shot mode: simulate a sequence of moves deterministically.
    function forceState(patch) {
      Object.assign(state, patch);
    }

    reset();
    return { state, reset, start, moveSelection, selectSlot, tryLetter, tick, togglePause, toggleHelp, closeHelp, anyMovesLeft, forceState };
  };
})(window.VoltWord = window.VoltWord || {});
