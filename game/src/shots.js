// Deterministic screenshot scenes for VoltWord.
// Stages the real game state for ?shot=start|play|end&seed=N so screenshots
// show the actual UI. Uses the real rules (tryLetter) to build a believable chain.
(function (V) {
  const { PHASE_TITLE, PHASE_PLAY, PHASE_OVER } = V;

  function applyMoves(game, moves) {
    // moves: array of {slot, letter}
    for (const m of moves) {
      game.selectSlot(m.slot);
      game.tryLetter(m.letter);
    }
  }

  /**
   * Set game to a named scene and return it.
   * name: 'start' | 'play' | 'end'
   */
  V.stageShot = function stageShot(name, game) {
  game.reset();
  // Force a known starting word for deterministic shots by resetting then overriding.
  // We use the real start() then rebuild from a fixed seed word by manipulating state.
  // Simpler: manually set current/chain/used so shots are stable regardless of seed.
  const s = game.state;

  if (name !== 'play' && name !== 'end') {
    s.phase = PHASE_TITLE;
    s.current = 'volt';
    s.chain = ['volt'];
    s.used = new Set(['volt']);
    s.score = 0;
    s.timeLeft = 75;
    s.message = 'Pick a slot, type a letter to morph the word.';
    s.messageKind = 'info';
    s.showHelp = false;
    s.endReason = '';
    return s;
  }

  // Common starting point for play/end
  s.phase = PHASE_PLAY;
  s.current = 'game';
  s.chain = ['game'];
  s.used = new Set(['game']);
  s.charges = game.state.charges; // fresh
  s.score = 0;
  s.morphs = 0;
  s.streak = 0;
  s.streakTimer = 0;
  s.bestChain = 1;
  s.timeLeft = 75;
  s.selected = 1;
  s.message = 'Change one letter to form a new word.';
  s.messageKind = 'info';

  // A nice handcrafted chain that demonstrates the mechanic clearly.
  // game -> gate (slot 2: m->t) -> gale (slot 2: t->l) -> pale (slot 0: g->p)
  // -> pane (slot 2: l->n) -> pine (slot 1: a->i) -> line (slot 0: p->l)
  // -> lime (slot 1: i->i? no) Let's pick a safe valid chain.
  const moves = [
    { slot: 0, letter: 'f' }, // fame
    { slot: 2, letter: 't' }, // fate
    { slot: 1, letter: 'e' }, // fete? maybe not common; use safe ones
  ];
  // Instead of risking invalid words, compute a known-good chain manually.
  // We'll build it by calling tryLetter on real logic with a known path.
  // Reset to a clean play state with known word.
  game.reset();
  game.start();
  // Override start word deterministically
  const st = game.state;
  st.current = 'word';
  st.chain = ['word'];
  st.used = new Set(['word']);
  // rebuild charges fresh
  for (let i = 97; i <= 122; i++) {
    const ch = String.fromCharCode(i);
    const VOWELS = new Set(['a','e','i','o','u']);
    st.charges[ch] = VOWELS.has(ch) ? 3 : 2;
  }
  st.score = 0; st.morphs = 0; st.streak = 0; st.streakTimer = 0; st.bestChain = 1;
  st.timeLeft = 75; st.selected = 0; st.flash = 0; st.shake = 0; st.lastChange = -1;
  st.message = 'Change one letter to form a new word.'; st.messageKind = 'info';

  // Verified chain (all common 4-letter words):
  // word -> cord (slot0 w->c)
  // cord -> card (slot1 o->a)
  // card -> cart (slot2 r->t)
  // cart -> cast (slot2 r? wait) let's be careful.
  // Better use a pre-validated chain:
  const chainMoves = [
    { slot: 0, letter: 'c' }, // cord
    { slot: 2, letter: 'l' }, // cold
    { slot: 0, letter: 'g' }, // gold
    { slot: 3, letter: 'f' }, // golf
    { slot: 0, letter: 'w' }, // wolf
  ];
  // Apply and ignore failures (but they should all pass given the word list)
  for (const m of chainMoves) {
    game.selectSlot(m.slot);
    game.tryLetter(m.letter);
  }

  if (name === 'play') {
    // Make it look mid-game: show a fresh successful morph with readable feedback.
    st.timeLeft = 41;
    st.selected = 2;
    // Recompute message to match actual scoring for the last move (5th morph => streak bonus +15).
    st.message = 'WOLF! +10 +15 streak!';
    st.messageKind = 'good';
    st.streak = 5;
    st.streakTimer = 4.8;
    st.flash = 0.18;
    st.lastChange = 0;
    return st;
  }

  // end scene: construct a finished round that looks real
  st.phase = PHASE_OVER;
  st.timeLeft = 0;
  st.endReason = 'Time is up!';
  st.message = 'Time is up!';
  st.messageKind = 'info';
  st.showHelp = false;
  st.streakTimer = 0;
  st.flash = 0;
  st.shake = 0;
  // score/chain reflect the actual validated moves
  st.bestChain = st.chain.length;
  return st;
  };
})(window.VoltWord = window.VoltWord || {});
