export function createOnboarding({ $, S, T, campaignScenes, calibrationMark, touchState, toast }) {
  let hidden=false;

  function renderSteps(){
    const box=$('onboard');
    const steps=[
      {ok:campaignScenes().some(x=>x.type==='map'),
       t:'Add a map',d:'Any image works, or a .uvtt file with its walls already in it.'},
      {ok:calibrationMark(),
       t:'Calibrate a square',d:'Press K and drag across one square of the map, so the app knows how big a square is.'},
      {ok:!!T.diagonalCalibrated,
       t:'Set your monitor size',d:'In the Table tab, enter the diagonal of the screen lying on the table.'},
      {ok:!!T.tableIsOpen,
       t:'Open the table view',d:'Drag it to that screen and click it for full screen.'}
    ];
    const visible=!(S.stepsNever||hidden||steps.every(p=>p.ok));
    const eco=$('emptySteps');
    if(eco)eco.style.display=visible?'block':'none';
    if(!visible){box.classList.remove('on');return;}
    box.classList.add('on');
    const ol=$('steps');ol.innerHTML='';
    let firstPending=true;
    for(const p of steps){
      const li=document.createElement('li');
      li.className=p.ok?'ok':(firstPending?'now':'');
      if(!p.ok)firstPending=false;
      const b=document.createElement('b');b.textContent=p.t;
      const d=document.createElement('span');d.textContent=p.d;
      li.append(b,d);ol.appendChild(li);
    }
  }

  $('onboardClose').onclick=()=>{
    hidden=true;
    renderSteps();
  };
  $('onboardNever').onclick=()=>{
    S.stepsNever=true;
    touchState();
    renderSteps();
    toast('Getting started hidden. It comes back if you start a new campaign from scratch… unless you keep this off.');
  };

  function reset(){hidden=false;}
  return {renderSteps,reset};
}
