export function createSelectionController({
  $, S, sc, cal, w2s, s2w, dist, shapePath, FILLED, hit,
  tokenAt, renderPlayers, push, syncCtxBar, clearSelection, draw, touchScene,
  renderFxList, toast
}) {
  function hitTest(wp){
    const s=sc(); if(!s||s.type!=='map') return null;
    const tol=8/S.view.k;
    for(let i=s.shapes.length-1;i>=0;i--){
      const sh=s.shapes[i]; if(sh.hidden) continue;
      const p=shapePath(sh), g=sh.geo||sh.type;
      if(FILLED.includes(g)&&hit.isPointInPath(p,wp.x,wp.y)) return sh;
      hit.lineWidth=tol*2;
      if(hit.isPointInStroke(p,wp.x,wp.y)) return sh;
    }
    return null;
  }

  function handleAt(sp){
    const s=S.sel; if(!s) return null;
    for(const key of ['b','a']){
      if(!s[key]) continue;
      const p=w2s(s[key]);
      if(Math.hypot(sp.x-p.x,sp.y-p.y)<=9) return key;
    }
    return null;
  }

  function translateShape(s,dx,dy){
    s.a={x:s.a.x+dx,y:s.a.y+dy}; s.b={x:s.b.x+dx,y:s.b.y+dy};
    if(s.pts)s.pts=s.pts.map(p=>({x:p.x+dx,y:p.y+dy}));
  }

  function selectionAtPoint(e,sp,wp){
    const j=tokenAt(wp);
    if(j){
      if(e.shiftKey){
        const i=S.selTokens.indexOf(j);
        if(i<0)S.selTokens.push(j);else S.selTokens.splice(i,1);
        S.tokenSel=S.selTokens[S.selTokens.length-1]||null;
        syncCtxBar();renderPlayers();draw();return;
      }
      if(!S.selTokens.includes(j)){S.selTokens=[j];S.sel=null;S.selMulti=[];}
      S.tokenSel=j;
      push('shapes');
      S.drawing={kind:'move',w0:wp};
      syncCtxBar();renderPlayers();draw();return;
    }
    const h=handleAt(sp);
    if(h){push('shapes');S.drawing={kind:'handle',key:h};return;}
    const found=hitTest(wp);
    if(found&&e.shiftKey){
      const i=S.selMulti.indexOf(found);
      if(i<0)S.selMulti.push(found);else S.selMulti.splice(i,1);
      S.sel=S.selMulti[S.selMulti.length-1]||null;
      syncCtxBar();draw();return;
    }
    if(!found){
      if(!e.shiftKey)clearSelection();
      syncCtxBar();draw();return;
    }
    if(!S.selMulti.includes(found)){S.selMulti=[found];S.selTokens=[];}
    S.sel=found;
    push('shapes');S.drawing={kind:'move',w0:wp};
    syncCtxBar();draw();
  }

  function paste(pos){
    if(!S.clipboard.length||!sc()){toast('Nothing copied yet.');return;}
    push('shapes');
    const g=cal().gridPx,nuevos=[];
    const ref=S.clipboard[0];
    const dx=pos?pos.x-ref.a.x:g;
    const dy=pos?pos.y-ref.a.y:g;
    S.clipboard.forEach(x=>{
      const c=JSON.parse(JSON.stringify(x));
      delete c.pin;
      c.a={x:c.a.x+dx,y:c.a.y+dy};c.b={x:c.b.x+dx,y:c.b.y+dy};
      if(c.pts)c.pts=c.pts.map(p=>({x:p.x+dx,y:p.y+dy}));
      sc().shapes.push(c);nuevos.push(c);
    });
    S.selMulti=nuevos;S.sel=nuevos[nuevos.length-1];S.selTokens=[];
    touchScene();renderFxList();syncCtxBar();draw();
    toast(nuevos.length===1?'1 pasted.':nuevos.length+' pasted.');
  }

  return {hitTest,handleAt,translateShape,selectionAtPoint,paste};
}
