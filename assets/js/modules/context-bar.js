export function createContextBar({
  $, S, CAT, COLORS, EFFECTS, PAL, setPointerColor, resetPointerColor, cv, snapFor, walls, segCount, segmentsOf,
  clearSelectedWalls, clearSelection, closeMapMenu, cancelPinning,
  hideReadout, shapeLabel, renderTokenSelector, renderCatalog, draw
}) {
  const MEASURE_TOOLS=['measure'];
  const TOOL_HINTS={
    occlusion:{title:'Walls',rows:[['Click','select segment'],['Shift','add / remove'],['Double','whole wall'],['Alt','split'],['Ctrl','grab'],['Enter','finish'],['Ctrl+Z','back one vertex']]},
    pan:{title:'Pan and zoom',rows:[['Drag','move the view'],['Wheel','zoom'],['Space','pan from any tool'],['Tab','next scene'],['H','hide the panel']]},
    sel:{title:'Select and move',rows:[['Click','pick — tokens win'],['Shift','add / remove'],['Drag','move the lot'],['Right-click','menu'],['Del','delete'],['Esc','let go']]},
    measure:{title:'Measure',rows:[['Drag','draw'],['Keep','off = vanishes'],['Fix','distance, one click'],['O','anchor the origin'],['R C N Q W D','shapes'],['Ctrl','grab']]},
    effect:{title:'Effects',rows:[['Catalog','pick, then drag'],['Right-click a tile','favourite'],['Pin to token','drops onto a player'],['Ctrl','grab'],['They stay','until deleted']]},
    fog:{title:'Fog of war',rows:[['Hide / Reveal','stroke direction'],['Drag','paint'],['Lasso','corners, Enter to close'],['Dynamic','rebuilt from tokens'],['Ctrl','grab']]},
    token:{title:'Player tokens',rows:[['Click','place'],['Drag','move'],['Vision','what exploring reveals'],['Select tool','takes tokens too']]},
    pointer:{title:'Table pointer',rows:[['Click','ping the table'],['Fades','after a second'],['Images too','only tool that does']]},
    calibrate:{title:'Calibrate',rows:[['Drag','across a row of squares'],['Squares','set the count on the bar'],['Table scale','comes from this']]},
    frame:{title:'Table framing',rows:[['Drag','move what the table shows'],['Arrows','one pixel'],['Shift+arrow','one square'],['Your zoom','never moves it']]},
    anchor:{title:'Anchored origin',rows:[['Click','fix the origin'],['Then','everything starts there'],['O','release']]}
  };

  function showHint(tool){
    const p=TOOL_HINTS[tool],box=$('toolHintBar');
    box.innerHTML='';
    if(!p){box.classList.remove('on');return;}
    for(const [k,d] of p.rows){
      const s=document.createElement('span');s.className='fi';
      const b=document.createElement('b');b.textContent=k;
      const t=document.createElement('span');t.textContent=d;
      s.append(b,t);box.appendChild(s);
    }
    box.classList.add('on');
  }

  function toolCursor(){
    const t=S.tool;
    if(S.spaceDown){cv.style.cursor='grab';return;}
    if(S.pinning){cv.style.cursor='crosshair';return;}
    if(S.selDown&&t!=='sel'){cv.style.cursor='default';return;}
    cv.style.cursor=t==='pan'?'grab':t==='pointer'?'none':t==='sel'?'default':t==='frame'?'move':
      (t==='fog'&&(S.fogShape==='brush'||S.fogShape==='cells'))?'none':t==='token'?'pointer':'crosshair';
  }

  const SEGS=[];
  function segment(id){
    const sel=$(id);if(!sel||sel.dataset.seg)return;
    sel.dataset.seg='1';sel.style.display='none';
    const box=document.createElement('span');box.className='segs';
    box.setAttribute('role','group');
    if(sel.title)box.setAttribute('aria-label',sel.title);
    sel.parentNode.insertBefore(box,sel.nextSibling);
    const par={sel,box};SEGS.push(par);drawSegments(par);
  }
  function drawSegments({sel,box}){
    box.innerHTML='';
    for(const o of sel.options){
      if(o.hidden)continue;
      const b=document.createElement('button');
      b.type='button';b.textContent=o.textContent;
      b.setAttribute('aria-pressed',String(o.value===sel.value));
      b.classList.toggle('on',o.value===sel.value);
      b.onclick=()=>{
        if(sel.value===o.value)return;
        sel.value=o.value;
        sel.dispatchEvent(new Event('change'));
        drawAllSegments();
      };
      box.appendChild(b);
    }
  }
  function drawAllSegments(){for(const s of SEGS)drawSegments(s);}

  function syncCtxBar(){
    const t=S.tool;
    const show={
      pan:t==='pan',measure:MEASURE_TOOLS.includes(t),effect:t==='effect',fog:t==='fog',sel:t==='sel',
      calibrate:t==='calibrate',occlusion:t==='occlusion',token:t==='token',pointer:t==='pointer',
      clear:MEASURE_TOOLS.includes(t)
    };
    for(const k in show)$('grp-'+k).classList.toggle('on',show[k]);
    $('ctxbar').classList.toggle('empty',!Object.values(show).some(Boolean));
    $('wallWrap').style.visibility=(t==='measure'&&S.measureShape==='wall')?'visible':'hidden';
    $('brushWrap').style.visibility=(S.fogShape==='brush')?'visible':'hidden';
    const conPos=['measure','effect','occlusion','token'].includes(t);
    $('grp-pos').classList.toggle('on',conPos);
    $('selectedPosition').querySelector('option[value="token"]').hidden=t!=='effect';
    if(conPos)$('selectedPosition').value=snapFor(t);
    $('wallNew').classList.toggle('on',S.wallNew);
    $('fogHide').classList.toggle('on',S.fogMode==='hide');
    $('fogShow').classList.toggle('on',S.fogMode==='show');
    $('btnAnchor').classList.toggle('on',!!S.anchor);
    const railO=document.querySelector('#rail button[data-tool="anchor"]');
    if(railO)railO.classList.toggle('on',!!S.anchor||t==='anchor');
    if(t==='occlusion'){
      const list=walls();let segments=0,doors=0,oneWay=0;
      for(const w of list){
        segments+=segCount(w);
        for(const s of segmentsOf(w)){if(s.open)doors++;if(s.dir)oneWay++;}
      }
      $('wallCount').textContent=list.length+' walls · '+segments+' seg'
        +(doors?' · '+doors+' open':'')+(oneWay?' · '+oneWay+' one-way':'')
        +(S.selectedWalls.length?' · '+S.selectedWalls.length+' selected':'');
    }else $('wallCount').textContent='';
    drawAllSegments();
    if(t==='token')renderTokenSelector();
    const fxSel=S.selMulti.filter(x=>x.kind==='effect');
    const alreadyAnchored=fxSel.length>0&&fxSel.every(x=>x.pin);
    $('btnPin').style.display=fxSel.length?'':'none';
    $('btnPin').textContent=alreadyAnchored?'Unpin':
      (S.selTokens.length===1?'Pin to '+S.selTokens[0].character:'Pin to player…');
    const nSel=S.selMulti.length+S.selTokens.length;
    $('selName').textContent=nSel>1?nSel+' items selected':
      (S.selTokens.length===1?S.selTokens[0].character:
        (S.sel?(S.sel.name||shapeLabel(S.sel)||'Stroke'):'Nothing selected'));
    if(S.sel&&S.sel.kind==='effect'){
      $('fxBlend').value=S.sel.blend||'normal';
      $('fxAlpha').value=Math.round((S.sel.alpha!=null?S.sel.alpha:1)*100);
    }
  }

  function setTool(t){
    if(S.tool==='fog'&&t!=='fog')S.lasso=null;
    if(t!==S.tool){
      S.wallDraft=null;
      if(t!=='occlusion')clearSelectedWalls();
      if(t!=='sel'&&t!=='effect'){S.sel=null;S.selMulti=[];}
      if(t!=='sel')S.selTokens=[];
      if(t!=='token'&&t!=='sel')S.tokenSel=null;
      hideReadout();
    }
    closeMapMenu();cancelPinning(true);
    S.tool=t;
    showHint(t);
    document.querySelectorAll('#rail button').forEach(b=>b.classList.toggle('on',b.dataset.tool===t));
    $('btnCalibrate').classList.toggle('on',t==='calibrate');
    $('btnFrame').classList.toggle('on',t==='frame');
    toolCursor();syncCtxBar();draw();
  }

  document.querySelectorAll('#rail button').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));
  document.querySelector('#rail button[data-tool="anchor"]').onclick=()=>$('btnAnchor').click();
  document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x===b));
    document.querySelectorAll('.tabpane').forEach(p=>p.classList.toggle('on',p.id==='tab-'+b.dataset.tab));
    if(['frame','occlusion','token','calibrate','anchor','pointer'].includes(S.tool))setTool('pan');
    else{clearSelection();clearSelectedWalls();S.wallDraft=null;syncCtxBar();draw();}
  });

  const swBox=$('swatches');
  COLORS.forEach((c,i)=>{
    const b=document.createElement('button');
    b.className='sw'+(i===0?' on':'');b.style.background=c;
    b.onclick=()=>{S.color=c;document.querySelectorAll('.sw').forEach(x=>x.classList.remove('on'));b.classList.add('on');};
    swBox.appendChild(b);
  });
  const chipBox=$('fxchips');
  EFFECTS.forEach((fx,i)=>{
    const b=document.createElement('button');
    b.className='chip'+(i===0?' on':'');b.style.color=fx.color;
    b.innerHTML='<i style="background:'+fx.color+'"></i>'+fx.name;
    b.onclick=()=>{
      S.fxPreset=fx;S.animSel=null;CAT.sel=null;S.fxGeo=fx.geo;$('fxGeo').value=fx.geo;
      if(CAT.loaded)renderCatalog();
      document.querySelectorAll('#fxchips .chip').forEach(x=>x.classList.remove('on'));
      b.classList.add('on');setTool('effect');
    };
    chipBox.appendChild(b);
  });

  const pointerColor=$('pointerColor');
  pointerColor.value=PAL.point;
  pointerColor.oninput=e=>setPointerColor(e.currentTarget.value);
  $('resetPointerColor').onclick=resetPointerColor;

  for(const id of ['measureShape','fxGeo','fogShape'])segment(id);

  return {setTool,toolCursor,showHint,syncCtxBar,segment,drawAllSegments};
}
