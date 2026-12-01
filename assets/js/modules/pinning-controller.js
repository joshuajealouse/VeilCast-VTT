export function createPinningController({
  $,S,shapeLabel,players,tokenOf,push,touchScene,syncCtxBar,draw,toolCursor,toast
}) {
  function start(formas){
    const effects=(formas||[]).filter(x=>x.kind==='effect');
    if(!effects.length){toast('Pick an effect first.');return;}
    if(!players().some(j=>tokenOf(j))){
      toast('No player tokens on this map yet — place one with J first.');
      return;
    }
    S.pinning=effects;
    const name=effects.length===1?(effects[0].name||shapeLabel(effects[0])||'this effect'):
      effects.length+' effects';
    $('anchorText').innerHTML='Select a player to anchor <b></b> to.';
    $('anchorText').querySelector('b').textContent=name;
    $('anchorNotice').classList.add('on');
    toolCursor();draw();
  }
  function cancel(silent){
    if(!S.pinning)return;
    S.pinning=null;
    $('anchorNotice').classList.remove('on');
    toolCursor();draw();
    if(!silent)toast('Pinning cancelled.');
  }
  function finish(j){
    const effects=S.pinning;if(!effects)return;
    push('shapes');effects.forEach(x=>{x.pin=j.id;});
    S.pinning=null;$('anchorNotice').classList.remove('on');
    toolCursor();touchScene();syncCtxBar();draw();
    toast(effects.length===1?'Pinned to '+j.character+'. It follows them now.'
      :effects.length+' effects pinned to '+j.character+'.');
  }
  $('anchorCancel').onclick=()=>cancel();
  return {start,cancel,finish};
}
