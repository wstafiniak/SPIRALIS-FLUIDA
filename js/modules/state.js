/* SPIRALIS FLUIDA — centralny stan parametrów generatora. */
(function (global) {
    const api = global.MONOCHROME_CAD = global.MONOCHROME_CAD || {};

    function createInitialState() {
        return {
            activeTab: 'plan',         // 'plan' | 'cheek'
            rOut: 150,                 // Promień zewnętrzny [cm]
            rIn: 50,                   // Promień wewnętrzny [cm]
            totalAngle: 200,           // Kąt części spiralnej alpha [stopnie]
            clockwise: true,           // true = prawoskrętne, false = lewoskrętne
            stepG: 25.0,               // Głębokość stopnia w linii biegu b = g [cm]
            totalSteps: 20,            // Liczba stopni N
            walklineMode: 'percent',   // 'percent' | 'offset-outer' | 'offset-inner'
            walklinePct: 50,           // Położenie linii biegu w % szerokości biegu
            walklineCm: 45,            // Odsunięcie linii biegu od policzka [cm]
            windingMethod: 'spline-c2',// 'spline-c2' | 'radial'

            // Parametry metody Kopyto C2
            c2StartOrthoSteps: 3,
            c2EndOrthoSteps: 3,
            c2RotGainPct: 100,
            c2RotBiasPct: 0,
            c2BlendSteps: 2,
            splineSoftnessPct: 65,
            splineWminCm: 10,
            cheekBalancePct: 50,

            // Wysokość i gniazda policzka
            totalH: 400.0,             // Wysokość kondygnacji H [cm]
            treadT: 4.0,               // Grubość stopnia t [cm]
            noseN: 2.5,                // Nosek n [cm]
            cheekW: 46.0,              // Wysokość pasa policzka (wangi) W [cm]
            clearanceMm: 4.0,          // Luz montażowy gniazda [mm]
            includeRisers: true,       // Gniazda na podstopnice (2 cm)
            devCheekSide: 'outer',     // Rozwijany policzek: 'outer' | 'inner'
            cheekThicknessCm: 4.0,     // Grubość policzka [cm]
            tenonDepthCm: 2.0,         // Czop stopnia = głębokość gniazda w policzku [cm]

            // Widoczność warstw
            showDimensions: true,
            showPoints: true,
            showGrid: true,
            showCheeks: true,          // Policzki (z grubością) w rzucie głównym
            showC2Zone: true,          // Wypełnienie zakresu miękkiego przejścia C2
            showChart: true,           // Wykres płynności boków stopni (nakładka w rogu)
            showFootprints: true,      // Ślady stóp na stopniach

            // Ślady stóp
            footToeGapCm: 2.0,         // Odstęp palców przed noskiem następnego stopnia [cm]
            footShiftCm: 0.0           // Przesunięcie całej grupy śladów wzdłuż linii biegu [cm]
        };
    }

    function getStateSnapshot(state) {
        return Object.freeze({ ...state });
    }

    function updateState(state, patch) {
        Object.assign(state, patch);
        return getStateSnapshot(state);
    }

    api.state = Object.freeze({ createInitialState, getStateSnapshot, updateState });
})(window);
