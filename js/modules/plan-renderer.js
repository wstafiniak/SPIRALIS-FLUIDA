// Rzut główny 2D — moduł renderujący bez zależności od globalnego DOM.
// Dane geometrii oraz elementy SVG i funkcje pomocnicze są przekazywane przez silnik.
(function (global) {
    function renderPlanView(data, context) {
        if (!data || !context) throw new Error('Brak danych lub kontekstu renderowania rzutu.');
        const {
            state, layerStairs, layerLabels, layerCheeks,
            layerWalkline, layerDimensions, createSvgEl, buildCheekSegmentPath,
            getWalklinePointAtDistance, polarToCartesian
        } = context;
        if (!state || !layerStairs || !layerLabels || !layerCheeks ||
            !layerWalkline || !layerDimensions || typeof createSvgEl !== 'function' ||
            typeof buildCheekSegmentPath !== 'function' || typeof getWalklinePointAtDistance !== 'function' ||
            typeof polarToCartesian !== 'function') {
            throw new Error('Niekompletny kontekst renderowania rzutu głównego.');
        }
        const { geom, edges, steps, dirSign, ySign, startRadialAngle, exitRadialAngle } = data;

        const N = state.totalSteps;
        const inkColor = '#111111';
        const axisInk = '#333333';

        // 1. Słup centralny R_wew z kreskowaniem technicznym
        layerStairs.appendChild(createSvgEl('circle', {
            cx: 0, cy: 0, r: state.rIn,
            fill: 'url(#patent-hatch)', stroke: inkColor, 'stroke-width': '0.9', 'stroke-dasharray': '3,2'
        }));

        // 2. Wielokąty wszystkich N stopni (monochromatyczne odcienie bieli i jasnej szarości)
        const sweepOuter = state.clockwise ? 1 : 0;
        const sweepInner = state.clockwise ? 0 : 1;

        for (const st of steps) {
            const { e1, e2, stepNumber } = st;
            const segOut = e1.ptOut.splineSegToNext
                ? e1.ptOut.splineSegToNext.map(p => `L ${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(' ')
                : buildCheekSegmentPath(e1.ptOut, e2.ptOut, state.rOut, sweepOuter, ySign, true);
            const segIn = e1.ptIn.splineSegToNext
                ? [...e1.ptIn.splineSegToNext].reverse().map(p => `L ${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(' ')
                : buildCheekSegmentPath(e2.ptIn, e1.ptIn, state.rIn, sweepInner, ySign, false);

            const d = [
                `M ${e1.ptIn.x.toFixed(3)} ${e1.ptIn.y.toFixed(3)}`,
                `L ${e1.ptOut.x.toFixed(3)} ${e1.ptOut.y.toFixed(3)}`,
                segOut,
                `L ${e2.ptIn.x.toFixed(3)} ${e2.ptIn.y.toFixed(3)}`,
                segIn,
                'Z'
            ].join(' ');

            const isStepInWindZone = e1.isWound;
            const isLastStep = (stepNumber === N);

            let fillCol = stepNumber % 2 === 1 ? '#ffffff' : '#f5f5f5';
            if (isStepInWindZone) {
                fillCol = '#52FF00';
            } else if (isLastStep) {
                fillCol = '#d9d9d9';
            }

            layerStairs.appendChild(createSvgEl('path', {
                d,
                fill: fillCol,
                stroke: inkColor,
                'stroke-width': '1.05',
                'stroke-linejoin': 'round'
            }));

            // Numeracja stopnia
            const midX = (e1.walkPt.x + e2.walkPt.x + e1.ptOut.x + e2.ptOut.x) / 4;
            const midY = (e1.walkPt.y + e2.walkPt.y + e1.ptOut.y + e2.ptOut.y) / 4;

            const txt = createSvgEl('text', {
                x: midX,
                y: midY,
                fill: inkColor,
                'font-size': '7.4',
                'font-family': 'Courier Prime, monospace',
                'font-weight': '700',
                'text-anchor': 'middle',
                'dominant-baseline': 'central'
            });
            txt.textContent = stepNumber;
            layerLabels.appendChild(txt);
        }

        // 3. Policzki (pasy o grubości z parametrów, odsunięte od linii policzków) oraz zakres przejścia C2.
        const pc = global.MONOCHROME_CAD.planCheeks;
        const poly = pts => pts.map(p => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
        const zone = state.showC2Zone !== false ? data.c2Zone : null;
        if (zone) {
            layerCheeks.appendChild(createSvgEl('polygon', {
                points: poly(zone.span), fill: pc.C2_ZONE_COLOR, 'fill-opacity': '0.26', stroke: 'none'
            }));
        }
        if (state.showCheeks !== false && data.planCheeks) {
            for (const side of ['outer', 'inner']) {
                layerCheeks.appendChild(createSvgEl('polygon', {
                    points: poly(pc.bandPolygon(data.planCheeks[side].points)),
                    fill: '#e4d9c2', stroke: inkColor, 'stroke-width': '0.9', 'stroke-linejoin': 'round'
                }));
            }
        }
        if (zone) {
            // Fragment policzków biorący udział w przejściu C2 — ten sam kolor, mocniejsze wypełnienie.
            for (const band of [zone.outerBand, zone.innerBand]) {
                if (state.showCheeks === false) break;
                layerCheeks.appendChild(createSvgEl('polygon', {
                    points: poly(band), fill: pc.C2_ZONE_COLOR, 'fill-opacity': '0.55', stroke: pc.C2_ZONE_COLOR, 'stroke-width': '0.9', 'stroke-linejoin': 'round'
                }));
            }
        }

        // 4b. Ślady stóp (wewnętrzna: fioletowe, zewnętrzna: morskie) z udziałami powierzchni na kolejnych stopniach.
        if (data.footprints) {
            for (const f of data.footprints.feet) {
                const col = f.lateral === 'inner' ? '#7c3aed' : '#0e7490';
                layerWalkline.appendChild(createSvgEl('polygon', {
                    points: f.polygon.map(p => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' '),
                    fill: col, 'fill-opacity': '0.38', stroke: col, 'stroke-width': '0.7', 'stroke-linejoin': 'round'
                }));
                const lbl = createSvgEl('text', {
                    x: f.center.x, y: f.center.y, fill: '#111111', 'font-size': '3.8', 'font-family': 'Courier Prime, monospace',
                    'font-weight': '700', 'text-anchor': 'middle', 'dominant-baseline': 'central'
                });
                lbl.textContent = f.steps.map(x => Math.round(x.sharePct)).join('/');
                layerLabels.appendChild(lbl);
            }
        }

        // 5. Linia biegu i punkty Pi
        const wlStartPt = edges[0].walkPt;
        const sweepWl = state.clockwise ? 1 : 0;

        let walklineD = `M ${wlStartPt.x.toFixed(3)} ${wlStartPt.y.toFixed(3)} `;
        if (Array.isArray(geom.c2WalklinePts) && geom.c2WalklinePts.length > 1) {
            walklineD += geom.c2WalklinePts.slice(1).map(p => `L ${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(' ');
        } else {
            const arcWalkEndS = Math.min(geom.totalWalkLength, geom.arcLengthWalk);
            const arcSegments = Math.max(1, Math.ceil(state.totalAngle / 120));
            for (let seg = 1; seg <= arcSegments; seg++) {
                const sSeg = arcWalkEndS * (seg / arcSegments);
                const segInfo = getWalklinePointAtDistance(sSeg, geom, startRadialAngle, exitRadialAngle, dirSign, ySign);
                walklineD += `A ${geom.rWalk} ${geom.rWalk} 0 0 ${sweepWl} ${segInfo.pt.x.toFixed(3)} ${segInfo.pt.y.toFixed(3)} `;
            }
            if (geom.totalWalkLength > geom.arcLengthWalk) walklineD += `L ${geom.straightLengthWalk.toFixed(3)} ${(ySign * geom.rWalk).toFixed(3)}`;
        }

        layerWalkline.appendChild(createSvgEl('path', {
            d: walklineD,
            fill: 'none',
            stroke: inkColor,
            'stroke-width': '0.6',
            'stroke-dasharray': '5,3',
            'marker-end': 'url(#arrow-walkline)'
        }));

        layerWalkline.appendChild(createSvgEl('circle', {
            cx: wlStartPt.x, cy: wlStartPt.y, r: '3.0',
            fill: inkColor, stroke: '#ffffff', 'stroke-width': '1'
        }));

        if (state.showPoints) {
            for (let i = 1; i < N; i++) {
                const edge = edges[i];
                // Kropka stała: położenie nominalne i·g na linii biegu.
                layerWalkline.appendChild(createSvgEl('circle', {
                    cx: edge.walkPt.x, cy: edge.walkPt.y,
                    r: edge.isWound ? '2.4' : '1.9',
                    fill: edge.isWound ? '#525252' : '#ffffff',
                    stroke: inkColor, 'stroke-width': '1.15'
                }));
                // Przesunięcie stopnia: odcinek od punktu nominalnego do faktycznego przecięcia krawędzi z linią biegu.
                const shift = edge.pivotShiftCm || 0;
                if (edge.walkCross && Math.abs(shift) >= 0.05) {
                    layerWalkline.appendChild(createSvgEl('line', {
                        x1: edge.walkPt.x, y1: edge.walkPt.y, x2: edge.walkCross.x, y2: edge.walkCross.y,
                        stroke: '#ff5200', 'stroke-width': '1.8', 'stroke-linecap': 'round'
                    }));
                    layerWalkline.appendChild(createSvgEl('circle', {
                        cx: edge.walkCross.x, cy: edge.walkCross.y, r: '1.3', fill: '#ff5200', stroke: '#ffffff', 'stroke-width': '0.5'
                    }));
                    const dx = edge.ptIn.x - edge.ptOut.x, dy = edge.ptIn.y - edge.ptOut.y, dl = Math.hypot(dx, dy) || 1;
                    const lbl = createSvgEl('text', {
                        x: edge.walkCross.x + dx / dl * 7, y: edge.walkCross.y + dy / dl * 7,
                        fill: '#c2410c', 'font-size': '4.6', 'font-family': 'Courier Prime, monospace', 'font-weight': '700',
                        'text-anchor': 'middle', 'dominant-baseline': 'central'
                    });
                    lbl.textContent = (shift > 0 ? '+' : '') + shift.toFixed(1);
                    layerWalkline.appendChild(lbl);
                }
            }
        }

        // 6. Wymiarowanie monochromatyczne
        if (state.showDimensions) {
            const dimColor = '#111111';
            const subDimColor = '#333333';

            const angOut = (155 * Math.PI) / 180;
            const pOut = polarToCartesian(state.rOut, angOut);
            layerDimensions.appendChild(createSvgEl('line', {
                x1: 0, y1: 0, x2: pOut.x, y2: pOut.y,
                stroke: dimColor, 'stroke-width': '0.75', 'stroke-dasharray': '3,2'
            }));
            const midOut = polarToCartesian(state.rOut * 0.65, angOut);
            const txtROut = createSvgEl('text', {
                x: midOut.x, y: midOut.y - 4,
                fill: dimColor, 'font-size': '6.8', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                'text-anchor': 'middle'
            });
            txtROut.textContent = `R_zew=${state.rOut}`;
            layerDimensions.appendChild(txtROut);

            const angIn = (-145 * Math.PI) / 180;
            const pIn = polarToCartesian(state.rIn, angIn);
            layerDimensions.appendChild(createSvgEl('line', {
                x1: 0, y1: 0, x2: pIn.x, y2: pIn.y,
                stroke: dimColor, 'stroke-width': '0.75'
            }));
            const txtRIn = createSvgEl('text', {
                x: pIn.x - 6, y: pIn.y - 3,
                fill: dimColor, 'font-size': '6.5', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                'text-anchor': 'end'
            });
            txtRIn.textContent = `R_wew=${state.rIn}`;
            layerDimensions.appendChild(txtRIn);

            const angWl = (115 * Math.PI) / 180;
            const pWl = polarToCartesian(geom.rWalk, angWl);
            layerDimensions.appendChild(createSvgEl('line', {
                x1: 0, y1: 0, x2: pWl.x, y2: pWl.y,
                stroke: subDimColor, 'stroke-width': '0.75', 'stroke-dasharray': '3,2'
            }));
            const midWl = polarToCartesian(geom.rWalk * 0.6, angWl);
            const txtRWl = createSvgEl('text', {
                x: midWl.x - 5, y: midWl.y + 4,
                fill: subDimColor, 'font-size': '6.8', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                'text-anchor': 'end'
            });
            txtRWl.textContent = `R_biegu=${geom.rWalk.toFixed(1)}`;
            layerDimensions.appendChild(txtRWl);

            if (edges.length >= 2) {
                const p0 = edges[0].walkPt;
                const p1 = edges[1].walkPt;
                const badgeG = createSvgEl('text', {
                    x: (p0.x + p1.x) / 2,
                    y: (p0.y + p1.y) / 2 - 6,
                    fill: subDimColor,
                    'font-size': '6.5', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                    'text-anchor': 'middle'
                });
                badgeG.textContent = `b=g=${state.stepG.toFixed(1)}`;
                layerDimensions.appendChild(badgeG);
            }

            const lastEdge = edges[edges.length - 1];
            const xEnd = Math.max(0, lastEdge.ptOut.x);
            const yOuterBase = ySign * state.rOut;

            if (geom.straightLengthWalk > 2) {
                const yDimLine = yOuterBase + ySign * 16;
                layerDimensions.appendChild(createSvgEl('line', {
                    x1: 0, y1: yOuterBase, x2: 0, y2: yDimLine + ySign * 3,
                    stroke: dimColor, 'stroke-width': '0.6', opacity: '0.75'
                }));
                layerDimensions.appendChild(createSvgEl('line', {
                    x1: xEnd, y1: yOuterBase, x2: xEnd, y2: yDimLine + ySign * 3,
                    stroke: dimColor, 'stroke-width': '0.6', opacity: '0.75'
                }));
                layerDimensions.appendChild(createSvgEl('line', {
                    x1: 0, y1: yDimLine, x2: xEnd, y2: yDimLine,
                    stroke: dimColor, 'stroke-width': '0.85',
                    'marker-start': 'url(#dim-tick)', 'marker-end': 'url(#dim-tick)'
                }));
                const txtLen = createSvgEl('text', {
                    x: xEnd / 2,
                    y: yDimLine + (ySign > 0 ? 10 : -4),
                    fill: dimColor, 'font-size': '6.8', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                    'text-anchor': 'middle'
                });
                txtLen.textContent = `L_prostej = ${geom.straightLengthWalk.toFixed(1)} cm`;
                layerDimensions.appendChild(txtLen);
            }

            const xWidthDim = lastEdge.ptOut.x + 14;
            layerDimensions.appendChild(createSvgEl('line', {
                x1: lastEdge.ptIn.x, y1: lastEdge.ptIn.y, x2: xWidthDim + 3, y2: lastEdge.ptIn.y,
                stroke: dimColor, 'stroke-width': '0.6', opacity: '0.75'
            }));
            layerDimensions.appendChild(createSvgEl('line', {
                x1: lastEdge.ptOut.x, y1: lastEdge.ptOut.y, x2: xWidthDim + 3, y2: lastEdge.ptOut.y,
                stroke: dimColor, 'stroke-width': '0.6', opacity: '0.75'
            }));
            layerDimensions.appendChild(createSvgEl('line', {
                x1: xWidthDim, y1: lastEdge.ptIn.y, x2: xWidthDim, y2: lastEdge.ptOut.y,
                stroke: dimColor, 'stroke-width': '0.85',
                'marker-start': 'url(#dim-tick)', 'marker-end': 'url(#dim-tick)'
            }));
            const txtW = createSvgEl('text', {
                x: xWidthDim + 5,
                y: (lastEdge.ptIn.y + lastEdge.ptOut.y) / 2,
                fill: dimColor, 'font-size': '6.8', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                'dominant-baseline': 'central'
            });
            txtW.textContent = `B=${geom.width.toFixed(0)} cm`;
            layerDimensions.appendChild(txtW);
        }
        
    }
    global.StairPlanRenderer = { renderPlanView };
})(window);
