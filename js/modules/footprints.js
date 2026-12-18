/* SPIRALIS FLUIDA — ślady stóp na stopniach (analiza geometryczna, bez DOM).
 * Uproszczony odcisk gołej stopy 29 × 10,5 cm; stopy na przemian po obu stronach linii biegu (po 6 cm od osi).
 * Każdy ślad jest dopasowany do swojego stopnia: palce kończą się `toeGapCm` (domyślnie 2 cm) przed noskiem
 * następnego stopnia, więc odstępy między śladami wynikają z geometrii stopni (zmiana kroku człowieka).
 * Cała grupa może być przesunięta wzdłuż linii biegu o `shiftCm`.
 * Powierzchnie stopni uwzględniają nosek (nawis n): stopień i widziany z góry kończy się na nosku następnego. */
(function (root) {
    const ns = root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};

    const FOOT = Object.freeze({ lengthCm: 29, widthCm: 10.5, axisOffsetCm: 6, sampleCm: 0.25 });

    // Kontur prawej stopy w układzie (u, v): u — od pięty (0) do palców (29), v — w bok od osi stopy,
    // dodatnie na zewnątrz (strona boczna), ujemne po stronie przyśrodkowej (łuk stopy, paluch).
    // Wiersze: [u, v boczne, v przyśrodkowe].
    const FOOT_ROWS = [
        [0.5, 1.8, -1.8], [1.5, 2.8, -2.7], [3.5, 3.3, -3.1], [7.0, 3.3, -2.9], [10.0, 3.3, -2.2], [13.0, 3.7, -2.0],
        [16.0, 4.5, -3.2], [18.5, 5.1, -4.6], [20.5, 5.25, -5.25], [23.0, 5.0, -5.25], [25.0, 4.4, -5.0], [27.0, 3.2, -4.3], [28.4, 1.6, -3.2]
    ];
    function buildFootOutline() {
        const pts = [{ u: 0, v: 0 }];
        for (const [u, lat] of FOOT_ROWS) pts.push({ u, v: lat });
        pts.push({ u: 29, v: -1.6 });                       // czubek palucha
        for (let i = FOOT_ROWS.length - 1; i >= 0; i--) pts.push({ u: FOOT_ROWS[i][0], v: FOOT_ROWS[i][2] });
        return pts;
    }
    const OUTLINE = buildFootOutline();

    const shoelace = pts => {
        let a = 0;
        for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; }
        return Math.abs(a) / 2;
    };
    function inPolygon(x, y, poly) {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const a = poly[i], b = poly[j];
            if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / ((b.y - a.y) || 1e-12) + a.x) inside = !inside;
        }
        return inside;
    }
    const OUTLINE_XY = OUTLINE.map(p => ({ x: p.u, y: p.v }));
    const FOOT_AREA_CM2 = shoelace(OUTLINE_XY);

    // Linia biegu: gęsta próbka (geom.walkCurve) lub — dla metody standardowej — wyliczona z łuku i prostej.
    function getWalkCurve(data, params) {
        if (data.geom.walkCurve) return data.geom.walkCurve;
        const P = ns.geometryPrimitives, { geom, dirSign, ySign, startRadialAngle, exitRadialAngle } = data;
        const total = geom.totalWalkLength, n = Math.max(2, Math.ceil(total));
        return Array.from({ length: n + 1 }, (_, j) => {
            const s = total * j / n;
            const info = P.getWalklinePointAtDistance(s, geom, startRadialAngle, exitRadialAngle, dirSign, ySign);
            return { s, x: info.pt.x, y: info.pt.y, theta: info.onArc ? info.normalAngle + dirSign * Math.PI / 2 : 0 };
        });
    }
    function makeWalkAt(curve) {
        return s => {
            const c = Math.max(0, Math.min(curve[curve.length - 1].s, s));
            let lo = 0, hi = curve.length - 1;
            while (hi - lo > 1) { const m = (lo + hi) >> 1; if (curve[m].s <= c) lo = m; else hi = m; }
            const a = curve[lo], b = curve[hi], span = b.s - a.s, f = span > 1e-12 ? (c - a.s) / span : 0;
            return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, theta: a.theta + (b.theta - a.theta) * f };
        };
    }

    // Powierzchnie stopni widziane z góry: krawędzie stopni cofnięte o nosek n (prostopadle do krawędzi).
    // Wspólna krawędź dwóch stopni jest przesuwana identycznie, więc sąsiednie powierzchnie się stykają.
    function buildNosedSurfaces(data, params) {
        const n = Math.max(0, Number(params.noseN) || 0), E = data.edges;
        const mid = e => ({ x: (e.ptIn.x + e.ptOut.x) / 2, y: (e.ptIn.y + e.ptOut.y) / 2 });
        const shifts = E.map((e, j) => {
            const dx = e.ptOut.x - e.ptIn.x, dy = e.ptOut.y - e.ptIn.y, L = Math.hypot(dx, dy) || 1;
            let nx = -dy / L, ny = dx / L;
            const a = mid(E[Math.max(0, j - 1)]), b = mid(E[Math.min(E.length - 1, j + 1)]);
            if (nx * (b.x - a.x) + ny * (b.y - a.y) < 0) { nx = -nx; ny = -ny; }   // normalna do przodu (w kierunku marszu)
            return { nx, ny, vx: -n * nx, vy: -n * ny };
        });
        const polys = data.stepSurfaces.map(c => {
            const pts = c.points.slice(0, -1), k = c.corners, i = c.stepNumber, vF = shifts[i - 1], vB = shifts[i];
            const len = (a, b) => Math.hypot(pts[b].x - pts[a].x, pts[b].y - pts[a].y);
            const tOf = new Array(pts.length).fill(0);
            let acc = 0, total = 0;
            for (let q = k.outerA; q < k.outerB; q++) total += len(q, q + 1);
            for (let q = k.outerA; q <= k.outerB; q++) { if (q > k.outerA) acc += len(q - 1, q); tOf[q] = total > 0 ? acc / total : 1; }
            total = 0; for (let q = k.innerB; q < pts.length; q++) total += q + 1 < pts.length ? len(q, q + 1) : len(q, 0);
            acc = 0;
            for (let q = k.innerB; q < pts.length; q++) { if (q > k.innerB) acc += len(q - 1, q); tOf[q] = total > 0 ? 1 - acc / total : 0; }
            tOf[0] = 0;
            const shifted = pts.map((p, q) => ({ x: p.x + vF.vx * (1 - tOf[q]) + vB.vx * tOf[q], y: p.y + vF.vy * (1 - tOf[q]) + vB.vy * tOf[q] }));
            return { step: i, pts: shifted };
        });
        return { polys, shifts };
    }

    // Wyszukiwanie stopnia, na którym leży punkt (bbox + test punkt-w-wielokącie).
    function makeStepLocator(polysIn) {
        const polys = polysIn.map(c => {
            const xs = c.pts.map(p => p.x), ys = c.pts.map(p => p.y);
            return { step: c.step, pts: c.pts, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
        });
        let last = 0;
        return (x, y) => {
            const order = [last, last - 1, last + 1];
            for (let i = 0; i < polys.length; i++) if (!order.includes(i)) order.push(i);
            for (const i of order) {
                const p = polys[i];
                if (!p || x < p.minX || x > p.maxX || y < p.minY || y > p.maxY) continue;
                if (inPolygon(x, y, p.pts)) { last = i; return p.step; }
            }
            return 0;
        };
    }

    /* Główna funkcja.
     * options: toeGapCm — odstęp palców przed noskiem następnego stopnia (domyślnie 2),
     *          shiftCm — przesunięcie całej grupy wzdłuż linii biegu (domyślnie 0, może być ujemne),
     *          firstFoot — 'left' (domyślnie) lub 'right'. Ślady: stopnie 1…N−1 (ostatni stopień nie ma następnego noska). */
    function buildFootprints(data, params, options = {}) {
        if (!data || !data.stepSurfaces || !data.geom || !data.edges) throw new Error('Brak danych geometrii do analizy śladów stóp.');
        const g = params.stepG, N = params.totalSteps;
        const toeGap = Math.max(0, Number(options.toeGapCm ?? 2));
        const shift = Number(options.shiftCm ?? 0) || 0;
        const firstFoot = options.firstFoot === 'right' ? 'right' : 'left';
        const curve = getWalkCurve(data, params), walkAt = makeWalkAt(curve);
        const { polys, shifts } = buildNosedSurfaces(data, params);
        const stepAt = makeStepLocator(polys);

        // Po której stronie (patrząc w kierunku marszu) leży policzek wewnętrzny?
        const e0 = data.edges[0], tdir0 = walkAt(0).theta;
        const rightN0 = { x: -Math.sin(tdir0), y: Math.cos(tdir0) };
        const innerOnRight = ((e0.ptIn.x - e0.ptOut.x) * rightN0.x + (e0.ptIn.y - e0.ptOut.y) * rightN0.y) > 0;

        const du = FOOT.sampleCm, samples = [];
        for (let u = du / 2; u < FOOT.lengthCm; u += du) {
            for (let v = -FOOT.widthCm / 2 + du / 2; v < FOOT.widthCm / 2; v += du) if (inPolygon(u, v, OUTLINE_XY)) samples.push([u - FOOT.lengthCm / 2, v]);
        }

        // Stopa postawiona na linii biegu w s po stronie `side`.
        const place = (s, side) => {
            const sgn = side === 'right' ? 1 : -1;
            const w = walkAt(s), t = { x: Math.cos(w.theta), y: Math.sin(w.theta) }, nR = { x: -t.y, y: t.x };
            const center = { x: w.x + nR.x * FOOT.axisOffsetCm * sgn, y: w.y + nR.y * FOOT.axisOffsetCm * sgn };
            const toWorld = (u, v) => ({ x: center.x + t.x * u + nR.x * sgn * v, y: center.y + t.y * u + nR.y * sgn * v });
            return { s, side, sgn, theta: w.theta, center, toWorld, polygon: OUTLINE.map(p => toWorld(p.u - FOOT.lengthCm / 2, p.v)) };
        };
        // Odległość najdalszego (przedniego) punktu stopy od linii noska następnego stopnia (dodatnia = przed noskiem).
        const gapTo = (foot, edgeIdx) => {
            const e = data.edges[edgeIdx], sh = shifts[edgeIdx], q = { x: e.ptIn.x + sh.vx, y: e.ptIn.y + sh.vy };
            let m = Infinity;
            for (const p of foot.polygon) m = Math.min(m, -((p.x - q.x) * sh.nx + (p.y - q.y) * sh.ny));
            return m;
        };

        const feet = [];
        for (let k = 1; k <= N - 1; k++) {
            const side = (k % 2 === 1) === (firstFoot === 'left') ? 'left' : 'right';
            // Kotwica: palce `toeGap` przed noskiem stopnia k+1 (krawędź k) — bisekcja po s.
            let lo = k * g - 70, hi = k * g + 50;
            for (let it = 0; it < 48; it++) {
                const mid = (lo + hi) / 2;
                if (gapTo(place(mid, side), k) > toeGap) lo = mid; else hi = mid;
            }
            const anchorS = (lo + hi) / 2;
            const foot = place(anchorS + shift, side);

            const counts = new Map(); let off = 0;
            for (const [u, v] of samples) {
                const q = foot.toWorld(u, v), st = stepAt(q.x, q.y);
                if (st) counts.set(st, (counts.get(st) || 0) + 1); else off++;
            }
            const total = samples.length;
            const steps = [...counts.entries()].sort((a, b) => a[0] - b[0])
                .map(([step, n]) => ({ step, areaCm2: n / total * FOOT_AREA_CM2, sharePct: n / total * 100 }));

            // Głębokość stopnia pod osią stopy: ciągły odcinek osi (równoległej do linii biegu) na stopniu pod środkiem.
            const centerStep = stepAt(foot.center.x, foot.center.y);
            let depth = 0;
            if (centerStep) {
                for (const dir of [1, -1]) for (let d = 0.1; d <= 60; d += 0.1) {
                    const q = foot.toWorld(dir * d, 0);
                    if (stepAt(q.x, q.y) !== centerStep) break;
                    depth += 0.1;
                }
                depth += 0.1;
            }
            const significant = steps.filter(x => x.sharePct >= 3);
            feet.push({
                index: k, step: k, s: foot.s, anchorS, side, lateral: (side === 'right') === innerOnRight ? 'inner' : 'outer',
                center: foot.center, theta: foot.theta, polygon: foot.polygon, areaCm2: FOOT_AREA_CM2, steps,
                offTreadPct: off / total * 100, stepCount: significant.length,
                dominantStep: steps.length ? steps.reduce((a, b) => b.sharePct > a.sharePct ? b : a).step : 0,
                maxSharePct: steps.length ? Math.max(...steps.map(x => x.sharePct)) : 0,
                depthUnderAxisCm: depth,
                toeGapCm: gapTo(foot, k),                          // faktyczny odstęp palców od noska następnego stopnia
                stepLengthCm: null                                  // długość kroku od poprzedniej stopy (wzdłuż linii biegu)
            });
        }
        feet.forEach((f, i) => { if (i > 0) f.stepLengthCm = f.s - feet[i - 1].s; });

        const avg = (arr, fn) => arr.length ? arr.reduce((a, b) => a + fn(b), 0) / arr.length : 0;
        const inner = feet.filter(f => f.lateral === 'inner'), outer = feet.filter(f => f.lateral === 'outer');
        const worst = feet.reduce((a, b) => (!a || b.maxSharePct < a.maxSharePct) ? b : a, null);
        const lens = feet.map(f => f.stepLengthCm).filter(v => v !== null);
        const changes = lens.slice(1).map((v, i) => Math.abs(v - lens[i]));
        return {
            toeGapCm: toeGap, shiftCm: shift, foot: { ...FOOT, areaCm2: FOOT_AREA_CM2 }, innerOnRight, feet,
            summary: {
                count: feet.length,
                worstIndex: worst ? worst.index : null, worstMaxSharePct: worst ? worst.maxSharePct : null,
                multiStepCount: feet.filter(f => f.stepCount >= 3).length,
                innerAvgDepthCm: avg(inner, f => f.depthUnderAxisCm), outerAvgDepthCm: avg(outer, f => f.depthUnderAxisCm),
                innerAvgSteps: avg(inner, f => f.stepCount), outerAvgSteps: avg(outer, f => f.stepCount),
                strideMinCm: lens.length ? Math.min(...lens) : 0, strideMaxCm: lens.length ? Math.max(...lens) : 0,
                strideAvgCm: avg(lens, v => v), strideMaxChangeCm: changes.length ? Math.max(...changes) : 0
            }
        };
    }

    ns.footprints = Object.freeze({ FOOT, FOOT_AREA_CM2, outline: OUTLINE, buildFootprints, buildNosedSurfaces, getWalkCurve, makeWalkAt, shoelace });
})(window);
