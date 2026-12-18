/* Rzeczywiste obrysy pojedynczych stopni z geometrii rzutu 2D.
 * Każdy obrys zawiera indeksy narożników i wymiary charakterystyczne (do wymiarowania w raporcie). */
(function (root) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function sampleArc(a, b, r, sweepFlag) {
    const start = Math.atan2(a.y, a.x), end = Math.atan2(b.y, b.x);
    let delta = end - start;
    if (sweepFlag === 1) { while (delta < 0) delta += Math.PI * 2; }
    else { while (delta > 0) delta -= Math.PI * 2; }
    const count = Math.max(2, Math.ceil(Math.abs(delta) / (Math.PI / 180)));
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count, angle = start + delta * t;
      pts.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
    }
    pts[0] = { x: a.x, y: a.y }; pts[pts.length - 1] = { x: b.x, y: b.y };
    return pts;
  }

  function segment(a, b, r, sweepFlag, ySign, forward) {
    if (a.isArc && b.isArc) return sampleArc(a, b, r, sweepFlag);
    if (!a.isArc && !b.isArc) return [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
    const tangent = { x: 0, y: ySign * r };
    if (forward) {
      const first = a.isArc ? sampleArc(a, tangent, r, sweepFlag) : [{ x: a.x, y: a.y }, { ...tangent }];
      return first.concat([{ x: b.x, y: b.y }]);
    }
    const last = b.isArc ? sampleArc(tangent, b, r, sweepFlag) : [{ ...tangent }, { x: b.x, y: b.y }];
    return [{ x: a.x, y: a.y }].concat(last);
  }

  function buildCncStepContours(steps, state, ySign, tenonDepthCm = 0) {
    if (!Array.isArray(steps) || !steps.length || !state) throw new Error('Brak stopni do przygotowania formatek CNC.');
    const depth = Math.max(0, Number(tenonDepthCm) || 0);
    if (depth >= state.rIn) throw new Error('Głębokość gniazda musi być mniejsza od promienia wewnętrznego.');
    const sweepOuter = state.clockwise ? 1 : 0, sweepInner = state.clockwise ? 0 : 1;

    // Czop: przedłużenie krawędzi stopnia (wzdłuż promienia) po obu stronach o głębokość gniazda.
    const extendSide = (edge, atOuter) => {
      const a = edge.ptIn, b = edge.ptOut, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, sign = atOuter ? 1 : -1;
      const p = atOuter ? b : a;
      return { x: p.x + sign * dx / len * depth, y: p.y + sign * dy / len * depth, isArc: p.isArc, s: Number.isFinite(p.s) ? p.s : undefined };
    };
    const offsetSamples = (samples, startOffset, endOffset, reverse = false) => {
      const source = Array.isArray(samples) && samples.length ? samples : [];
      const pts = source.map((p, i) => { const t = (i + 1) / source.length; return { x: p.x + startOffset.x * (1 - t) + endOffset.x * t, y: p.y + startOffset.y * (1 - t) + endOffset.y * t }; });
      if (reverse) pts.reverse();
      return pts;
    };

    return steps.map(step => {
      const outerA = extendSide(step.e1, true), outerB = extendSide(step.e2, true);
      const innerA = extendSide(step.e1, false), innerB = extendSide(step.e2, false);
      const outer = step.e1.ptOut.splineSegToNext
        ? [outerA, ...offsetSamples(step.e1.ptOut.splineSegToNext, { x: outerA.x - step.e1.ptOut.x, y: outerA.y - step.e1.ptOut.y }, { x: outerB.x - step.e2.ptOut.x, y: outerB.y - step.e2.ptOut.y })]
        : segment(outerA, outerB, state.rOut + depth, sweepOuter, ySign, true);
      const inner = step.e1.ptIn.splineSegToNext
        ? [innerB, ...offsetSamples(step.e1.ptIn.splineSegToNext, { x: innerA.x - step.e1.ptIn.x, y: innerA.y - step.e1.ptIn.y }, { x: innerB.x - step.e2.ptIn.x, y: innerB.y - step.e2.ptIn.y }, true)]
        : segment(innerB, innerA, state.rIn - depth, sweepInner, ySign, false);
      const points = [innerA, outerA, ...outer.slice(1), innerB, ...inner.slice(1)];
      const clean = [];
      for (const p of points) { if (!clean.length || dist(p, clean[clean.length - 1]) > 1e-7) clean.push(p); }
      // Ostatni punkt nie może dublować pierwszego (zamknięcie dodajemy osobno).
      while (clean.length > 3 && dist(clean[clean.length - 1], clean[0]) <= 1e-7) clean.pop();
      if (clean.length < 3) throw new Error(`Nieprawidłowy obrys stopnia ${step.stepNumber}.`);

      const nearest = (target, from) => {
        let best = from, bd = Infinity;
        for (let i = from; i < clean.length; i++) { const d = dist(clean[i], target); if (d < bd) { bd = d; best = i; } }
        return best;
      };
      const iOuterA = 1;
      const iOuterB = nearest(outerB, 2);
      const iInnerB = nearest(innerB, Math.min(iOuterB + 1, clean.length - 1));
      const corners = { innerA: 0, outerA: iOuterA, outerB: iOuterB, innerB: iInnerB };
      const pathLen = (i, j) => { let s = 0; for (let k = i; k < j; k++) s += dist(clean[k], clean[k + 1]); return s; };
      const last = clean.length - 1;
      const metrics = {
        frontLen: dist(clean[0], clean[iOuterA]),
        backLen: dist(clean[iOuterB], clean[iInnerB]),
        outerLen: pathLen(iOuterA, iOuterB),
        innerLen: pathLen(iInnerB, last) + dist(clean[last], clean[0]),
        tenonDepthCm: depth
      };

      clean.push({ ...clean[0] });
      const xs = clean.map(p => p.x), ys = clean.map(p => p.y);
      const bounds = { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
      const area = Math.abs(clean.slice(0, -1).reduce((sum, p, i) => { const q = clean[i + 1]; return sum + p.x * q.y - q.x * p.y; }, 0) / 2);
      if (!Number.isFinite(area) || area <= 1e-5) throw new Error(`Obrys stopnia ${step.stepNumber} ma zerowe pole.`);
      return { id: `tread-${step.stepNumber}`, stepNumber: step.stepNumber, side: 'tread', kind: 'tread', name: `Stopień ${step.stepNumber}`, units: 'cm', points: clean, pointCount: clean.length, bounds, isClosed: true, area, corners, metrics, source: 'main-plan-step-polygon' };
    });
  }
  const api = { buildCncStepContours, segment, sampleArc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MONOCHROME_CAD = root.MONOCHROME_CAD || {}; root.MONOCHROME_CAD.cncStepParts = api;
})(typeof window !== 'undefined' ? window : globalThis);
