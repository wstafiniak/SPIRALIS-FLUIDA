// Renderer rozwinięcia policzka — czysty moduł widoku z jawnym kontekstem SVG i stanu.
(function (global) {
    function renderCheekDevelopmentView(data, context) {
        if (!data || !context) throw new Error('Brak danych lub kontekstu renderowania rozwinięcia policzka.');
        const { state, layerGrid, layerStairs, layerWalkline, layerCheeks, layerLabels, layerDimensions, createSvgEl } = context;
        if (!state || !layerGrid || !layerStairs || !layerWalkline || !layerCheeks || !layerLabels || !layerDimensions || typeof createSvgEl !== 'function') {
            throw new Error('Niekompletny kontekst renderowania rozwinięcia policzka.');
        }

            const { geom, steps, cheekDevData } = data;
            const side = state.devCheekSide;
            const devInfo = cheekDevData[side];
            const totalLen = devInfo.totalLength;
            const arcEndX = devInfo.arcEndX;
            const H = state.totalH;
            const h = geom.riseH;
            const W = state.cheekW;
            const t = state.treadT;
            const n = state.noseN;
            const clr = state.clearanceMm / 10;
            const riserThick = 2.0;

            const inkColor = '#111111';
            const axisInk = '#333333';

            const avgSlopeAngle = Math.atan2(H, totalLen);
            const verticalSpanW = W / Math.max(0.45, Math.cos(avgSlopeAngle));
            const topMargin = verticalSpanW * 0.44;
            const botMargin = verticalSpanW * 0.56;

            const profile = devInfo.profile;
            if (!profile || !Array.isArray(profile.top) || !Array.isArray(profile.bottom)) {
                throw new Error('Brak wspólnego profilu rozwinięcia policzka.');
            }
            const topCurvePts = profile.top;
            const botCurvePts = profile.bottom;
            const lastTopY = topCurvePts[topCurvePts.length - 1].y;
            const lastBotY = botCurvePts[botCurvePts.length - 1].y;

            layerGrid.appendChild(createSvgEl('line', {
                x1: -35, y1: 0, x2: totalLen + 45, y2: 0,
                stroke: inkColor, 'stroke-width': '1.1'
            }));
            const lblFloor = createSvgEl('text', {
                x: -32, y: -3.5,
                fill: inkColor, 'font-size': '6.5', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic'
            });
            lblFloor.textContent = 'POZIOM PODŁOGI ±0.00';
            layerGrid.appendChild(lblFloor);

            layerGrid.appendChild(createSvgEl('line', {
                x1: -35, y1: -H, x2: totalLen + 45, y2: -H,
                stroke: inkColor, 'stroke-width': '1.0', 'stroke-dasharray': '5,3'
            }));
            const lblCeiling = createSvgEl('text', {
                x: -32, y: -H - 3.5,
                fill: inkColor, 'font-size': '6.5', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic'
            });
            lblCeiling.textContent = `POZIOM STROPU +${H.toFixed(1)} cm`;
            layerGrid.appendChild(lblCeiling);

            let cheekD = `M ${botCurvePts[0].x.toFixed(2)} ${(-botCurvePts[0].y).toFixed(2)} `;
            for (let i = 1; i < botCurvePts.length; i++) {
                cheekD += `L ${botCurvePts[i].x.toFixed(2)} ${(-botCurvePts[i].y).toFixed(2)} `;
            }
            const endX = botCurvePts[botCurvePts.length - 1].x;
            cheekD += `L ${endX.toFixed(2)} ${(-H).toFixed(2)} `;
            cheekD += `L ${endX.toFixed(2)} ${(-lastTopY).toFixed(2)} `;
            for (let i = topCurvePts.length - 2; i >= 0; i--) {
                cheekD += `L ${topCurvePts[i].x.toFixed(2)} ${(-topCurvePts[i].y).toFixed(2)} `;
            }
            cheekD += 'Z';

            layerStairs.appendChild(createSvgEl('path', {
                d: cheekD,
                fill: '#fafafa',
                stroke: inkColor,
                'stroke-width': '1.05',
                'stroke-linejoin': 'round'
            }));

            // Zakres Kopyta C2: zamknięty, półprzezroczysty obszar między krzywymi rozwinięcia policzka.
            if (state.windingMethod === 'spline-c2' && state.showC2Zone !== false && geom.c2CurveRange?.start && geom.c2CurveRange?.end) {
                // sOut/sIn w próbkach C2 są dodatnimi długościami łuku od początku
                // rozwinięcia; współrzędna x rozwinięcia ma ten sam układ.
                const startS = side === 'outer' ? geom.c2CurveRange.start.sOut : geom.c2CurveRange.start.sIn;
                const endS = side === 'outer' ? geom.c2CurveRange.end.sOut : geom.c2CurveRange.end.sIn;
                const x0 = Math.max(0, Math.min(totalLen, startS));
                const x1 = Math.max(0, Math.min(totalLen, endS));
                const sliceCurve = (points, fromX, toX) => {
                    if (!Array.isArray(points) || points.length < 2 || toX <= fromX) return [];
                    const atX = x => {
                        for (let i=1;i<points.length;i++) {
                            const a=points[i-1], b=points[i];
                            if (x>=Math.min(a.x,b.x) && x<=Math.max(a.x,b.x)) {
                                const f=Math.abs(b.x-a.x)<1e-9?0:(x-a.x)/(b.x-a.x);
                                return {x,y:a.y+(b.y-a.y)*f};
                            }
                        }
                        return x<=points[0].x?{...points[0]}:{...points[points.length-1]};
                    };
                    return [atX(fromX), ...points.filter(pt=>pt.x>fromX&&pt.x<toX), atX(toX)];
                };
                // Zamknięty obszar przejścia C2: górna krzywa w przód, dolna wstecz — półprzezroczyste wypełnienie.
                const topSeg = sliceCurve(topCurvePts, x0, x1), botSeg = sliceCurve(botCurvePts, x0, x1);
                if (topSeg.length >= 2 && botSeg.length >= 2) {
                    const zoneColor = (global.MONOCHROME_CAD.planCheeks || {}).C2_ZONE_COLOR || '#ff6a00';
                    const ring = [...botSeg, ...topSeg.slice().reverse()];
                    const d = ring.map((pt, i) => `${i ? 'L' : 'M'} ${pt.x.toFixed(2)} ${(-pt.y).toFixed(2)}`).join(' ') + ' Z';
                    layerCheeks.appendChild(createSvgEl('path', {
                        d, fill: zoneColor, 'fill-opacity': '0.28', stroke: zoneColor, 'stroke-width': '1.6',
                        'stroke-linejoin': 'round'
                    }));
                }
            }

            if (arcEndX > 0.5 && arcEndX < totalLen - 0.5) {
                layerWalkline.appendChild(createSvgEl('line', {
                    x1: arcEndX, y1: 16, x2: arcEndX, y2: -(H + 26),
                    stroke: axisInk, 'stroke-width': '1.4', 'stroke-dasharray': '6,3'
                }));
                const txtTrans = createSvgEl('text', {
                    x: arcEndX, y: -(H + 30),
                    fill: inkColor, 'font-size': '6.8', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                    'text-anchor': 'middle'
                });
                txtTrans.textContent = `KONIEC ŁUKU / POCZĄTEK PROSTEJ (X = ${arcEndX.toFixed(1)} cm)`;
                layerWalkline.appendChild(txtTrans);

                const txtZoneArc = createSvgEl('text', {
                    x: arcEndX / 2, y: 12,
                    fill: inkColor, 'font-size': '6.5', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                    'text-anchor': 'middle'
                });
                txtZoneArc.textContent = `◀ STREFA GIĘTA (ŁUK R_${side === 'outer' ? 'zew' : 'wew'}=${devInfo.radius} cm)`;
                layerWalkline.appendChild(txtZoneArc);

                const txtZoneStr = createSvgEl('text', {
                    x: arcEndX + (totalLen - arcEndX) / 2, y: 12,
                    fill: inkColor, 'font-size': '6.5', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                    'text-anchor': 'middle'
                });
                txtZoneStr.textContent = `ODCINEK PROSTY (L=${(totalLen - arcEndX).toFixed(1)} cm) ▶`;
                layerWalkline.appendChild(txtZoneStr);
            }

            const filletR = 0.7;

            for (const st of steps) {
                const xS = side === 'outer' ? st.xOutStart : st.xInStart;
                const xE = side === 'outer' ? st.xOutEnd : st.xInEnd;
                const wStep = xE - xS;
                const yTop = st.yTop;
                const yBot = (st.stepNumber - 1) * h;

                // Poziomy zarys stopnia (podstopnica + poziom trepu) w rozwinięciu
                layerCheeks.appendChild(createSvgEl('polyline', {
                    points: `${xS.toFixed(2)},${(-yBot).toFixed(2)} ${xS.toFixed(2)},${(-yTop).toFixed(2)} ${xE.toFixed(2)},${(-yTop).toFixed(2)}`,
                    fill: 'none',
                    stroke: '#737373',
                    'stroke-width': '0.75',
                    'stroke-dasharray': '2,2'
                }));

                // Poziome gniazdo podstopnicy
                if (state.includeRisers) {
                    const riserX = xS + clr;
                    const riserW = riserThick + clr;
                    const riserTopY = yTop - t + 0.8;
                    const riserBotY = Math.max(0, yBot - 1.2);
                    const riserH = Math.max(1, riserTopY - riserBotY);

                    layerCheeks.appendChild(createSvgEl('rect', {
                        x: riserX.toFixed(2),
                        y: (-riserTopY).toFixed(2),
                        width: riserW.toFixed(2),
                        height: riserH.toFixed(2),
                        rx: '0.4',
                        fill: '#e5e5e5',
                        stroke: inkColor,
                        'stroke-width': '0.85'
                    }));
                }

                // Poziome gniazdo trepu (bez pochylania wzdłuż linii policzka)
                const mortiseStartX = Math.max(0, xS - n - clr);
                const mortiseEndX = xE + clr;
                const mortiseLen = Math.max(2, mortiseEndX - mortiseStartX);
                const mortiseHeight = t + clr;
                const mortiseTopY = yTop + clr * 0.5;
                const mortiseSvgY = -mortiseTopY;

                layerCheeks.appendChild(createSvgEl('rect', {
                    x: mortiseStartX.toFixed(2),
                    y: mortiseSvgY.toFixed(2),
                    width: mortiseLen.toFixed(2),
                    height: mortiseHeight.toFixed(2),
                    rx: filletR,
                    fill: st.e1.isWound ? '#d4d4d4' : 'url(#patent-hatch)',
                    stroke: inkColor,
                    'stroke-width': '1.15'
                }));

                // Pionowa kreska występu noska (n) wewnątrz gniazda
                if (n > 0.05) {
                    const noseX = Math.max(0, xS - n);
                    layerCheeks.appendChild(createSvgEl('line', {
                        x1: noseX.toFixed(2),
                        y1: mortiseSvgY.toFixed(2),
                        x2: noseX.toFixed(2),
                        y2: (mortiseSvgY + mortiseHeight).toFixed(2),
                        stroke: inkColor,
                        'stroke-width': '0.9',
                        'stroke-dasharray': '1.5,1.2'
                    }));
                }

                if (state.showPoints) {
                    layerWalkline.appendChild(createSvgEl('circle', {
                        cx: xS, cy: -yTop, r: '1.8',
                        fill: inkColor, stroke: '#ffffff', 'stroke-width': '0.6'
                    }));
                }

                // Numer stopnia wyraźnie POWYŻEJ gniazda
                const stepCenterX = (xS + xE) / 2;
                const stepNumAboveY = mortiseSvgY - 5.5;
                const lblStep = createSvgEl('text', {
                    x: stepCenterX.toFixed(2),
                    y: stepNumAboveY.toFixed(2),
                    fill: inkColor,
                    'font-size': '5.2',
                    'font-family': 'Courier Prime, monospace',
                    'font-weight': '700',
                    'text-anchor': 'middle',
                    'dominant-baseline': 'auto'
                });
                lblStep.textContent = `#${st.stepNumber}`;
                layerLabels.appendChild(lblStep);

                // Wymiar szerokości stopnia odsunięty NIŻEJ POD stopniem
                if (state.showDimensions) {
                    const belowStartY = -(yTop - t - clr * 0.5);
                    const extTopY = Math.min(belowStartY, -yBot);
                    const dimLineY = extTopY + 5.5;
                    const dimTextY = dimLineY + 4.2;

                    layerDimensions.appendChild(createSvgEl('line', {
                        x1: xS.toFixed(2),
                        y1: extTopY.toFixed(2),
                        x2: xS.toFixed(2),
                        y2: (dimLineY + 1.5).toFixed(2),
                        stroke: inkColor,
                        'stroke-width': '0.5',
                        opacity: '0.65'
                    }));
                    layerDimensions.appendChild(createSvgEl('line', {
                        x1: xE.toFixed(2),
                        y1: extTopY.toFixed(2),
                        x2: xE.toFixed(2),
                        y2: (dimLineY + 1.5).toFixed(2),
                        stroke: inkColor,
                        'stroke-width': '0.5',
                        opacity: '0.65'
                    }));
                    layerDimensions.appendChild(createSvgEl('line', {
                        x1: xS.toFixed(2),
                        y1: dimLineY.toFixed(2),
                        x2: xE.toFixed(2),
                        y2: dimLineY.toFixed(2),
                        stroke: inkColor,
                        'stroke-width': '0.65',
                        'marker-start': 'url(#dim-tick)',
                        'marker-end': 'url(#dim-tick)'
                    }));

                    const txtWi = createSvgEl('text', {
                        x: stepCenterX.toFixed(2),
                        y: dimTextY.toFixed(2),
                        fill: inkColor,
                        'font-size': '4.8',
                        'font-family': 'Courier Prime, monospace',
                        'font-weight': '700',
                        'font-style': 'italic',
                        'text-anchor': 'middle',
                        'dominant-baseline': 'hanging'
                    });
                    txtWi.textContent = `${wStep.toFixed(1)}`;
                    layerDimensions.appendChild(txtWi);
                }
            }

            if (state.showDimensions) {
                const dimCol = inkColor;

                const xDimH = totalLen + 22;
                layerDimensions.appendChild(createSvgEl('line', {
                    x1: totalLen, y1: 0, x2: xDimH + 4, y2: 0,
                    stroke: dimCol, 'stroke-width': '0.6', opacity: '0.75'
                }));
                layerDimensions.appendChild(createSvgEl('line', {
                    x1: totalLen, y1: -H, x2: xDimH + 4, y2: -H,
                    stroke: dimCol, 'stroke-width': '0.6', opacity: '0.75'
                }));
                layerDimensions.appendChild(createSvgEl('line', {
                    x1: xDimH, y1: 0, x2: xDimH, y2: -H,
                    stroke: dimCol, 'stroke-width': '0.95',
                    'marker-start': 'url(#dim-tick-emerald)', 'marker-end': 'url(#dim-tick-emerald)'
                }));
                const txtH = createSvgEl('text', {
                    x: xDimH + 5, y: -H / 2,
                    fill: dimCol, 'font-size': '7.2', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                    'dominant-baseline': 'central'
                });
                txtH.textContent = `H = ${H.toFixed(1)} cm (${state.totalSteps}×${h.toFixed(2)})`;
                layerDimensions.appendChild(txtH);

                const xDimSingleH = -12;
                layerDimensions.appendChild(createSvgEl('line', {
                    x1: xDimSingleH, y1: 0, x2: xDimSingleH, y2: -h,
                    stroke: dimCol, 'stroke-width': '0.85',
                    'marker-start': 'url(#dim-tick)', 'marker-end': 'url(#dim-tick)'
                }));
                const txtSingleH = createSvgEl('text', {
                    x: xDimSingleH - 3, y: -h / 2,
                    fill: dimCol, 'font-size': '6.2', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                    'text-anchor': 'end', 'dominant-baseline': 'central'
                });
                txtSingleH.textContent = `h=${h.toFixed(2)}`;
                layerDimensions.appendChild(txtSingleH);

                const yDimTotalX = 24;
                layerDimensions.appendChild(createSvgEl('line', {
                    x1: 0, y1: 0, x2: 0, y2: yDimTotalX + 3,
                    stroke: dimCol, 'stroke-width': '0.6', opacity: '0.75'
                }));
                layerDimensions.appendChild(createSvgEl('line', {
                    x1: totalLen, y1: -lastBotY, x2: totalLen, y2: yDimTotalX + 3,
                    stroke: dimCol, 'stroke-width': '0.6', opacity: '0.75'
                }));
                layerDimensions.appendChild(createSvgEl('line', {
                    x1: 0, y1: yDimTotalX, x2: totalLen, y2: yDimTotalX,
                    stroke: dimCol, 'stroke-width': '0.95',
                    'marker-start': 'url(#dim-tick)', 'marker-end': 'url(#dim-tick)'
                }));
                const txtTotalX = createSvgEl('text', {
                    x: totalLen / 2, y: yDimTotalX + 10,
                    fill: dimCol, 'font-size': '7.2', 'font-family': 'Courier Prime, monospace', 'font-weight': '700', 'font-style': 'italic',
                    'text-anchor': 'middle'
                });
                txtTotalX.textContent = `Długość rozwinięta policzka (${devInfo.label}) = ${totalLen.toFixed(1)} cm | W = ${W.toFixed(1)} cm | t = ${t.toFixed(1)} cm`;
                layerDimensions.appendChild(txtTotalX);
            }
        
    }
    global.StairCheekRenderer = { renderCheekDevelopmentView };
})(window);
