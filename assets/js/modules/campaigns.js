import { getDocuments, getMonster } from './open5e.js';

export function createCampaignSystem({ $, S, CAMP, LIB, DB, DIRTY_STATE, T, PAL, dbPut, dbDel, loadCampaignState, flush, renderInitiativeList, renderLibrary, selectScene, draw, toast, touchState, requestConfirm, releaseScene, tokenOf, newInitiativeId, onCreateCampaign }) {
/* A campaign groups its scenes, players, and combat state. Player hit points belong to
   the campaign, so combat updates them directly without copies or later synchronization. */
const activeCampaign = () => CAMP.list.find(c=>c.id===CAMP.id) || null;
const players  = () => { const c=activeCampaign(); return c ? (c.players||(c.players=[])) : []; };
const playerById = id => players().find(j=>j.id===id) || null;
const enemies = () => { const c=activeCampaign(); return c ? (c.enemies||(c.enemies=[])) : []; };
let open5eDocuments=null;

async function saveCampaign(){
  const c=activeCampaign(); if(!c || !DB.ok) return;
  c.updated=Date.now();
  await dbPut('camps', {id:c.id, name:c.name, players:c.players||[], enemies:c.enemies||[], created:c.created, updated:c.updated});
}
function touchCampaign(){ DIRTY_STATE.campaign=true; }

async function createCampaign(name){
  const c={id:'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),
           name:name||'Untitled campaign', players:[], enemies:[], created:Date.now()};
  CAMP.list.push(c);
  onCreateCampaign();           // new campaign: make the help available again
  if(DB.ok) await dbPut('camps', {...c});
  return c;
}
async function switchCampaign(id){
  if(id===CAMP.id) return;
  await flush();
  CAMP.id=id;
  LIB.idx=-1; LIB.imgSel=null; S.sel=null; S.history=[];
  S.ini={...S.ini, list:[], turnId:null, selId:null, entry:null, undo:[]};
  const campaignState = await loadCampaignState(id);
  if(campaignState && campaignState.ini) S.ini={...S.ini, ...campaignState.ini, selId:null, entry:null, undo:[]};
  renderCampaignSelector(); renderPlayers(); renderEnemies(); renderInitiativeList(); renderLibrary();
  const scenes=campaignScenes();
  if(scenes.length){
    const i = campaignState && campaignState.active ? LIB.scenes.findIndex(x=>x.id===campaignState.active) : LIB.scenes.indexOf(scenes[0]);
    await selectScene(i>=0 ? i : LIB.scenes.indexOf(scenes[0]));
  } else {
    $('empty').style.display='flex'; $('brandInfo').textContent='no scene'; draw();
  }
  touchState();
}
const campaignScenes = () => LIB.scenes.filter(s=>s.campaignId===CAMP.id);

function renderCampaignSelector(){
  const sel=$('selectedCampaign'); sel.innerHTML='';
  CAMP.list.forEach(c=>{
    const o=document.createElement('option');
    o.value=c.id; o.textContent=c.name; if(c.id===CAMP.id) o.selected=true;
    sel.appendChild(o);
  });
}

/* --- campaign players --- */
let playerUid=1;
let enemyUid=1;
function renderTokenSelector(){
  const sel=$('playerTokenSelect'); if(!sel) return;
  const list=players();
  sel.innerHTML='';
  if(!list.length){
    const o=document.createElement('option'); o.textContent='(no players)'; sel.appendChild(o); return;
  }
  list.forEach(j=>{
    const o=document.createElement('option');
    o.value=j.id;
    o.textContent = j.character + (tokenOf(j) ? ' · on map' : ' · not placed');
    if(S.tokenSel===j) o.selected=true;
    sel.appendChild(o);
  });
  if(!S.tokenSel) S.tokenSel=list[0];
  $('tokenVision').value = S.tokenSel.vision!=null ? S.tokenSel.vision : 30;
}

function renderPlayers(){
  const box=$('playerList'); if(!box) return;
  box.innerHTML='';
  const list=players();
  list.forEach((j,i)=>{
    const row=document.createElement('div');
    const downed = j.hpMax>0 && j.hp<=0;
    row.className='ini'+(downed?' down':'');
    row.title='Edit player';
    const dot=document.createElement('div'); dot.className='dot'; dot.style.background=PAL.measure;
    const nm=document.createElement('div'); nm.className='nm';
    nm.textContent = j.character + (j.player ? ' · '+j.player : '');
    const hp=document.createElement('div'); hp.className='hp';
    hp.textContent = (j.hpMax>0 ? j.hp+'/'+j.hpMax+(j.temp>0?' +'+j.temp:'') : '—');
    const add=document.createElement('button'); add.className='ed'; add.textContent='＋';
    add.title='Add to combat';
    add.onclick=ev=>{ ev.stopPropagation(); addToCombat(j); };
    const ed=document.createElement('button'); ed.className='ed'; ed.textContent='✎';
    ed.onclick=ev=>{ ev.stopPropagation(); openPlayer(j); };
    const del=document.createElement('button'); del.className='x'; del.textContent='×';
    del.onclick=async ev=>{ ev.stopPropagation();
      if(!await requestConfirm('Remove player',
          j.character+' will be removed from this campaign, together with their hit points and token.',
          'Remove', true)) return;
      list.splice(i,1);
      S.ini.list=S.ini.list.filter(m=>m.pid!==j.id);
      touchCampaign(); renderPlayers(); renderInitiativeList(); draw(); };
    row.append(dot,nm,hp,add,ed,del);
    row.onclick=()=>openPlayer(j);
    box.appendChild(row);
  });
  $('playerHint').style.display = list.length ? 'none' : 'block';
}

function addToCombat(j){
  if(S.ini.list.some(m=>m.pid===j.id)){ toast(j.character+' is already in combat.'); return; }
  const m={id:newInitiativeId(), pid:j.id, name:j.character, init:10, type:'pj',
           hp:j.hp, hpMax:j.hpMax, temp:j.temp||0, conditions:[...(j.conditions||[])], saves:[...(j.saves||[0,0,0,0,0,0])]};
  S.ini.list.push(m);
  if(!S.ini.turnId) S.ini.turnId=m.id;
  renderInitiativeList(); draw();
  toast(j.character+' added. Set their initiative.');
}
function allToCombat(){
  players().forEach(j=>{ if(!S.ini.list.some(m=>m.pid===j.id)) addToCombat(j); });
}

/* Copy combat changes back to the campaign player. */
function syncPlayer(m){
  if(!m || !m.pid) return;
  const j=playerById(m.pid); if(!j) return;
  j.hp=m.hp; j.hpMax=m.hpMax; j.temp=m.temp||0;
  j.conditions=[...(m.conditions||[])]; j.saves=[...(m.saves||[0,0,0,0,0,0])];
  touchCampaign(); renderPlayers();
}
/* --- long rest --- */
let restBackup=null;
async function longRest(){
  const list=players();
  if(!list.length){ toast('No players in this campaign.'); return; }
  if(!await requestConfirm('Long rest',
      'Every character returns to full hit points, loses temporary HP and has their conditions removed. This can be undone.',
      'Rest')) return;
  restBackup = list.map(j=>({...j, conditions:[...(j.conditions||[])], saves:[...(j.saves||[0,0,0,0,0,0])]}));
  list.forEach(j=>{ j.hp=j.hpMax; j.temp=0; j.conditions=[]; j.saves=[0,0,0,0,0,0]; });
  S.ini.list.forEach(m=>{
    const j=m.pid?playerById(m.pid):null;
    if(j){ m.hp=j.hp; m.temp=0; m.conditions=[]; m.saves=[0,0,0,0,0,0]; }
  });
  $('btnUndoLongRest').style.display='block';
  touchCampaign(); renderPlayers(); renderInitiativeList(); draw();
  toast('Long rest applied.');
}
function undoLongRest(){
  if(!restBackup) return;
  const c=activeCampaign(); if(!c) return;
  c.players=restBackup; restBackup=null;
  S.ini.list.forEach(m=>{
    const j=m.pid?playerById(m.pid):null;
    if(j){ m.hp=j.hp; m.temp=j.temp||0; m.conditions=[...(j.conditions||[])]; m.saves=[...(j.saves||[0,0,0,0,0,0])]; }
  });
  $('btnUndoLongRest').style.display='none';
  touchCampaign(); renderPlayers(); renderInitiativeList(); draw();
  toast('Long rest undone.');
}

async function deleteCampaign(){
  const c=activeCampaign(); if(!c) return;
  if(CAMP.list.length<2){ toast('You cannot delete your only campaign.'); return; }
  const ok = await requestConfirm('Delete campaign',
    'This will remove all scenes in "'+c.name+'", their fog, effects and players. This cannot be undone.',
    'Delete', true);
  if(!ok) return;
  for(const s of LIB.scenes.filter(x=>x.campaignId===c.id)){
    if(s.thumbUrl) URL.revokeObjectURL(s.thumbUrl);
    releaseScene(s);
    if(DB.ok){ await dbDel('scenes',s.id); await dbDel('blobs',s.id+':img'); await dbDel('blobs',s.id+':fog'); }
  }
  LIB.scenes = LIB.scenes.filter(x=>x.campaignId!==c.id);
  CAMP.list = CAMP.list.filter(x=>x.id!==c.id);
  if(DB.ok){
    await dbDel('camps',c.id);
    await dbDel('state','campaign:'+c.id);
    await dbDel('state','camp:'+c.id);
  }
  CAMP.id=null;
  renderCampaignSelector();
  await switchCampaign(CAMP.list[0].id);
  toast('Campaign deleted.');
}

/* --- player dialog --- */
let playerTarget=null;
function openPlayer(j){
  playerTarget=j||null;
  $('playerTitle').textContent = j ? 'Edit player' : 'New player';
  $('playerCharacter').value = j ? j.character : '';
  $('playerName').value   = j ? (j.player||'') : '';
  $('playerClass').value     = j ? (j.cls||'') : '';
  $('playerLevel').value     = j ? (j.level||1) : 1;
  $('playerHp').value        = j ? j.hp : 10;
  $('playerMaxHp').value       = j ? j.hpMax : 10;
  $('playerTempHp').value      = j ? (j.temp||0) : 0;
  $('player').classList.remove('hide');
  setTimeout(()=>$('playerCharacter').focus(),30);
}
function closePlayer(){ $('player').classList.add('hide'); playerTarget=null; }
function savePlayer(){
  const character=($('playerCharacter').value||'').trim()||'Character';
  const data={
    character, player:($('playerName').value||'').trim(),
    cls:($('playerClass').value||'').trim(), level:parseInt($('playerLevel').value)||1,
    hpMax:Math.max(0,parseInt($('playerMaxHp').value)||0),
    hp:Math.max(0,parseInt($('playerHp').value)||0),
    temp:Math.max(0,parseInt($('playerTempHp').value)||0)
  };
  if(playerTarget){
    Object.assign(playerTarget, data);
    S.ini.list.forEach(m=>{ if(m.pid===playerTarget.id){
      m.name=data.character; m.hp=data.hp; m.hpMax=data.hpMax; m.temp=data.temp; } });
  } else {
    players().push({id:'j'+(playerUid++)+Date.now().toString(36), conditions:[], saves:[0,0,0,0,0,0],
                      vision:30, ...data});
  }
  closePlayer(); touchCampaign(); renderPlayers(); renderInitiativeList(); draw();
}

/* --- enemy dialog --- */
let enemyTarget=null;
function openEnemy(j){
  enemyTarget = j||null;
  $('enemyTitle').textContent = j? 'Edit enemy' : 'New enemy';
  $('enemyName').value = j? j.name : '';
  $('enemySearchResults').replaceChildren();
  $('enemyHp').value = j? (j.hp!=null ? j.hp : 10) : 10;
  $('enemyInitiative').value = j? (j.initiative!=null ? j.initiative : 0) : 0;
  $('enemy').classList.remove('hide');
  setTimeout(()=>$('enemyName').focus(),30);
}
function closeEnemy(){ $('enemy').classList.add('hide'); enemyTarget=null; }

async function enemySearch(){
  const name = $('enemyName').value.trim();
  const results = $('enemySearchResults');
  results.replaceChildren();
  if(!name) return;

  try{
    const monsters = await getMonster(name,S.open5eDocumentKeys);
    if(!monsters.length){
      const item=document.createElement('li');
      item.textContent='No matching creatures found.';
      results.append(item);
      return;
    }
    monsters.forEach(monster=>{
      const item=document.createElement('li');
      const button=document.createElement('button');
      button.type='button';
      const name=document.createElement('span');
      name.className='creature-name';
      name.textContent=monster.name;
      button.append(name);
      if(monster.document?.key){
        const source=document.createElement('span');
        source.className='creature-document';
        source.textContent=monster.document.key;
        source.title=monster.document.name||monster.document.key;
        button.append(source);
      }
      button.onclick=()=>{
        $('enemyName').value=monster.name;
        $('enemyHp').value=monster.hp;
        $('enemyInitiative').value=monster.initiative;
        results.replaceChildren();
      };
      item.append(button);
      results.append(item);
    });
  }catch(error){
    console.error('Could not search Open5e creatures.',error);
    toast('Could not search Open5e. Check your connection.');
  }
}
function renderEnemyDocumentOptions(){
  const list=$('enemyDocumentList');
  list.replaceChildren();
  open5eDocuments.forEach(doc=>{
    const label=document.createElement('label');
    label.className='document-option';
    const checkbox=document.createElement('input');
    checkbox.type='checkbox';
    checkbox.dataset.documentKey=doc.key;
    checkbox.checked=S.open5eDocumentKeys.includes(doc.key);
    checkbox.onchange=()=>{
      const selected=new Set(S.open5eDocumentKeys);
      if(checkbox.checked) selected.add(doc.key);
      else selected.delete(doc.key);
      S.open5eDocumentKeys=[...selected];
      updateEnemyDocumentStatus();
    };
    const name=document.createElement('span');
    name.textContent=doc.name||doc.key;
    const key=document.createElement('small');
    key.textContent=doc.key;
    label.append(checkbox,name,key);
    list.append(label);
  });
  updateEnemyDocumentStatus();
}
function updateEnemyDocumentStatus(){
  if(open5eDocuments && !open5eDocuments.length){
    $('enemyDocFilterStatus').textContent='No Open5e documents are available.';
    return;
  }
  const count=S.open5eDocumentKeys.length;
  $('enemyDocFilterStatus').textContent=count
    ? count+' document'+(count===1?'':'s')+' selected.'
    : 'No documents selected means results from all sources.';
}
async function loadEnemyDocuments(refresh=false){
  $('enemyDocFilterStatus').textContent='Loading Open5e documents…';
  $('enemyDocFilterAll').disabled=true;
  $('enemyDocFilterNone').disabled=true;
  $('enemyDocFilterRefresh').disabled=true;
  $('enemyDocumentList').replaceChildren();

  try{
    if(refresh || !open5eDocuments) open5eDocuments=await getDocuments();
    const availableKeys=new Set(open5eDocuments.map(doc=>doc.key));
    S.open5eDocumentKeys=S.open5eDocumentKeys.filter(key=>availableKeys.has(key));
    const hasDocuments=open5eDocuments.length>0;
    $('enemyDocFilterAll').disabled=!hasDocuments;
    $('enemyDocFilterNone').disabled=!hasDocuments;
    if(!open5eDocuments.length) $('enemyDocFilterStatus').textContent='No Open5e documents are available.';
    renderEnemyDocumentOptions();
  }catch(error){
    console.error(refresh?'Could not refresh Open5e documents.':'Could not load Open5e documents.',error);
    $('enemyDocFilterStatus').textContent='Could not load Open5e documents. Check your connection.';
    toast('Could not '+(refresh?'refresh':'load')+' Open5e documents. Check your connection.');
    if(open5eDocuments){
      $('enemyDocFilterAll').disabled=!open5eDocuments.length;
      $('enemyDocFilterNone').disabled=!open5eDocuments.length;
      renderEnemyDocumentOptions();
      $('enemyDocFilterStatus').textContent='Refresh failed; showing the previously loaded list.';
    }
  }finally{
    $('enemyDocFilterRefresh').disabled=false;
  }
}
async function openEnemyDocumentFilter(){
  $('enemyDocFilterDialog').classList.remove('hide');
  setTimeout(()=>$('enemyDocFilterDone').focus(),30);
  await loadEnemyDocuments();
}
async function refreshEnemyDocuments(){
  await loadEnemyDocuments(true);
}
function closeEnemyDocumentFilter(){
  $('enemyDocFilterDialog').classList.add('hide');
  $('enemyDocFilter').focus();
}
function clearEnemyDocumentFilter(){
  S.open5eDocumentKeys=[];
  if(open5eDocuments) renderEnemyDocumentOptions();
}
function selectAllEnemyDocuments(){
  S.open5eDocumentKeys=open5eDocuments ? open5eDocuments.map(doc=>doc.key) : [];
  if(open5eDocuments) renderEnemyDocumentOptions();
}
function saveEnemy(){
  const name = ($('enemyName').value||'').trim()||'Enemy';
  const data={
    name,
    hp:Math.max(0,parseInt($('enemyHp').value)||0),
    initiative:parseInt($('enemyInitiative').value)||0,
  };
  if(enemyTarget){
    Object.assign(enemyTarget,data);
  } else {
    enemies().push({
      id:'e'+(enemyUid++)+Date.now().toString(36),
      ...data
    });
  }
  closeEnemy(); touchCampaign(); renderEnemies(); renderInitiativeList(); draw();
}

function renderEnemies(){
  const box=$('enemyList'); if(!box) return;
  box.innerHTML='';
  const list=enemies();
  list.forEach((j,i)=>{
    const row=document.createElement('div');
    row.className='ini';
    row.title='Edit enemy';
    const dot=document.createElement('div'); dot.className='dot'; dot.style.background=PAL.enemy||PAL.measure;
    const nm=document.createElement('div'); nm.className='nm';
    nm.textContent=j.name;
    const hp=document.createElement('div'); hp.className='hp';
    hp.textContent=j.hp+' HP';
    const add=document.createElement('button'); add.className='ed'; add.textContent='＋';
    add.title='Add to combat';
    add.onclick=ev=>{ ev.stopPropagation(); addEnemyToCombat(j); };
    const ed=document.createElement('button'); ed.className='ed'; ed.textContent='✎';
    ed.title='Edit enemy';
    ed.onclick=ev=>{ ev.stopPropagation(); openEnemy(j); };
    const del=document.createElement('button'); del.className='x'; del.textContent='×';
    del.title='Delete enemy';
    del.onclick=async ev=>{
      ev.stopPropagation();
      if(!await requestConfirm('Remove enemy',
          j.name+' will be removed from this campaign. Existing initiative entries will remain.',
          'Remove', true)) return;
      list.splice(i,1);
      touchCampaign(); renderEnemies(); renderInitiativeList(); draw();
    };
    row.append(dot,nm,hp,add,ed,del);
    row.onclick=()=>openEnemy(j);
    box.appendChild(row);
  });
  $('enemyHint').style.display=list.length?'none':'block';
}

function nextEnemyName(j){
  const copies=S.ini.list.filter(m=>m.eid===j.id);
  return copies.length ? j.name+' '+(copies.length+1) : j.name;
}

function addEnemyToCombat(j){
  const roll=Math.floor(Math.random()*20)+1;
  const init=roll+(parseInt(j.initiative)||0);
  const name=nextEnemyName(j);
  const m={
    id:newInitiativeId(), eid:j.id, name, init,
    hp:j.hp, hpMax:j.hp, temp:0, type:'enemy',
    conditions:[], saves:[0,0,0,0,0,0]
  };
  S.ini.list.push(m);
  if(!S.ini.turnId) S.ini.turnId=m.id;
  renderInitiativeList(); draw();
  toast(name+' added with initiative '+init+' ('+roll+' + '+(j.initiative||0)+').');
}

  return { activeCampaign, players, enemies, playerById, saveCampaign, touchCampaign, createCampaign, switchCampaign, campaignScenes, renderCampaignSelector, renderTokenSelector, renderPlayers, renderEnemies, addToCombat, addEnemyToCombat, allToCombat, syncPlayer, longRest, undoLongRest, deleteCampaign, openPlayer, closePlayer, savePlayer, openEnemy, closeEnemy, enemySearch, openEnemyDocumentFilter, refreshEnemyDocuments, closeEnemyDocumentFilter, clearEnemyDocumentFilter, selectAllEnemyDocuments, saveEnemy};
}
