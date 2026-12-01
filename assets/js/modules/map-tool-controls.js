export function bindMapToolControls({
  $, S, sc, cal, players, tokenOf, touchState, touchCampaign, touchScene,
  draw, setTool, syncCtxBar, toolCursor, clearSelectedWalls, recalculateVision, renderPlayers,
  toast
}) {
  const slot=t=>({effect:'effect',occlusion:'occlusion',token:'token'}[t]||'measure');

  $('selectedPosition').onchange=e=>{
    S.snap[slot(S.tool)]=e.target.value;touchState();draw();
  };
  $('allPositions').onclick=()=>{
    const v=$('selectedPosition').value;
    const g=v==='token'?'center':v;
    S.snap.measure=g;S.snap.occlusion=g;S.snap.token=g;S.snap.effect=v;
    touchState();syncCtxBar();draw();
    toast('Every tool now places on '+$('selectedPosition').selectedOptions[0].textContent.toLowerCase()+'.');
  };
  $('measureShape').onchange=e=>{
    S.measureShape=e.target.value;
    $('wallWrap').style.visibility=S.measureShape==='wall'?'visible':'hidden';
  };
  $('measureDistance').oninput=e=>{S.measureDistance=Math.max(0,parseFloat(e.target.value)||0);};
  $('persist').onchange=e=>{S.persist=e.target.checked;};
  $('wallW').oninput=e=>{
    S.wallW=Math.max(0.5,parseFloat(e.target.value)||1);
    if(S.sel){S.sel.w=S.wallW;draw();}
  };
  $('fogHide').onclick=()=>{S.fogMode='hide';setTool('fog');};
  $('fogShow').onclick=()=>{S.fogMode='show';setTool('fog');};
  $('wallMode').onchange=e=>{S.wallMode=e.target.value;S.wallDraft=null;draw();};
  $('wallNew').onclick=()=>{
    S.wallNew=!S.wallNew;S.wallDraft=null;
    if(S.wallNew)clearSelectedWalls();
    syncCtxBar();draw();
  };
  $('wallsOnly').onchange=e=>{S.wallsOnly=e.target.checked;draw();};
  $('playerTokenSelect').onchange=e=>{
    S.tokenSel=players().find(j=>j.id===e.target.value)||null;
    if(S.tokenSel)$('tokenVision').value=S.tokenSel.vision!=null?S.tokenSel.vision:30;
    draw();
  };
  $('tokenVision').oninput=e=>{
    if(!S.tokenSel)return;
    S.tokenSel.vision=Math.max(0,parseFloat(e.target.value)||0);
    touchCampaign();recalculateVision();draw();
  };
  $('showVision').onchange=e=>{S.showVision=e.target.checked;draw();};
  $('showLights').onchange=e=>{S.showLights=e.target.checked;draw();};
  $('tableTokens').onchange=e=>{S.tableTokens=e.target.value;touchState();draw();};
  $('shortcutsClose').onclick=()=>$('shortcuts').classList.add('hide');
  $('shortcuts').onclick=e=>{if(e.target===$('shortcuts'))$('shortcuts').classList.add('hide');};
  $('toggle').onclick=()=>$('panel').classList.remove('hidden');
}
