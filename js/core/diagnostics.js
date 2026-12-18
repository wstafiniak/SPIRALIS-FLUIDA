/* SPIRALIS FLUIDA — diagnostyka runtime (classic script, zgodny z file://). */
(function (global) {
  'use strict';

  const app = global.MONOCHROME_CAD = global.MONOCHROME_CAD || {};
  const state = { ready: false, lastModule: 'inicjalizacja', errors: [] };
  let panel = null;

  function ensurePanel() {
    if (panel || !document.body) return panel;
    panel = document.createElement('section');
    panel.id = 'app-diagnostics-panel';
    panel.setAttribute('role', 'alert');
    panel.style.cssText = [
      'position:fixed', 'left:12px', 'right:12px', 'bottom:12px', 'z-index:99999',
      'display:none', 'max-height:38vh', 'overflow:auto', 'padding:12px 14px',
      'background:#2b1111', 'color:#fff', 'border:1px solid #a44', 'border-radius:8px',
      'font:12px/1.5 monospace', 'white-space:pre-wrap', 'box-shadow:0 8px 30px #0008'
    ].join(';');
    document.body.appendChild(panel);
    return panel;
  }

  function reportError(error, moduleName) {
    const err = error instanceof Error ? error : new Error(String(error));
    const module = moduleName || state.lastModule || 'nieznany moduł';
    const record = { module, message: err.message, stack: err.stack || '', time: new Date().toISOString() };
    state.errors.push(record);
    console.error(`[SPIRALIS FLUIDA][${module}]`, err);

    const target = ensurePanel();
    if (target) {
      target.style.display = 'block';
      const details = document.createElement('details');
      details.open = true;
      const summary = document.createElement('summary');
      summary.textContent = `Błąd modułu: ${module} — ${err.message}`;
      const pre = document.createElement('pre');
      pre.style.cssText = 'margin:8px 0 0;white-space:pre-wrap;overflow-wrap:anywhere';
      pre.textContent = record.stack;
      details.append(summary, pre);
      target.appendChild(details);
    }
    return record;
  }

  function warn(message, moduleName) {
    console.warn(`[SPIRALIS FLUIDA][${moduleName || state.lastModule}] ${message}`);
  }

  function setModule(name) { state.lastModule = name || 'nieznany moduł'; }
  function markReady() {
    state.ready = true;
    console.info('[SPIRALIS FLUIDA] Silnik uruchomiony poprawnie.');
  }
  function getStatus() {
    return { ready: state.ready, lastModule: state.lastModule, errors: state.errors.slice() };
  }

  global.addEventListener('error', function (event) {
    reportError(event.error || event.message, state.lastModule);
  });
  global.addEventListener('unhandledrejection', function (event) {
    reportError(event.reason, state.lastModule);
  });

  app.diagnostics = Object.freeze({ reportError, warn, setModule, markReady, getStatus });
})(window);
