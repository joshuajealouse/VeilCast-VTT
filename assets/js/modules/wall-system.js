export function createWallSystem({
  S, PAL, sc, dist, push, touchScene, recalculateVision, draw,
  syncCtxBar, toast
}) {
  const walls=()=>{const s=sc();return s?(s.walls||(s.walls=[])):[];};
  const segCount=w=>{
    const n=w.pts.length;
    return n<2?0:(w.closed&&n>2?n:n-1);
  };
  const segPts=(w,i)=>[w.pts[i],w.pts[(i+1)%w.pts.length]];

  function segmentsOf(w){
    const n=segCount(w);
    if(!Array.isArray(w.segs)){
      const open=Array.isArray(w.open)?w.open:(w.open?Array.from({length:n},(_,i)=>i):[]);
      w.segs=Array.from({length:n},(_,i)=>({open:open.includes(i),dir:0}));
      delete w.open;
    }
    if(w.segs.length!==n){
      const previous=w.segs;
      w.segs=Array.from({length:n},(_,i)=>previous[i]||{open:false,dir:0});
    }
    return w.segs;
  }
  const segmentOpen=(w,i)=>!!(segmentsOf(w)[i]&&segmentsOf(w)[i].open);
  const segDir=(w,i)=>{
    const t=segmentsOf(w)[i];
    return t?(t.dir||0):0;
  };
  function distancePointToSegment(p,a,b){
    const dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;
    if(l2===0)return dist(p,a);
    let t=((p.x-a.x)*dx+(p.y-a.y)*dy)/l2;
    t=Math.max(0,Math.min(1,t));
    return Math.hypot(p.x-(a.x+t*dx),p.y-(a.y+t*dy));
  }
  function wallAt(wp,tol){
    const list=walls();
    for(let k=list.length-1;k>=0;k--){
      const w=list[k],n=segCount(w);
      for(let i=0;i<n;i++){
        const [a,b]=segPts(w,i);
        if(distancePointToSegment(wp,a,b)<=tol)return {wall:w,seg:i};
      }
    }
    return null;
  }
  function vertexAt(wp,tol){
    for(const w of walls()){
      for(let i=0;i<w.pts.length;i++){
        if(dist(wp,w.pts[i])<=tol)return {wall:w,i};
      }
    }
    return null;
  }
  const selectedSegment=(w,i)=>S.selectedWalls.some(t=>t.wall===w&&t.seg===i);
  const selectedWall=w=>S.selectedWalls.some(t=>t.wall===w);
  const selectedWalls=()=>[...new Set(S.selectedWalls.map(t=>t.wall))];
  function clearSelectedWalls(){S.selectedWalls=[];}
  function wallFootprint(){
    let h=0;
    for(const w of walls()){
      h=(h*31+w.pts.length+(w.closed?1:0))|0;
      for(const p of w.pts)h=(h*31+Math.round(p.x*4)*7+Math.round(p.y*4))|0;
      if(Array.isArray(w.segs)){
        for(const t of w.segs)h=(h*31+(t.open?1:0)+(t.dir||0)*3)|0;
      }
    }
    return h;
  }
  function selectSegment(w,i,add){
    if(!add){S.selectedWalls=[{wall:w,seg:i}];return;}
    const k=S.selectedWalls.findIndex(t=>t.wall===w&&t.seg===i);
    if(k<0)S.selectedWalls.push({wall:w,seg:i});else S.selectedWalls.splice(k,1);
  }
  function selectWall(w){
    S.selectedWalls=Array.from({length:segCount(w)},(_,i)=>({wall:w,seg:i}));
  }
  function cloneWalls(list){
    return (list||[]).map(w=>{
      const c={...w,pts:w.pts.map(p=>({...p}))};
      if(Array.isArray(w.segs))c.segs=w.segs.map(t=>({...t}));
      return c;
    });
  }
  function insertVertex(w,seg,p){
    const t=segmentsOf(w)[seg];
    if(!t)return null;
    const inherited={open:t.open,dir:t.dir};
    w.pts.splice(seg+1,0,p);
    w.segs.splice(seg+1,0,inherited);
    return seg+1;
  }
  function closeWall(){
    const d=S.wallDraft;
    if(!d||d.pts.length<2){S.wallDraft=null;draw();return;}
    push('walls');
    walls().push({pts:d.pts,closed:d.mode==='polygon'&&d.pts.length>2,segs:[]});
    S.wallDraft=null;
    touchScene();recalculateVision();draw();syncCtxBar();
    toast('Wall added. '+walls().length+' in this scene.');
  }
  function drawWalls(c,view,dpr){
    const list=walls(),d=S.wallDraft;
    if(!list.length&&!d)return;
    c.save();
    c.setTransform(dpr*view.k,0,0,dpr*view.k,dpr*view.x,dpr*view.y);
    c.lineCap='round';c.lineJoin='round';
    for(const w of list){
      const nSeg=segCount(w);
      for(let i=0;i<nSeg;i++){
        const [a,b]=segPts(w,i),open=segmentOpen(w,i),sel=selectedSegment(w,i);
        c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);
        c.strokeStyle=open?'rgba('+PAL.frameRgb+',.85)':sel?PAL.measure:
          (S.wallsOnly?'rgba('+PAL.measureSoftRgb+',.95)':'rgba('+PAL.measureSoftRgb+',.55)');
        c.lineWidth=(sel?3.4:2.2)/view.k;
        if(open)c.setLineDash([9/view.k,7/view.k]);
        c.stroke();c.setLineDash([]);
        const dir=segDir(w,i);
        if(dir){
          const sx=b.x-a.x,sy=b.y-a.y,L=Math.hypot(sx,sy)||1;
          const nx=(-sy/L)*dir,ny=(sx/L)*dir,largo=7/view.k;
          c.beginPath();
          for(const f of [0.25,0.5,0.75]){
            const px=a.x+sx*f,py=a.y+sy*f;
            c.moveTo(px,py);c.lineTo(px+nx*largo,py+ny*largo);
          }
          c.strokeStyle=open?'rgba('+PAL.frameRgb+',.9)':'rgba('+PAL.fogRgb+',.95)';
          c.lineWidth=1.6/view.k;c.stroke();
        }
      }
      if(S.tool==='occlusion'){
        c.fillStyle=selectedWall(w)?PAL.measure:'rgba('+PAL.measureSoftRgb+',.8)';
        for(const p of w.pts){c.beginPath();c.arc(p.x,p.y,3.4/view.k,0,Math.PI*2);c.fill();}
      }
    }
    if(d&&d.pts.length){
      c.beginPath();c.moveTo(d.pts[0].x,d.pts[0].y);
      for(let i=1;i<d.pts.length;i++)c.lineTo(d.pts[i].x,d.pts[i].y);
      if(S.cursorWorld)c.lineTo(S.cursorWorld.x,S.cursorWorld.y);
      c.strokeStyle=PAL.frame;c.lineWidth=2.4/view.k;
      c.setLineDash([7/view.k,5/view.k]);c.stroke();c.setLineDash([]);
      c.fillStyle=PAL.frame;
      for(const p of d.pts){c.beginPath();c.arc(p.x,p.y,3.6/view.k,0,Math.PI*2);c.fill();}
    }
    c.restore();c.setTransform(dpr,0,0,dpr,0,0);
  }

  return {
    walls,segCount,segPts,segmentsOf,segmentOpen,segDir,
    distancePointToSegment,wallAt,vertexAt,selectedSegment,selectedWall,
    selectedWalls,clearSelectedWalls,wallFootprint,selectSegment,selectWall,
    cloneWalls,insertVertex,closeWall,drawWalls
  };
}
