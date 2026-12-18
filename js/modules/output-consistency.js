/* Kontrola zgodności danych rzutu, rozwinięć policzków i formatek DXF/CNC.
 * Błędy blokują wiarygodność dokumentacji; ostrzeżenia wskazują rzeczy do sprawdzenia przed produkcją. */
(function(root){
  function pointInPolygon(pt, poly){
    let inside=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const a=poly[i],b=poly[j];
      if((a.y>pt.y)!==(b.y>pt.y) && pt.x < (b.x-a.x)*(pt.y-a.y)/((b.y-a.y)||1e-12)+a.x) inside=!inside;
    }
    return inside;
  }
  function pocketCorners(op){return [{x:op.x,y:op.y},{x:op.x+op.length,y:op.y},{x:op.x+op.length,y:op.y+op.width},{x:op.x,y:op.y+op.width}];}
  const stepList=nums=>{const a=[...new Set(nums)].sort((x,y)=>x-y);return a.length>6?`${a.slice(0,6).join(', ')} i ${a.length-6} kolejnych`:a.join(', ');};

  function validateOutputConsistency(data){
    const errors=[], warnings=[], checks=[];
    if(!data||!Array.isArray(data.steps)||!data.cheekDevData||!data.cncData||!data.cncWorkpieces||!data.cncContours||!Array.isArray(data.treadContours)){
      return {valid:false,errors:['Brak kompletu danych geometrii do kontroli.'],warnings,checks,summary:'Brak danych'};
    }
    const sides=['inner','outer'];
    checks.push({name:'Rzut główny',ok:data.steps.length>0,detail:`${data.steps.length} stopni`});
    if(!data.steps.length) errors.push('Rzut nie zawiera stopni.');
    if(data.cncData.count!==data.steps.length) errors.push('Liczba rekordów CNC nie odpowiada liczbie stopni.');

    // Geometria stopni: skrzyżowane lub zbyt wąskie stopnie.
    const crossed=data.steps.filter(s=>s.crossed).map(s=>s.stepNumber);
    if(crossed.length) errors.push(`Stopnie ${stepList(crossed)} przecinają się (szerokość gniazda ≤ 0) — zmień parametry C2 lub użyj AUTO.`);
    const narrow=data.steps.filter(s=>!s.crossed&&Math.min(s.wIn,s.wOut)<5).map(s=>s.stepNumber);
    if(narrow.length) warnings.push(`Stopnie ${stepList(narrow)} mają szerokość gniazda poniżej 5 cm — wąski materiał między gniazdami.`);
    const narrowIn=data.steps.filter(s=>!s.crossed&&s.wIn>=5&&s.wIn<10).map(s=>s.stepNumber);
    if(narrowIn.length) warnings.push(`Stopnie ${stepList(narrowIn)} mają przy policzku wewnętrznym mniej niż 10 cm szerokości.`);

    for(const side of sides){
      const label=side==='inner'?'Policzek wewnętrzny':'Policzek zewnętrzny';
      const dev=data.cheekDevData[side], pockets=data.cncData[side], contour=data.cncContours[side];
      const part=data.cncWorkpieces.parts.find(p=>p.side===side);
      if(!dev||!Number.isFinite(dev.totalLength)||dev.totalLength<=0) errors.push(`Nieprawidłowa długość rozwinięcia: ${side}.`);
      if(!Array.isArray(pockets)||pockets.length!==data.steps.length) errors.push(`Liczba gniazd nie zgadza się z liczbą stopni: ${side}.`);
      if(!contour||!contour.isClosed||!Array.isArray(contour.points)||contour.points.length<4) errors.push(`Brak zamkniętego obrysu: ${side}.`);
      else if(contour.points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))) errors.push(`Obrys zawiera nieprawidłowe współrzędne: ${side}.`);
      else if(contour.coordinateSpace!=='development') errors.push(`Obrys policzka nie jest w układzie rozwinięcia: ${side}.`);
      if(!part||!part.hasFinalContour) errors.push(`Formatka nie ma przypisanego finalnego obrysu: ${side}.`);
      if(part&&Array.isArray(pockets)&&part.operations.filter(o=>o.type==='tread-pocket').length!==pockets.length) errors.push(`Liczba operacji gniazd trepów nie zgadza się: ${side}.`);
      if(part&&Array.isArray(pockets)&&part.operations.filter(o=>o.type==='riser-pocket').length!==pockets.filter(p=>!!p.riserPocket).length) errors.push(`Liczba operacji gniazd podstopnic nie zgadza się: ${side}.`);

      // Gniazda muszą mieścić się w obrysie policzka — zależy od parametru W.
      let outside=[];
      if(part&&contour&&Array.isArray(contour.points)&&contour.points.length>=4){
        const poly=contour.points.slice(0,-1);
        for(const op of part.operations) if(!pocketCorners(op).every(c=>pointInPolygon(c,poly))) outside.push(op.stepNumber);
        if(outside.length) warnings.push(`${label}: gniazda stopni ${stepList(outside)} wychodzą poza obrys — zwiększ wysokość policzka W.`);
      }
      checks.push({name:label,ok:!!(dev&&dev.totalLength>0&&Array.isArray(pockets)&&pockets.length===data.steps.length&&contour&&contour.isClosed&&part&&part.hasFinalContour),detail:`${Array.isArray(pockets)?pockets.length:0} zestawów gniazd · ${contour&&contour.points?contour.points.length:0} punktów obrysu${outside.length?` · ${outside.length} gniazd poza obrysem`:''}`});
    }
    if(data.treadContours.length!==data.steps.length) errors.push('Liczba obrysów stopni nie odpowiada liczbie stopni na rzucie.');
    for(const contour of data.treadContours){if(!contour.isClosed||!contour.bounds||!Number.isFinite(contour.area)||contour.area<=0||!Array.isArray(contour.points)||contour.points.length<4||contour.points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))errors.push(`Nieprawidłowy obrys stopnia ${contour.stepNumber}.`);}
    if(data.cncWorkpieces.cheekPartCount!==2||data.cncWorkpieces.treadPartCount!==data.steps.length) errors.push('Liczba formatek policzków lub stopni jest niezgodna z rzutem.');
    const valid=errors.length===0;
    return {valid,errors,warnings,checks,stepCount:data.steps.length,partCount:data.cncWorkpieces.totalParts,treadCount:data.treadContours.length,summary:valid?(warnings.length?`Dane spójne, ale z uwagami (${warnings.length}).`:'Rzut, rozwinięcia, policzki i stopnie CNC są spójne.'):'Wykryto niezgodności danych — sprawdź komunikaty.'};
  }
  const api={validateOutputConsistency};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  root.MONOCHROME_CAD=root.MONOCHROME_CAD||{};root.MONOCHROME_CAD.outputConsistency=api;
})(typeof window!=='undefined'?window:globalThis);
