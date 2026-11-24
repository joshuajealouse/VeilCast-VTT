export function createMapMenu({ $, cv }) {
  function closeMapMenu(){
    const m=$('mapMenu');
    if(!m.classList.contains('hide')) {
      m.classList.add('hide');
      cv.focus?.();
    }
  }

  function openMapMenu(sp,title,items){
    const m=$('mapMenu');
    m.innerHTML='';
    if(title){
      const c=document.createElement('div');
      c.className='header';
      c.textContent=title;
      m.appendChild(c);
    }
    for(const it of items){
      if(it==='-'){
        const s=document.createElement('div');
        s.className='sepm';
        m.appendChild(s);
        continue;
      }
      const b=document.createElement('button');
      b.type='button';
      b.setAttribute('role','menuitem');
      b.textContent=it.label;
      if(it.danger)b.className='danger';
      b.onclick=()=>{
        closeMapMenu();
        it.action();
      };
      m.appendChild(b);
    }
    m.classList.remove('hide');
    const r=m.getBoundingClientRect();
    m.style.left=Math.max(6,Math.min(sp.x,innerWidth-r.width-8))+'px';
    m.style.top=Math.max(6,Math.min(sp.y,innerHeight-r.height-8))+'px';
    const first=m.querySelector('button');
    if(first)first.focus();
  }

  $('mapMenu').addEventListener('keydown',e=>{
    e.stopPropagation();
    const bs=[...$('mapMenu').querySelectorAll('button')];
    const i=bs.indexOf(document.activeElement);
    if(e.key==='Escape'){closeMapMenu();e.preventDefault();}
    else if(e.key==='ArrowDown'){bs[(i+1)%bs.length]?.focus();e.preventDefault();}
    else if(e.key==='ArrowUp'){bs[(i-1+bs.length)%bs.length]?.focus();e.preventDefault();}
  });
  addEventListener('pointerdown',e=>{
    if(!$('mapMenu').contains(e.target))closeMapMenu();
  },true);
  addEventListener('wheel',closeMapMenu,{passive:true});

  return {openMapMenu,closeMapMenu};
}
