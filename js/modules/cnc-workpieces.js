/* Przygotowanie półfabrykatów i list operacji CNC dla obu policzków oraz stopni.
 * Nie generuje ścieżek narzędzia ani nestingu — to zadanie zewnętrznego CAM. */
(function (root) {
    function buildCncWorkpieces(cncData, cheekDevData, contours, treadContours = []) {
        if (!cncData || !Array.isArray(cncData.inner) || !Array.isArray(cncData.outer) || !cheekDevData) {
            throw new Error('Brak danych CNC lub rozwinięcia policzków do przygotowania formatek.');
        }
        const pocketDepth = Number(cncData.pocketDepthCm) || 0;

        function buildPart(side, development, pockets) {
            if (!development || !Number.isFinite(development.totalLength) || development.totalLength <= 0) {
                throw new Error(`Nieprawidłowa długość rozwinięcia policzka: ${side}.`);
            }
            const operations = [];
            let minY = Infinity, maxY = -Infinity;
            for (const pocket of pockets) {
                const tread = pocket.treadPocket;
                if (!tread || ![tread.x, tread.y, tread.length, tread.height].every(Number.isFinite) || tread.length <= 0 || tread.height <= 0) {
                    throw new Error(`Nieprawidłowe gniazdo trepa (${side}, stopień ${pocket.stepNumber}).`);
                }
                operations.push({ type: 'tread-pocket', stepNumber: pocket.stepNumber, x: tread.x, y: tread.y, length: tread.length, width: tread.height, depth: pocketDepth });
                minY = Math.min(minY, tread.y);
                maxY = Math.max(maxY, tread.y + tread.height);
                if (pocket.riserPocket) {
                    const riser = pocket.riserPocket;
                    if (![riser.x, riser.y, riser.width, riser.height].every(Number.isFinite) || riser.width <= 0 || riser.height <= 0) {
                        throw new Error(`Nieprawidłowe gniazdo podstopnicy (${side}, stopień ${pocket.stepNumber}).`);
                    }
                    operations.push({ type: 'riser-pocket', stepNumber: pocket.stepNumber, x: riser.x, y: riser.y, length: riser.width, width: riser.height, depth: pocketDepth });
                }
            }
            const contour = contours && contours[side];
            if (contour && (!contour.isClosed || !Array.isArray(contour.points) || contour.points.length < 4)) {
                throw new Error(`Nieprawidłowy obrys CNC: ${side}.`);
            }
            return {
                id: `cheek-${side}`,
                name: side === 'inner' ? 'Policzek wewnętrzny' : 'Policzek zewnętrzny',
                side,
                units: cncData.units || 'cm',
                thicknessCm: cncData.cheekThicknessCm,
                pocketDepthCm: pocketDepth,
                developmentLength: development.totalLength,
                operations,
                contour: contour || null,
                hasFinalContour: !!contour,
                operationCount: operations.length,
                envelope: contour && contour.bounds ? { x: contour.bounds.minX, y: contour.bounds.minY, width: contour.bounds.maxX - contour.bounds.minX, height: contour.bounds.maxY - contour.bounds.minY } : { x: 0, y: Number.isFinite(minY) ? minY : 0, width: development.totalLength, height: Number.isFinite(maxY - minY) ? Math.max(0, maxY - minY) : 0 },
                envelopeIsFinalContour: !!(contour && contour.isClosed && contour.coordinateSpace === 'development'),
                contourRequired: true
            };
        }

        const parts = [
            buildPart('inner', cheekDevData.inner, cncData.inner),
            buildPart('outer', cheekDevData.outer, cncData.outer)
        ];
        if (!Array.isArray(treadContours) || treadContours.length !== cncData.count) {
            throw new Error('Liczba osobnych obrysów stopni nie zgadza się z liczbą stopni.');
        }
        const treadParts = treadContours.map(contour => {
            if (!contour.isClosed || !Array.isArray(contour.points) || contour.points.length < 4 || contour.points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
                throw new Error(`Nieprawidłowy obrys stopnia ${contour.stepNumber}.`);
            }
            return { id: contour.id, name: contour.name, side: 'tread', kind: 'tread', stepNumber: contour.stepNumber, units: contour.units || 'cm', thicknessCm: cncData.treadThicknessCm, contour, operations: [], operationCount: 0, hasFinalContour: true, envelope: { x: contour.bounds.minX, y: contour.bounds.minY, width: contour.bounds.maxX - contour.bounds.minX, height: contour.bounds.maxY - contour.bounds.minY }, envelopeIsFinalContour: true, contourRequired: true };
        });
        parts.push(...treadParts);
        return {
            units: cncData.units || 'cm',
            parts,
            cheekPartCount: 2,
            treadPartCount: treadParts.length,
            totalParts: parts.length,
            totalOperations: parts.reduce((sum, part) => sum + part.operationCount, 0),
            pocketDepthCm: pocketDepth,
            nestingReady: false,
            contoursReady: parts.every(part => part.hasFinalContour),
            treadsReady: treadParts.length === cncData.count,
            note: 'Policzki są pełnymi obrysami rozwinięcia wysokościowego z gniazdami w tym samym układzie współrzędnych; stopnie są osobnymi formatkami.'
        };
    }

    const api = { buildCncWorkpieces };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};
    root.MONOCHROME_CAD.cncWorkpieces = api;
})(typeof window !== 'undefined' ? window : globalThis);
