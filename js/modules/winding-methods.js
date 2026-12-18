// Dwie obsługiwane geometrie stopni: standardowa promień–prosta oraz Kopyto C2.
// Implementacja Kopyta przeniesiona z metody 7 generatora C2.
(function (root) {
  const namespace = root.MONOCHROME_CAD = root.MONOCHROME_CAD || {};

  function applyKopytoC2(state, baseGeometry) {
    const { geom, N, dirSign, ySign, startRadialAngle, baseEdges } = baseGeometry;
    const edges = baseEdges.map(e => ({ ...e, ptOut: { ...e.ptOut }, ptIn: { ...e.ptIn }, walkPt: { ...e.walkPt } }));
    const softness = Math.max(0, Math.min(1, (state.splineSoftnessPct ?? 65) / 100));
    if (softness === 0) { geom.c2WalklinePts = []; geom.c2CurveRange = null; return baseEdges.map(e => ({ ...e, ptOut: { ...e.ptOut }, ptIn: { ...e.ptIn }, walkPt: { ...e.walkPt } })); }
    const wMinTarget = Math.max(3, state.splineWminCm ?? 10);
    // Równoważenie policzków: 50% = wachlarz działa w pełni na obu policzkach; przesunięcie suwaka w stronę
    // jednego policzka zmniejsza udział wachlarza na drugim (ten zachowuje naturalny przebieg szerokości
    // wynikający z krzywej), więc wyrównane szerokości zostają na wybranym policzku.
    const wOuterSmooth = Math.max(0, Math.min(1, (state.cheekBalancePct ?? 50) / 100));
    const fanShareIn = Math.min(1, 2 * (1 - wOuterSmooth));
    const fanShareOut = Math.min(1, 2 * wOuterSmooth);
    const startOrthoSteps = Math.max(0, Math.min(N - 1, Math.round(state.c2StartOrthoSteps ?? 3)));
    const endOrthoSteps = Math.max(0, Math.min(N - 1 - startOrthoSteps, Math.round(state.c2EndOrthoSteps ?? 3)));
    const rotGain = Math.max(0, Math.min(1.5, (state.c2RotGainPct ?? 100) / 100));
    const rotBias = Math.max(-1, Math.min(1, (state.c2RotBiasPct ?? 0) / 100));
    const blendSteps = Math.max(0.05, state.c2BlendSteps ?? 2);
    const totalS = geom.totalWalkLength;
    const sTrans = geom.arcLengthWalk;
    const blendHalfSpan = Math.max(12, Math.min(totalS * 0.49, (geom.rWalk * 0.85 + geom.straightLengthWalk * 0.65) * softness));
    const c2Step = t => { const c = Math.max(0, Math.min(1, t)); return c*c*c*(c*(c*6-15)+10); };
    const rawCurvatureAtS = s => {
      if (geom.straightLengthWalk <= 0.5) {
        const exitBlend = Math.max(10, totalS * 0.35 * softness);
        if (s > totalS - exitBlend) return (dirSign / geom.rWalk) * (1 - 0.90 * c2Step((s - (totalS - exitBlend)) / exitBlend));
        return dirSign / geom.rWalk;
      }
      const s0 = sTrans - blendHalfSpan, s1 = sTrans + blendHalfSpan;
      if (s <= s0) return dirSign / geom.rWalk;
      if (s >= s1) return 0;
      return (dirSign / geom.rWalk) * (1 - c2Step((s - s0) / Math.max(1e-6, s1-s0)));
    };
    const numSamples = Math.max(500, Math.ceil(totalS * 3));
    const dsSample = totalS / numSamples;
    let integralK = 0;
    for (let j=0;j<numSamples;j++) integralK += rawCurvatureAtS((j+0.5)*dsSample)*dsSample;
    const targetTotalAngle = dirSign * geom.totalAngleRad;
    const kScale = Math.abs(integralK)>1e-6 ? targetTotalAngle/integralK : 1;
    const rawSamples=[];
    let theta=startRadialAngle+dirSign*(Math.PI/2);
    const startWalkPt={x:geom.rWalk*Math.cos(startRadialAngle),y:geom.rWalk*Math.sin(startRadialAngle)};
    let px=startWalkPt.x, py=startWalkPt.y;
    rawSamples.push({s:0,x:px,y:py,theta});
    for(let j=1;j<=numSamples;j++){
      const kMid=rawCurvatureAtS((j-0.5)*dsSample)*kScale;
      const thetaMid=theta+kMid*(dsSample*0.5);
      px+=Math.cos(thetaMid)*dsSample; py+=Math.sin(thetaMid)*dsSample; theta+=kMid*dsSample;
      rawSamples.push({s:j*dsSample,x:px,y:py,theta});
    }
    const dIn=geom.rWalk-state.rIn, dOut=state.rOut-geom.rWalk;
    const curveSamples=rawSamples.map(sp=>{
      const nx=dirSign*Math.sin(sp.theta), ny=-dirSign*Math.cos(sp.theta);
      return {s:sp.s,x:sp.x,y:sp.y,theta:sp.theta,outX:sp.x+nx*dOut,outY:sp.y+ny*dOut,inX:sp.x-nx*dIn,inY:sp.y-ny*dIn,sOut:0,sIn:0};
    });
    for(let j=1;j<curveSamples.length;j++){
      const a=curveSamples[j-1],b=curveSamples[j];
      b.sOut=a.sOut+Math.hypot(b.outX-a.outX,b.outY-a.outY);
      b.sIn=a.sIn+Math.hypot(b.inX-a.inX,b.inY-a.inY);
    }
    const sampleAtS=sVal=>{
      const clamped=Math.max(0,Math.min(totalS,sVal));
      const fIdx=(clamped/totalS)*numSamples, i0=Math.min(numSamples-1,Math.floor(fIdx)), frac=fIdx-i0;
      const a=curveSamples[i0],b=curveSamples[i0+1];
      const mix=(k)=>a[k]+(b[k]-a[k])*frac;
      return {s:clamped,x:mix('x'),y:mix('y'),theta:mix('theta'),outX:mix('outX'),outY:mix('outY'),inX:mix('inX'),inY:mix('inY'),sOut:mix('sOut'),sIn:mix('sIn')};
    };
    const totalSOut=curveSamples[numSamples].sOut, totalSIn=curveSamples[numSamples].sIn;
    const avgStepOut=totalSOut/N, avgStepIn=totalSIn/N;
    const sWalkArr=Array.from({length:N+1},(_,i)=>i*state.stepG);
    const sInOrtho=sWalkArr.map(sw=>sampleAtS(sw).sIn), sOutOrtho=sWalkArr.map(sw=>sampleAtS(sw).sOut);
    const sInArr=[...sInOrtho], sOutArr=[...sOutOrtho];
    const midStartIdx=startOrthoSteps, midEndIdx=N-endOrthoSteps;
    const rotationWeight=new Array(N+1).fill(0);
    if(midEndIdx>midStartIdx){
      for(let i=1;i<N;i++) if(i>midStartIdx&&i<midEndIdx){
        const rampIn=c2Step((i-midStartIdx)/blendSteps), rampOut=c2Step((midEndIdx-i)/blendSteps);
        rotationWeight[i]=Math.min(1,rampIn*rampOut)*rotGain;
      }
    }
    const effectiveWmin=Math.min(wMinTarget,avgStepIn*0.96);
    if(midEndIdx>midStartIdx+1){
      const spanMid=midEndIdx-midStartIdx;
      const sInA=sInOrtho[midStartIdx],sInB=sInOrtho[midEndIdx],sOutA=sOutOrtho[midStartIdx],sOutB=sOutOrtho[midEndIdx];
      const gamma=Math.pow(1.65,-rotBias),sInIdeal=[...sInOrtho],sOutIdeal=[...sOutOrtho];
      for(let i=midStartIdx+1;i<midEndIdx;i++){
        const u=Math.pow((i-midStartIdx)/spanMid,gamma);
        sInIdeal[i]=sInA+(sInB-sInA)*u; sOutIdeal[i]=sOutA+(sOutB-sOutA)*u;
      }
      for(let iter=0;iter<130;iter++) for(let i=midStartIdx+1;i<midEndIdx;i++){
        const midIn=0.5*(sInIdeal[i-1]+sInIdeal[i+1]);
        const biharmIn=(i>=midStartIdx+2&&i<=midEndIdx-2)?(4*(sInIdeal[i-1]+sInIdeal[i+1])-(sInIdeal[i-2]+sInIdeal[i+2]))/6:midIn;
        const candIn=0.575*biharmIn+0.425*midIn;
        const loIn=sInIdeal[i-1]+effectiveWmin,hiIn=sInIdeal[i+1]-effectiveWmin;
        sInIdeal[i]=hiIn>loIn?Math.max(loIn,Math.min(hiIn,candIn)):midIn;
        const midOut=0.5*(sOutIdeal[i-1]+sOutIdeal[i+1]);
        const biharmOut=(i>=midStartIdx+2&&i<=midEndIdx-2)?(4*(sOutIdeal[i-1]+sOutIdeal[i+1])-(sOutIdeal[i-2]+sOutIdeal[i+2]))/6:midOut;
        const candOut=0.575*biharmOut+0.425*midOut;
        const minOutStep=Math.max(effectiveWmin,avgStepOut*0.45),loOut=sOutIdeal[i-1]+minOutStep,hiOut=sOutIdeal[i+1]-minOutStep;
        if(hiOut>loOut)sOutIdeal[i]=Math.max(loOut,Math.min(hiOut,candOut));
      }
      for(let i=1;i<N;i++){
        const w=Math.min(1,rotationWeight[i]),overGain=Math.max(0,rotationWeight[i]-1);
        sInArr[i]=sInOrtho[i]+(sInIdeal[i]-sInOrtho[i])*(w+overGain*0.45)*fanShareIn;
        sOutArr[i]=sOutOrtho[i]+(sOutIdeal[i]-sOutOrtho[i])*(w+overGain*0.45)*fanShareOut;
      }
      for(let pass=0;pass<12;pass++) for(let i=1;i<N;i++){
        const minGapIn=Math.max(3.5,effectiveWmin*Math.min(1,rotationWeight[i]+0.35));
        sInArr[i]=Math.max(sInArr[i-1]+minGapIn,Math.min(sInArr[i+1]-minGapIn,sInArr[i]));
        sOutArr[i]=Math.max(sOutArr[i-1]+4,Math.min(sOutArr[i+1]-4,sOutArr[i]));
      }
    }
    const pointAtCheekArc=(targetArc,isOuter)=>{
      const key=isOuter?'sOut':'sIn',maxArc=isOuter?totalSOut:totalSIn,clamped=Math.max(0,Math.min(maxArc,targetArc));
      let lo=0,hi=numSamples;
      while(hi-lo>1){const mid=(lo+hi)>>1;if(curveSamples[mid][key]<=clamped)lo=mid;else hi=mid;}
      const a=curveSamples[lo],b=curveSamples[Math.min(numSamples,lo+1)],span=Math.max(1e-9,b[key]-a[key]),f=Math.max(0,Math.min(1,(clamped-a[key])/span));
      return {x:isOuter?a.outX+(b.outX-a.outX)*f:a.inX+(b.inX-a.inX)*f,y:isOuter?a.outY+(b.outY-a.outY)*f:a.inY+(b.inY-a.inY)*f,s:clamped-maxArc,isArc:false};
    };
    const ptsOut=sOutArr.map(s=>pointAtCheekArc(s,true)),ptsIn=sInArr.map(s=>pointAtCheekArc(s,false));
    for(let i=0;i<N;i++){
      const outSeg=[],inSeg=[];
      for(let m=1;m<=12;m++){const f=m/12;const po=pointAtCheekArc(sOutArr[i]+(sOutArr[i+1]-sOutArr[i])*f,true),pi=pointAtCheekArc(sInArr[i]+(sInArr[i+1]-sInArr[i])*f,false);outSeg.push({x:po.x,y:po.y});inSeg.push({x:pi.x,y:pi.y});}
      ptsOut[i].splineSegToNext=outSeg; ptsIn[i].splineSegToNext=inSeg;
    }
    // Punkt przecięcia prostej przez krawędź stopnia (ptIn–ptOut) z linią biegu; wybierane jest przecięcie
    // najbliższe położeniu nominalnemu. Brak przecięcia (np. krawędź w punkcie startu) = brak przesunięcia.
    const crossWalkline=(A,B,sNom)=>{
      const ex=B.x-A.x,ey=B.y-A.y;let best=null,prev=null;
      for(let j=0;j<=numSamples;j++){
        const P=curveSamples[j],f=ex*(P.y-A.y)-ey*(P.x-A.x);
        if(prev&&((prev.f<0)!==(f<0)||f===0)){
          const t=prev.f===f?0:prev.f/(prev.f-f),s=prev.s+(P.s-prev.s)*t,d=Math.abs(s-sNom);
          if(!best||d<best.d)best={s,x:prev.x+(P.x-prev.x)*t,y:prev.y+(P.y-prev.y)*t,d};
        }
        prev={f,s:P.s,x:P.x,y:P.y};
      }
      return best&&best.d<state.stepG?best:null;
    };
    for(let i=0;i<=N;i++){
      const wp=sampleAtS(sWalkArr[i]);
      edges[i].isWound=i<N&&(rotationWeight[i]>0.05||rotationWeight[i+1]>0.05);
      // Kropka na linii biegu jest STAŁA (położenie nominalne i·g). Faktyczne przecięcie krawędzi stopnia
      // z linią biegu leży w walkCross, a różnica długości łuku to pivotShiftCm (podgląd przesunięcia stopnia).
      edges[i].walkPt={x:wp.x,y:wp.y};
      const hit=crossWalkline(ptsIn[i],ptsOut[i],i*state.stepG);
      edges[i].walkCross=hit?{x:hit.x,y:hit.y}:{x:wp.x,y:wp.y};
      edges[i].pivotShiftCm=hit?hit.s-i*state.stepG:0;
      edges[i].ptOut=ptsOut[i]; edges[i].ptIn=ptsIn[i];
    }
    // Gęsta próbka linii biegu (co ok. 1 cm) ze styczną — do analizy śladów stóp.
    const walkN=Math.max(2,Math.ceil(totalS));
    geom.walkCurve=Array.from({length:walkN+1},(_,j)=>{const p=sampleAtS(totalS*j/walkN);return{s:p.s,x:p.x,y:p.y,theta:p.theta};});
    geom.c2WalklinePts=Array.from({length:141},(_,j)=>{const p=sampleAtS(totalS*j/140);return{x:p.x,y:p.y};});
    const c2RangeStart = geom.straightLengthWalk <= 0.5 ? totalS - Math.max(10, totalS * 0.35 * softness) : sTrans - blendHalfSpan;
    const c2RangeEnd = geom.straightLengthWalk <= 0.5 ? totalS : sTrans + blendHalfSpan;
    geom.c2CurveRange = { start: sampleAtS(Math.max(0, c2RangeStart)), end: sampleAtS(Math.min(totalS, c2RangeEnd)) };
    return edges;
  }

  function applyWindingMethods(state, baseGeometry) {
    const { N, baseEdges } = baseGeometry;
    const method = state.windingMethod === 'spline-c2' ? 'spline-c2' : 'radial';
    const edges = method === 'spline-c2' ? applyKopytoC2(state, baseGeometry) : baseEdges.map(e=>({...e}));
    return {
      edges,
      windFrom: 1, windTo: N-1, firstWoundEdge: 1, lastWoundEdge: N-1,
      woundCount: method === 'spline-c2' ? edges.filter(e=>e.isWound).length : 0,
      strengthFactor: 0, stretchRate: 0, method
    };
  }
  namespace.windingMethods = { applyWindingMethods };
})(window);
