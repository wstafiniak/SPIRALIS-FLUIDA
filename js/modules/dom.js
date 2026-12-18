/* SPIRALIS FLUIDA — wspólny dostęp do elementów interfejsu.
 * Centralizuje wyszukiwanie i walidację referencji oraz wiązanie kontrolek. */
(function (global) {
    const api = global.MONOCHROME_CAD = global.MONOCHROME_CAD || {};
    const INTEGER_KEYS = new Set(['totalSteps', 'c2StartOrthoSteps', 'c2EndOrthoSteps']);

    function get(id, root) {
        return (root || global.document).getElementById(id);
    }

    function bindClick(id, handler) {
        const element = get(id);
        if (!element) {
            console.warn(`Brak elementu DOM dla przycisku: ${id}`);
            return false;
        }
        element.addEventListener('click', handler);
        return true;
    }

    const LAYER_OFF_CLASS = 'px-2.5 py-1.5 bg-[#0d0d0d] text-[#666666] border border-[#242424] text-xs font-medium rounded-lg transition';

    function bindLayerToggle({ btnId, stateKey, state, activeClasses, render }) {
        const btn = get(btnId);
        if (!btn) return false;
        const paint = () => { btn.className = state[stateKey] ? activeClasses : LAYER_OFF_CLASS; };
        bindClick(btnId, () => { state[stateKey] = !state[stateKey]; paint(); render(); });
        paint();
        return () => paint();
    }

    function getSvgLayers(root) {
        const ids = ['cad-svg', 'layer-grid', 'layer-stairs', 'layer-cheeks', 'layer-walkline', 'layer-labels', 'layer-dimensions', 'viewport-container'];
        const result = Object.fromEntries(ids.map(id => [id, get(id, root)]));
        const missing = ids.filter(id => !result[id]);
        if (missing.length) throw new Error(`Brak elementów DOM: ${missing.join(', ')}`);
        return result;
    }

    // Para suwak/pole liczbowe. Wartości całkowite (liczba stopni, stopnie wejścia/wyjścia)
    // są zaokrąglane, a promienie zachowują min. 20 cm szerokości biegu.
    function bindInputPair({ rangeId, numId, stateKey, state, render, callback }) {
        const rng = get(rangeId);
        const num = get(numId);
        if (!rng || !num) {
            console.warn(`Brak elementu DOM dla powiązania: ${rangeId} / ${numId}`);
            return false;
        }
        const min = parseFloat(num.min);
        const max = parseFloat(num.max);
        api.controls.bindInputPair({
            range: rng,
            number: num,
            readValue: raw => {
                let v = parseFloat(raw);
                if (!Number.isFinite(v)) v = state[stateKey];
                if (Number.isFinite(min)) v = Math.max(min, v);
                if (Number.isFinite(max)) v = Math.min(max, v);
                if (INTEGER_KEYS.has(stateKey)) v = Math.round(v);
                if (stateKey === 'rOut') v = Math.max(v, state.rIn + 20);
                if (stateKey === 'rIn') v = Math.min(v, state.rOut - 20);
                return v;
            },
            onChange: v => {
                state[stateKey] = v;
                if (callback) callback();
                render();
            }
        });
        return true;
    }

    api.dom = Object.freeze({ get, getSvgLayers, bindClick, bindLayerToggle, bindInputPair });
})(window);
