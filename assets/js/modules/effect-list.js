export function createEffectList({ $, S, sc, shapes, touchScene, clearAnimations, push, draw }) {
  function renderFxList(){
    touchScene();
    const box=$('effectList');
    box.innerHTML='';
    const fx=shapes().filter(s=>s.kind==='effect');
    fx.forEach(s=>{
      const row=document.createElement('div');
      row.className='fxrow';
      const dot=document.createElement('div');
      dot.className='dot';
      dot.style.background=s.color;
      const nm=document.createElement('div');
      nm.className='nm';
      nm.textContent=s.name;
      const eye=document.createElement('button');
      eye.textContent=s.hidden?'○':'●';
      eye.title='Show on table';
      eye.onclick=()=>{
        s.hidden=!s.hidden;
        renderFxList();
        draw();
      };
      const del=document.createElement('button');
      del.textContent='×';
      del.title='Remove';
      del.onclick=()=>{
        push('shapes');
        const a=sc().shapes;
        a.splice(a.indexOf(s),1);
        if(S.sel===s)S.sel=null;
        renderFxList();
        clearAnimations();
        draw();
      };
      row.onmouseenter=()=>{
        S.sel=s;
        draw();
      };
      row.append(dot,nm,eye,del);
      box.appendChild(row);
    });
    $('effectHint').style.display=fx.length?'none':'block';
  }
  return {renderFxList};
}
