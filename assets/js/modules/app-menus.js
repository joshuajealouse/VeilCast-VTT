export function bindAppMenus({
  $, S, THEMES, applyTheme, applyUI, activeCampaign, touchCampaign,
  renderCampaignSelector, toast, requestText, deleteCampaign
}) {
  $('btnSettings').onclick=()=>{
    const s=$('themeSelect');
    s.innerHTML='';
    for(const t of THEMES){
      const o=document.createElement('option');
      o.value=t.id;
      o.textContent=t.name;
      s.appendChild(o);
    }
    s.value=S.theme||'ember';
    $('uiSel').value=String(S.ui||1);
    $('themeNote').textContent=(THEMES.find(x=>x.id===s.value)||THEMES[0]).note||'';
    $('settingsDialog').classList.remove('hide');
    s.focus();
  };
  $('themeSelect').onchange=e=>applyTheme(e.target.value,true);
  $('uiSel').onchange=e=>applyUI(parseFloat(e.target.value),true);
  $('settingsClose').onclick=()=>$('settingsDialog').classList.add('hide');
  $('settingsDialog').onclick=e=>{
    if(e.target===$('settingsDialog'))$('settingsDialog').classList.add('hide');
  };
  $('settingsDialog').addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      $('settingsDialog').classList.add('hide');
      e.stopPropagation();
    }
  });

  $('campaignMenu').onclick=e=>{
    e.stopPropagation();
    const m=$('campaignMenuPanel');
    const r=$('campaignMenu').getBoundingClientRect();
    m.style.top=(r.bottom+6)+'px';
    m.style.left=Math.min(r.left,innerWidth-236)+'px';
    m.classList.toggle('hide');
  };
  addEventListener('click',e=>{
    if(!$('campaignMenuPanel').contains(e.target)&&e.target!==$('campaignMenu'))
      $('campaignMenuPanel').classList.add('hide');
  });
  document.querySelectorAll('#campaignMenuPanel button').forEach(b=>{
    b.onclick=async()=>{
      $('campaignMenuPanel').classList.add('hide');
      const c=activeCampaign();
      if(!c)return;
      const op=b.dataset.op;
      if(op==='rename'){
        const n=await requestText('Rename campaign','Campaign name',c.name);
        if(n){
          c.name=n;
          touchCampaign();
          renderCampaignSelector();
          toast('Campaign renamed.');
        }
      }else if(op==='export')$('btnSave').click();
      else if(op==='import')$('fileSes').click();
      else if(op==='delete')deleteCampaign();
    };
  });
}
