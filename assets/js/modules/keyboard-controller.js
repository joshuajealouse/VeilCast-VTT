export function bindKeyboardController({
  $, S, T, LIB, CAT,
  sc, s2w, evPos, setTool, toolCursor, openShortcuts, clearSelection,
  clearSelectedWalls, closeMapMenu, cancelPinning, renderCatalog, hideReadout,
  syncCtxBar, draw, undo, redo, paste, closeLasso, closeWall,
  deleteSelectedWalls, setBlack, nextTurn, selectScene, entryKey, clearEntry,
  nudgeTable, toast
}) {
  const KEYS = {
    v:'pan', s:'sel', m:'measure', x:'effect', f:'fog', p:'pointer',
    k:'calibrate', e:'frame', o:'anchor', y:'occlusion', j:'token'
  };
  const KEY_SHAPES = {r:'line', c:'circle', n:'cone', q:'square', w:'wall', d:'free'};

  addEventListener('keydown', e=>{
    if(!$('modal').classList.contains('hide')) return;
    if(!$('shortcuts').classList.contains('hide')){
      if(e.key==='Escape'||e.key==='?') $('shortcuts').classList.add('hide');
      return;
    }
    if(!$('player').classList.contains('hide')) return;
    if(!$('textDialog').classList.contains('hide')) return;
    if(!$('confirmDialog').classList.contains('hide')) return;
    if(!$('conc').classList.contains('hide')) return;
    if(!$('multi').classList.contains('hide')) return;
    if(/input|select|textarea/i.test(e.target.tagName)) return;
    if(e.code==='Space'){ S.spaceDown=true; toolCursor(); e.preventDefault(); return; }
    if(e.key==='Control'||e.key==='Meta'){ S.selDown=true; toolCursor(); }
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
      if(!e.shiftKey&&S.wallDraft&&S.wallDraft.pts.length){
        S.wallDraft.pts.pop();
        if(!S.wallDraft.pts.length) S.wallDraft=null;
        draw(); e.preventDefault(); return;
      }
      if(e.shiftKey) redo(); else undo();
      e.preventDefault(); return;
    }
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='c'){
      const group=S.selMulti.length?S.selMulti:(S.sel?[S.sel]:[]);
      if(group.length){
        S.clipboard=group.map(x=>JSON.parse(JSON.stringify(x)));
        toast(group.length+(group.length>1?' items copied.':' item copied.'));
      }
      e.preventDefault(); return;
    }
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='v'){
      paste(); e.preventDefault(); return;
    }
    if(e.key.startsWith('Arrow')){
      const st=e.shiftKey?T.dpi:1;
      if(e.key==='ArrowLeft') nudgeTable(-st,0);
      if(e.key==='ArrowRight') nudgeTable(st,0);
      if(e.key==='ArrowUp') nudgeTable(0,-st);
      if(e.key==='ArrowDown') nudgeTable(0,st);
      e.preventDefault(); return;
    }
    const k=e.key.toLowerCase();
    if(S.ini.selId&&entryKey(k)){ e.preventDefault(); return; }
    if(e.key==='?'){ openShortcuts(); e.preventDefault(); return; }
    if(k==='escape'&&S.ini.entry){ clearEntry(); return; }
    if(k==='escape'){
      closeMapMenu(); cancelPinning();
      S.draft=null; S.drawing=null; S.lasso=null;
      clearSelection(); clearSelectedWalls();
      if(S.animSel){ S.animSel=null; CAT.sel=null; renderCatalog(); }
      S.wallDraft=null;
      hideReadout(); syncCtxBar(); draw(); return;
    }
    if(k==='enter'&&S.lasso){ closeLasso(); return; }
    if(k==='enter'&&S.wallDraft){ closeWall(); return; }
    if(k==='delete'||k==='backspace'){
      if(S.tool==='occlusion'&&S.selectedWalls.length){ deleteSelectedWalls(); e.preventDefault(); return; }
      $('btnDelete').click(); e.preventDefault(); return;
    }
    if(k==='h'){ $('panel').classList.toggle('hidden'); return; }
    if(k==='b'){ setBlack(!T.black); return; }
    if(k==='t'){ nextTurn(); return; }
    if(k==='tab'&&LIB.scenes.length){
      selectScene((LIB.idx+1)%LIB.scenes.length); e.preventDefault(); return;
    }
    if(KEY_SHAPES[k]){
      S.measureShape=KEY_SHAPES[k];
      $('measureShape').value=S.measureShape;
      setTool('measure'); return;
    }
    if(KEYS[k]) setTool(KEYS[k]);
  });

  addEventListener('keyup', e=>{
    if(e.code==='Space'){ S.spaceDown=false; toolCursor(); }
    if(e.key==='Control'||e.key==='Meta'){ S.selDown=false; toolCursor(); }
  });
  addEventListener('blur',()=>{
    S.spaceDown=false; S.selDown=false; toolCursor();
  });
}
