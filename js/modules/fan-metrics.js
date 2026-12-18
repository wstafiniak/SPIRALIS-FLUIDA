/* Ocena wachlarza stopni (badge „Ocena”): rozrzut pól stopni oraz rozstęp i skok szerokości gniazd
 * uśrednione dla obu policzków. Funkcje czyste, działają na wyniku stair-geometry. */
(function (root) {
  const ns = root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};
  const MIN_SLOT_CM = 2;   // poniżej tej szerokości gniazda stopnie się przecinają

  function fanMetrics(data) {
    const cv = data.diagnostics.cvArea * 100;
    let minW = Infinity, span = 0, rms = 0;
    const mins = {};
    for (const key of ['wOut', 'wIn']) {
      const w = data.steps.map(s => s[key]);
      span += (Math.max(...w) - Math.min(...w)) / 2;
      mins[key] = Math.min(...w);
      minW = Math.min(minW, mins[key]);
      let sumSq = 0;
      for (let i = 0; i < w.length - 1; i++) sumSq += (w[i + 1] - w[i]) ** 2;
      rms += (w.length > 1 ? Math.sqrt(sumSq / (w.length - 1)) : 0) / 2;
    }
    return { cv, span, rms, minW, minIn: mins.wIn, minOut: mins.wOut, penalty: cv + span * 0.65 + rms * 1.4, valid: minW >= MIN_SLOT_CM };
  }

  function fanScore(penalty) {
    return Math.max(0, Math.min(100, Math.round(100 - penalty * 1.6)));
  }

  ns.fanQuality = Object.freeze({ fanMetrics, fanScore });
})(window);
