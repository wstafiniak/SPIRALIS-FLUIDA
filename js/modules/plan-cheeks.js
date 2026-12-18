/* Policzki w rzucie z góry: linie policzków (krawędzie stopni przy R_wew / R_zew) oraz ich odsunięcia
 * o grubość policzka. Odsunięcie to zwykłe przesunięcie punktów linii po normalnej (bez przecinania łuków).
 * Moduł buduje też zakres miękkiego przejścia C2 (wycinek policzków i pasa biegu). */
(function (root) {
    const ns = root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};
    const C2_ZONE_COLOR = '#ff6a00';

    // Linia policzka jako łamana przez wszystkie stopnie (w kierunku biegu).
    function cheekPolyline(steps, state, ySign, side) {
        const outer = side === 'outer';
        const R = outer ? state.rOut : state.rIn;
        const sweep = state.clockwise ? 1 : 0;
        const pts = [];
        for (const st of steps) {
            const a = outer ? st.e1.ptOut : st.e1.ptIn, b = outer ? st.e2.ptOut : st.e2.ptIn;
            const samples = a.splineSegToNext
                ? [{ x: a.x, y: a.y }, ...a.splineSegToNext]
                : ns.cncStepParts.segment(a, b, R, sweep, ySign, true);
            (pts.length ? samples.slice(1) : samples).forEach(p => pts.push({ x: p.x, y: p.y }));
        }
        return pts;
    }

    // Odsunięcie łamanej o `d` po normalnych (średnia normalnych sąsiednich odcinków, z ograniczeniem szpiczastości).
    function offsetPolyline(raw, d, sign) {
        const pts = raw.filter((p, i) => i === 0 || Math.hypot(p.x - raw[i - 1].x, p.y - raw[i - 1].y) > 1e-9);
        const seg = [];
        for (let i = 0; i < pts.length - 1; i++) {
            const dx = pts[i + 1].x - pts[i].x, dy = pts[i + 1].y - pts[i].y, L = Math.hypot(dx, dy);
            seg.push({ L, nx: -dy / L * sign, ny: dx / L * sign });
        }
        const out = []; let s = 0;
        for (let i = 0; i < pts.length; i++) {
            const a = seg[i - 1], b = seg[i];
            let nx, ny, scale = 1;
            if (a && b) {
                nx = a.nx + b.nx; ny = a.ny + b.ny;
                const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
                scale = 1 / Math.max(0.5, nx * a.nx + ny * a.ny);
            } else { const c = a || b; nx = c.nx; ny = c.ny; }
            if (a) s += a.L;
            out.push({ x: pts[i].x, y: pts[i].y, ox: pts[i].x + nx * d * scale, oy: pts[i].y + ny * d * scale, s });
        }
        return out;
    }

    function buildPlanCheeks(steps, state, ySign, thicknessCm) {
        const t = Math.max(0, Number(thicknessCm) || 0);
        const first = steps[0].e1;
        const w = { x: first.ptOut.x - first.ptIn.x, y: first.ptOut.y - first.ptIn.y }; // wektor szerokości biegu (wewn. → zewn.)
        const result = { thickness: t };
        for (const side of ['outer', 'inner']) {
            const raw = cheekPolyline(steps, state, ySign, side);
            // lewa normalna pierwszego odcinka; kierunek „na zewnątrz od biegu”: zewn. = +w, wewn. = −w
            const dx = raw[1].x - raw[0].x, dy = raw[1].y - raw[0].y;
            const dot = (-dy) * w.x + dx * w.y;
            const sign = (dot >= 0 ? 1 : -1) * (side === 'outer' ? 1 : -1);
            result[side] = { points: offsetPolyline(raw, t, sign) };
        }
        return result;
    }

    // Punkt na linii w odległości s (interpolacja także punktów odsuniętych).
    function atS(points, s) {
        const total = points[points.length - 1].s;
        const c = Math.max(0, Math.min(total, s));
        for (let i = 1; i < points.length; i++) {
            if (points[i].s >= c) {
                const a = points[i - 1], b = points[i], span = b.s - a.s, f = span > 1e-12 ? (c - a.s) / span : 0;
                const m = k => a[k] + (b[k] - a[k]) * f;
                return { x: m('x'), y: m('y'), ox: m('ox'), oy: m('oy'), s: c };
            }
        }
        return { ...points[points.length - 1] };
    }
    function slice(points, s0, s1) {
        if (!(s1 > s0)) return [];
        const out = [atS(points, s0)];
        for (const p of points) if (p.s > s0 && p.s < s1) out.push(p);
        out.push(atS(points, s1));
        return out;
    }

    // Zakres przejścia C2: pas biegu między policzkami oraz wycinki obu policzków.
    function buildC2Zone(cheeks, geom) {
        const r = geom && geom.c2CurveRange;
        if (!cheeks || !r || !r.start || !r.end) return null;
        const outer = slice(cheeks.outer.points, r.start.sOut, r.end.sOut);
        const inner = slice(cheeks.inner.points, r.start.sIn, r.end.sIn);
        if (outer.length < 2 || inner.length < 2) return null;
        const line = p => ({ x: p.x, y: p.y });
        return {
            span: [...outer.map(line), ...inner.slice().reverse().map(line)],
            outerBand: [...outer.map(line), ...outer.slice().reverse().map(p => ({ x: p.ox, y: p.oy }))],
            innerBand: [...inner.map(line), ...inner.slice().reverse().map(p => ({ x: p.ox, y: p.oy }))]
        };
    }

    const bandPolygon = points => [...points.map(p => ({ x: p.x, y: p.y })), ...points.slice().reverse().map(p => ({ x: p.ox, y: p.oy }))];

    ns.planCheeks = Object.freeze({ C2_ZONE_COLOR, buildPlanCheeks, buildC2Zone, bandPolygon });
})(window);
