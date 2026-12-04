// Keyboard and pointer input for VoltWord.
// - Arrow Left/Right (or Tab) moves the selected letter slot.
// - Typing A-Z attempts to morph the selected slot to that letter.
// - Enter/Space starts or restarts; P/Escape pauses.
// - Mouse/touch: click a letter slot to select it, click an on-screen key to type it,
//   click buttons/panel areas for start/pause/restart.
(function (V) {
  V.ACTION_START = 1;
  V.ACTION_PAUSE = 2;
  V.ACTION_LEFT = 4;
  V.ACTION_RIGHT = 8;
  V.ACTION_HELP = 16;

  V.createInput = function createInput(canvas) {
    let actions = 0;
    let typed = []; // queue of letters typed
    let pointer = null; // {x,y} in canvas pixel coords, consumed once
    let pointerDown = false;

    function queueAction(flag) { actions |= flag; }

    window.addEventListener('keydown', (event) => {
      // Ignore modified shortcuts (Ctrl/Cmd/Alt) so browser shortcuts still work.
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const code = event.code;
      if (code === 'ArrowLeft') { queueAction(V.ACTION_LEFT); event.preventDefault(); return; }
      if (code === 'ArrowRight') { queueAction(V.ACTION_RIGHT); event.preventDefault(); return; }
      if (code === 'Tab') {
        // Tab cycles slots; Shift+Tab goes backward.
        if (event.shiftKey) queueAction(V.ACTION_LEFT); else queueAction(V.ACTION_RIGHT);
        event.preventDefault();
        return;
      }
      if (code === 'Enter' || code === 'Space') {
        if (!event.repeat) queueAction(V.ACTION_START);
        event.preventDefault();
        return;
      }
      if (code === 'KeyP' || code === 'Escape') {
        if (!event.repeat) queueAction(V.ACTION_PAUSE);
        event.preventDefault();
        return;
      }
      if (code === 'KeyH' || code === 'F1' || (code === 'Slash' && event.shiftKey)) {
        // H, F1, or '?' toggles help
        if (!event.repeat) queueAction(V.ACTION_HELP);
        event.preventDefault();
        return;
      }
      // Letter keys (only when not holding modifiers handled above)
      if (code.startsWith('Key') && code.length === 4) {
        if (!event.repeat) {
          typed.push(code.slice(3).toLowerCase());
        }
        event.preventDefault();
        return;
      }
    });

    // Pointer -> record position in CSS pixels relative to canvas; renderer maps to field coords.
    function recordPointer(event) {
      const rect = canvas.getBoundingClientRect();
      pointer = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        w: rect.width,
        h: rect.height,
      };
    }

    canvas.addEventListener('pointerdown', (event) => {
      recordPointer(event);
      pointerDown = true;
    });

    // Also support click on whole window for start convenience on title (but canvas covers it)
    window.addEventListener('blur', () => { /* no sticky state to clear for this game */ });

    return {
      takeActions() {
        const a = actions;
        actions = 0;
        return a;
      },
      takeTyped() {
        const t = typed;
        typed = [];
        return t;
      },
      /** Discard any queued letters (e.g. when not in play) so they don't leak across phases. */
      clearTyped() {
        typed = [];
      },
      takePointer() {
        const p = pointer;
        pointer = null;
        return p;
      },
    };
  };
})(window.VoltWord = window.VoltWord || {});
