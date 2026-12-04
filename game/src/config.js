// Tuning numbers and palette for VoltWord.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window.
(function (V) {
  V.FIELD = { width: 1280, height: 720 };

  V.STEP = 1 / 60;

  /** Round length in seconds. */
  V.ROUND_SECONDS = 75;

  /** Charges per letter at round start. Vowels get a small boost because they are needed often. */
  V.BASE_CHARGE = 2;
  V.VOWEL_CHARGE = 3;
  V.VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);

  /** Scoring. */
  V.SCORE_PER_WORD = 10;
  V.STREAK_WINDOW = 6; // seconds to keep streak alive
  V.STREAK_BONUS = [0, 0, 5, 10, 15]; // index = streak level (capped)

  /** How many recent words to show in the chain trail. */
  V.TRAIL_SHOW = 7;

  V.PALETTE = {
    bgTop: '#0b1020',
    bgBottom: '#141b2d',
    panel: '#1a2236ee',
    panelSolid: '#1a2236',
    panelBorder: '#2e3a57',
    text: '#eef3ff',
    muted: '#9aa7c2',
    accent: '#7cf4c6',
    accent2: '#6fb7ff',
    gold: '#ffd86b',
    danger: '#ff6b7a',
    good: '#7cf4c6',
    tile: '#232d45',
    tileActive: '#2f3e63',
    tileBorder: '#3a4a72',
    keyBg: '#1f2940',
    keyDead: '#161c2b',
    keyText: '#dbe6ff',
    keyDeadText: '#4a5672',
    pip: '#7cf4c6',
    pipEmpty: '#2a3550',
    used: '#6fb7ff',
    flash: '#7cf4c633',
  };

  V.FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  V.MONO = '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace';

  /** LocalStorage key for best score (this browser only). */
  V.BEST_KEY = 'voltword.best';
})(window.VoltWord = window.VoltWord || {});
// Classic-script conversion: no import/export; shared via window.VoltWord for file:// compatibility.
