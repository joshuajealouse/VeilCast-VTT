export function bindSelectionActions({
  $, S, sc, cal, push, draw, touchScene, touchState, touchCampaign,
  clearSelection, syncCtxBar, renderFxList, renderPlayers, recalculateVision,
  tokens, tokenOf, releaseAnchors, toast, requestConfirm,
  wallSystem, undo, redo, setTool, toolCursor, startPinning
}) {
  function clearMeasures(){
    const s=sc();if(!s)return;
    push('shapes');
    const keep=s.shapes.filter(x=>x.kind==='effect');
    s.shapes.length=0;keep.forEach(x=>s.shapes.push(x));
    S.sel=null;draw();
  }

  function deleteSelection(){
    const group=S.selMulti.length?[...S.selMulti]:S.sel?[S.sel]:[];
    const selectedTokens=[...S.selTokens];
    if(!group.length&&!selectedTokens.length)return;
    push('shapes');
    const shapes=sc().shapes;
    group.forEach(x=>{const i=shapes.indexOf(x);if(i>=0)shapes.splice(i,1);});
    selectedTokens.forEach(j=>{
      delete tokens()[j.id];
      releaseAnchors(j.id);
    });
    clearSelection();
    touchScene();renderFxList();syncCtxBar();
    if(selectedTokens.length){recalculateVision();renderPlayers();}
    draw();
  }

  function deleteWalls(){
    const list=wallSystem.selectedWalls();
    if(!list.length){toast('Tap a wall to select it.');return;}
    push('walls');
    const sceneWalls=wallSystem.walls();
    for(const w of list){const i=sceneWalls.indexOf(w);if(i>=0)sceneWalls.splice(i,1);}
    wallSystem.clearSelectedWalls();
    touchScene();recalculateVision();draw();syncCtxBar();
  }

  function syncHistory(){
    const s=sc();
    if(!$('btnUndo'))return;
    $('btnUndo').disabled=!S.history.some(e=>e.scene==='*'||(s&&e.scene===s.id));
    $('btnRedo').disabled=!s||!S.redo.some(r=>r.scene===s.id);
  }

  $('btnPin').onclick=()=>{
    const fx=S.selMulti.filter(x=>x.kind==='effect');
    if(!fx.length)return;
    if(fx.every(x=>x.pin)){
      push('shapes');fx.forEach(x=>delete x.pin);
      touchScene();syncCtxBar();draw();return;
    }
    const j=S.selTokens[0];
    if(!j){startPinning(fx);return;}
    push('shapes');fx.forEach(x=>{x.pin=j.id;});
    touchScene();syncCtxBar();draw();
  };
  $('btnClearMeasures').onclick=clearMeasures;
  $('btnDelete').onclick=deleteSelection;
  $('btnMoveUp').onclick=()=>{
    if(!S.sel)return;push('shapes');
    const a=sc().shapes,i=a.indexOf(S.sel);
    if(i>=0&&i<a.length-1){a.splice(i,1);a.push(S.sel);touchScene();draw();}
  };
  $('btnMoveDown').onclick=()=>{
    if(!S.sel)return;push('shapes');
    const a=sc().shapes,i=a.indexOf(S.sel);
    if(i>0){a.splice(i,1);a.unshift(S.sel);touchScene();draw();}
  };
  $('btnDup').onclick=()=>{
    if(!S.sel)return;push('shapes');
    const g=cal().gridPx,c={
      ...S.sel,a:{x:S.sel.a.x+g,y:S.sel.a.y+g},b:{x:S.sel.b.x+g,y:S.sel.b.y+g}
    };
    sc().shapes.push(c);S.sel=c;renderFxList();draw();
  };
  $('deleteWall').onclick=deleteWalls;
  $('clearWalls').onclick=async()=>{
    const n=wallSystem.walls().length;
    if(!n){toast('No walls in this scene.');return;}
    if(!await requestConfirm('Delete all walls',
      'All '+n+' walls in this scene will be deleted, doors included. This can be undone.',
      'Delete',true))return;
    push('walls');sc().walls=[];wallSystem.clearSelectedWalls();
    touchScene();recalculateVision();draw();syncCtxBar();
  };
  $('wallDoor').onclick=()=>{
    if(!S.selectedWalls.length){toast('Tap a wall segment to turn it into a door.');return;}
    push('walls');
    const shouldOpen=S.selectedWalls.some(t=>!wallSystem.segmentsOf(t.wall)[t.seg].open);
    for(const t of S.selectedWalls)wallSystem.segmentsOf(t.wall)[t.seg].open=shouldOpen;
    touchScene();recalculateVision();draw();syncCtxBar();
  };
  $('wallDirection').onclick=()=>{
    if(!S.selectedWalls.length){toast('Tap a wall segment to make it one-way.');return;}
    push('walls');
    const first=wallSystem.segmentsOf(S.selectedWalls[0].wall)[S.selectedWalls[0].seg];
    const dir=first.dir===0?1:(first.dir===1?-1:0);
    for(const t of S.selectedWalls)wallSystem.segmentsOf(t.wall)[t.seg].dir=dir;
    touchScene();recalculateVision();draw();syncCtxBar();
  };
  $('btnUndo').onclick=()=>undo();
  $('btnRedo').onclick=()=>redo();
  $('btnAnchor').onclick=()=>{
    if(S.anchor){S.anchor=null;syncCtxBar();draw();}else setTool('anchor');
  };
  $('removeToken').onclick=()=>{
    if(!S.tokenSel){toast('Pick a player first.');return;}
    if(!tokenOf(S.tokenSel)){toast(S.tokenSel.character+' has no token on this map.');return;}
    push('shapes');
    const who=S.tokenSel.character;
    delete tokens()[S.tokenSel.id];releaseAnchors(S.tokenSel.id);
    S.selTokens=S.selTokens.filter(j=>j!==S.tokenSel);
    touchScene();recalculateVision();renderPlayers();syncCtxBar();draw();
    toast(who+' taken off the map. Ctrl+Z to undo.');
  };

  return {clearMeasures,deleteSelection,deleteWalls,syncHistory};
}
