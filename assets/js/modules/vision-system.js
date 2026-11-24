export function createVisionSystem({
  S, PAL, sc, dist, cal, players, wallSystem, touchFog
}) {
  const EPS_T=1e-6,BASE_RAYS=96,EPS=0.0004;
  const fogMode=()=>{const s=sc();return(s&&s.fogMode)||'manual';};
  function mapSegments(){
    const out=[];
    for(const w of wallSystem.walls()){
      const n=wallSystem.segCount(w);
      for(let i=0;i<n;i++){
        if(wallSystem.segmentOpen(w,i))continue;
        const [a,b]=wallSystem.segPts(w,i);
        out.push({a,b,dir:wallSystem.segDir(w,i)});
      }
    }
    return out;
  }
  function distancePointToSegment(p,a,b){
    return wallSystem.distancePointToSegment(p,a,b);
  }
  function rayHit(ox,oy,dx,dy,segment){
    const sx=segment.b.x-segment.a.x,sy=segment.b.y-segment.a.y;
    const den=dx*sy-dy*sx;if(Math.abs(den)<1e-9)return null;
    if(segment.dir){
      const side=sx*(oy-segment.a.y)-sy*(ox-segment.a.x);
      if(Math.sign(side)!==segment.dir)return null;
    }
    const t=((segment.a.x-ox)*sy-(segment.a.y-oy)*sx)/den;
    const u=((segment.a.x-ox)*dy-(segment.a.y-oy)*dx)/den;
    if(t<EPS_T||u<0||u>1)return null;
    return t;
  }
  function visiblePolygon(origin,radius,segs){
    const nearby=segs.filter(s=>{
      const dmin=Math.min(distancePointToSegment(origin,s.a,s.b),dist(origin,s.a),dist(origin,s.b));
      return dmin<=radius;
    });
    const norm=a=>{a%=Math.PI*2;return a<0?a+Math.PI*2:a;};
    const angles=[];
    for(let i=0;i<BASE_RAYS;i++)angles.push((i/BASE_RAYS)*Math.PI*2);
    for(const s of nearby)for(const p of [s.a,s.b]){
      const ang=Math.atan2(p.y-origin.y,p.x-origin.x);
      angles.push(norm(ang-EPS),norm(ang),norm(ang+EPS));
    }
    angles.sort((a,b)=>a-b);
    const pts=[];
    for(const ang of angles){
      const dx=Math.cos(ang),dy=Math.sin(ang);
      let better=radius;
      for(const s of nearby){
        const t=rayHit(origin.x,origin.y,dx,dy,s);
        if(t!==null&&t<better)better=t;
      }
      pts.push({x:origin.x+dx*better,y:origin.y+dy*better});
    }
    return pts;
  }
  function revealPolygon(poly,origin,radius){
    const s=sc();if(!s||!s.fogCtx||poly.length<3)return;
    const c=s.fogCtx;c.save();c.beginPath();c.moveTo(poly[0].x,poly[0].y);
    for(let i=1;i<poly.length;i++)c.lineTo(poly[i].x,poly[i].y);
    c.closePath();c.clip();c.globalCompositeOperation='destination-out';
    const g=c.createRadialGradient(origin.x,origin.y,Math.max(1,radius*0.78),origin.x,origin.y,radius);
    g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=g;c.fillRect(origin.x-radius,origin.y-radius,radius*2,radius*2);c.restore();
  }
  let lastCalculation=0;
  let cache={key:null,poly:null};
  function visionRadius(j){
    const c=cal(),feet=j.vision!=null?j.vision:30;
    return (feet/(c.unitVal||5))*(c.gridPx||50);
  }
  function revealToken(j,pos,tokenOf){
    const radius=visionRadius(j);if(radius<=0)return;
    revealPolygon(visiblePolygon(pos,radius,mapSegments()),pos,radius);touchFog();
  }
  function recalculateVision(tokenOf){
    const s=sc();if(!s||s.type!=='map'||!s.fogCtx)return;
    const mode=fogMode();
    if(mode==='manual')return;
    if(mode==='dynamic'){
      s.fogCtx.globalCompositeOperation='source-over';
      s.fogCtx.fillStyle=PAL.inkDeep;s.fogCtx.fillRect(0,0,s.w,s.h);
    }
    const segs=mapSegments();
    for(const j of players()){
      const t=tokenOf(j);if(!t)continue;
      const radius=visionRadius(j);if(radius<=0)continue;
      revealPolygon(visiblePolygon(t,radius,segs),t,radius);
    }
    touchFog();
  }
  function updateVisionWhileMoving(j,pos,tokenOf){
    const mode=fogMode();if(mode==='manual')return;
    const now=performance.now();
    if(mode==='dynamic'){
      if(now-lastCalculation<70)return;
      lastCalculation=now;recalculateVision(tokenOf);return;
    }
    if(now-lastCalculation<45)return;
    lastCalculation=now;revealToken(j,pos,tokenOf);
  }
  function drawVision(c,view,dpr,tokenOf,playerColor){
    if(S.drawing&&S.drawing.kind==='token')return;
    const j=S.tokenSel;if(!j||!S.showVision)return;
    const t=tokenOf(j);if(!t)return;
    const radius=visionRadius(j);if(radius<=0)return;
    const key=(sc()||{}).id+'|'+j.id+'|'+t.x+','+t.y+'|'+radius+'|'+wallSystem.wallFootprint();
    if(cache.key!==key)cache={key,poly:visiblePolygon(t,radius,mapSegments())};
    const poly=cache.poly;if(poly.length<3)return;
    c.save();c.setTransform(dpr*view.k,0,0,dpr*view.k,dpr*view.x,dpr*view.y);
    c.beginPath();c.moveTo(poly[0].x,poly[0].y);
    for(let i=1;i<poly.length;i++)c.lineTo(poly[i].x,poly[i].y);
    c.closePath();c.fillStyle=playerColor(j)+'1A';c.fill();
    c.strokeStyle=playerColor(j)+'99';c.lineWidth=1.5/view.k;c.stroke();
    c.restore();c.setTransform(dpr,0,0,dpr,0,0);
  }
  return {fogMode,mapSegments,rayHit,visiblePolygon,revealPolygon,visionRadius,revealToken,
    recalculateVision,updateVisionWhileMoving,drawVision};
}
