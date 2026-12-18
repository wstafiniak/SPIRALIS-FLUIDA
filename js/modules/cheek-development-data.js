/* Dane geometryczne rozwinięcia policzków — bez DOM i bez rysowania. */
(function (root) {
    function buildCheekDevelopmentData(edges, state, totalSteps) {
        if (!Array.isArray(edges) || edges.length < 2) throw new Error('Brak krawędzi do obliczenia rozwinięcia policzków.');
        if (!state || !Number.isInteger(totalSteps) || totalSteps < 1 || edges.length <= totalSteps) {
            throw new Error('Nieprawidłowe parametry rozwinięcia policzków.');
        }

        const firstOutS = edges[0].ptOut.s;
        const lastOutS = edges[totalSteps].ptOut.s;
        const firstInS = edges[0].ptIn.s;
        const lastInS = edges[totalSteps].ptIn.s;

        return {
            firstOutS,
            firstInS,
            outer: {
                totalLength: Math.max(1, lastOutS - firstOutS),
                arcEndX: Math.max(0, -firstOutS),
                radius: state.rOut,
                label: 'Zewnętrzny R_zew'
            },
            inner: {
                totalLength: Math.max(1, lastInS - firstInS),
                arcEndX: Math.max(0, -firstInS),
                radius: state.rIn,
                label: 'Wewnętrzny R_wew'
            }
        };
    }

    function buildCheekDevelopmentProfiles(steps, state, geom, cheekDevData) {
        if (!Array.isArray(steps) || !steps.length || !state || !geom || !cheekDevData) {
            throw new Error('Brak stopni lub parametrów do zbudowania profili rozwinięcia policzków.');
        }
        const H = Number(state.totalH);
        const h = Number(geom.riseH);
        const W = Number(state.cheekW);
        if (![H, h, W].every(Number.isFinite) || H <= 0 || h <= 0 || W <= 0) {
            throw new Error('Nieprawidłowe wymiary rozwinięcia policzka.');
        }
        function buildSide(side) {
            const dev = cheekDevData[side];
            if (!dev || !Number.isFinite(dev.totalLength) || dev.totalLength <= 0) {
                throw new Error(`Brak długości rozwinięcia policzka: ${side}.`);
            }
            const totalLen = dev.totalLength;
            // Pas policzka kończy się nieco za ostatnim stopniem, żeby gniazdo ostatniego trepa (z luzem) mieściło się w obrysie.
            const endX = totalLen + 3;
            const avgSlopeAngle = Math.atan2(H, totalLen);
            const verticalSpanW = W / Math.max(0.45, Math.cos(avgSlopeAngle));
            const topMargin = verticalSpanW * 0.44;
            const botMargin = verticalSpanW * 0.56;
            const top = [{ x: 0, y: Math.min(H + 12, topMargin) }];
            const bottom = [{ x: 0, y: 0 }];
            for (let i = 0; i < steps.length; i++) {
                const st = steps[i];
                const xS = side === 'outer' ? st.xOutStart : st.xInStart;
                const xE = side === 'outer' ? st.xOutEnd : st.xInEnd;
                const yBot = i * h;
                const yMid = (yBot + st.yTop) / 2;
                const xMid = (xS + xE) / 2;
                top.push({ x: xMid, y: Math.min(H + 14, yMid + topMargin) });
                bottom.push({ x: xMid, y: Math.max(0, yMid - botMargin) });
            }
            const lastTopY = Math.min(H + 14, H + topMargin * 0.55);
            const lastBotY = Math.max(0, H - botMargin);
            top.push({ x: endX, y: lastTopY });
            bottom.push({ x: endX, y: lastBotY });
            const contour = [
                ...bottom,
                { x: endX, y: H },
                { x: endX, y: lastTopY },
                ...top.slice(0, -1).reverse()
            ];
            const closed = contour.concat([{ ...contour[0] }]);
            const xs = closed.map(p => p.x), ys = closed.map(p => p.y);
            return {
                ...dev,
                profile: { top, bottom, contour: closed },
                contour: {
                    side,
                    units: 'cm',
                    coordinateSpace: 'development',
                    source: 'cheek-development-renderer-profile',
                    isClosed: true,
                    points: closed,
                    pointCount: closed.length,
                    bulges: Array(closed.length - 1).fill(0),
                    orientationStart: { x: 0, y: 0 },
                    orientationEnd: { x: totalLen, y: 0 },
                    bounds: { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
                }
            };
        }
        return { inner: buildSide('inner'), outer: buildSide('outer') };
    }

    const api = { buildCheekDevelopmentData, buildCheekDevelopmentProfiles };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};
    root.MONOCHROME_CAD.cheekDevelopmentData = api;
})(typeof window !== 'undefined' ? window : globalThis);
