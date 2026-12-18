/* Dane technologiczne CNC — pozycje i wymiary gniazd obu policzków.
 * Jednostki: cm; luz użytkownika podawany jest w mm. */
(function (root) {
    function buildCncData(state, steps) {
        if (!state || !Array.isArray(steps)) throw new Error('Brak parametrów lub stopni do przygotowania danych CNC.');
        const clearance = Math.max(0, Number(state.clearanceMm) || 0) / 10;
        const treadThickness = Math.max(0, Number(state.treadT) || 0);
        const nose = Math.max(0, Number(state.noseN) || 0);
        const pocketDepth = Math.max(0, Number(state.tenonDepthCm) || 0);
        const cheekThickness = Math.max(0, Number(state.cheekThicknessCm) || 0);
        const riserThickness = 2.0;
        const riseH = Number(state.totalH) / Math.max(1, Number(state.totalSteps) || steps.length);

        function buildSide(side) {
            return steps.map((step) => {
                const xStart = side === 'outer' ? step.xOutStart : step.xInStart;
                const xEnd = side === 'outer' ? step.xOutEnd : step.xInEnd;
                const treadStart = Math.max(0, xStart - nose - clearance);
                const treadEnd = xEnd + clearance;
                const treadLength = Math.max(2, treadEnd - treadStart);
                const treadHeight = treadThickness + clearance;
                // Oś Y rozwinięcia jest skierowana w górę. Gniazdo trepa kończy się na yTop + luz.
                const treadPocketY = step.yTop + clearance * 0.5 - treadHeight;
                const yBottomStep = (step.stepNumber - 1) * riseH;
                const riserTopY = step.yTop - treadThickness + 0.8;
                const riserBottomY = Math.max(0, yBottomStep - 1.2);
                const riserHeight = Math.max(1, riserTopY - riserBottomY);
                const riser = state.includeRisers ? {
                    x: xStart + clearance,
                    y: riserBottomY,
                    width: riserThickness + clearance,
                    height: riserHeight,
                    thickness: riserThickness
                } : null;
                return {
                    stepNumber: step.stepNumber,
                    side,
                    xStart,
                    xEnd,
                    clearWidth: Math.max(0, xEnd - xStart),
                    treadPocket: { x: treadStart, y: treadPocketY, length: treadLength, height: treadHeight },
                    riserPocket: riser,
                    clearanceCm: clearance,
                    noseCm: nose,
                    treadThicknessCm: treadThickness
                };
            });
        }

        return {
            units: 'cm',
            clearanceMm: clearance * 10,
            includeRisers: !!state.includeRisers,
            pocketDepthCm: pocketDepth,
            cheekThicknessCm: cheekThickness,
            treadThicknessCm: treadThickness,
            noseCm: nose,
            inner: buildSide('inner'),
            outer: buildSide('outer'),
            count: steps.length
        };
    }

    const api = { buildCncData };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};
    root.MONOCHROME_CAD.cncData = api;
})(typeof window !== 'undefined' ? window : globalThis);
