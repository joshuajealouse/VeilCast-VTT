export function bindMapInteraction({
  $, cv, S, PAL, CAT, sc, s2w, cal, dist, bbox, shapeLabel,
  snapPoint, snapFor, zoomAt, draw, push, toast,
  setTool, syncCtxBar, toolCursor, openMapMenu, hideReadout, showReadout,
  selectionAtPoint, hitTest, wallAt, vertexAt, selectWall, selectSegment,
  clearSelectedWalls, insertVertex, closeWall, fogStroke, fogCell, fogRect,
  fogPoly, fogMode, recalculateVision, moveToken, tokenAt, players,
  tokenOf, nearbyToken, finishPinning, renderPlayers, renderFxList,
  renderCatalog, renderSteps, updateScaleBar, translateShape,
  pinned, releaseAnchors, startPinning, paste, touchScene, fmt
}) {
  const evPos=e=>({x:e.clientX,y:e.clientY});

  cv.addEventListener('pointerdown',e=>{
    cv.setPointerCapture(e.pointerId);
    S.pointers.set(e.pointerId,evPos(e));
    if(S.pointers.size===2){
      const [p1,p2]=[...S.pointers.values()];
      S.pinch={d:Math.hypot(p2.x-p1.x,p2.y-p1.y),c:{x:(p1.x+p2.x)/2,y:(p1.y+p2.y)/2}};
      S.drawing=null;S.draft=null;S.panning=null;return;
    }
    if(S.pointers.size>1)return;

    const sp=evPos(e);
    const grabbing=e.button===0&&(e.ctrlKey||e.metaKey)&&!S.spaceDown;
    const wantPan=!grabbing&&(e.button===1||S.spaceDown||S.tool==='pan');
    if(wantPan){S.panning={sx:sp.x,sy:sp.y,vx:S.view.x,vy:S.view.y};return;}
    const s=sc();if(!s)return;
    const wp=s2w(sp);
    if(s.type==='image'){
      if(S.tool==='pointer'){
        S.pings.push({x:wp.x,y:wp.y,t:performance.now()});
        S.drawing={kind:'pointer'};draw();
      }
      return;
    }
    if(S.pinning){
      const j=tokenAt(wp);
      if(j)finishPinning(j);else toast('Click a player token, or Cancel.');
      return;
    }
    if(grabbing&&S.tool!=='sel'){selectionAtPoint(e,sp,wp);return;}
    if(S.tool==='pointer'){S.pings.push({x:wp.x,y:wp.y,t:performance.now()});S.drawing={kind:'pointer'};draw();return;}
    if(S.tool==='frame'){S.drawing={kind:'frame',w0:wp,c0:{...s.center}};return;}
    if(S.tool==='anchor'){
      S.anchor=snapPoint(wp);setTool('measure');
      toast('Origin anchored. Press again to release.');draw();return;
    }
    if(S.tool==='sel'){selectionAtPoint(e,sp,wp);return;}
    if(S.tool==='token'){
      const j=tokenAt(wp);
      if(j){S.tokenSel=j;S.drawing={kind:'token',j};renderPlayers();draw();return;}
      const target=S.tokenSel||players().find(x=>!tokenOf(x))||players()[0];
      if(!target){toast('Add players to the campaign to place their tokens.');return;}
      if(tokenOf(target)){
        toast(target.character+' is already on this map — drag the token to move them.');
        return;
      }
      moveToken(target,snapPoint(wp));
      S.tokenSel=target;
      if(fogMode()==='dynamic')recalculateVision();
      renderPlayers();draw();return;
    }
    if(S.tool==='occlusion'){
      const tol=10/S.view.k;
      if(!S.wallDraft&&!S.wallNew){
        const v=vertexAt(wp,tol);
        if(v){
          selectWall(v.wall);S.drawing={kind:'vertice',...v};
          syncCtxBar();draw();return;
        }
        const w=wallAt(wp,tol);
        if(w){
          if(e.altKey){
            push('walls');
            const i=insertVertex(w.wall,w.seg,snapPoint(wp));
            if(i!=null){
              selectWall(w.wall);
              S.drawing={kind:'vertice',wall:w.wall,i};
              touchScene();recalculateVision();syncCtxBar();draw();
              toast('Vertex added. Drag to place it.');
            }
            return;
          }
          selectSegment(w.wall,w.seg,e.shiftKey);
          syncCtxBar();draw();return;
        }
        if(!e.shiftKey)clearSelectedWalls();
      }
      if(!S.wallDraft)S.wallDraft={pts:[],mode:S.wallMode};
      S.wallDraft.pts.push(snapPoint(wp));
      if(S.wallMode==='segment'&&S.wallDraft.pts.length>=2)closeWall();
      draw();return;
    }
    if(S.tool==='fog'){
      if(S.fogShape==='lasso'){
        if(!S.lasso)S.lasso=[];
        S.lasso.push(wp);draw();return;
      }
      push('fog');
      if(S.fogShape==='brush'){S.drawing={kind:'fog',last:wp};fogStroke(wp,wp);}
      else if(S.fogShape==='cells'){S.drawing={kind:'cells'};fogCell(wp);}
      else{
        S.drawing={kind:'fogrect',a:wp};
        S.draft={geo:'square',rectFree:true,a:wp,b:wp,color:S.fogMode==='hide'?PAL.fog:PAL.measure};
      }
      draw();return;
    }
    if(S.tool==='calibrate'){
      S.draft={type:'calibrate',geo:'calibrate',a:wp,b:wp,color:PAL.danger};
      S.drawing={kind:'shape'};draw();return;
    }
    if(S.tool==='effect'&&S.fxGeo==='poly'){
      S.draft={kind:'effect',geo:'poly',pts:[wp],a:wp,b:wp,color:S.fxPreset.color,pat:S.fxPreset.pat,name:S.fxPreset.name};
      S.drawing={kind:'polyfree'};draw();return;
    }
    const anchorA=(S.tool==='effect'&&S.snap.effect==='token'&&!S.anchor)?nearbyToken(wp):null;
    if(S.tool==='effect'&&S.animSel){
      const e=S.animSel,gp=cal().gridPx;
      const a=S.anchor||snapPoint(wp);
      const nat=(e.g==='wall'||e.g==='cone')?e.sq*gp:(e.sq/2)*gp;
      const b=(e.g==='wall'||e.g==='cone')?{x:a.x+nat,y:a.y}:{x:a.x+nat,y:a.y};
      S.draft={kind:'effect',anim:e.p,geo:e.g,a,b,color:'#FFD86B',name:e.s,alpha:S.fxAlpha,blend:S.fxBlend};
      if(anchorA)S.draft.pin=anchorA.id;
      S.drawing={kind:'shape'};draw();return;
    }
    if(S.tool==='effect'){
      const a=S.anchor||snapPoint(wp);
      if(S.fxGeo==='poly'){
        S.draft={kind:'effect',preset:S.fxPreset.id,geo:'poly',pts:[wp],a:wp,b:wp,color:S.fxPreset.color,pat:S.fxPreset.pat,name:S.fxPreset.name,alpha:S.fxAlpha};
        if(anchorA)S.draft.pin=anchorA.id;
        S.drawing={kind:'polyfree'};draw();return;
      }
      S.draft={kind:'effect',preset:S.fxPreset.id,geo:S.fxGeo,a,b:snapPoint(wp),color:S.fxPreset.color,pat:S.fxPreset.pat,name:S.fxPreset.name,w:S.wallW,alpha:S.fxAlpha};
      if(anchorA)S.draft.pin=anchorA.id;
      S.drawing={kind:'shape'};draw();return;
    }
    if(S.tool==='measure'){
      if(S.measureShape==='free'){
        S.draft={kind:'measure',geo:'free',pts:[wp],a:wp,b:wp,color:S.color};
        S.drawing={kind:'free'};draw();return;
      }
      const a=S.anchor||snapPoint(wp);
      const fixed=S.measureDistance>0?S.measureDistance:null;
      let b=snapPoint(wp);
      if(fixed){
        const c=cal();b={x:a.x+(fixed/c.unitVal)*c.gridPx,y:a.y};
      }
      S.draft={kind:'measure',geo:S.measureShape,a,b,color:S.color,w:S.wallW,fixed};
      S.drawing={kind:'shape'};draw();return;
    }
  });

  cv.addEventListener('pointermove',e=>{
    const sp=evPos(e);S.cursor=sp;
    if(sc())S.cursorWorld=s2w(sp);
    if(S.pointers.has(e.pointerId))S.pointers.set(e.pointerId,sp);
    if(S.pinch&&S.pointers.size>=2){
      const [p1,p2]=[...S.pointers.values()];
      const d=Math.hypot(p2.x-p1.x,p2.y-p1.y),c={x:(p1.x+p2.x)/2,y:(p1.y+p2.y)/2};
      zoomAt(c.x,c.y,d/S.pinch.d);
      S.view.x+=c.x-S.pinch.c.x;S.view.y+=c.y-S.pinch.c.y;
      S.pinch={d,c};draw();return;
    }
    if(S.panning){
      S.view.x=S.panning.vx+(sp.x-S.panning.sx);
      S.view.y=S.panning.vy+(sp.y-S.panning.sy);
      draw();return;
    }
    if(S.drawing){
      const wp=s2w(sp),d=S.drawing;
      if(d.kind==='fog'){fogStroke(d.last,wp);d.last=wp;}
      else if(d.kind==='cells')fogCell(wp);
      else if(d.kind==='fogrect')S.draft.b=wp;
      else if(d.kind==='free'){S.draft.pts.push(wp);S.draft.b=wp;}
      else if(d.kind==='polyfree'){
        const l=S.draft.pts[S.draft.pts.length-1];
        if(Math.hypot(wp.x-l.x,wp.y-l.y)>3/S.view.k)S.draft.pts.push(wp);
        const bb=bbox(S.draft.pts);
        S.draft.a={x:(bb.x0+bb.x1)/2,y:(bb.y0+bb.y1)/2};
        S.draft.b={x:bb.x1,y:bb.y0};
      }else if(d.kind==='frame'){
        const s=sc();s.center.x=d.c0.x+(wp.x-d.w0.x);s.center.y=d.c0.y+(wp.y-d.w0.y);
      }else if(d.kind==='move'){
        const dx=wp.x-d.w0.x,dy=wp.y-d.w0.y;
        const group=S.selMulti.length?S.selMulti:(S.sel?[S.sel]:[]);
        const conToken=new Set(S.selTokens.map(j=>j.id));
        const alreadyMoved=new Set(group.filter(x=>x.pin&&conToken.has(x.pin)));
        group.forEach(x=>{if(!alreadyMoved.has(x))translateShape(x,dx,dy);});
        for(const j of S.selTokens){const t=tokenOf(j);if(t)moveToken(j,{x:t.x+dx,y:t.y+dy});}
        d.w0=wp;
      }else if(d.kind==='handle'){
        const mode=S.sel&&S.sel.kind==='effect'?S.snap.effect:S.snap.measure;
        const np=mode!=='none'?snapPoint(wp,mode):wp;
        if(d.key==='b'){
          if(S.sel.geo==='poly'&&S.sel.pts){
            const a=S.sel.a,d0=dist(a,S.sel.b)||1,d1=dist(a,np)||1,f=Math.max(0.15,d1/d0);
            S.sel.pts=S.sel.pts.map(q=>({x:a.x+(q.x-a.x)*f,y:a.y+(q.y-a.y)*f}));
            const bb=bbox(S.sel.pts);S.sel.b={x:bb.x1,y:bb.y0};
          }else S.sel.b=np;
        }else{
          const dx=np.x-S.sel.a.x,dy=np.y-S.sel.a.y;
          translateShape(S.sel,dx,dy);
        }
      }else if(d.kind==='token')moveToken(d.j,snapPoint(wp));
      else if(d.kind==='vertice'){d.wall.pts[d.i]=snapPoint(wp);touchScene();}
      else if(d.kind==='pointer'){}
      else if(S.draft.fixed){
        const c=cal(),largo=(S.draft.fixed/c.unitVal)*c.gridPx;
        const dx=wp.x-S.draft.a.x,dy=wp.y-S.draft.a.y,l=Math.hypot(dx,dy);
        if(l>1)S.draft.b={x:S.draft.a.x+dx/l*largo,y:S.draft.a.y+dy/l*largo};
      }else S.draft.b=S.draft.geo==='calibrate'?wp:snapPoint(wp);
      draw();
      const lbl=S.draft?shapeLabel(S.draft):(S.sel?shapeLabel(S.sel):null);
      if(lbl&&d.kind!=='fog'&&d.kind!=='cells')showReadout(sp,lbl);
      return;
    }
    if(S.tool==='fog'||S.tool==='pointer'||S.tool==='frame'||S.lasso||S.wallDraft)draw();
  });

  function endPointer(e){
    S.pointers.delete(e.pointerId);
    if(S.pointers.size<2)S.pinch=null;
    if(S.panning){S.panning=null;return;}
    if(!S.drawing)return;
    const kind=S.drawing.kind;S.drawing=null;hideReadout();
    const s=sc();
    if(kind==='fogrect'&&S.draft){fogRect(S.draft.a,S.draft.b);S.draft=null;draw();return;}
    if(kind==='token'){touchScene();recalculateVision();renderPlayers();draw();return;}
    if(kind==='vertice'){touchScene();recalculateVision();draw();return;}
    if(['fog','cells','frame','pointer','move','handle'].includes(kind)){
      if(kind==='move'&&S.selTokens.length){recalculateVision();renderPlayers();}
      touchScene();renderFxList();draw();return;
    }
    if(!S.draft)return;
    if(S.draft.geo==='calibrate'){
      const n=Math.max(1,parseInt($('calSquares').value)||1);
      const px=dist(S.draft.a,S.draft.b)/n;
      if(px>2){
        cal().gridPx=Math.round(px*100)/100;$('gridPx').value=cal().gridPx;
        cal().calibrated=true;renderSteps();
        toast('Square calibrated: '+cal().gridPx+' px = '+fmt(cal().unitVal));
      }
      S.draft=null;setTool('pan');updateScaleBar();draw();return;
    }
    const moved=(S.draft.geo==='free'||S.draft.geo==='poly')?S.draft.pts.length>3:dist(S.draft.a,S.draft.b)>2/S.view.k;
    if(moved&&(S.draft.kind==='effect'||S.persist)){
      push('shapes');s.shapes.push(S.draft);touchScene();
      if(S.draft.kind==='effect'){S.sel=S.draft;S.selMulti=[S.draft];renderFxList();}
      if(S.draft.anim){S.animSel=null;CAT.sel=null;renderCatalog();setTool('sel');syncCtxBar();}
    }
    S.draft=null;draw();
  }
  cv.addEventListener('pointerup',endPointer);
  cv.addEventListener('pointercancel',endPointer);

  cv.addEventListener('contextmenu',e=>{
    e.preventDefault();
    if(e.ctrlKey||e.metaKey)return;
    const s=sc();if(!s||s.type!=='map')return;
    const sp=evPos(e),wp=s2w(sp);
    const j=tokenAt(wp);
    const shape=j?null:hitTest(wp);
    if(j){
      if(!S.selTokens.includes(j)){S.selTokens=[j];S.sel=null;S.selMulti=[];}
      S.tokenSel=j;
    }else if(shape){
      if(!S.selMulti.includes(shape)){S.selMulti=[shape];S.selTokens=[];}
      S.sel=shape;
    }
    syncCtxBar();draw();
    const items=[];let title=null;
    if(j){
      title=j.character;
      const attachedEffects=pinned(j);
      if(attachedEffects.length)items.push({label:'Release '+(attachedEffects.length===1?'the pinned effect':attachedEffects.length+' pinned effects'),action:()=>{push('shapes');releaseAnchors(j.id);touchScene();syncCtxBar();draw();toast('Released.');}});
      items.push({label:'Remove from map',danger:true,action:()=>{S.tokenSel=j;$('removeToken').click();}});
    }else if(shape){
      const n=S.selMulti.length;
      title=n>1?n+' selected':(shape.name||shapeLabel(shape)||'Stroke');
      items.push({label:'Bring forward',action:()=>$('btnMoveUp').click()},{label:'Send back',action:()=>$('btnMoveDown').click()});
      if(n<2)items.push({label:'Duplicate',action:()=>$('btnDup').click()});
      const fxSel=S.selMulti.filter(x=>x.kind==='effect');
      if(fxSel.length&&fxSel.some(x=>x.pin))items.push({label:'Unpin from token',action:()=>{push('shapes');fxSel.forEach(x=>delete x.pin);touchScene();syncCtxBar();draw();toast('Released.');}});
      else if(fxSel.length&&S.selTokens.length===1)items.push({label:'Pin to '+S.selTokens[0].character,action:()=>$('btnPin').click()});
      else if(fxSel.length&&players().some(x=>tokenOf(x)))items.push({label:'Pin to player…',action:()=>startPinning(fxSel)});
      items.push('-',{label:'Delete',danger:true,action:()=>$('btnDelete').click()});
    }else{
      if(S.clipboard.length)items.push({label:'Paste here',action:()=>paste(wp)});
      if(s.shapes.some(x=>x.kind!=='effect'))items.push({label:'Clear measurements',action:()=>$('btnClearMeasures').click()});
    }
    if(!items.length)return;
    openMapMenu(sp,title,items);
  });

  cv.addEventListener('dblclick',ev=>{
    if(S.lasso&&S.lasso.length>2)closeLasso();
    else if(S.wallDraft)closeWall();
    else if(S.tool==='occlusion'){
      const w=wallAt(s2w(evPos(ev)),10/S.view.k);
      if(w){selectWall(w.wall);syncCtxBar();draw();toast('Segments selected.');}
    }
  });
  cv.addEventListener('wheel',e=>{
    e.preventDefault();zoomAt(e.clientX,e.clientY,e.deltaY<0?1.12:1/1.12);
  },{passive:false});

  function closeLasso(){
    if(!S.lasso||S.lasso.length<3){S.lasso=null;draw();return;}
    push('fog');fogPoly(S.lasso);S.lasso=null;draw();
  }

  return {evPos,closeLasso,endPointer};
}
