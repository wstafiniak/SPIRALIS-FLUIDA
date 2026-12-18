/* SPIRALIS FLUIDA — raport produkcyjny do wydruku / zapisu jako PDF.
 * Raport składany jest wyłącznie z danych geometrii (bez przełączania widoków aplikacji):
 *  1) strona tytułowa: rzut, parametry, zestawienie elementów,
 *  2) policzki: rysunek rozwinięcia ze zwymiarowaniem + tabela współrzędnych gniazd,
 *  3) stopnie: każdy UNIKALNY stopień jako osobny, zwymiarowany element (identyczne łączone w jeden z ilością).
 * Wymiary w milimetrach, spójne z eksportem DXF. */
(function (root) {
    const ns = root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const num = (v, d = 1) => Number(v).toLocaleString('pl-PL', { minimumFractionDigits: 0, maximumFractionDigits: d });
    const mm = cm => Math.round(cm * 10);
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const isTread = item => item.kind === 'tread';

    /* ---------- Szkic SVG z wymiarowaniem (jednostki rysunku = mm części) ---------- */
    function createSketch(fs) {
        const els = [];
        const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
        const u = fs / 3; // jednostki rysunku na 1 mm wydruku
        const f = n => Number(n.toFixed(2));
        const ext = (x, y) => { if (x < b.minX) b.minX = x; if (y < b.minY) b.minY = y; if (x > b.maxX) b.maxX = x; if (y > b.maxY) b.maxY = y; };
        const attrs = o => Object.entries(o || {}).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
        const S = {
            fs, u, b, ext,
            polygon(pts, a) { pts.forEach(p => ext(p.x, p.y)); els.push(`<polygon points="${pts.map(p => `${f(p.x)},${f(p.y)}`).join(' ')}"${attrs(a)}/>`); },
            line(p, q, a) { ext(p.x, p.y); ext(q.x, q.y); els.push(`<line x1="${f(p.x)}" y1="${f(p.y)}" x2="${f(q.x)}" y2="${f(q.y)}"${attrs(a)}/>`); },
            text(x, y, str, o = {}) {
                const size = o.size || fs, w = String(str).length * size * 0.6, anchor = o.anchor || 'middle';
                const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
                if (o.rotate) { ext(x - w / 2, y - w / 2); ext(x + w / 2, y + w / 2); } else { ext(x0, y - size); ext(x0 + w, y + size * 0.3); }
                const tr = o.rotate ? ` transform="rotate(${f(o.rotate)} ${f(x)} ${f(y)})"` : '';
                els.push(`<text x="${f(x)}" y="${f(y)}" font-size="${f(size)}" text-anchor="${anchor}" font-family="Arial,Helvetica,sans-serif" font-weight="${o.weight || 400}" fill="${o.fill || '#111'}"${tr}>${esc(str)}</text>`);
            },
            // Wymiar liniowy wzdłuż odcinka p–q, odsunięty o `off` w kierunku normalnej n.
            dim(p, q, n, off, label) {
                const L = dist(p, q); if (L < 1e-6) return;
                const d = { x: (q.x - p.x) / L, y: (q.y - p.y) / L };
                const gap = 0.4 * fs, over = 0.6 * fs;
                const p1 = { x: p.x + n.x * off, y: p.y + n.y * off }, q1 = { x: q.x + n.x * off, y: q.y + n.y * off };
                const thin = { stroke: '#2676c9', 'stroke-width': 0.2 * u }, main = { stroke: '#2676c9', 'stroke-width': 0.3 * u };
                S.line({ x: p.x + n.x * gap, y: p.y + n.y * gap }, { x: p1.x + n.x * over, y: p1.y + n.y * over }, thin);
                S.line({ x: q.x + n.x * gap, y: q.y + n.y * gap }, { x: q1.x + n.x * over, y: q1.y + n.y * over }, thin);
                S.line(p1, q1, main);
                for (const t of [p1, q1]) {
                    const k = 0.35 * fs;
                    S.line({ x: t.x - (d.x + n.x) * k, y: t.y - (d.y + n.y) * k }, { x: t.x + (d.x + n.x) * k, y: t.y + (d.y + n.y) * k }, main);
                }
                let ang = Math.atan2(d.y, d.x) * 180 / Math.PI;
                if (ang > 90) ang -= 180; else if (ang <= -90) ang += 180;
                const rad = ang * Math.PI / 180, up = { x: Math.sin(rad), y: -Math.cos(rad) };
                const outward = (up.x * n.x + up.y * n.y) >= 0;
                const dd = 0.3 * fs + (outward ? 0 : 0.8 * fs);
                S.text((p1.x + q1.x) / 2 + n.x * dd, (p1.y + q1.y) / 2 + n.y * dd, label, { rotate: ang, fill: '#2676c9', weight: 700 });
            },
            svg(maxW, maxH) {
                const m = 0.6 * fs;
                const vb = { x: b.minX - m, y: b.minY - m, w: b.maxX - b.minX + 2 * m, h: b.maxY - b.minY + 2 * m };
                const scale = Math.min(maxW / vb.w, maxH / vb.h);
                return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(vb.x)} ${f(vb.y)} ${f(vb.w)} ${f(vb.h)}" style="width:${(vb.w * scale).toFixed(1)}mm;height:${(vb.h * scale).toFixed(1)}mm">${els.join('')}</svg>`;
            }
        };
        return S;
    }

    const outwardNormal = (p, q, c) => {
        const L = dist(p, q) || 1; let n = { x: -(q.y - p.y) / L, y: (q.x - p.x) / L };
        const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        if (n.x * (mid.x - c.x) + n.y * (mid.y - c.y) < 0) n = { x: -n.x, y: -n.y };
        return n;
    };

    function bboxOf(points) {
        const xs = points.map(p => p.x), ys = points.map(p => p.y);
        return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
    }

    // Środek krzywej (po długości) między indeksami i..j (z zawinięciem).
    function curveMid(P, i, j) {
        const idx = []; for (let k = i; k !== j; k = (k + 1) % P.length) idx.push(k); idx.push(j);
        let total = 0; for (let k = 1; k < idx.length; k++) total += dist(P[idx[k - 1]], P[idx[k]]);
        let acc = 0;
        for (let k = 1; k < idx.length; k++) {
            const seg = dist(P[idx[k - 1]], P[idx[k]]);
            if (acc + seg >= total / 2) { const t = seg ? (total / 2 - acc) / seg : 0; return { x: P[idx[k - 1]].x + (P[idx[k]].x - P[idx[k - 1]].x) * t, y: P[idx[k - 1]].y + (P[idx[k]].y - P[idx[k - 1]].y) * t }; }
            acc += seg;
        }
        return P[idx[0]];
    }

    /* ---------- Stopień ---------- */
    function treadSketch(item, maxW, maxH) {
        const bb = bboxOf(item.points);
        const W = (bb.maxX - bb.minX) * 10, H = (bb.maxY - bb.minY) * 10;
        const P = item.points.map(p => ({ x: (p.x - bb.minX) * 10, y: (bb.maxY - p.y) * 10 }));
        const guess = Math.min(maxW / (W * 1.3), maxH / (H * 1.9 + 1));
        const S = createSketch(3 / guess);
        const fs = S.fs, u = S.u;
        const c = { x: P.reduce((s, p) => s + p.x, 0) / P.length, y: P.reduce((s, p) => s + p.y, 0) / P.length };
        S.polygon(P, { fill: '#f4efe6', stroke: '#111', 'stroke-width': 0.4 * u, 'stroke-linejoin': 'round' });
        const k = item.corners;
        if (k) {
            const m = item.part.contour.metrics || {};
            const front = [P[k.innerA], P[k.outerA]], back = [P[k.outerB], P[k.innerB]];
            S.dim(front[0], front[1], outwardNormal(front[0], front[1], c), 2.2 * fs, String(mm(m.frontLen ?? dist(front[0], front[1]) / 10)));
            S.dim(back[0], back[1], outwardNormal(back[0], back[1], c), 2.2 * fs, String(mm(m.backLen ?? dist(back[0], back[1]) / 10)));
            // Czopy: kreski zakończenia czopa na krawędzi przedniej.
            const depth = (m.tenonDepthCm || 0) * 10;
            if (depth > 0) {
                const L = dist(front[0], front[1]), d = { x: (front[1].x - front[0].x) / L, y: (front[1].y - front[0].y) / L };
                const nIn = outwardNormal(front[0], front[1], c); const inward = { x: -nIn.x, y: -nIn.y };
                for (const [pt, sgn] of [[front[0], 1], [front[1], -1]]) {
                    const a = { x: pt.x + d.x * depth * sgn, y: pt.y + d.y * depth * sgn };
                    S.line(a, { x: a.x + inward.x * 2.5 * fs, y: a.y + inward.y * 2.5 * fs }, { stroke: '#b33', 'stroke-width': 0.25 * u, 'stroke-dasharray': `${3 * u} ${2 * u}` });
                }
            }
            // Łuki / krzywe boczne — długość po krzywej, opis wewnątrz kształtu.
            const label = (i, j, text) => {
                const mid = curveMid(P, i, j);
                const dx = c.x - mid.x, dy = c.y - mid.y, l = Math.hypot(dx, dy) || 1;
                const anchor = mid.x < c.x ? 'start' : 'end';
                S.text(mid.x + dx / l * 0.9 * fs, mid.y + dy / l * 0.9 * fs, text, { anchor, size: 0.85 * fs, fill: '#444' });
            };
            label(k.outerA, k.outerB, `łuk zew. ${mm(m.outerLen || 0)}`);
            label(k.innerB, 0, `łuk wew. ${mm(m.innerLen || 0)}`);
            S.text((front[0].x + front[1].x) / 2, (front[0].y + front[1].y) / 2 - 1.4 * fs, 'PRZÓD (NOSEK)', { size: 0.8 * fs, fill: '#666' });
        }
        // Wymiary gabarytowe.
        S.dim({ x: 0, y: 0 }, { x: W, y: 0 }, { x: 0, y: -1 }, 5.5 * fs, String(mm(W / 10)));
        S.dim({ x: 0, y: 0 }, { x: 0, y: H }, { x: -1, y: 0 }, 2.2 * fs, String(mm(H / 10)));
        S.text(c.x, c.y + 0.4 * fs, `STOPIEŃ`, { size: 1.2 * fs, weight: 700, fill: '#999' });
        return S.svg(maxW, maxH);
    }

    /* ---------- Policzek ---------- */
    function cheekSketch(item, maxW, maxH) {
        const bb = bboxOf(item.points);
        const W = (bb.maxX - bb.minX) * 10, H = (bb.maxY - bb.minY) * 10;
        const T = p => ({ x: (p.x - bb.minX) * 10, y: (bb.maxY - p.y) * 10 });
        const P = item.points.map(T);
        const guess = Math.min(maxW / (W * 1.12), maxH / (H * 1.18));
        const S = createSketch(3 / guess);
        const fs = S.fs, u = S.u;
        S.polygon(P, { fill: '#f4efe6', stroke: '#111', 'stroke-width': 0.4 * u, 'stroke-linejoin': 'round' });
        for (const op of item.operations) {
            const pts = op.points.map(T), tread = op.type === 'tread-pocket';
            S.polygon(pts, { fill: tread ? '#d9d2c4' : 'none', stroke: tread ? '#222' : '#777', 'stroke-width': 0.25 * u, 'stroke-dasharray': tread ? '' : `${3 * u} ${2 * u}` });
            if (tread) {
                const cx = pts.reduce((s, p) => s + p.x, 0) / 4, cy = pts.reduce((s, p) => s + p.y, 0) / 4;
                S.text(cx, cy + 0.3 * fs, String(op.stepNumber), { size: 0.9 * fs, weight: 700 });
            }
        }
        S.dim({ x: 0, y: H }, { x: W, y: H }, { x: 0, y: 1 }, 2.5 * fs, String(mm(W / 10)));
        S.dim({ x: 0, y: 0 }, { x: 0, y: H }, { x: -1, y: 0 }, 6 * fs, String(mm(H / 10)));
        const edgeV = x => { const ys = P.filter(p => Math.abs(p.x - x) < 1e-6).map(p => p.y); return ys.length ? [Math.min(...ys), Math.max(...ys)] : null; };
        const s0 = edgeV(0), s1 = edgeV(W);
        if (s0 && s0[1] - s0[0] > 1) S.dim({ x: 0, y: s0[0] }, { x: 0, y: s0[1] }, { x: -1, y: 0 }, 2.5 * fs, String(Math.round(s0[1] - s0[0])));
        if (s1 && s1[1] - s1[0] > 1) S.dim({ x: W, y: s1[0] }, { x: W, y: s1[1] }, { x: 1, y: 0 }, 2.5 * fs, String(Math.round(s1[1] - s1[0])));
        return S.svg(maxW, maxH);
    }

    /* ---------- Grupowanie unikalnych elementów ---------- */
    function describe(item) {
        const m = item.part.contour.metrics || {};
        const bb = bboxOf(item.points);
        return { w: bb.maxX - bb.minX, h: bb.maxY - bb.minY, area: item.part.contour.area || 0, front: m.frontLen || 0, back: m.backLen || 0, outer: m.outerLen || 0, inner: m.innerLen || 0 };
    }
    function sameShape(a, b) {
        const tol = 0.05; // 0,5 mm
        return Math.abs(a.w - b.w) < tol && Math.abs(a.h - b.h) < tol && Math.abs(a.front - b.front) < tol && Math.abs(a.back - b.back) < tol &&
            Math.abs(a.outer - b.outer) < tol && Math.abs(a.inner - b.inner) < tol && Math.abs(a.area - b.area) < 0.5;
    }
    function groupUniqueParts(drawing) {
        const groups = [];
        for (const item of drawing.parts) {
            if (!isTread(item)) { groups.push({ item, steps: [], qty: 1, cheek: true }); continue; }
            const d = describe(item);
            const g = groups.find(x => !x.cheek && sameShape(x.desc, d));
            if (g) { g.steps.push(item.stepNumber); g.qty++; }
            else groups.push({ item, desc: d, steps: [item.stepNumber], qty: 1, cheek: false });
        }
        return groups;
    }
    const ranges = nums => {
        const a = [...new Set(nums)].sort((x, y) => x - y); if (!a.length) return '';
        const out = []; let st = a[0], pr = a[0];
        for (const n of a.slice(1)) { if (n === pr + 1) { pr = n; continue; } out.push(st === pr ? `${st}` : `${st}–${pr}`); st = pr = n; }
        out.push(st === pr ? `${st}` : `${st}–${pr}`); return out.join(', ');
    };

    /* ---------- Składanie dokumentu ---------- */
    const CSS = `
        @page{size:A4 portrait;margin:10mm}@page land{size:A4 landscape;margin:10mm}
        .page{page-break-after:always;break-after:page}.page:last-child{page-break-after:auto;break-after:auto}.land{page:land}
        header.ph{display:flex;justify-content:space-between;border-bottom:2px solid #222;padding-bottom:6px;margin-bottom:10px}
        header.ph strong{display:block;font:bold 18px Georgia,serif}header.ph small,header.ph span{font-size:9px;color:#555}
        h2{font-size:13px;border-bottom:1px solid #98774c;padding-bottom:4px;margin:10px 0 8px}
        .metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:8px}.metrics div{border:1px solid #ccc;padding:6px}
        .metrics small{display:block;color:#777;font-size:8px}.metrics b{font:bold 13px Georgia,serif}
        .drawing{border:1px solid #d5d0c8;padding:4px;background:#fff;text-align:center}.drawing svg{display:block;margin:0 auto;max-width:100%}
        .plan svg{width:100%;height:118mm}
        table{width:100%;border-collapse:collapse;font-size:9px}th{text-align:left;background:#eee;padding:4px}td{padding:4px;border-bottom:1px solid #ddd}
        td.r,th.r{text-align:right;font-family:monospace}
        .columns{display:grid;grid-template-columns:1fr 1fr;gap:12px}
        .warn{background:#fff6e0;border:1px solid #e0b050;padding:6px 8px;margin:6px 0;font-size:9px}
        .card{border:1px solid #bbb;border-radius:4px;padding:8px 10px;margin-bottom:8mm;break-inside:avoid}
        .card h3{margin:0 0 6px;font-size:14px;display:flex;justify-content:space-between;align-items:center}
        .card h3 span{background:#b98c51;color:#fff;border-radius:12px;padding:3px 10px;font-size:11px}
        .card .sub{font-size:10px;color:#555;margin-bottom:6px}
        .props{display:grid;grid-template-columns:1fr 1fr;gap:0 16px;margin-top:6px}
        .cheek-props{display:grid;grid-template-columns:repeat(3,1fr);gap:0 14px;margin-top:6px}
        .pockets td,.pockets th{padding:2.5px 4px;font-size:8.5px}
        footer.pf{margin-top:6px;border-top:1px solid #ccc;padding-top:4px;color:#777;font-size:8px}`;

    function buildReportDocument(opts) {
        const { state, data, drawing, projectName, date, planSvg, density = 700, client = '' } = opts;
        if (!data || !drawing) throw new Error('Brak danych do raportu.');
        const proj = projectName ? `Projekt ${projectName}` : 'Projekt bez nazwy';
        const groups = groupUniqueParts(drawing);
        const g = data.geom;
        const blondel = Number.isFinite(g.blondel) ? `${num(g.blondel)} cm` : '—';
        const pocketDepth = data.cncData.pocketDepthCm || 0;
        const header = sub => `<header class="ph"><div><strong>SPIRALIS FLUIDA</strong><small>${esc(proj)} — ${esc(sub)}</small></div><span>${client ? `Klient: ${esc(client)} · ` : ''}Data: ${esc(date)}</span></header>`;
        const footer = txt => `<footer class="pf">${esc(proj)} · ${esc(txt)}</footer>`;

        // Numeracja elementów: 01.. w kolejności raportu.
        const bom = groups.map((gr, i) => {
            const it = gr.item, no = String(i + 1).padStart(2, '0');
            const thick = it.part.thicknessCm || 0;
            const area = it.part.contour.area || 0;
            let volume = area * thick, pocketsArea = 0;
            if (gr.cheek) { pocketsArea = it.operations.reduce((s, op) => { const p = op.points; return s + dist(p[0], p[1]) * dist(p[1], p[2]); }, 0); volume -= pocketsArea * (it.part.pocketDepthCm || 0); }
            const mass = volume / 1e6 * density;
            const name = gr.cheek ? it.part.name : `Stopień nr ${ranges(gr.steps)}`;
            return { no, gr, it, name, thick, area, volume, mass, pocketsArea };
        });

        /* Strona tytułowa */
        const bomRows = bom.map(r => `<tr><td>${r.no}</td><td>${esc(r.name)}</td><td class="r">${r.gr.qty}</td><td class="r">${mm(r.it.width)} × ${mm(r.it.height)}</td><td class="r">${mm(r.thick)}</td><td class="r">${num(r.mass, 1)}</td><td class="r">${num(r.mass * r.gr.qty, 1)}</td></tr>`).join('');
        const totalMass = bom.reduce((s, r) => s + r.mass * r.gr.qty, 0);
        const warnHtml = (data.outputConsistency.warnings.concat(data.outputConsistency.errors)).map(w => `<div class="warn">⚠ ${esc(w)}</div>`).join('');
        const cover = `<section class="page">${header('raport techniczny schodów spiralnych')}
            <div class="metrics"><div><small>Liczba stopni / kąt</small><b>${state.totalSteps} szt. / ${num(state.totalAngle, 0)}°</b></div><div><small>Wznios h / krok g</small><b>${num(g.riseH, 2)} / ${num(state.stepG)} cm</b></div><div><small>Promień wewn. / zewn.</small><b>${num(state.rIn, 0)} / ${num(state.rOut, 0)} cm</b></div><div><small>Wzór Blondela 2h+g</small><b>${blondel}</b></div></div>
            <h2>1. Rzut 2D</h2><div class="drawing plan">${planSvg || ''}</div>
            <h2>2. Parametry</h2>
            <div class="columns"><table><tr><th>Parametr</th><th class="r">Wartość</th></tr><tr><td>Wysokość kondygnacji H</td><td class="r">${num(state.totalH)} cm</td></tr><tr><td>Szerokość biegu</td><td class="r">${num(g.width)} cm</td></tr><tr><td>Kierunek</td><td class="r">${state.clockwise ? 'prawoskrętne' : 'lewoskrętne'}</td></tr><tr><td>Metoda geometrii</td><td class="r">${state.windingMethod === 'spline-c2' ? 'Kopyto C2' : 'Standardowa'}</td></tr><tr><td>Długość rozwinięcia zew. / wew.</td><td class="r">${num(data.cheekDevData.outer.totalLength, 0)} / ${num(data.cheekDevData.inner.totalLength, 0)} cm</td></tr></table>
            <table><tr><th>Parametr</th><th class="r">Wartość</th></tr><tr><td>Grubość stopnia / nosek</td><td class="r">${num(state.treadT)} / ${num(state.noseN)} cm</td></tr><tr><td>Grubość / wysokość policzka</td><td class="r">${num(state.cheekThicknessCm)} / ${num(state.cheekW)} cm</td></tr><tr><td>Czop / głęb. gniazda</td><td class="r">${num(pocketDepth * 10, 0)} mm</td></tr><tr><td>Luz gniazda</td><td class="r">${num(state.clearanceMm)} mm</td></tr><tr><td>Gniazda podstopnic</td><td class="r">${state.includeRisers ? 'tak (2 cm)' : 'nie'}</td></tr></table></div>
            ${warnHtml}
            <h2>3. Zestawienie unikalnych elementów</h2>
            <table><tr><th>Nr</th><th>Element</th><th class="r">Szt.</th><th class="r">Gabaryt [mm]</th><th class="r">Grub. [mm]</th><th class="r">Masa 1 szt. [kg]</th><th class="r">Masa razem [kg]</th></tr>${bomRows}<tr><td colspan="6"><b>Razem (gęstość ${num(density, 0)} kg/m³)</b></td><td class="r"><b>${num(totalMass, 1)}</b></td></tr></table>
            ${footer('Dokumentacja robocza — zweryfikować wymiary przed wykonaniem. Wymiary w mm.')}</section>`;

        /* Policzki */
        const cheekPages = bom.filter(r => r.gr.cheek).map(r => {
            const it = r.it, svg = cheekSketch(it, 255, 100);
            const bb = bboxOf(it.points);
            const rows = it.operations.reduce((acc, op) => { (acc[op.stepNumber] = acc[op.stepNumber] || {})[op.type] = op; return acc; }, {});
            const rel = (op, k) => k === 'x' ? mm(op.points[0].x - bb.minX) : mm(op.points[0].y - bb.minY);
            const tbody = Object.keys(rows).map(Number).sort((a, b) => a - b).map(n => {
                const t = rows[n]['tread-pocket'], s = rows[n]['riser-pocket'];
                const cells = (op) => op ? `<td class="r">${rel(op, 'x')}</td><td class="r">${rel(op, 'y')}</td><td class="r">${mm(dist(op.points[0], op.points[1]))}</td><td class="r">${mm(dist(op.points[1], op.points[2]))}</td>` : '<td class="r">—</td><td class="r">—</td><td class="r">—</td><td class="r">—</td>';
                return `<tr><td>${n}</td>${cells(t)}${cells(s)}</tr>`;
            }).join('');
            const tp = it.operations.filter(o => o.type === 'tread-pocket').length, rp = it.operations.filter(o => o.type === 'riser-pocket').length;
            return `<section class="page land">${header(`element ${r.no} — dokumentacja produkcyjna`)}<div class="card" style="margin:0 0 4mm"><h3>${r.no}. ${esc(it.part.name)} — rozwinięcie <span>× 1 szt.</span></h3>
                <div class="drawing">${svg}</div>
                <div class="cheek-props"><table><tr><td>Gabaryt rozwinięcia</td><td class="r">${mm(r.it.width)} × ${mm(r.it.height)} mm</td></tr><tr><td>Długość rozwinięcia (po łuku)</td><td class="r">${mm(it.part.developmentLength)} mm</td></tr></table>
                <table><tr><td>Grubość</td><td class="r">${mm(r.thick)} mm</td></tr><tr><td>Gniazda trepów / podstopnic</td><td class="r">${tp} / ${rp}</td></tr></table>
                <table><tr><td>Głębokość gniazd</td><td class="r">${mm(it.part.pocketDepthCm || 0)} mm</td></tr><tr><td>Pow. / obj. / masa</td><td class="r">${num(r.area / 10000, 2)} m² / ${num(r.volume / 1e6, 4)} m³ / ${num(r.mass, 1)} kg</td></tr></table></div></div>
                ${footer(`Rozwinięcie produkcyjne policzka — wymiary w mm, układ współrzędnych jak w pliku DXF.`)}</section>
                <section class="page land">${header(`element ${r.no} — tabela gniazd`)}<h2>${r.no}. ${esc(it.part.name)} — współrzędne gniazd [mm]</h2>
                <p style="font-size:9px;margin:0 0 6px">Początek układu: lewy dolny róg gabarytu rozwinięcia. X, Y — lewy dolny narożnik gniazda; głębokość gniazd ${mm(it.part.pocketDepthCm || 0)} mm.</p>
                <table class="pockets"><tr><th rowspan="2">Stopień</th><th colspan="4">Gniazdo trepa</th><th colspan="4">Gniazdo podstopnicy</th></tr><tr><th class="r">X</th><th class="r">Y</th><th class="r">Długość</th><th class="r">Wysokość</th><th class="r">X</th><th class="r">Y</th><th class="r">Szerokość</th><th class="r">Wysokość</th></tr>${tbody}</table>
                ${footer('Tabela gniazd policzka.')}</section>`;
        }).join('');

        /* Stopnie: dwa elementy na stronę */
        const treadCards = bom.filter(r => !r.gr.cheek).map(r => {
            const it = r.it, m = it.part.contour.metrics || {}, svg = treadSketch(it, 176, 74);
            const rows = [['Długość krawędzi przedniej (z czopami)', `${mm(m.frontLen)} mm`], ['Długość krawędzi tylnej', `${mm(m.backLen)} mm`], ['Łuk zewnętrzny / wewnętrzny', `${mm(m.outerLen)} / ${mm(m.innerLen)} mm`], ['Gabaryt', `${mm(it.width)} × ${mm(it.height)} mm`], ['Grubość', `${mm(r.thick)} mm`], ['Czopy', `2 × ${mm(m.tenonDepthCm || 0)} mm`], ['Pole / objętość', `${num(r.area / 10000, 3)} m² / ${num(r.volume / 1e6, 4)} m³`], ['Masa 1 szt. / razem', `${num(r.mass, 1)} / ${num(r.mass * r.gr.qty, 1)} kg`]];
            const half = Math.ceil(rows.length / 2);
            const t = list => `<table>${list.map(([a, b]) => `<tr><td>${a}</td><td class="r">${b}</td></tr>`).join('')}</table>`;
            return `<div class="card"><h3>${r.no}. Stopień nr ${esc(ranges(r.gr.steps))} <span>× ${r.gr.qty} szt.</span></h3><div class="sub">Wymiary w mm · rysunek w widoku z góry, nosek (przód) na dole</div><div class="drawing">${svg}</div><div class="props">${t(rows.slice(0, half))}${t(rows.slice(half))}</div></div>`;
        });
        const treadPages = [];
        for (let i = 0; i < treadCards.length; i += 2) {
            treadPages.push(`<section class="page">${header('stopnie — elementy do wykonania')}${treadCards.slice(i, i + 2).join('')}${footer(`Stopnie ${i + 1}–${Math.min(i + 2, treadCards.length)} z ${treadCards.length} unikalnych elementów.`)}</section>`);
        }

        const body = cover + cheekPages + treadPages.join('');
        return ns.exporter.wrapPrintHtml({ title: `${proj} — raport produkcyjny`, css: CSS, body });
    }

    ns.reportPdf = Object.freeze({ buildReportDocument, groupUniqueParts });
})(window);
