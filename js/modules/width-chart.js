/* Wykres płynności boków stopni przy obu policzkach — nakładka o stałym rozmiarze (poza kamerą rzutu).
 * Zwraca zawartość SVG (viewBox 0 0 400 230), bez ramki i tła. */
(function (root) {
    const ns = root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};
    const W = 400, H = 230;
    const COL_IN = '#6b8a3a', COL_OUT = '#2f80c9', INK = '#2a2a2a', MUTED = '#6f6558';
    const FONT = "'Plus Jakarta Sans', Arial, sans-serif";

    // Łagodna krzywa monotoniczna (Fritsch–Carlson) przez punkty o rosnącym x.
    function smoothPath(pts) {
        const n = pts.length;
        if (n < 2) return '';
        const dx = [], sl = [], m = new Array(n).fill(0);
        for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1].x - pts[i].x; sl[i] = (pts[i + 1].y - pts[i].y) / (dx[i] || 1); }
        m[0] = sl[0]; m[n - 1] = sl[n - 2];
        for (let i = 1; i < n - 1; i++) m[i] = sl[i - 1] * sl[i] <= 0 ? 0 : (sl[i - 1] + sl[i]) / 2;
        for (let i = 0; i < n - 1; i++) {
            if (sl[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
            const a = m[i] / sl[i], b = m[i + 1] / sl[i], q = a * a + b * b;
            if (q > 9) { const t = 3 / Math.sqrt(q); m[i] = t * a * sl[i]; m[i + 1] = t * b * sl[i]; }
        }
        let d = `M${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
        for (let i = 0; i < n - 1; i++) {
            d += ` C${(pts[i].x + dx[i] / 3).toFixed(2)} ${(pts[i].y + m[i] * dx[i] / 3).toFixed(2)} ${(pts[i + 1].x - dx[i] / 3).toFixed(2)} ${(pts[i + 1].y - m[i + 1] * dx[i] / 3).toFixed(2)} ${pts[i + 1].x.toFixed(2)} ${pts[i + 1].y.toFixed(2)}`;
        }
        return d;
    }
    const maxJump = arr => arr.slice(1).reduce((m, v, i) => Math.max(m, Math.abs(v - arr[i])), 0);
    const text = (x, y, s, o = {}) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="${FONT}" font-size="${o.size || 11}" fill="${o.fill || INK}" text-anchor="${o.anchor || 'start'}"${o.weight ? ` font-weight="${o.weight}"` : ''}${o.italic ? ' font-style="italic"' : ''}>${s}</text>`;

    function build(steps) {
        const n = steps.length;
        if (n < 2) return '';
        const inner = steps.map(s => s.wIn), outer = steps.map(s => s.wOut);
        const all = inner.concat(outer);
        const lo = Math.floor(Math.min(...all) - 1), hi = Math.ceil(Math.max(...all) + 1);
        const left = 14, right = W - 14, top = 64, ph = 100, base = top + ph;
        const px = i => left + i * (right - left) / (n - 1);
        const py = v => top + ph * (1 - (v - lo) / (hi - lo || 1));
        const pIn = inner.map((v, i) => ({ x: px(i), y: py(v) })), pOut = outer.map((v, i) => ({ x: px(i), y: py(v) }));
        const vMin = Math.min(...inner), vMax = Math.max(...inner);

        let g = text(left, 18, 'Płynność boków stopni przy policzkach [cm]', { size: 14.5, weight: 700 });
        g += text(left, 36, `wejście → wyjście · max skok wewn. Δ = ${maxJump(inner).toFixed(1)} cm · zewn. Δ = ${maxJump(outer).toFixed(1)} cm`, { size: 10.5, fill: MUTED, italic: true });
        g += `<line x1="${left}" y1="${base}" x2="${right}" y2="${base}" stroke="#7a6f60" stroke-width="0.8"/>`;
        g += `<line x1="${pIn[inner.indexOf(vMin)].x.toFixed(1)}" y1="${py(vMin).toFixed(1)}" x2="${pIn[n - 1].x.toFixed(1)}" y2="${py(vMax).toFixed(1)}" stroke="#9a8060" stroke-width="1.1" stroke-dasharray="4,3"/>`;
        for (const [pts, col] of [[pOut, COL_OUT], [pIn, COL_IN]]) {
            g += `<path d="${smoothPath(pts)}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linecap="round"/>`;
            g += pts.map(p => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.7" fill="${col}"/>`).join('');
        }
        // Opisy min / max (pomijane, gdy leżą tuż obok już wstawionych).
        const labelled = [];
        const label = (arr, pts, idx, kind, col) => {
            const p = pts[idx];
            if (labelled.some(l => Math.abs(l.x - p.x) < 34 && Math.abs(l.y - p.y) < 13)) return;
            labelled.push(p);
            const anchor = idx === 0 ? 'start' : (idx === n - 1 ? 'end' : 'middle');
            g += text(p.x, kind === 'min' ? p.y + 17 : p.y - 8, `${kind} ${arr[idx].toFixed(1)}`, { size: 11, fill: col, anchor });
        };
        label(inner, pIn, inner.indexOf(vMin), 'min', COL_IN);
        label(inner, pIn, inner.indexOf(vMax), 'max', COL_IN);
        label(outer, pOut, outer.indexOf(Math.max(...outer)), 'max', COL_OUT);
        label(outer, pOut, outer.indexOf(Math.min(...outer)), 'min', COL_OUT);
        // Legenda
        const ly = base + 28;
        const leg = (x, col, dash, t) => `<line x1="${x}" y1="${ly - 4}" x2="${x + 20}" y2="${ly - 4}" stroke="${col}" stroke-width="2.6"${dash ? ` stroke-dasharray="${dash}"` : ''}/>` + text(x + 25, ly, t, { size: 11, fill: MUTED });
        g += leg(left, COL_IN, '', 'wewnętrzny') + leg(left + 118, COL_OUT, '', 'zewnętrzny') + leg(left + 236, '#9a8060', '4,3', 'liniowo min → max');
        return g;
    }

    // Wykres długości kroku (odstęp kolejnych śladów wzdłuż linii biegu) — nakładka pod wykresem szerokości.
    function buildStride(fp) {
        const feet = fp.feet.filter(f => f.stepLengthCm !== null);
        if (feet.length < 2) return '';
        const v = feet.map(f => f.stepLengthCm);
        const lo = Math.floor(Math.min(...v) - 4), hi = Math.ceil(Math.max(...v) + 1);
        const left = 14, right = W - 14, top = 52, ph = 62, base = top + ph, n = feet.length;
        const px = i => left + i * (right - left) / (n - 1), py = x => top + ph * (1 - (x - lo) / (hi - lo || 1));
        const avgV = v.reduce((a, b) => a + b, 0) / n, ch = fp.summary.strideMaxChangeCm;
        let g = text(left, 18, 'Długość kroku między śladami [cm]', { size: 14.5, weight: 700 });
        g += text(left, 36, `śr. ${avgV.toFixed(1)} · zakres ${Math.min(...v).toFixed(1)}–${Math.max(...v).toFixed(1)} · max zmiana kroku Δ = ${ch.toFixed(1)} cm`, { size: 10.5, fill: MUTED, italic: true });
        g += `<line x1="${left}" y1="${base}" x2="${right}" y2="${base}" stroke="#7a6f60" stroke-width="0.8"/>`;
        g += `<line x1="${left}" y1="${py(avgV).toFixed(1)}" x2="${right}" y2="${py(avgV).toFixed(1)}" stroke="#9a8060" stroke-width="1" stroke-dasharray="4,3"/>`;
        g += `<path d="${feet.map((f, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(f.stepLengthCm).toFixed(1)}`).join(' ')}" fill="none" stroke="#6f6558" stroke-width="1.6"/>`;
        g += feet.map((f, i) => `<circle cx="${px(i).toFixed(1)}" cy="${py(f.stepLengthCm).toFixed(1)}" r="3" fill="${f.lateral === 'inner' ? '#7c3aed' : '#0e7490'}"/>`).join('');
        const iMin = v.indexOf(Math.min(...v)), iMax = v.indexOf(Math.max(...v));
        g += text(px(iMax), py(v[iMax]) - 8, `max ${v[iMax].toFixed(1)}`, { size: 11, anchor: iMax > n - 3 ? 'end' : 'middle' });
        g += text(px(iMin), py(v[iMin]) + 17, `min ${v[iMin].toFixed(1)}`, { size: 11, anchor: iMin < 2 ? 'start' : 'middle' });
        const ly = base + 24;
        g += `<circle cx="${left + 5}" cy="${ly - 4}" r="3.5" fill="#7c3aed"/>` + text(left + 14, ly, 'stopa wewnętrzna', { size: 11, fill: MUTED });
        g += `<circle cx="${left + 150}" cy="${ly - 4}" r="3.5" fill="#0e7490"/>` + text(left + 159, ly, 'stopa zewnętrzna', { size: 11, fill: MUTED });
        return g;
    }

    ns.widthChart = Object.freeze({ build, buildStride, viewBox: [0, 0, W, H], smoothPath });
})(window);
