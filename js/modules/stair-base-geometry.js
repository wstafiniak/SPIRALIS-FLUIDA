// Geometria bazowa biegu: linia chodu, węzły oraz krawędzie policzków.
// Funkcja czysta — nie czyta DOM ani globalnego stanu generatora.
(function (root) {
  const namespace = root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};

  function buildBaseGeometry(params, helpers) {
    const { getWalklinePointAtDistance, polarToCartesian, intersectRayWithCheek } = helpers;
    const width = params.rOut - params.rIn;
    let rWalk = params.rIn + (params.walklinePct / 100) * width;
    if (params.walklineMode === 'offset-outer') {
      rWalk = Math.max(params.rIn + 5, Math.min(params.rOut - 5, params.rOut - params.walklineCm));
    } else if (params.walklineMode === 'offset-inner') {
      rWalk = Math.max(params.rIn + 5, Math.min(params.rOut - 5, params.rIn + params.walklineCm));
    }

    const totalAngleRad = (params.totalAngle * Math.PI) / 180;
    const arcLengthWalk = rWalk * totalAngleRad;
    const N = params.totalSteps;
    const totalWalkLength = N * params.stepG;
    const straightLengthWalk = Math.max(0, totalWalkLength - arcLengthWalk);
    const stepsOnArc = Math.min(N, arcLengthWalk / params.stepG);
    const stepsOnStraight = Math.max(0, N - stepsOnArc);
    const riseH = params.totalH / N;
    const blondel = 2 * riseH + params.stepG;
    const geom = { width, rWalk, totalAngleRad, arcLengthWalk, totalWalkLength, straightLengthWalk, stepsOnArc, stepsOnStraight, riseH, blondel };

    const dirSign = params.clockwise ? 1 : -1;
    const ySign = params.clockwise ? -1 : 1;
    const exitRadialAngle = params.clockwise ? -Math.PI / 2 : Math.PI / 2;
    const startRadialAngle = exitRadialAngle - dirSign * totalAngleRad;
    const baseNodes = [];
    for (let i = 0; i <= N; i++) {
      const s = i * params.stepG;
      const info = getWalklinePointAtDistance(s, geom, startRadialAngle, exitRadialAngle, dirSign, ySign);
      baseNodes.push({ index: i, s, walkPt: info.pt, normalAngle: info.normalAngle, onArc: info.onArc });
    }

    const baseEdges = baseNodes.map((node, i) => {
      const radialDir = polarToCartesian(1, node.normalAngle);
      const ptOut = intersectRayWithCheek(node.walkPt, radialDir, params.rOut, ySign, dirSign, exitRadialAngle, node.normalAngle, node.onArc);
      const ptIn = intersectRayWithCheek(node.walkPt, radialDir, params.rIn, ySign, dirSign, exitRadialAngle, node.normalAngle, node.onArc);
      return { index: i, walkPt: node.walkPt, normalAngle: node.normalAngle, onArc: node.onArc, isWound: false, ptOut, ptIn };
    });

    return { geom, N, riseH, dirSign, ySign, exitRadialAngle, startRadialAngle, baseNodes, baseEdges };
  }

  namespace.stairBaseGeometry = { buildBaseGeometry };
})(window);
