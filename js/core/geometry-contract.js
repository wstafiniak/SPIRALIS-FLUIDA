/* SPIRALIS FLUIDA — kontrakt danych geometrii. Nie zmienia obliczeń legacy. */
(function (global) {
  'use strict';

  const app = global.MONOCHROME_CAD = global.MONOCHROME_CAD || {};
  const SCHEMA_VERSION = 1;

  function snapshotParameters(parameters) {
    const copy = Object.assign({}, parameters || {});
    return Object.freeze(copy);
  }

  function finite(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  /* Waliduje aktualny format computeFullStairData(), bez ingerencji w jego wynik. */
  function validateLegacyGeometry(data, expectedSteps) {
    const errors = [];
    if (!data || typeof data !== 'object') return { valid: false, errors: ['Brak obiektu geometrii.'] };
    if (!data.geom || typeof data.geom !== 'object') errors.push('Brak sekcji geom.');
    if (!Array.isArray(data.steps)) errors.push('Pole steps nie jest tablicą.');
    if (!Array.isArray(data.edges)) errors.push('Pole edges nie jest tablicą.');
    if (!data.cheekDevData || !data.cheekDevData.inner || !data.cheekDevData.outer) errors.push('Brak danych obu policzków.');
    if (!data.diagnostics) errors.push('Brak diagnostyki geometrii.');

    if (data.geom) {
      ['width', 'rWalk', 'riseH', 'blondel', 'arcLengthWalk', 'straightLengthWalk'].forEach(key => {
        if (!finite(data.geom[key])) errors.push(`geom.${key} nie jest poprawną liczbą.`);
      });
    }
    if (Array.isArray(data.steps)) {
      if (Number.isInteger(expectedSteps) && data.steps.length !== expectedSteps) {
        errors.push(`Liczba stopni (${data.steps.length}) różni się od parametru (${expectedSteps}).`);
      }
      data.steps.forEach((step, index) => {
        if (!step || !step.e1 || !step.e2) errors.push(`Stopień ${index + 1}: brak krawędzi e1/e2.`);
        if (step && (!finite(step.wIn) || !finite(step.wOut))) errors.push(`Stopień ${index + 1}: niepoprawna szerokość.`);
      });
    }
    if (Array.isArray(data.edges) && Number.isInteger(expectedSteps) && data.edges.length !== expectedSteps + 1) {
      errors.push(`Liczba krawędzi (${data.edges.length}) powinna wynosić ${expectedSteps + 1}.`);
    }
    if (data.cheekDevData) {
      ['inner', 'outer'].forEach(side => {
        if (!finite(data.cheekDevData[side] && data.cheekDevData[side].totalLength)) {
          errors.push(`Brak poprawnej długości rozwinięcia policzka ${side}.`);
        }
      });
    }
    if (data.diagnostics) {
      ['meanArea', 'cvArea', 'maxRelAreaDev'].forEach(key => {
        if (!finite(data.diagnostics[key])) errors.push(`diagnostics.${key} nie jest poprawną liczbą.`);
      });
    }
    return { valid: errors.length === 0, errors };
  }

  function createGeometryEnvelope(parameters, geometry) {
    return Object.freeze({
      schemaVersion: SCHEMA_VERSION,
      parameters: snapshotParameters(parameters),
      geometry
    });
  }

  app.geometryContract = Object.freeze({
    schemaVersion: SCHEMA_VERSION,
    snapshotParameters,
    validateLegacyGeometry,
    createGeometryEnvelope
  });
})(window);
