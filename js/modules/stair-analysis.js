/* Analiza wymiarów i pól stopni. Czysty moduł — bez dostępu do DOM i stanu aplikacji. */
(function (root) {
    function buildStepAnalysis({ edges, totalSteps, riseH, activeSide, windingMethod, firstOutS, firstInS, polygonArea, fallbackStepG }) {
        const steps = [];
        let minTreadIn = Infinity, maxTreadIn = 0;
        let minTreadOut = Infinity, maxTreadOut = 0;

        for (let i = 0; i < totalSteps; i++) {
            const e1 = edges[i];
            const e2 = edges[i + 1];
            const stepNumber = i + 1;

            const xOutStart = e1.ptOut.s - firstOutS;
            const xOutEnd = e2.ptOut.s - firstOutS;
            const wOutRaw = xOutEnd - xOutStart;
            const wOut = Math.max(0.1, wOutRaw);

            const xInStart = e1.ptIn.s - firstInS;
            const xInEnd = e2.ptIn.s - firstInS;
            const wInRaw = xInEnd - xInStart;
            const wIn = Math.max(0.1, wInRaw);

            minTreadIn = Math.min(minTreadIn, wIn);
            maxTreadIn = Math.max(maxTreadIn, wIn);
            minTreadOut = Math.min(minTreadOut, wOut);
            maxTreadOut = Math.max(maxTreadOut, wOut);

            const angleOutDeg = (Math.atan2(riseH, wOut) * 180) / Math.PI;
            const angleInDeg = (Math.atan2(riseH, wIn) * 180) / Math.PI;

            const dxEdge = e2.ptOut.x - e2.ptIn.x;
            const dyEdge = e2.ptOut.y - e2.ptIn.y;
            const planEdgeAngleDeg = (Math.atan2(dyEdge, dxEdge) * 180) / Math.PI;

            const wActive = activeSide === 'outer' ? wOut : wIn;
            const slopeDeg = (Math.atan2(riseH, Math.max(0.1, wActive)) * 180) / Math.PI;
            const nosingAngleDeg = -slopeDeg;

            steps.push({
                stepNumber,
                e1,
                e2,
                wOut,
                wIn,
                wOutRaw,
                wInRaw,
                crossed: wOutRaw <= 0.05 || wInRaw <= 0.05,
                xOutStart,
                xOutEnd,
                xInStart,
                xInEnd,
                yTop: stepNumber * riseH,
                angleOutDeg,
                angleInDeg,
                planEdgeAngleDeg,
                nosingAngleDeg
            });
        }

        const stepAreas = steps.map((st) => polygonArea([
            st.e1.ptIn,
            st.e1.ptOut,
            st.e2.ptOut,
            st.e2.ptIn
        ]));

        const meanArea = stepAreas.length > 0
            ? stepAreas.reduce((sum, a) => sum + a, 0) / stepAreas.length
            : 0;
        const varianceArea = stepAreas.length > 0
            ? stepAreas.reduce((sum, a) => sum + Math.pow(a - meanArea, 2), 0) / stepAreas.length
            : 0;
        const stdArea = Math.sqrt(varianceArea);
        const cvArea = meanArea > 1e-6 ? stdArea / meanArea : 0;
        const maxRelAreaDev = meanArea > 1e-6
            ? stepAreas.reduce((maxD, a) => Math.max(maxD, Math.abs(a - meanArea) / meanArea), 0)
            : 0;

        return {
            steps,
            minTreadIn: isFinite(minTreadIn) ? minTreadIn : fallbackStepG,
            maxTreadIn,
            minTreadOut: isFinite(minTreadOut) ? minTreadOut : fallbackStepG,
            maxTreadOut,
            diagnostics: { meanArea, cvArea, maxRelAreaDev }
        };
    }

    root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};
    root.MONOCHROME_CAD.stairAnalysis = { buildStepAnalysis };
})(window);
