export function createTokenSystem({
  S, PAL, sc, cal, dist, players, translateShape, touchFog, touchScene,
  updateVisionWhileMoving
}) {
  function roundRect(c,x,y,w,h,r){
    c.beginPath();
    c.moveTo(x+r,y);c.lineTo(x+w-r,y);c.quadraticCurveTo(x+w,y,x+w,y+r);
    c.lineTo(x+w,y+h-r);c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    c.lineTo(x+r,y+h);c.quadraticCurveTo(x,y+h,x,y+h-r);
    c.lineTo(x,y+r);c.quadraticCurveTo(x,y,x+r,y);c.closePath();c.fill();
  }
  const TOKEN_COLORS=['#5AD2E8','#8BE07A','#E0A33C','#C88BE8','#E0603C','#FFD86B'];
  const tokens=()=>{const s=sc();return s?(s.tokens||(s.tokens={})):{};};
  const tokenOf=j=>tokens()[j.id]||null;
  function playerColor(j){
    const i=players().indexOf(j);
    return j.color||TOKEN_COLORS[(i<0?0:i)%TOKEN_COLORS.length];
  }
  const initialsOf=j=>(j.character||'?').trim().split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase();
  function visionRadius(j){
    const c=cal();
    const feet=j.vision!=null?j.vision:30;
    return (feet/(c.unitVal||5))*(c.gridPx||50);
  }
  function revealAt(pos,radius){
    const s=sc();if(!s||s.type!=='map'||!s.fogCtx)return;
    const c=s.fogCtx;
    c.save();c.globalCompositeOperation='destination-out';
    const g=c.createRadialGradient(pos.x,pos.y,Math.max(1,radius*0.72),pos.x,pos.y,radius);
    g.addColorStop(0,'rgba(0,0,0,1)');
    g.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=g;c.beginPath();c.arc(pos.x,pos.y,radius,0,Math.PI*2);c.fill();c.restore();
    touchFog();
  }
  function dragAnchored(j,dx,dy,skipShapes){
    const s=sc();if(!s||!s.shapes)return;
    for(const sh of s.shapes){
      if(sh.pin!==j.id)continue;
      if(skipShapes&&skipShapes.has(sh))continue;
      translateShape(sh,dx,dy);
    }
  }
  function moveToken(j,pos,reveal=true,skipShapes){
    const t=tokens(),before=t[j.id];
    t[j.id]={x:pos.x,y:pos.y};
    if(before){
      const dx=pos.x-before.x,dy=pos.y-before.y;
      if(dx||dy)dragAnchored(j,dx,dy,skipShapes);
    }
    if(reveal)updateVisionWhileMoving(j,pos);
    touchScene();
  }
  function tokenAt(wp){
    const r=(cal().gridPx||50)*0.45;
    for(const j of players()){
      const t=tokenOf(j);
      if(t&&dist(wp,t)<=r)return j;
    }
    return null;
  }
  function nearbyToken(wp,radius){
    const r=radius!=null?radius:(cal().gridPx||50);
    let better=null,nearestDistance=Infinity;
    for(const j of players()){
      const t=tokenOf(j);if(!t)continue;
      const d=dist(wp,t);
      if(d<=r&&d<nearestDistance){better=j;nearestDistance=d;}
    }
    return better;
  }
  const pinned=j=>(sc()?.shapes||[]).filter(sh=>sh.pin===j.id);
  function releaseAnchors(pid){
    for(const sh of (sc()?.shapes||[]))if(sh.pin===pid)delete sh.pin;
  }
  function drawTokens(c,view,dpr,mode,helpers){
    const list=players();if(!list.length||mode==='hidden')return;
    const gp=cal().gridPx||50;
    c.save();c.setTransform(dpr*view.k,0,0,dpr*view.k,dpr*view.x,dpr*view.y);
    for(const j of list){
      const t=tokenOf(j);if(!t)continue;
      const col=playerColor(j),r=mode==='point'?gp*0.14:gp*0.36;
      const active=helpers&&j===S.tokenSel,marked=helpers&&S.selTokens.includes(j);
      if(helpers&&mode!=='point'&&(S.tool==='token'||active)){
        c.beginPath();c.arc(t.x,t.y,visionRadius(j),0,Math.PI*2);
        c.strokeStyle=col+'55';c.lineWidth=1.5/view.k;
        c.setLineDash([8/view.k,6/view.k]);c.stroke();c.setLineDash([]);
      }
      c.beginPath();c.arc(t.x,t.y,r,0,Math.PI*2);
      c.fillStyle=mode==='point'?col:col+'D0';c.fill();
      c.lineWidth=(active?3:2)/view.k;c.strokeStyle=active?PAL.ring:PAL.inkDeep;c.stroke();
      if(marked){
        c.beginPath();c.arc(t.x,t.y,r+3/view.k,0,Math.PI*2);
        c.strokeStyle=PAL.measure;c.lineWidth=1.8/view.k;
        c.setLineDash([5/view.k,4/view.k]);c.stroke();c.setLineDash([]);
      }
      if(mode!=='point'){
        c.fillStyle=PAL.inkDeep;c.font='700 '+(gp*0.34)+'px "Inter", system-ui, sans-serif';
        c.textAlign='center';c.textBaseline='middle';c.fillText(initialsOf(j),t.x,t.y);
        c.textAlign='left';c.textBaseline='alphabetic';
      }
      if(mode==='name'){
        c.font='600 '+(gp*0.26)+'px "Inter", system-ui, sans-serif';c.textAlign='center';
        c.fillStyle='rgba('+PAL.inkRgb+',.85)';
        const an=c.measureText(j.character).width;
        roundRect(c,t.x-an/2-gp*0.08,t.y+r+gp*0.06,an+gp*0.16,gp*0.34,gp*0.06);c.fill();
        c.fillStyle=PAL.text;c.fillText(j.character,t.x,t.y+r+gp*0.30);c.textAlign='left';
      }
    }
    c.restore();c.setTransform(dpr,0,0,dpr,0,0);
  }
  return {tokens,tokenOf,TOKEN_COLORS,playerColor,initialsOf,visionRadius,revealAt,moveToken,
    tokenAt,nearbyToken,dragAnchored,pinned,releaseAnchors,drawTokens};
}
