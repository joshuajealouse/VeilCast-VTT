export function createThemeController({
  $, S, T, PAL, THEMES, touchState, resize, tableOpen, draw
}) {
  const camel=s=>s.replace(/-(\w)/g,(_,c)=>c.toUpperCase());
  const tokenTypes=[
    'ink','ink-deep','panel','panel-2','panel-3','field','line','text','text-soft','muted',
    'muted-2','measure','measure-soft','fog','fog-soft','danger','danger-soft','danger-2',
    'frame','frame-soft','point','point-accent','ring','ink-deep-rgb','measure-rgb','measure-soft-rgb',
    'fog-rgb','danger-rgb','frame-rgb','point-rgb','text-rgb','ink-rgb','line-rgb','ring-rgb'
  ];

  function readPalette(){
    const cs=getComputedStyle(document.documentElement);
    for(const name of tokenTypes){
      const value=cs.getPropertyValue('--'+name).trim();
      if(value)PAL[camel(name)]=value;
    }
    if(S.pointerColor)PAL.point=S.pointerColor;
    const pointerColor=$('pointerColor');
    if(pointerColor)pointerColor.value=PAL.point;
  }

  function setPointerColor(color){
    S.pointerColor=color;
    PAL.point=color;
    touchState();
    draw();
  }

  function resetPointerColor(){
    S.pointerColor=null;
    readPalette();
    touchState();
    draw();
  }

  function drawTableTheme(){
    if(!tableOpen()||!T.win.document.body)return;
    T.win.document.body.style.background=PAL.inkDeep;
    const tip=T.win.document.getElementById('tip');
    if(tip)tip.style.color=PAL.muted2;
  }

  function applyUI(f,save){
    const value=[0.85,1,1.15].includes(f)?f:1;
    S.ui=value;
    document.documentElement.style.setProperty('--ui',String(value));
    if(save)touchState();
    resize();
  }

  function applyTheme(id,save){
    const theme=THEMES.find(x=>x.id===id)||THEMES[0];
    if(theme===THEMES[0])delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme=theme.id;
    S.theme=theme.id;
    readPalette();
    const note=$('themeNote');
    if(note)note.textContent=theme.note||'';
    drawTableTheme();
    if(save)touchState();
    draw();
  }

  readPalette();
  return {readPalette,applyUI,applyTheme,drawTableTheme,setPointerColor,resetPointerColor};
}
