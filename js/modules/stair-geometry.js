// Pełny potok geometrii schodów. Wejście: snapshot parametrów. Wyjście: komplet danych dla rendererów.
// Funkcje są czyste (nie czytają DOM ani globalnego stanu), więc nadają się do optymalizacji AUTO.
(function (root) {
  const ns = root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};

  // Rdzeń: linia biegu → krawędzie stopni (C2 / standardowa) → szerokości i pola stopni.
  function computeCore(params) {
    const P = ns.geometryPrimitives;
    const baseGeometry = ns.stairBaseGeometry.buildBaseGeometry(params, {
      getWalklinePointAtDistance: P.getWalklinePointAtDistance,
      polarToCartesian: P.polarToCartesian,
      intersectRayWithCheek: P.intersectRayWithCheek
    });
    const winding = ns.windingMethods.applyWindingMethods(params, baseGeometry);
    const cheekDevData = ns.cheekDevelopmentData.buildCheekDevelopmentData(winding.edges, params, baseGeometry.N);
    const analysis = ns.stairAnalysis.buildStepAnalysis({
      edges: winding.edges,
      totalSteps: baseGeometry.N,
      riseH: baseGeometry.riseH,
      activeSide: params.devCheekSide,
      windingMethod: params.windingMethod,
      firstOutS: cheekDevData.firstOutS,
      firstInS: cheekDevData.firstInS,
      polygonArea: P.polygonArea,
      fallbackStepG: params.stepG
    });
    return { baseGeometry, winding, cheekDevData, analysis };
  }

  function computeCoreStairData(params) {
    const { baseGeometry, winding, cheekDevData, analysis } = computeCore(params);
    return {
      geom: baseGeometry.geom,
      edges: winding.edges,
      steps: analysis.steps,
      diagnostics: analysis.diagnostics,
      minTreadIn: analysis.minTreadIn, maxTreadIn: analysis.maxTreadIn,
      minTreadOut: analysis.minTreadOut, maxTreadOut: analysis.maxTreadOut,
      cheekDevData
    };
  }

  function computeFullStairData(params) {
    const { baseGeometry, winding, cheekDevData, analysis } = computeCore(params);
    const { geom, riseH, dirSign, ySign, exitRadialAngle, startRadialAngle } = baseGeometry;
    const { steps } = analysis;

    const profiles = ns.cheekDevelopmentData.buildCheekDevelopmentProfiles(steps, params, geom, cheekDevData);
    cheekDevData.inner = profiles.inner;
    cheekDevData.outer = profiles.outer;

    const tenonDepth = Math.min(Math.max(0, Number(params.tenonDepthCm) || 0), Math.max(0, params.rIn - 0.1));
    const cncData = ns.cncData.buildCncData({ ...params, tenonDepthCm: tenonDepth }, steps);
    const cncContours = ns.cncContours.buildCncContours(cheekDevData);
    const treadContours = ns.cncStepParts.buildCncStepContours(steps, params, ySign, tenonDepth);
    // Powierzchnie do stania (bez czopów) — do analizy śladów stóp.
    const stepSurfaces = ns.cncStepParts.buildCncStepContours(steps, params, ySign, 0);
    const cncWorkpieces = ns.cncWorkpieces.buildCncWorkpieces(cncData, cheekDevData, cncContours, treadContours);
    const outputConsistency = ns.outputConsistency.validateOutputConsistency({ steps, cheekDevData, cncData, cncContours, cncWorkpieces, treadContours });

    const planCheeks = ns.planCheeks.buildPlanCheeks(steps, params, ySign, params.cheekThicknessCm);
    const c2Zone = ns.planCheeks.buildC2Zone(planCheeks, geom);

    return {
      geom, edges: winding.edges, planCheeks, c2Zone, steps, dirSign, ySign, startRadialAngle, exitRadialAngle,
      minTreadIn: isFinite(analysis.minTreadIn) ? analysis.minTreadIn : params.stepG,
      maxTreadIn: analysis.maxTreadIn,
      minTreadOut: isFinite(analysis.minTreadOut) ? analysis.minTreadOut : params.stepG,
      maxTreadOut: analysis.maxTreadOut,
      diagnostics: analysis.diagnostics,
      riseH,
      cheekDevData, cncData, cncContours, treadContours, stepSurfaces, cncWorkpieces, outputConsistency
    };
  }

  ns.stairGeometry = Object.freeze({ computeCoreStairData, computeFullStairData });
})(window);
