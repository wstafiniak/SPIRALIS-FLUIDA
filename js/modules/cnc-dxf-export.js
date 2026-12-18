/* Rysunek DXF dla produkcji: osobne ramki elementów, automatyczna orientacja i warstwy technologiczne.
 * Czopy stopni są częścią rzeczywistego obrysu formatki (przedłużenie boków), nie liniami pomocniczymi. */
(function(root){
  const EPS=1e-8;
  const fmt=n=>{if(!Number.isFinite(n))throw new Error('Nieprawidłowa współrzędna DXF.');return (n*10).toFixed(4);};
  const rotate=(p,a)=>({x:Math.cos(a)*p.x-Math.sin(a)*p.y,y:Math.sin(a)*p.x+Math.cos(a)*p.y});
  const isTread=part=>part.kind==='tread'||part.side==='tread';
  const mm=cm=>Math.round(cm*10);
  function bounds(points){const xs=points.map(p=>p.x),ys=points.map(p=>p.y);return{minX:Math.min(...xs),minY:Math.min(...ys),maxX:Math.max(...xs),maxY:Math.max(...ys)};}
  function farthestPair(points){let best=0,pair=[points[0],points[1]];for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){const d=(points[i].x-points[j].x)**2+(points[i].y-points[j].y)**2;if(d>best){best=d;pair=[points[i],points[j]];}}return pair;}

  function orientPart(part){
    const source=part.contour.points.slice();
    if(source.length>2&&Math.hypot(source[0].x-source.at(-1).x,source[0].y-source.at(-1).y)<EPS)source.pop();
    if(source.length<3)throw new Error(`Nieprawidłowy obrys: ${part.id}.`);
    let angle=0;
    if(part.contour.orientationStart&&part.contour.orientationEnd){
      const a=part.contour.orientationStart,b=part.contour.orientationEnd;
      angle=-Math.atan2(b.y-a.y,b.x-a.x);
    }else if(isTread(part)){
      // Krawędź przednia (nosek) pozioma, stopień „noskiem w dół”.
      const a=source[0],b=source[1];angle=-Math.atan2(b.y-a.y,b.x-a.x);
    }else{
      const [a,b]=farthestPair(source);angle=-Math.atan2(b.y-a.y,b.x-a.x);
    }
    let rotated=source.map(p=>rotate(p,angle));
    if(isTread(part)){
      const noseMidY=(rotated[0].y+rotated[1].y)/2;
      const centroidY=rotated.reduce((s,p)=>s+p.y,0)/rotated.length;
      if(centroidY<noseMidY){angle+=Math.PI;rotated=source.map(p=>rotate(p,angle));}
    }
    const b=bounds(rotated);
    const map=p=>{const q=rotate(p,angle);return{x:q.x-b.minX,y:q.y-b.minY};};
    const normalized=rotated.map(p=>({x:p.x-b.minX,y:p.y-b.minY}));
    // Gniazda policzków mają ten sam układ współrzędnych co obrys i są obracane razem z nim.
    const operations=(part.operations||[]).map(op=>{
      const x=op.x,y=op.y,w=op.length,h=op.width;
      if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)throw new Error(`Nieprawidłowe gniazdo: ${part.id}.`);
      return{type:op.type,stepNumber:op.stepNumber,depth:op.depth,points:[map({x,y}),map({x:x+w,y}),map({x:x+w,y:y+h}),map({x,y:y+h})]};
    });
    const arcCenter=map({x:0,y:0});
    const bulges=Array.isArray(part.contour.bulges)?part.contour.bulges.slice(0,normalized.length):null;
    return{part,points:normalized,width:b.maxX-b.minX,height:b.maxY-b.minY,operations,arcCenter,bulges,corners:part.contour.corners||null};
  }

  function labelFor(part){if(part.side==='inner'||part.id==='cheek-inner')return'POLICZEK WEWNETRZNY';if(part.side==='outer'||part.id==='cheek-outer')return'POLICZEK ZEWNETRZNY';const n=Number(part.stepNumber);return`STOPIEN ${Number.isFinite(n)?String(n).padStart(2,'0'):'?'}`;}

  function noteLines(item,tenonDepthCm){
    const part=item.part,lines=[`${mm(item.width)} x ${mm(item.height)} mm`];
    const thick=Number(part.thicknessCm);
    if(isTread(part)){
      const bits=[];
      if(Number.isFinite(thick)&&thick>0)bits.push(`GRUBOSC ${mm(thick)} mm`);
      if(tenonDepthCm>0)bits.push(`CZOPY 2 x ${mm(tenonDepthCm)} mm`);
      if(bits.length)lines.push(bits.join(' | '));
    }else{
      const bits=[];
      if(Number.isFinite(thick)&&thick>0)bits.push(`GRUBOSC ${mm(thick)} mm`);
      const n=item.operations.length;
      if(n){const depth=Number(part.pocketDepthCm);bits.push(`GNIAZDA ${n} szt.${depth>0?` GLEB. ${mm(depth)} mm`:''}`);}
      if(bits.length)lines.push(bits.join(' | '));
    }
    return lines;
  }

  function place(item,x,y,frameW,frameH,pad,header,footer,tenonDepthCm){
    const gx=x+pad-item.points.reduce((m,p)=>Math.min(m,p.x),Infinity),gy=y+footer+pad-item.points.reduce((m,p)=>Math.min(m,p.y),Infinity);
    const shift=p=>({x:p.x+gx,y:p.y+gy});
    const tread=isTread(item.part);
    return{partId:item.part.id,part:item.part,label:labelFor(item.part),stepNumber:item.part.stepNumber||null,side:item.part.side,kind:item.part.kind||item.part.side,
      frame:{x,y,width:frameW,height:frameH},points:item.points.map(shift),arcCenter:shift(item.arcCenter),bulges:item.bulges,corners:item.corners,
      operations:item.operations.map(op=>({...op,points:op.points.map(shift)})),
      geometry:{x:x+pad,y:y+footer+pad,width:item.width,height:item.height},
      dimensions:{widthMm:item.width*10,heightMm:item.height*10},tenonLengthMm:tread?tenonDepthCm*10:0,
      noteLines:noteLines(item,tenonDepthCm),
      titleX:x+pad,titleY:y+frameH-pad*0.45,dimensionX:x+pad,dimensionY:y+pad*0.45};
  }

  function buildPartDrawing(workpieces,options={}){
    if(!workpieces||!Array.isArray(workpieces.parts)||!workpieces.parts.length)throw new Error('Brak aktualnych formatek do rysunku DXF.');
    const tenonDepthCm=Math.max(0,Number(options.tenonDepthCm)||0);
    const pad=Number(options.paddingCm??12),gap=Number(options.gapCm??18),header=Number(options.headerCm??8),footer=Number(options.footerCm??12);
    const cheeks=workpieces.parts.filter(p=>p.side==='inner'||p.side==='outer').sort((a,b)=>a.side==='inner'?-1:1);
    const treads=workpieces.parts.filter(isTread).sort((a,b)=>(a.stepNumber||0)-(b.stepNumber||0));
    const ordered=[...cheeks,...treads];if(ordered.length!==workpieces.parts.length)throw new Error('Rysunek DXF zawiera nieobsługiwany typ formatki.');
    const prepared=ordered.map(orientPart);
    const layouts=[];let cursorX=0,rowY=0,rowH=0;
    const cheekItems=prepared.filter(p=>!isTread(p.part));
    for(const item of cheekItems){const fw=item.width+pad*2,fh=item.height+pad*2+header+footer;layouts.push(place(item,cursorX,rowY,fw,fh,pad,header,footer,tenonDepthCm));cursorX+=fw+gap;rowH=Math.max(rowH,fh);}
    const rowLimit=Math.max(cursorX-gap,Math.max(...prepared.map(p=>p.width+pad*2))+gap);
    cursorX=0;rowY=rowH?rowH+gap:0;rowH=0;
    for(const item of prepared.filter(p=>isTread(p.part))){
      const fw=item.width+pad*2,fh=item.height+pad*2+header+footer;
      if(cursorX>0&&cursorX+fw>rowLimit){cursorX=0;rowY+=rowH+gap;rowH=0;}
      layouts.push(place(item,cursorX,rowY,fw,fh,pad,header,footer,tenonDepthCm));cursorX+=fw+gap;rowH=Math.max(rowH,fh);
    }
    const maxX=Math.max(...layouts.map(p=>p.frame.x+p.frame.width)),maxY=Math.max(...layouts.map(p=>p.frame.y+p.frame.height));
    return{units:'cm',parts:layouts,bounds:{minX:0,minY:0,maxX,maxY},tenonDepthCm,partCount:layouts.length,cheekCount:cheekItems.length,treadCount:treads.length};
  }

  function polyline(points,layer,closed=true,arcCenter=null,sourceBulges=null){
    if(!Array.isArray(points)||points.length<2)throw new Error('Obiekt DXF wymaga co najmniej dwóch punktów.');
    const clean=points.slice();
    if(closed&&clean.length>2&&Math.hypot(clean[0].x-clean.at(-1).x,clean[0].y-clean.at(-1).y)<EPS)clean.pop();
    let s=`0\nPOLYLINE\n8\n${layer}\n66\n1\n70\n${closed?1:0}\n`;
    for(let i=0;i<clean.length;i++){
      const p=clean[i],q=clean[(i+1)%clean.length];
      let bulge=Array.isArray(sourceBulges)&&Number.isFinite(sourceBulges[i])?sourceBulges[i]:0;
      if(!Array.isArray(sourceBulges)&&arcCenter&&(closed||i<clean.length-1)){
        const r1=Math.hypot(p.x-arcCenter.x,p.y-arcCenter.y),r2=Math.hypot(q.x-arcCenter.x,q.y-arcCenter.y);
        if(Math.abs(r1-r2)<Math.max(1e-4,r1*1e-5)&&r1>EPS){
          let delta=Math.atan2(q.y-arcCenter.y,q.x-arcCenter.x)-Math.atan2(p.y-arcCenter.y,p.x-arcCenter.x);
          while(delta>Math.PI)delta-=Math.PI*2;while(delta<-Math.PI)delta+=Math.PI*2;
          if(Math.abs(delta)>1e-5)bulge=Math.tan(delta/4);
        }
      }
      s+=`0\nVERTEX\n8\n${layer}\n10\n${fmt(p.x)}\n20\n${fmt(p.y)}\n30\n0.0\n${bulge?`42\n${bulge.toFixed(8)}\n`:''}`;
    }
    return s+'0\nSEQEND\n8\n'+layer+'\n';
  }
  function textEntity(value,x,y,height,layer='OPIS_FORMATKI'){
    if(!value)return'';
    const safe=String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l').replace(/Ł/g,'L').replace(/[^\x20-\x7E]/g,' ').replace(/\s+/g,' ').trim().toUpperCase();
    return`0\nTEXT\n8\n${layer}\n10\n${fmt(x)}\n20\n${fmt(y)}\n30\n0.0\n40\n${fmt(height)}\n1\n${safe}\n50\n0.0\n`;
  }

  function buildCncDxf(drawing){
    if(!drawing||!Array.isArray(drawing.parts))throw new Error('Brak automatycznego rysunku części do eksportu.');
    let entities='';
    for(const item of drawing.parts){
      const f=item.frame,tread=item.kind==='tread';
      entities+=polyline([{x:f.x,y:f.y},{x:f.x+f.width,y:f.y},{x:f.x+f.width,y:f.y+f.height},{x:f.x,y:f.y+f.height}],'RAMKI_FORMATKI');
      entities+=polyline(item.points,tread?'OBRYS_STOPNIA':'OBRYS_POLICZKA',true,tread?item.arcCenter:null,tread?null:item.bulges);
      entities+=textEntity(item.label,item.titleX,item.titleY,2.8,'OPIS_FORMATKI');
      (item.noteLines||[]).forEach((line,i)=>{entities+=textEntity(line,item.dimensionX,item.dimensionY+i*2.6,1.8,'WYMIARY');});
      for(const op of item.operations)entities+=polyline(op.points,op.type==='tread-pocket'?'GNIAZDA_TREPY':'GNIAZDA_PODSTOPNICE');
    }
    const layers=[['0',7],['RAMKI_FORMATKI',8],['OBRYS_POLICZKA',7],['OBRYS_STOPNIA',2],['GNIAZDA_TREPY',3],['GNIAZDA_PODSTOPNICE',5],['OPIS_FORMATKI',6],['WYMIARY',4]];
    const b=drawing.bounds||{maxX:0,maxY:0};
    // AC1009: najpierw tabela typów linii, potem warstwy (warstwy odwołują się do CONTINUOUS).
    let dxf='0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n4\n9\n$EXTMIN\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$EXTMAX\n10\n'+(b.maxX*10).toFixed(4)+'\n20\n'+(b.maxY*10).toFixed(4)+'\n30\n0.0\n0\nENDSEC\n';
    dxf+='0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLTYPE\n70\n1\n0\nLTYPE\n2\nCONTINUOUS\n70\n0\n3\nSolid line\n72\n65\n73\n0\n40\n0.0\n0\nENDTAB\n';
    dxf+='0\nTABLE\n2\nLAYER\n70\n'+layers.length+'\n';
    for(const[name,color]of layers)dxf+=`0\nLAYER\n2\n${name}\n70\n0\n62\n${color}\n6\nCONTINUOUS\n`;
    dxf+='0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n'+entities+'0\nENDSEC\n0\nEOF\n';
    return dxf;
  }
  const api={buildPartDrawing,buildCncDxf,labelFor};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.MONOCHROME_CAD=root.MONOCHROME_CAD||{};root.MONOCHROME_CAD.cncDxfExport=api;
})(typeof window!=='undefined'?window:globalThis);
