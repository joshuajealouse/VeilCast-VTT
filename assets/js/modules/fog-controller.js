export function createFogController({
  $, S, PAL, sc, cal, push, touchScene, touchFog, draw, toast,
  recalculateVision, players, tokenOf
}) {
  let dynamicNotice=0;

  function pintable(){
    if(S.fogMode!=='dynamic')return true;
    const now=performance.now();
    if(now-dynamicNotice>2500){
      dynamicNotice=now;
      toast('Dynamic fog is rebuilt from the tokens, so painting it has no effect. Switch to manual or exploration to paint.');
    }
    return false;
  }

  function operation(fn){
    const s=sc();if(!s||s.type!=='map')return;
    if(!pintable())return;
    touchFog();
    const c=s.fogCtx;
    c.globalCompositeOperation=S.fogMode==='hide'?'source-over':'destination-out';
    c.strokeStyle=PAL.inkDeep;c.fillStyle=PAL.inkDeep;
    fn(c);
    c.globalCompositeOperation='source-over';
  }

  const stroke=(a,b)=>operation(c=>{
    c.lineWidth=S.brush*2;c.lineCap='round';c.lineJoin='round';
    c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
  });
  const rect=(a,b)=>operation(c=>c.fillRect(
    Math.min(a.x,b.x),Math.min(a.y,b.y),
    Math.abs(b.x-a.x),Math.abs(b.y-a.y)));
  const cell=p=>operation(c=>{
    const g=cal().gridPx,ox=cal().ox||0,oy=cal().oy||0;
    c.fillRect(
      Math.floor((p.x-ox)/g)*g+ox,
      Math.floor((p.y-oy)/g)*g+oy,g,g);
  });
  const poly=pts=>operation(c=>{
    c.beginPath();c.moveTo(pts[0].x,pts[0].y);
    for(let i=1;i<pts.length;i++)c.lineTo(pts[i].x,pts[i].y);
    c.closePath();c.fill();
  });

  function bind(){
    $('fogShape').onchange=e=>{S.fogShape=e.target.value;S.lasso=null;draw();};
    $('brushSize').oninput=e=>{
      S.brush=parseFloat(e.target.value);
      $('brushLbl').textContent=(Math.round(S.brush*2/cal().gridPx*10)/10)+' squares';
      draw();
    };
    $('fogOpacity').oninput=e=>{
      S.fogOpacity=parseFloat(e.target.value)/100;
      $('opLbl').textContent=e.target.value+'%';draw();
    };
    $('fogMode').onchange=e=>{
      const s=sc();if(!s)return;
      s.fogMode=e.target.value;touchScene();
      if(s.fogMode==='manual'){toast('Manual fog: paint it with the brush.');return;}
      if(s.fogMode==='dynamic'){
        recalculateVision();draw();
        toast('Dynamic vision: only what tokens can see right now.');
        return;
      }
      const n=players().filter(j=>tokenOf(j)).length;
      recalculateVision();draw();
      toast(n?'Exploration on: '+n+' tokens revealed their surroundings.'
        :'Exploration on: place tokens to reveal the map.');
    };
    $('fogReset').onclick=async()=>{
      const s=sc();if(!s||s.type!=='map')return;
      if(!await confirmReset())return;
      push('fog');touchFog();
      s.fogCtx.globalCompositeOperation='source-over';
      s.fogCtx.fillStyle=PAL.inkDeep;
      s.fogCtx.fillRect(0,0,s.w,s.h);draw();
      toast('Exploration reset.');
    };
    $('fogAll').onclick=()=>{
      const s=sc();if(!s||s.type!=='map'||!pintable())return;
      push('fog');touchFog();
      s.fogCtx.globalCompositeOperation='source-over';
      s.fogCtx.fillStyle=PAL.inkDeep;
      s.fogCtx.fillRect(0,0,s.w,s.h);draw();
    };
    $('fogNone').onclick=()=>{
      const s=sc();if(!s||s.type!=='map'||!pintable())return;
      push('fog');touchFog();
      s.fogCtx.clearRect(0,0,s.w,s.h);draw();
    };
  }

  let confirmReset=async()=>true;
  function setConfirm(fn){confirmReset=fn;}

  return {stroke,rect,cell,poly,pintable,bind,setConfirm};
}
