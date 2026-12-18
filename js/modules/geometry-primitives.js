/* Czyste funkcje matematyczne geometrii schodów. Klasyczny skrypt dla file://. */
(function (root) {
    const api = {
        polarToCartesian: polarToCartesian,
        getWalklinePointAtDistance: getWalklinePointAtDistance,
        intersectRayWithCheek: intersectRayWithCheek,
        buildCheekSegmentPath: buildCheekSegmentPath,
        getCheekPointAtS: getCheekPointAtS,
        polygonArea: polygonArea
    };
    // Pole wielokąta z formuły sznurowadłowej (wartość bezwzględna, cm²).
    function polygonArea(points) {
        if (!Array.isArray(points) || points.length < 3) return 0;
        let twiceArea = 0;
        for (let i = 0; i < points.length; i++) {
            const a = points[i];
            const b = points[(i + 1) % points.length];
            twiceArea += (a.x * b.y - b.x * a.y);
        }
        return Math.abs(twiceArea) * 0.5;
    }

    function polarToCartesian(r, angleRad) {
            return {
                x: r * Math.cos(angleRad),
                y: r * Math.sin(angleRad)
            };
        }

    function getWalklinePointAtDistance(s, geom, startRadialAngle, exitRadialAngle, dirSign, ySign) {
            if (s <= geom.arcLengthWalk + 1e-6) {
                const clampedS = Math.min(s, geom.arcLengthWalk);
                const ang = startRadialAngle + dirSign * (clampedS / geom.rWalk);
                return {
                    pt: polarToCartesian(geom.rWalk, ang),
                    normalAngle: ang,
                    onArc: true,
                    s
                };
            } else {
                const dStraight = s - geom.arcLengthWalk;
                return {
                    pt: { x: dStraight, y: ySign * geom.rWalk },
                    normalAngle: exitRadialAngle,
                    onArc: false,
                    s
                };
            }
        }

    function intersectRayWithCheek(P, V, R, ySign, dirSign, exitRadialAngle, expectedAngle, isPointOnArc) {
            const candidates = [];

            // 1. Przecięcie z okręgiem x^2 + y^2 = R^2
            const a = V.x * V.x + V.y * V.y;
            const b = 2 * (P.x * V.x + P.y * V.y);
            const c = P.x * P.x + P.y * P.y - R * R;
            const disc = b * b - 4 * a * c;

            if (disc >= 0 && a > 1e-12) {
                const sqrtD = Math.sqrt(disc);
                for (const t of [(-b - sqrtD) / (2 * a), (-b + sqrtD) / (2 * a)]) {
                    const ix = P.x + t * V.x;
                    const iy = P.y + t * V.y;
                    const rawAng = Math.atan2(iy, ix);

                    const twoPi = 2 * Math.PI;
                    const k = Math.round((expectedAngle - rawAng) / twoPi);
                    const unwrappedAng = rawAng + k * twoPi;

                    const angleBeforeExit = dirSign * (exitRadialAngle - unwrappedAng);

                    if (angleBeforeExit >= -1e-4) {
                        const s = -angleBeforeExit * R;
                        const distSq = (ix - P.x) ** 2 + (iy - P.y) ** 2;
                        candidates.push({ x: ix, y: iy, s, distSq, isArc: true });
                    }
                }
            }

            // 2. Przecięcie z prostą styczną na wyjściu: y = ySign * R, x >= 0
            const angleBeforeExitFromP = dirSign * (exitRadialAngle - expectedAngle);
            if (!isPointOnArc || angleBeforeExitFromP < Math.PI * 0.65) {
                const yLine = ySign * R;
                if (Math.abs(V.y) > 1e-12) {
                    const t = (yLine - P.y) / V.y;
                    const ix = P.x + t * V.x;
                    if (ix >= -1e-4) {
                        const s = Math.max(0, ix);
                        const distSq = (ix - P.x) ** 2 + (yLine - P.y) ** 2;
                        candidates.push({ x: ix, y: yLine, s, distSq, isArc: false });
                    }
                }
            }

            if (candidates.length === 0) {
                const rP = Math.hypot(P.x, P.y) || 1;
                const sFallback = isPointOnArc ? -Math.max(0, angleBeforeExitFromP) * R : Math.max(0, P.x);
                return { x: (P.x / rP) * R, y: (P.y / rP) * R, s: sFallback, isArc: isPointOnArc };
            }

            candidates.sort((c1, c2) => c1.distSq - c2.distSq);
            return candidates[0];
        }

    function buildCheekSegmentPath(ptA, ptB, R, sweepArcFlag, ySign, forward) {
            if (ptA.isArc && ptB.isArc) {
                const arcDelta = Math.abs(ptB.s - ptA.s) / R;
                const largeArc = arcDelta > Math.PI ? 1 : 0;
                return `A ${R} ${R} 0 ${largeArc} ${sweepArcFlag} ${ptB.x.toFixed(3)} ${ptB.y.toFixed(3)}`;
            }
            if (!ptA.isArc && !ptB.isArc) {
                return `L ${ptB.x.toFixed(3)} ${ptB.y.toFixed(3)}`;
            }
            const tangentPt = { x: 0, y: ySign * R };
            if (forward) {
                return `A ${R} ${R} 0 0 ${sweepArcFlag} ${tangentPt.x.toFixed(3)} ${tangentPt.y.toFixed(3)} L ${ptB.x.toFixed(3)} ${ptB.y.toFixed(3)}`;
            } else {
                return `L ${tangentPt.x.toFixed(3)} ${tangentPt.y.toFixed(3)} A ${R} ${R} 0 0 ${sweepArcFlag} ${ptB.x.toFixed(3)} ${ptB.y.toFixed(3)}`;
            }
        }

    function getCheekPointAtS(s, R, ySign, dirSign, exitRadialAngle) {
            if (s <= 0) {
                const ang = exitRadialAngle + dirSign * (s / R);
                const pt = polarToCartesian(R, ang);
                return { x: pt.x, y: pt.y, s, isArc: true };
            } else {
                return { x: s, y: ySign * R, s, isArc: false };
            }
        }
    root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};
    root.MONOCHROME_CAD.geometryPrimitives = api;
})(window);
