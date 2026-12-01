export function createMapView({
  $, S, T, FADE, CAT, sc, cal, fmt, shapes, tableOpen, draw, refreshAnimations
}) {
  const dpr=()=>Math.min(window.devicePixelRatio||1,2);

  function resize(){
    const cv=$('stage'),ctx=cv.getContext('2d');
    ctx.setTransform(dpr(),0,0,dpr(),0,0);
    cv.width=Math.round(innerWidth*dpr());
    cv.height=Math.round(innerHeight*dpr());
    cv.style.width=innerWidth+'px';
    cv.style.height=innerHeight+'px';
    draw();
  }

  function fitView(){
    const s=sc();if(!s||!s.ready)return;
    const k=Math.min(innerWidth/s.w,innerHeight/s.h)*0.94;
    S.view={k,x:(innerWidth-s.w*k)/2,y:(innerHeight-s.h*k)/2};
    draw();updateScaleBar();
  }

  function zoomAt(cx,cy,f){
    const k=Math.max(0.05,Math.min(20,S.view.k*f)),r=k/S.view.k;
    S.view.x=cx-(cx-S.view.x)*r;
    S.view.y=cy-(cy-S.view.y)*r;
    S.view.k=k;
    draw();updateScaleBar();
  }

  function updateScaleBar(){
    const s=sc(),isMap=!!(s&&s.type==='map');
    $('scalebar').style.visibility=isMap?'visible':'hidden';
    if(isMap){
      $('sbBar').style.width=Math.max(20,cal().gridPx*S.view.k*2)+'px';
      $('sbLabel').textContent=fmt(cal().unitVal*2);
    }
    $('stZoom').textContent=Math.round(S.view.k*100)+'%';
    const open=tableOpen();
    $('stTable').textContent=open?'table open':'table closed';
    $('stTable').className=open?'open':'';
  }

  function animate(){
    const fading=performance.now()-T.fadeT<FADE+40;
    const hasAnimations=CAT.animationsActive&&!document.hidden&&
      (shapes().some(s=>s.anim&&!s.hidden)||(S.draft&&S.draft.anim));
    if(hasAnimations)refreshAnimations();
    if(S.pings.length||fading||hasAnimations){
      const now=performance.now();
      S.pings=S.pings.filter(p=>now-p.t<1100);
      draw();
    }
    requestAnimationFrame(animate);
  }

  addEventListener('resize',resize);
  requestAnimationFrame(animate);
  return {dpr,resize,fitView,zoomAt,updateScaleBar};
}
