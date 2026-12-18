/* Finalne obrysy produkcyjne policzków pochodzą bezpośrednio z profilu
 * rozwinięcia wysokościowego. Nie używamy geometrii rzutu 2D. */
(function (root) {
    function cloneContour(side, development) {
        const source = development && development.contour;
        if (!source || source.coordinateSpace !== 'development' || source.isClosed !== true || !Array.isArray(source.points) || source.points.length < 4) {
            throw new Error(`Brak zamkniętego obrysu rozwinięcia policzka: ${side}.`);
        }
        const points = source.points.map(p => ({ x: Number(p.x), y: Number(p.y) }));
        if (points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
            throw new Error(`Nieprawidłowe współrzędne rozwinięcia policzka: ${side}.`);
        }
        const xs = points.map(p => p.x), ys = points.map(p => p.y);
        return {
            ...source,
            side,
            points,
            pointCount: points.length,
            bulges: Array(points.length - 1).fill(0),
            bounds: {
                minX: Math.min(...xs), minY: Math.min(...ys),
                maxX: Math.max(...xs), maxY: Math.max(...ys)
            },
            source: 'cheek-development-profile'
        };
    }
    function buildCncContours(cheekDevData) {
        if (!cheekDevData) throw new Error('Brak danych rozwinięcia policzków do obrysów CNC.');
        return {
            outer: cloneContour('outer', cheekDevData.outer),
            inner: cloneContour('inner', cheekDevData.inner)
        };
    }
    const api = { buildCncContours };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};
    root.MONOCHROME_CAD.cncContours = api;
})(typeof window !== 'undefined' ? window : globalThis);
