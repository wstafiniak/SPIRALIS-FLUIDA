/**
 * SPIRALIS FLUIDA — silnik interfejsu: generator rzutu schodów spiralnych, rozwinięć policzków,
 * rysunku części DXF, raportu PDF i wyceny. Geometria jest liczona w modułach (stair-geometry.js).
 */
(function () {
    'use strict';
    const M = window.MONOCHROME_CAD;
    const DOM = M.dom;
    const state = M.state.createInitialState();

    /* ---------- Para suwak / pole liczbowe ---------- */
    const INPUT_PAIRS = [
        ['rng-r-out', 'num-r-out', 'rOut'], ['rng-r-in', 'num-r-in', 'rIn'], ['rng-angle', 'num-angle', 'totalAngle'],
        ['rng-step-g', 'num-step-g', 'stepG'], ['rng-total-steps', 'num-total-steps', 'totalSteps'],
        ['rng-wl-pct', 'num-wl-pct', 'walklinePct'], ['rng-wl-cm', 'num-wl-cm', 'walklineCm'],
        ['rng-total-h', 'num-total-h', 'totalH'], ['rng-tread-t', 'num-tread-t', 'treadT'], ['rng-nose-n', 'num-nose-n', 'noseN'],
        ['rng-cheek-w', 'num-cheek-w', 'cheekW'],
        ['rng-c2-start-ortho', 'num-c2-start-ortho', 'c2StartOrthoSteps'], ['rng-c2-end-ortho', 'num-c2-end-ortho', 'c2EndOrthoSteps'],
        ['rng-c2-rot-gain', 'num-c2-rot-gain', 'c2RotGainPct'], ['rng-c2-rot-bias', 'num-c2-rot-bias', 'c2RotBiasPct'],
        ['rng-c2-blend-steps', 'num-c2-blend-steps', 'c2BlendSteps'], ['rng-spline-softness', 'num-spline-softness', 'splineSoftnessPct'],
        ['rng-spline-wmin', 'num-spline-wmin', 'splineWminCm'], ['rng-cheek-balance', 'num-cheek-balance', 'cheekBalancePct'],
        ['rng-foot-gap', 'num-foot-gap', 'footToeGapCm'], ['rng-foot-shift', 'num-foot-shift', 'footShiftCm']
    ];
    const SINGLE_INPUTS = [
        ['sel-winding-method', 'windingMethod'], ['sel-walkline-mode', 'walklineMode'], ['num-clearance-mm', 'clearanceMm'],
        ['num-cheek-thickness', 'cheekThicknessCm'], ['num-tenon-depth', 'tenonDepthCm']
    ];
    const BOUNDS = { clearanceMm: [0, 5], cheekThicknessCm: [1, 20], tenonDepthCm: [0, 10] };
    for (const [, numId, key] of INPUT_PAIRS) {
        const el = DOM.get(numId);
        if (el) BOUNDS[key] = [parseFloat(el.min), parseFloat(el.max)];
    }
    const INTEGER_KEYS = new Set(['totalSteps', 'c2StartOrthoSteps', 'c2EndOrthoSteps']);

    // Odfiltrowanie i walidacja stanu z autozapisu / importu (typy, zakresy, wartości wyliczeniowe).
    function sanitizeStatePatch(patch) {
        const defaults = M.state.createInitialState();
        const out = {};
        for (const [k, v] of Object.entries(patch || {})) {
            if (!(k in defaults)) continue;
            const d = defaults[k];
            if (typeof d === 'number') {
                let n = Number(v);
                if (!Number.isFinite(n)) continue;
                if (BOUNDS[k] && Number.isFinite(BOUNDS[k][0]) && Number.isFinite(BOUNDS[k][1])) n = Math.min(BOUNDS[k][1], Math.max(BOUNDS[k][0], n));
                if (INTEGER_KEYS.has(k)) n = Math.round(n);
                out[k] = n;
            } else if (typeof d === 'boolean') { if (typeof v === 'boolean') out[k] = v; }
            else if (typeof d === 'string') { if (typeof v === 'string') out[k] = v; }
        }
        const enums = { windingMethod: ['spline-c2', 'radial'], walklineMode: ['percent', 'offset-outer', 'offset-inner'], devCheekSide: ['outer', 'inner'], activeTab: ['plan', 'cheek'] };
        for (const [k, allowed] of Object.entries(enums)) if (k in out && !allowed.includes(out[k])) delete out[k];
        return out;
    }
    function enforceRadii() {
        if (state.rOut < state.rIn + 20) state.rOut = state.rIn + 20;
    }

    /* ---------- Autozapis, wycena (domyślne), pomocnicze ---------- */
    const WORKSPACE_VIEWS = ['plan', 'cheek-outer', 'cheek-inner', 'treads', 'parts-dxf'];
    let currentProjectName = '';
    let autosaved = null;
    let activeWorkspaceView = 'plan';
    try {
        autosaved = JSON.parse(localStorage.getItem('monochromeCadAutosave') || 'null');
        if (autosaved && autosaved.state) Object.assign(state, sanitizeStatePatch(autosaved.state));
        if (autosaved && autosaved.projectName) currentProjectName = String(autosaved.projectName).slice(0, 120);
        if (WORKSPACE_VIEWS.includes(autosaved && autosaved.activeWorkspaceView)) activeWorkspaceView = autosaved.activeWorkspaceView;
        enforceRadii();
    } catch (e) { /* uszkodzony autozapis — start z wartości domyślnych */ }
    if (activeWorkspaceView.startsWith('cheek-')) { state.activeTab = 'cheek'; state.devCheekSide = activeWorkspaceView.endsWith('inner') ? 'inner' : 'outer'; }
    else state.activeTab = 'plan';

    const quoteDefaults = { materialRate: 4500, wastePct: 30, density: 700, projectHours: 8, projectRate: 150, cncHours: 20, cncRate: 180, passes: 3, feed: 6, toolDia: 10, stepdown: 6, finishHours: 24, finishRate: 100, assemblyHours: 16, workers: 2, assemblyRate: 120, finishMaterialRate: 60, hardware: 800, transport: 600, marginPct: 15, discountPct: 0, vatPct: 23, validDays: 14, client: 'Kowalski', offerNo: '', notes: '' };
    let quoteValues = { ...quoteDefaults, ...((autosaved && autosaved.quoteValues) || {}) };
    // Nazwa klienta w nagłówku arkusza (edytowalna; wspólna z polem „Klient” w wycenie i raportem).
    const DEFAULT_CLIENT = 'Kowalski';
    const clientLbl = DOM.get('patent-client-lbl');
    function updateHeaderClient() {
        if (clientLbl && document.activeElement !== clientLbl) clientLbl.textContent = String(quoteValues.client || '').trim() || DEFAULT_CLIENT;
    }
    const persistCurrentSession = () => { try { localStorage.setItem('monochromeCadAutosave', JSON.stringify({ state: { ...state }, projectName: currentProjectName, activeWorkspaceView, quoteValues, savedAt: new Date().toISOString() })); } catch (e) { /* brak miejsca / tryb prywatny */ } };
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const money = v => Number(v).toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' });

    /* ---------- Warstwy SVG, kamera ---------- */
    const views = { plan: { x: 0, y: 0, scale: 1.5, initialized: false }, cheek: { x: 0, y: 0, scale: 1.5, initialized: false }, cnc: { x: 0, y: 0, scale: 1, initialized: false } };
    const dragState = { isDragging: false, startX: 0, startY: 0 };
    const { polarToCartesian, getWalklinePointAtDistance, buildCheekSegmentPath } = M.geometryPrimitives;
    const svgLayers = DOM.getSvgLayers();
    const svg = svgLayers['cad-svg'];
    const layerGrid = svgLayers['layer-grid'], layerStairs = svgLayers['layer-stairs'], layerCheeks = svgLayers['layer-cheeks'];
    const layerWalkline = svgLayers['layer-walkline'];
    const layerLabels = svgLayers['layer-labels'], layerDimensions = svgLayers['layer-dimensions'];
    const gridPatternRect = DOM.get('grid-pattern-rect');
    const viewport = svgLayers['viewport-container'];
    const cncPreview = DOM.get('cnc-part-drawing-preview');

    let toastTimeout;
    function showToast(msg) {
        const toast = DOM.get('toast-msg');
        toast.textContent = msg;
        toast.classList.remove('opacity-0');
        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => toast.classList.add('opacity-0'), 2800);
    }
    function createSvgEl(tag, attrs = {}) {
        const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        return el;
    }

    if (clientLbl) {
        clientLbl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); clientLbl.blur(); } });
        clientLbl.addEventListener('blur', () => {
            quoteValues.client = clientLbl.textContent.trim().slice(0, 60) || DEFAULT_CLIENT;
            clientLbl.textContent = quoteValues.client;
            const field = DOM.get('quote-inputs').querySelector('[data-q="client"]');
            if (field) field.value = quoteValues.client;
            persistCurrentSession();
        });
    }

    /* ---------- Geometria (z pamięcią podręczną) ---------- */
    let geomCache = { key: null, data: null, drawing: null };
    let latestGeometryData = null;
    function geometryKey() {
        const o = {};
        for (const k in state) if (!k.startsWith('show') && !k.startsWith('foot') && k !== 'activeTab') o[k] = state[k];
        return JSON.stringify(o);
    }
    function getGeometry() {
        const key = geometryKey();
        if (geomCache.key !== key) geomCache = { key, data: M.stairGeometry.computeFullStairData({ ...state }), drawing: null };
        return geomCache.data;
    }
    function getCncDrawing() {
        const data = getGeometry();
        if (!geomCache.drawing) geomCache.drawing = M.cncDxfExport.buildPartDrawing(data.cncWorkpieces, { tenonDepthCm: data.cncData.pocketDepthCm });
        return geomCache.drawing;
    }

    // Ślady stóp zależą od geometrii i od dwóch parametrów (odstęp palców, przesunięcie grupy) — własny cache.
    let fpCache = { key: null, data: null };
    function getFootprints(data) {
        const key = `${geomCache.key}|${state.footToeGapCm}|${state.footShiftCm}`;
        if (fpCache.key !== key) fpCache = { key, data: M.footprints.buildFootprints(data, state, { toeGapCm: state.footToeGapCm, shiftCm: state.footShiftCm }) };
        return fpCache.data;
    }

    /* ---------- Wiązanie kontrolek ---------- */
    let rafId = 0;
    const renderSoon = () => { if (rafId) return; rafId = requestAnimationFrame(() => { rafId = 0; render(); }); };
    for (const [rangeId, numId, stateKey] of INPUT_PAIRS) DOM.bindInputPair({ rangeId, numId, stateKey, state, render: renderSoon });

    const cleanNumber = (el, key, fallback) => { const v = Number(el.value); const b = BOUNDS[key]; let n = Number.isFinite(v) ? v : fallback; if (b) n = Math.min(b[1], Math.max(b[0], n)); return n; };
    DOM.get('num-clearance-mm').addEventListener('change', e => { state.clearanceMm = cleanNumber(e.target, 'clearanceMm', 4); e.target.value = state.clearanceMm; render(); });
    DOM.get('num-cheek-thickness').addEventListener('change', e => { state.cheekThicknessCm = cleanNumber(e.target, 'cheekThicknessCm', 4); e.target.value = state.cheekThicknessCm; render(); });
    DOM.get('num-tenon-depth').addEventListener('change', e => {
        const max = Math.max(0, Math.min(10, state.rIn - 0.1));
        const v = Number(e.target.value);
        state.tenonDepthCm = Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 2;
        e.target.value = state.tenonDepthCm; render();
    });
    DOM.get('chk-risers').addEventListener('change', e => { state.includeRisers = e.target.checked; render(); });

    DOM.bindClick('btn-center-walkline', () => {
        state.walklineMode = 'percent'; state.walklinePct = 50;
        syncStateToInputs(); render();
        showToast('Ustawiono środkową linię biegu (50% szerokości)');
    });

    const C2_DEFAULTS = { c2StartOrthoSteps: 3, c2EndOrthoSteps: 3, c2RotGainPct: 100, c2RotBiasPct: 0, c2BlendSteps: 2, splineSoftnessPct: 65, splineWminCm: 10, cheekBalancePct: 50 };
    DOM.bindClick('btn-reset-kopyto-c2', () => { Object.assign(state, C2_DEFAULTS); syncStateToInputs(); render(); showToast('Przywrócono domyślne parametry Kopyta C2'); });

    /* ---------- Widoki robocze ---------- */
    const SUBTITLES = { plan: 'Rzut 2D', 'cheek-outer': 'Policzek zewnętrzny — rozwinięcie produkcyjne', 'cheek-inner': 'Policzek wewnętrzny — rozwinięcie produkcyjne', treads: 'Stopnie — formatki', 'parts-dxf': 'Rysunek DXF — dokumentacja produkcyjna' };
    const cameraKey = () => activeWorkspaceView === 'parts-dxf' ? 'cnc' : state.activeTab;

    function syncWorkspaceViewUI() {
        document.querySelectorAll('#workspace-view-toolbar [data-workspace-view]').forEach(button => {
            const active = button.dataset.workspaceView === activeWorkspaceView;
            button.className = `workspace-view-btn px-3 py-1.5 rounded-lg text-xs ${active ? 'font-bold bg-[#2b2b2b] text-white border border-[#595959] shadow-xs' : 'font-medium text-[#a3a3a3] hover:text-white border border-transparent'}`;
        });
        const isDxf = activeWorkspaceView === 'parts-dxf';
        svg.style.display = isDxf ? 'none' : 'block';
        cncPreview.style.display = isDxf ? 'block' : 'none';
        DOM.get('cad-legend').classList.toggle('hidden', activeWorkspaceView !== 'plan');
        const subtitle = DOM.get('patent-fig-subtitle');
        if (subtitle) subtitle.textContent = SUBTITLES[activeWorkspaceView] || SUBTITLES.plan;
    }

    function switchWorkspaceView(mode) {
        if (!WORKSPACE_VIEWS.includes(mode)) return;
        const sideChanged = mode.startsWith('cheek-') && state.devCheekSide !== (mode === 'cheek-outer' ? 'outer' : 'inner');
        if (mode === 'cheek-outer' || mode === 'cheek-inner') { state.devCheekSide = mode === 'cheek-outer' ? 'outer' : 'inner'; state.activeTab = 'cheek'; }
        else state.activeTab = 'plan';
        activeWorkspaceView = mode;
        syncWorkspaceViewUI();
        render();
        const v = views[cameraKey()];
        if (!v.initialized || sideChanged) resetView(); else updateViewBox();
    }
    document.querySelectorAll('[data-workspace-view]').forEach(button => button.addEventListener('click', () => switchWorkspaceView(button.dataset.workspaceView)));

    function updateDirectionUI() {
        const on = "py-1.5 px-2 rounded-lg text-xs font-bold border bg-[#2e2e2e] border-[#666666] text-[#ffffff] transition flex items-center justify-center gap-1.5";
        const off = "py-1.5 px-2 rounded-lg text-xs font-medium border bg-[#0d0d0d] border-[#2b2b2b] text-[#8a8a8a] hover:bg-[#1f1f1f] transition flex items-center justify-center gap-1.5";
        DOM.get('dir-cw').className = state.clockwise ? on : off;
        DOM.get('dir-ccw').className = state.clockwise ? off : on;
    }
    DOM.bindClick('dir-cw', () => { state.clockwise = true; updateDirectionUI(); render(); });
    DOM.bindClick('dir-ccw', () => { state.clockwise = false; updateDirectionUI(); render(); });

    function updateWalklineModeUI() {
        const pct = state.walklineMode === 'percent';
        DOM.get('box-walkline-percent').classList.toggle('hidden', !pct);
        DOM.get('box-walkline-cm').classList.toggle('hidden', pct);
        if (!pct) DOM.get('lbl-wl-cm').textContent = state.walklineMode === 'offset-outer' ? 'Odsunięcie od policzka zewn. (R_zew − offset)' : 'Odsunięcie od policzka wewn. (R_wew + offset)';
    }
    DOM.get('sel-walkline-mode').addEventListener('change', e => { state.walklineMode = e.target.value; updateWalklineModeUI(); render(); });

    function updateWindingMethodUI() {
        DOM.get('box-kopyto-c2').classList.toggle('hidden', state.windingMethod !== 'spline-c2');
    }
    DOM.get('sel-winding-method').addEventListener('change', e => {
        state.windingMethod = e.target.value === 'radial' ? 'radial' : 'spline-c2';
        updateWindingMethodUI(); render();
        showToast(`Wybrano metodę: ${e.target.options[e.target.selectedIndex].text}`);
    });

    const layerToggleClass = "px-2.5 py-1.5 bg-[#292929] text-[#ffffff] border border-[#595959] text-xs font-medium rounded-lg transition";
    const layerPainters = [];
    for (const [btnId, stateKey] of [['btn-toggle-cheeks', 'showCheeks'], ['btn-toggle-c2zone', 'showC2Zone'], ['btn-toggle-chart', 'showChart'], ['btn-toggle-footprints', 'showFootprints'], ['btn-toggle-dims', 'showDimensions'], ['btn-toggle-points', 'showPoints'], ['btn-toggle-grid', 'showGrid']]) {
        const painter = DOM.bindLayerToggle({ btnId, stateKey, state, activeClasses: layerToggleClass, render });
        if (painter) layerPainters.push(painter);
    }

    // Synchronizacja wszystkich kontrolek ze stanem (po imporcie i resecie).
    function syncStateToInputs() {
        for (const [r, n, k] of INPUT_PAIRS) { const re = DOM.get(r), ne = DOM.get(n); if (re) re.value = state[k]; if (ne) ne.value = state[k]; }
        for (const [id, k] of SINGLE_INPUTS) { const el = DOM.get(id); if (el) el.value = state[k]; }
        DOM.get('chk-risers').checked = state.includeRisers;
        updateDirectionUI(); updateWalklineModeUI(); updateWindingMethodUI();
        layerPainters.forEach(p => p());
    }

    /* ---------- Renderery ---------- */
    function renderPlanView(data) {
        return window.StairPlanRenderer.renderPlanView(data, { state, layerStairs, layerLabels, layerCheeks, layerWalkline, layerDimensions, createSvgEl, buildCheekSegmentPath, getWalklinePointAtDistance, polarToCartesian });
    }
    function renderCheekDevelopmentView(data) {
        return window.StairCheekRenderer.renderCheekDevelopmentView(data, { state, layerGrid, layerStairs, layerWalkline, layerCheeks, layerLabels, layerDimensions, createSvgEl });
    }
    function renderTreadsView(data) {
        if (!data.treadContours || !data.treadContours.length) throw new Error('Brak osobnych obrysów stopni CNC.');
        for (const tread of data.treadContours) {
            const points = tread.points.slice(0, -1).map(p => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
            layerStairs.appendChild(createSvgEl('polygon', { points, fill: '#f7f7f7', stroke: '#111111', 'stroke-width': '1.1', 'stroke-linejoin': 'round' }));
            const n = tread.points.length - 1;
            const label = createSvgEl('text', { x: tread.points.slice(0, -1).reduce((s, p) => s + p.x, 0) / n, y: tread.points.slice(0, -1).reduce((s, p) => s + p.y, 0) / n, fill: '#111111', 'font-size': '7.5', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
            label.textContent = String(tread.stepNumber);
            layerLabels.appendChild(label);
        }
    }

    function renderCncPartDrawing() {
        const status = DOM.get('cnc-dxf-status');
        try {
            const drawing = getCncDrawing();
            const H = drawing.bounds.maxY;
            const pts = arr => arr.map(p => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
            const shapes = drawing.parts.map(item => {
                const f = item.frame;
                const ops = item.operations.map(op => `<polygon points="${pts(op.points)}" fill="none" stroke="${op.type === 'tread-pocket' ? '#555' : '#888'}" stroke-width="0.16"/>`).join('');
                return `<rect x="${f.x}" y="${f.y}" width="${f.width}" height="${f.height}" fill="#fff" stroke="#555" stroke-width="0.35"/><polygon points="${pts(item.points)}" fill="#f2f2f2" stroke="${item.kind === 'tread' ? '#111' : '#333'}" stroke-width="0.22" stroke-linejoin="round"/>${ops}`;
            }).join('');
            const labels = drawing.parts.map(item => `<text x="${item.titleX}" y="${H - item.titleY}" font-size="2.8" font-family="monospace" font-weight="bold" fill="#111">${escapeHtml(item.label)}</text>` +
                item.noteLines.map((line, i) => `<text x="${item.dimensionX}" y="${H - (item.dimensionY + i * 2.6)}" font-size="1.8" font-family="monospace" fill="#333">${escapeHtml(line)}</text>`).join('')).join('');
            cncPreview.setAttribute('preserveAspectRatio', 'none');
            cncPreview.innerHTML = `<rect x="-5" y="-5" width="${drawing.bounds.maxX + 10}" height="${H + 10}" fill="#fff"/><g transform="translate(0 ${H}) scale(1 -1)">${shapes}</g>${labels}`;
            if (views.cnc.initialized && activeWorkspaceView === 'parts-dxf') updateViewBox();
            if (status) status.textContent = `Rysunek produkcyjny: ${drawing.partCount} elementów · ${drawing.cheekCount} rozwinięte policzki z gniazdami · ${drawing.treadCount} stopni.`;
        } catch (error) {
            cncPreview.innerHTML = '';
            if (status) status.textContent = `Nie można przygotować rysunku części: ${error.message}`;
        }
    }

    // Rysunek poza ekranem — do raportu i wyceny (bez przełączania widoków aplikacji).
    function renderPlanToSvg(data, st) {
        const el = createSvgEl('svg', { xmlns: 'http://www.w3.org/2000/svg' });
        el.appendChild(svg.querySelector('defs').cloneNode(true));
        el.appendChild(createSvgEl('rect', { x: -2000, y: -2000, width: 4000, height: 4000, fill: '#ffffff' }));
        const L = {};
        for (const name of ['stairs', 'cheeks', 'walkline', 'labels', 'dimensions']) { L[name] = createSvgEl('g'); el.appendChild(L[name]); }
        window.StairPlanRenderer.renderPlanView(data, { state: st, layerStairs: L.stairs, layerLabels: L.labels, layerCheeks: L.cheeks, layerWalkline: L.walkline, layerDimensions: L.dimensions, createSvgEl, buildCheekSegmentPath, getWalklinePointAtDistance, polarToCartesian });
        const b = planBounds(data, st, 40);
        el.setAttribute('viewBox', `${b.minX} ${b.minY} ${b.w} ${b.h}`);
        return el;
    }
    function planBounds(data, st, pad) {
        return { minX: -st.rOut - pad, minY: -st.rOut - pad, w: st.rOut * 2 + data.geom.straightLengthWalk + pad * 2 + 20, h: st.rOut * 2 + pad * 2 };
    }

    // Wykres płynności boków stopni: stała nakładka w prawym górnym rogu (poza kamerą rzutu), tylko w widoku rzutu.
    const widthChartEl = DOM.get('width-chart');
    function renderWidthChart(data) {
        const visible = state.showChart && activeWorkspaceView === 'plan';
        widthChartEl.style.display = visible ? 'block' : 'none';
        if (visible) widthChartEl.innerHTML = M.widthChart.build(data.steps);
    }

    const strideChartEl = DOM.get('stride-chart');
    function renderStrideChart(fp) {
        const visible = !!fp && activeWorkspaceView === 'plan';
        strideChartEl.style.display = visible ? 'block' : 'none';
        strideChartEl.style.top = (state.showChart ? 330 : 92) + 'px';
        if (visible) strideChartEl.innerHTML = M.widthChart.buildStride(fp);
    }

    function updateFootprintPanel(fp) {
        DOM.get('footprint-panel').classList.toggle('hidden', !fp);
        if (!fp) return;
        const sm = fp.summary, body = DOM.get('fp-table-body');
        DOM.get('fp-badge').textContent = `${sm.count} stóp · odstęp ${fp.toeGapCm.toFixed(1)} cm`;
        DOM.get('fp-summary').textContent =
            `Krok: ${sm.strideMinCm.toFixed(1)}–${sm.strideMaxCm.toFixed(1)} cm (śr. ${sm.strideAvgCm.toFixed(1)}), max zmiana kroku ${sm.strideMaxChangeCm.toFixed(1)} cm. ` +
            `Wewn.: głęb. pod osią ${sm.innerAvgDepthCm.toFixed(1)} cm, ${sm.innerAvgSteps.toFixed(1)} stopnia pod stopą · zewn.: ${sm.outerAvgDepthCm.toFixed(1)} cm, ${sm.outerAvgSteps.toFixed(1)}. ` +
            `Najgorsza stopa #${sm.worstIndex} (${(sm.worstMaxSharePct || 0).toFixed(0)}% na jednym stopniu).`;
        body.innerHTML = '';
        for (const f of fp.feet) {
            const tr = document.createElement('tr');
            if (f.offTreadPct > 1) tr.className = 'text-amber-300';
            const shares = f.steps.map(x => `${x.step}:${Math.round(x.sharePct)}`).join(' ') + (f.offTreadPct > 1 ? ` poza:${Math.round(f.offTreadPct)}` : '');
            tr.innerHTML = `<td class="py-1 px-1.5 font-bold">${f.index}</td><td class="py-1 px-1.5">${f.side === 'left' ? 'L' : 'P'} ${f.lateral === 'inner' ? 'wewn.' : 'zewn.'}</td>` +
                `<td class="py-1 px-1.5 text-right">${f.stepLengthCm === null ? '—' : f.stepLengthCm.toFixed(1)}</td><td class="py-1 px-1.5 text-right">${f.depthUnderAxisCm.toFixed(1)}</td><td class="py-1 px-1.5 text-right">${shares}</td>`;
            body.appendChild(tr);
        }
    }

    function updatePanelsAndTable(data) {
        const { geom, steps, cheekDevData, minTreadIn, maxTreadIn, minTreadOut, maxTreadOut, diagnostics } = data;
        const side = state.devCheekSide;
        const devInfo = cheekDevData[side];
        const set = (id, text) => { DOM.get(id).textContent = text; };

        set('badge-step-h', `h = ${geom.riseH.toFixed(2)} cm`);
        set('lbl-rise-h', `${geom.riseH.toFixed(2)} cm`);
        const blondelOk = geom.blondel >= 60 && geom.blondel <= 65;
        const lblBlondel = DOM.get('lbl-blondel');
        lblBlondel.textContent = `2h+g = ${geom.blondel.toFixed(1)} cm`;
        lblBlondel.className = `font-mono-cad ${blondelOk ? 'text-green-500' : 'text-[#d4d4d4]'}`;
        set('cheek-dev-summary', `Dł. rozwinięta: ${devInfo.totalLength.toFixed(1)} cm | Koniec łuku: X=${devInfo.arcEndX.toFixed(1)} cm`);
        set('out-rise-h', `${geom.riseH.toFixed(2)} cm`);
        const elBlondel = DOM.get('out-blondel');
        elBlondel.textContent = `${geom.blondel.toFixed(1)} cm`;
        elBlondel.className = blondelOk ? 'text-sm font-bold font-mono-cad text-green-500 mt-0.5' : 'text-sm font-bold font-mono-cad text-[#a3a3a3] mt-0.5';
        set('out-steps-split', `${geom.stepsOnArc.toFixed(2)} / ${geom.stepsOnStraight.toFixed(2)}`);
        set('out-r-walk', `${geom.rWalk.toFixed(1)} cm`);
        set('out-width', `${geom.width.toFixed(1)} cm`);
        set('out-tread-walk', `${state.stepG.toFixed(2)} cm`);
        set('out-lengths', `${geom.arcLengthWalk.toFixed(1)} / ${geom.straightLengthWalk.toFixed(1)} cm`);
        set('out-cheek-lengths', `${cheekDevData.outer.totalLength.toFixed(0)} / ${cheekDevData.inner.totalLength.toFixed(0)} cm`);
        set('out-tread-in', `${minTreadIn.toFixed(1)} – ${maxTreadIn.toFixed(1)} cm`);
        set('out-tread-out', `${minTreadOut.toFixed(1)} – ${maxTreadOut.toFixed(1)} cm`);

        const slotWidths = steps.map(s => (side === 'outer' ? s.wOut : s.wIn));
        const minSlot = Math.min(...slotWidths), maxSlot = Math.max(...slotWidths);
        let sumSq = 0;
        for (let i = 0; i < slotWidths.length - 1; i++) sumSq += (slotWidths[i + 1] - slotWidths[i]) ** 2;
        const rms = slotWidths.length > 1 ? Math.sqrt(sumSq / (slotWidths.length - 1)) : 0;
        set('diag-area-cv', `${(diagnostics.cvArea * 100).toFixed(1)}%`);
        set('diag-area-maxdev', `max ΔA: ${(diagnostics.maxRelAreaDev * 100).toFixed(1)}%`);
        set('diag-slot-span', `${(maxSlot - minSlot).toFixed(1)} cm`);
        set('diag-slot-step', `skok RMS: ${rms.toFixed(2)} cm`);
        set('diag-quality-badge', `Ocena: ${M.fanQuality.fanScore(M.fanQuality.fanMetrics(data).penalty)}/100`);
        set('diag-summary-note', `Śr. pole stopnia: ${diagnostics.meanArea.toFixed(0)} cm² | Gniazda (${side === 'outer' ? 'R_zew' : 'R_wew'}): ${minSlot.toFixed(1)}–${maxSlot.toFixed(1)} cm.`);

        const innerBody = DOM.get('cnc-table-inner-body'), outerBody = DOM.get('cnc-table-outer-body');
        innerBody.innerHTML = ''; outerBody.innerHTML = '';
        for (const st of steps) {
            const rowClass = st.e1.isWound ? 'bg-[#262626] text-[#ffffff]' : (st.stepNumber === state.totalSteps ? 'bg-[#333333] text-[#f5f5f5]' : '');
            for (const [body, rec] of [[innerBody, data.cncData.inner[st.stepNumber - 1]], [outerBody, data.cncData.outer[st.stepNumber - 1]]]) {
                const tr = document.createElement('tr');
                if (rowClass) tr.className = rowClass;
                tr.innerHTML = `<td class="py-1 px-1.5 font-bold">${st.stepNumber}</td><td class="py-1 px-1.5 text-right font-bold">${rec.clearWidth.toFixed(1)} cm</td>`;
                body.appendChild(tr);
            }
        }

        const statusBox = DOM.get('status-box'), statusTitle = DOM.get('status-title'), statusDesc = DOM.get('status-desc');
        if (geom.totalWalkLength <= geom.arcLengthWalk) {
            statusBox.className = 'rounded-xl p-2.5 border text-xs space-y-1 bg-[#262626] border-[#737373] text-[#f5f5f5]';
            statusTitle.innerHTML = '<span>⚠ Brak odcinka prostego wyjścia</span>';
            statusDesc.textContent = `Długość łuku linii biegu (${geom.arcLengthWalk.toFixed(1)} cm) przekracza N·g (${geom.totalWalkLength.toFixed(1)} cm). Zwiększ liczbę stopni N lub przesuń linię biegu do wewnątrz.`;
        } else {
            statusBox.className = 'rounded-xl p-2.5 border text-xs space-y-1 bg-[#1a1a1a] border-[#303030] text-[#cccccc]';
            statusTitle.innerHTML = '<span class="text-[#ffffff]">✓ Specyfikacja Rzut ↔ Rozwinięcie CNC</span>';
            statusDesc.textContent = `Krok w linii biegu b = g = ${state.stepG.toFixed(1)} cm, podniesienie h = ${geom.riseH.toFixed(2)} cm (2h+g = ${geom.blondel.toFixed(1)} cm). Ostatni stopień (${state.totalSteps}) bez zabiegania.`;
        }
    }

    function render() {
        state.tenonDepthCm = Math.min(Math.max(0, Number(state.tenonDepthCm) || 0), Math.max(0, state.rIn - 0.1));
        M.diagnostics.setModule('render / rysowanie');
        let data;
        try { data = getGeometry(); }
        catch (error) {
            M.diagnostics.warn(error.message, 'geometria');
            const box = DOM.get('status-box');
            box.className = 'rounded-xl p-2.5 border text-xs space-y-1 bg-[#3a1a1a] border-[#a44] text-[#f5f5f5]';
            DOM.get('status-title').innerHTML = '<span>⚠ Błąd geometrii</span>';
            DOM.get('status-desc').textContent = error.message;
            return;
        }
        latestGeometryData = data;
        persistCurrentSession();
        for (const [id, val] of [['num-cheek-thickness', state.cheekThicknessCm], ['num-tenon-depth', state.tenonDepthCm]]) {
            const el = DOM.get(id); if (el && document.activeElement !== el) el.value = String(val);
        }
        const cs = DOM.get('cnc-consistency-status');
        if (cs && data.outputConsistency) {
            const oc = data.outputConsistency;
            cs.textContent = `${oc.summary} · ${oc.stepCount} stopni · ${oc.partCount} formatek.` + [...oc.errors, ...oc.warnings].map(m => `\n• ${m}`).join('');
            cs.style.whiteSpace = 'pre-line';
            cs.classList.toggle('text-red-400', !oc.valid);
            cs.classList.toggle('text-amber-300', oc.valid && oc.warnings.length > 0);
        }
        const geometryCheck = M.geometryContract.validateLegacyGeometry(data, state.totalSteps);
        if (!geometryCheck.valid) M.diagnostics.warn(geometryCheck.errors.join(' | '), 'stair-geometry');

        for (const layer of [layerStairs, layerCheeks, layerWalkline, layerLabels, layerDimensions]) layer.innerHTML = '';
        while (layerGrid.children.length > 4) layerGrid.removeChild(layerGrid.lastChild);
        gridPatternRect.style.display = state.showGrid ? 'block' : 'none';

        const fp = state.showFootprints ? getFootprints(data) : null;
        if (activeWorkspaceView === 'treads') renderTreadsView(data);
        else if (state.activeTab === 'plan') renderPlanView(fp ? { ...data, footprints: fp } : data);
        else renderCheekDevelopmentView(data);

        updatePanelsAndTable(data);
        renderWidthChart(data);
        renderStrideChart(fp);
        updateFootprintPanel(fp);
        syncWorkspaceViewUI();
        if (activeWorkspaceView === 'parts-dxf') renderCncPartDrawing();
        else { cncPreview.innerHTML = ''; DOM.get('cnc-dxf-status').textContent = 'Rysunek DXF zostanie odświeżony po wybraniu zakładki.'; }
    }

    /* ---------- Kamera ---------- */
    function updateViewBox() {
        const isCnc = activeWorkspaceView === 'parts-dxf';
        const target = isCnc ? cncPreview : svg;
        const rect = (isCnc ? target : viewport).getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const v = views[cameraKey()];
        const vbWidth = rect.width / v.scale, vbHeight = rect.height / v.scale;
        target.setAttribute('viewBox', `${(v.x - vbWidth / 2).toFixed(2)} ${(v.y - vbHeight / 2).toFixed(2)} ${vbWidth.toFixed(2)} ${vbHeight.toFixed(2)}`);
        DOM.get('zoom-level').textContent = `${Math.round(v.scale * 100)}%`;
    }

    function resetView() {
        const isCnc = activeWorkspaceView === 'parts-dxf';
        const rect = (isCnc ? cncPreview : viewport).getBoundingClientRect();
        const v = views[cameraKey()];
        if (isCnc) {
            let drawing; try { drawing = getCncDrawing(); } catch (e) { return; }
            if (rect.width === 0 || rect.height === 0) return;
            const pad = 18, totalW = drawing.bounds.maxX + pad * 2, totalH = drawing.bounds.maxY + pad * 2;
            v.scale = Math.max(0.05, Math.min(8, Math.min(rect.width / totalW, rect.height / totalH) * 0.9));
            v.x = drawing.bounds.maxX / 2; v.y = drawing.bounds.maxY / 2; v.initialized = true;
            updateViewBox(); return;
        }
        let data; try { data = getGeometry(); } catch (e) { return; }
        if (state.activeTab === 'plan') {
            const totalW = state.rOut * 2 + data.geom.straightLengthWalk + 90, totalH = state.rOut * 2 + 90;
            v.scale = Math.max(0.35, Math.min(3.5, Math.min(rect.width / totalW, rect.height / totalH) * 0.88));
            v.x = data.geom.straightLengthWalk * 0.25;
            v.y = state.clockwise ? -state.rOut * 0.1 : state.rOut * 0.1;
        } else {
            const devInfo = data.cheekDevData[state.devCheekSide];
            const totalW = devInfo.totalLength + 120, totalH = state.totalH + 110;
            v.scale = Math.max(0.3, Math.min(3.5, Math.min(rect.width / totalW, rect.height / totalH) * 0.88));
            v.x = devInfo.totalLength * 0.52; v.y = -state.totalH * 0.48;
        }
        v.initialized = true;
        updateViewBox();
    }

    M.viewport.bindNavigation({ viewport, extraViewports: [cncPreview], views, dragState, getActiveTab: cameraKey, updateViewBox, resetView, dom: DOM });
    window.addEventListener('resize', updateViewBox);

    /* ---------- Eksport SVG / PNG / DXF ---------- */
    // Kadr eksportu zależny od aktywnego widoku (rzut, policzek, stopnie, rysunek DXF).
    function getExportTarget() {
        const data = getGeometry();
        const pad = 45;
        if (activeWorkspaceView === 'parts-dxf') {
            const d = getCncDrawing();
            return { el: cncPreview, minX: -5, minY: -5, w: d.bounds.maxX + 10, h: d.bounds.maxY + 10, filename: `rysunek_czesci_N${state.totalSteps}` };
        }
        if (activeWorkspaceView === 'treads') {
            const all = data.treadContours.flatMap(t => t.points);
            const xs = all.map(p => p.x), ys = all.map(p => p.y);
            const minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad;
            return { el: svg, minX, minY, w: Math.max(...xs) + pad - minX, h: Math.max(...ys) + pad - minY, filename: `stopnie_N${state.totalSteps}` };
        }
        if (state.activeTab === 'plan') {
            const b = planBounds(data, state, pad);
            return { el: svg, ...b, filename: `rzut_schody_spiralne_g${state.stepG}_H${state.totalH}` };
        }
        const dev = data.cheekDevData[state.devCheekSide];
        return { el: svg, minX: -pad, minY: -(state.totalH + pad + 15), w: dev.totalLength + pad * 2 + 55, h: state.totalH + pad * 2 + 25, filename: `rozwiniecie_policzek_${state.devCheekSide}_H${state.totalH}_N${state.totalSteps}` };
    }

    DOM.bindClick('btn-export-svg', () => {
        try {
            const t = getExportTarget();
            const str = M.exporter.serializeSvg(t.el, { viewBox: [t.minX, t.minY, t.w, t.h], width: `${t.w.toFixed(2)}cm`, height: `${t.h.toFixed(2)}cm` });
            M.exporter.downloadBlob(new Blob([str], { type: 'image/svg+xml;charset=utf-8' }), `${t.filename}.svg`);
            showToast('Wyeksportowano rysunek wektorowy SVG (skala 1:1 cm)');
        } catch (err) { showToast(`Błąd eksportu SVG: ${err.message}`); }
    });
    DOM.bindClick('btn-export-png', async () => {
        try {
            const t = getExportTarget();
            const factor = Math.min(3, 12000 / Math.max(t.w, t.h));
            const str = M.exporter.serializeSvg(t.el, { viewBox: [t.minX, t.minY, t.w, t.h], width: String(t.w * factor), height: String(t.h * factor) });
            const blob = await M.exporter.svgStringToPngBlob(str, t.w * factor, t.h * factor);
            M.exporter.downloadBlob(blob, `${t.filename}.png`);
            showToast('Wyeksportowano obraz PNG na białym tle');
        } catch (err) { showToast(`Błąd eksportu PNG: ${err.message}`); }
    });
    DOM.bindClick('btn-cnc-export-dxf', () => {
        try {
            const drawing = getCncDrawing();
            M.exporter.downloadBlob(new Blob([M.cncDxfExport.buildCncDxf(drawing)], { type: 'application/dxf;charset=utf-8' }), 'spiralis-fluida-elementy.dxf');
            showToast(`Wyeksportowano rysunek DXF: ${drawing.partCount} elementów`);
        } catch (error) { showToast(`Błąd eksportu DXF: ${error.message}`); }
    });

    /* ---------- Raport PDF ---------- */
    DOM.bindClick('btn-cnc-export-pdf', () => {
        const win = M.exporter.openPrintWindow();
        if (!win) { showToast('Zezwól na otwieranie okien, aby utworzyć raport PDF.'); return; }
        try {
            const data = getGeometry();
            const planEl = renderPlanToSvg(data, { ...state, showPoints: false });
            const html = M.reportPdf.buildReportDocument({
                state: { ...state }, data, drawing: getCncDrawing(), projectName: currentProjectName, client: quoteValues.client,
                date: new Date().toLocaleDateString('pl-PL'), planSvg: planEl.outerHTML, density: Number(quoteValues.density) || 700
            });
            M.exporter.writePrintDocument(win, html);
        } catch (error) {
            win.close();
            showToast(`Nie udało się przygotować raportu: ${error.message}`);
            M.diagnostics.reportError(error, 'raport PDF');
        }
    });

    /* ---------- Projekty (zapis / odczyt / JSON) ---------- */
    const projectModal = DOM.get('project-modal'), projectNameInput = DOM.get('project-name');
    const readSavedProjects = () => { try { return JSON.parse(localStorage.getItem('monochromeCadProjects') || '[]'); } catch (e) { return []; } };
    const writeSavedProjects = items => { try { localStorage.setItem('monochromeCadProjects', JSON.stringify(items)); } catch (e) { showToast('Brak miejsca na zapis projektu.'); } };
    const snapshotProject = () => ({ version: 2, name: currentProjectName, state: { ...state }, quoteValues, activeWorkspaceView, savedAt: new Date().toISOString() });
    const closeModal = m => { m.classList.add('hidden'); m.classList.remove('flex'); };
    const openModal = m => { m.classList.remove('hidden'); m.classList.add('flex'); };

    function refreshProjectList() {
        const list = DOM.get('saved-project-list'), items = readSavedProjects();
        list.innerHTML = '';
        if (!items.length) { list.innerHTML = '<p class="text-sm text-[#999]">Brak zapisanych projektów.</p>'; return; }
        items.forEach((item, index) => {
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-3 rounded-xl border border-[#3b414b] bg-[#2b3038] p-3';
            const info = document.createElement('div');
            info.innerHTML = '<div class="font-semibold"></div><small class="text-[#a3a3a3] font-mono-cad"></small>';
            info.firstChild.textContent = item.name || 'Bez nazwy';
            info.lastChild.textContent = `${new Date(item.savedAt).toLocaleString('pl-PL')} · ${item.state?.rOut || '—'}/${item.state?.rIn || '—'} cm`;
            const actions = document.createElement('div'); actions.className = 'flex gap-2';
            for (const [label, fn, cls] of [['Wczytaj', () => loadProject(item), 'border-[#414650]'], ['Usuń', () => { const a = readSavedProjects(); a.splice(index, 1); writeSavedProjects(a); refreshProjectList(); }, 'border-red-900 text-red-400']]) {
                const b = document.createElement('button'); b.textContent = label; b.className = `rounded-full border px-4 py-2 text-sm ${cls}`; b.addEventListener('click', fn); actions.appendChild(b);
            }
            row.append(info, actions); list.appendChild(row);
        });
    }
    function loadProject(project) {
        if (!project || !project.state) return;
        Object.assign(state, M.state.createInitialState(), sanitizeStatePatch(project.state));
        enforceRadii();
        if (project.quoteValues && typeof project.quoteValues === 'object') quoteValues = { ...quoteDefaults, ...project.quoteValues }; updateHeaderClient();
        activeWorkspaceView = WORKSPACE_VIEWS.includes(project.activeWorkspaceView) ? project.activeWorkspaceView : 'plan';
        state.activeTab = activeWorkspaceView.startsWith('cheek-') ? 'cheek' : 'plan';
        if (activeWorkspaceView.startsWith('cheek-')) state.devCheekSide = activeWorkspaceView.endsWith('inner') ? 'inner' : 'outer';
        currentProjectName = String(project.name || '').slice(0, 120);
        projectNameInput.value = currentProjectName;
        syncStateToInputs(); syncWorkspaceViewUI(); render(); persistCurrentSession(); resetView();
        closeModal(projectModal);
        showToast(`Wczytano projekt: ${currentProjectName || 'bez nazwy'}`);
    }
    DOM.bindClick('btn-save-project', () => { projectNameInput.value = currentProjectName; refreshProjectList(); openModal(projectModal); });
    DOM.bindClick('project-close', () => closeModal(projectModal));
    DOM.bindClick('project-save-confirm', () => {
        const name = projectNameInput.value.trim();
        if (!name) { showToast('Podaj nazwę projektu.'); projectNameInput.focus(); return; }
        currentProjectName = name;
        const items = readSavedProjects(), project = snapshotProject();
        const i = items.findIndex(x => String(x.name).toLowerCase() === name.toLowerCase());
        if (i >= 0) items[i] = project; else items.unshift(project);
        writeSavedProjects(items); persistCurrentSession(); refreshProjectList();
        showToast(`Zapisano projekt: ${name}`);
    });
    DOM.bindClick('project-export-json', () => {
        M.exporter.downloadBlob(new Blob([JSON.stringify(snapshotProject(), null, 2)], { type: 'application/json' }), `${(currentProjectName || 'projekt').replace(/[^a-z0-9_-]+/gi, '_')}.json`);
    });
    DOM.bindClick('project-import-json', () => DOM.get('project-import-file').click());
    DOM.get('project-import-file').addEventListener('change', async e => {
        const file = e.target.files && e.target.files[0]; if (!file) return;
        try { const project = JSON.parse(await file.text()); if (!project.state) throw new Error('Nieprawidłowy plik projektu.'); loadProject(project); }
        catch (err) { showToast(`Import nieudany: ${err.message}`); }
        e.target.value = '';
    });

    /* ---------- Wycena ---------- */
    const quoteModal = DOM.get('quote-modal');
    let quoteEstimateHours = 0;
    const q = key => Number(quoteValues[key]) || 0;

    function computeQuote() {
        const data = latestGeometryData;
        const parts = data.cncWorkpieces.parts, depth = data.cncData.pocketDepthCm;
        let volume = 0, area = 0, outlineCm = 0, pocketPathCm = 0;
        const toolCm = Math.max(0.1, q('toolDia') / 10), passesDepth = Math.max(1, Math.ceil(depth * 10 / Math.max(1, q('stepdown'))));
        for (const part of parts) {
            const pts = part.contour.points; let twice = 0, per = 0;
            for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; twice += a.x * b.y - b.x * a.y; per += Math.hypot(b.x - a.x, b.y - a.y); }
            const a = Math.abs(twice) / 2;
            area += a; outlineCm += per;
            const thick = part.thicknessCm || (part.kind === 'tread' ? state.treadT : state.cheekThicknessCm);
            let v = a * thick;
            for (const op of part.operations) { const opArea = op.length * op.width; v -= opArea * depth; pocketPathCm += opArea / toolCm * passesDepth; }
            volume += v;
        }
        const m3 = volume / 1e6, areaM2 = area / 10000 * 2;
        const pathM = (outlineCm * q('passes') + pocketPathCm) / 100;
        const estHours = q('feed') > 0 ? pathM / q('feed') / 60 : 0;
        const material = m3 * (1 + q('wastePct') / 100) * q('materialRate');
        const project = q('projectHours') * q('projectRate'), cnc = q('cncHours') * q('cncRate'), finish = q('finishHours') * q('finishRate');
        const assembly = q('assemblyHours') * q('workers') * q('assemblyRate'), surface = areaM2 * q('finishMaterialRate');
        const cost = material + project + cnc + finish + assembly + surface + q('hardware') + q('transport');
        const margin = cost * q('marginPct') / 100, discount = (cost + margin) * q('discountPct') / 100;
        const net = cost + margin - discount, vat = net * q('vatPct') / 100;
        return { m3, areaM2, pathM, estHours, material, project, cnc, finish, assembly, surface, cost, margin, discount, net, vat, gross: net + vat, passesDepth };
    }
    function updateQuote() {
        DOM.get('quote-inputs').querySelectorAll('[data-q]').forEach(el => { quoteValues[el.dataset.q] = el.type === 'number' ? Math.max(0, Number(el.value) || 0) : el.value; });
        updateHeaderClient();
        if (!latestGeometryData) return;
        const r = computeQuote();
        quoteEstimateHours = r.estHours;
        const density = q('density') || 700;
        DOM.get('quote-model-summary').textContent = `Stopni: ${state.totalSteps} · Obj. netto: ${r.m3.toFixed(3)} m³ · Masa: ${(r.m3 * density).toFixed(1)} kg`;
        DOM.get('quote-cnc-estimate').textContent = `Ścieżki: ${r.pathM.toFixed(1)} m (obrysy × ${q('passes')} + gniazda, ${r.passesDepth} przejść w głąb) przy posuwie ${q('feed')} m/min ≈ ${r.estHours.toFixed(2)} godz.`;
        const lines = [['Materiał', `${r.m3.toFixed(3)} m³ netto + odpad ${q('wastePct')}%`, r.material], ['Projekt i przygotowanie CNC', `${q('projectHours')} godz.`, r.project], ['Obróbka CNC', `${q('cncHours')} godz.`, r.cnc], ['Szlifowanie i wykończenie ręczne', `${q('finishHours')} godz.`, r.finish], ['Montaż', `${q('assemblyHours')} godz. × ${q('workers')} os.`, r.assembly], ['Olej / lakier', `${r.areaM2.toFixed(2)} m²`, r.surface], ['Okucia, złącza, klej', '', q('hardware')], ['Transport', '', q('transport')], ['Koszt wytworzenia', '', r.cost], [`Marża ${q('marginPct')}%`, '', r.margin], ['Rabat', '', -r.discount], ['Razem netto', '', r.net], [`VAT ${q('vatPct')}%`, '', r.vat]];
        DOM.get('quote-lines').innerHTML = lines.map(([label, detail, value]) => `<div class="flex justify-between gap-3"><span>${label}${detail ? ` — ${detail}` : ''}</span><b class="whitespace-nowrap">${money(value)}</b></div>`).join('');
        DOM.get('quote-total').textContent = money(r.gross);
        persistCurrentSession();
    }
    DOM.bindClick('btn-open-quote', () => {
        try {
            const data = getGeometry();
            const planEl = renderPlanToSvg(data, { ...state });
            const target = DOM.get('quote-plan-svg');
            target.innerHTML = planEl.innerHTML;
            target.setAttribute('viewBox', planEl.getAttribute('viewBox'));
            latestGeometryData = data;
        } catch (e) { showToast(`Podgląd rzutu niedostępny: ${e.message}`); }
        openModal(quoteModal);
        DOM.get('quote-inputs').querySelectorAll('[data-q]').forEach(el => { el.value = quoteValues[el.dataset.q]; });
        updateQuote();
    });
    DOM.bindClick('quote-close', () => closeModal(quoteModal));
    DOM.bindClick('quote-defaults', () => { quoteValues = { ...quoteDefaults }; DOM.get('quote-inputs').querySelectorAll('[data-q]').forEach(el => { el.value = quoteValues[el.dataset.q]; }); updateQuote(); });
    DOM.bindClick('quote-use-estimate', () => { const el = DOM.get('quote-inputs').querySelector('[data-q="cncHours"]'); el.value = Math.max(0.1, Math.round(quoteEstimateHours * 10) / 10); updateQuote(); });
    DOM.get('quote-inputs').addEventListener('input', updateQuote);
    DOM.bindClick('quote-print', () => {
        updateQuote();
        const win = M.exporter.openPrintWindow();
        if (!win) { showToast('Zezwól na otwieranie okien, aby wydrukować wycenę.'); return; }
        const content = DOM.get('quote-lines').innerHTML.replaceAll('class="flex justify-between gap-3"', 'class="line"');
        const css = 'body{font:14px Arial;margin:25px}h1{font:28px Georgia}.line{display:flex;justify-content:space-between;padding:9px;border-bottom:1px solid #ddd}.total{font:24px Georgia;color:#b7833d;margin-top:20px}';
        const body = `<h1>WYCENA — ${escapeHtml(currentProjectName || 'Projekt bez nazwy')}</h1><p>Klient: ${escapeHtml(quoteValues.client || '—')} · Oferta: ${escapeHtml(quoteValues.offerNo || '—')} · Ważność: ${escapeHtml(quoteValues.validDays)} dni</p>${content}<div class="total">Razem brutto: ${escapeHtml(DOM.get('quote-total').textContent)}</div><p>${escapeHtml(quoteValues.notes || '')}</p>`;
        M.exporter.writePrintDocument(win, M.exporter.wrapPrintHtml({ title: `Wycena ${currentProjectName}`, css, body }));
    });

    /* ---------- Inicjalizacja ---------- */
    try {
        M.diagnostics.setModule('inicjalizacja interfejsu');
        const dateLbl = DOM.get('patent-date-lbl');
        if (dateLbl) dateLbl.textContent = `DATA: ${new Date().toLocaleDateString('pl-PL')}`;
        if (!String(quoteValues.client || '').trim()) quoteValues.client = DEFAULT_CLIENT;
        updateHeaderClient();
        syncStateToInputs();
        syncWorkspaceViewUI();
        render();
        resetView();
        M.diagnostics.markReady();
    } catch (error) {
        M.diagnostics.reportError(error, 'inicjalizacja silnika');
        throw error;
    }
})();
