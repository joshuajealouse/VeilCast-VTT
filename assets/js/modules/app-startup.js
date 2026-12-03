export async function startApp({
  $, S, CAMP, LIB, T, CAT,
  setTool, resize, DB, dbOpen, loadAppState, prepareFolding,
  dbAll, migrateCampaignRecord, dbPut, createCampaign,
  migrateSceneRecord, renderCampaignSelector, loadCampaignState,
  renderPlayers, renderEnemies, renderLibrary, renderFxList, renderInitiativeList,
  campaignScenes, loadCatalog, selectScene, renderCatalog, draw,
  applyTheme, applyUI, setInitiativeId
}) {
  setTool('pan');
  resize();

  try{
    DB.h=await dbOpen();
    DB.ok=true;
  }catch(err){
    const notice=$('notice');
    notice.style.display='block';
    notice.textContent=location.protocol==='file:'
      ? 'You are opening this file directly from disk. Browser storage is unavailable, so nothing you import will be saved. Please use the hosted version instead.'
      : 'Could not open browser storage. The session will work, but nothing will be saved.';
  }

  let previousState=null;
  if(DB.ok){
    previousState=await loadAppState();
    if(previousState&&Array.isArray(previousState.collapsedSections))
      S.collapsedSections=previousState.collapsedSections;
    if(previousState&&previousState.pointerColor)S.pointerColor=previousState.pointerColor;
    if(previousState&&previousState.theme)applyTheme(previousState.theme);
    if(previousState&&previousState.ui)applyUI(previousState.ui);
  }
  prepareFolding();

  if(!DB.ok){
    renderPlayers(); renderEnemies(); renderLibrary(); renderFxList(); renderInitiativeList();
    draw();
    return;
  }

  const storedCampaigns=await dbAll('camps');
  CAMP.list=storedCampaigns.map(migrateCampaignRecord);
  for(let i=0;i<storedCampaigns.length;i++){
    if(JSON.stringify(CAMP.list[i])!==JSON.stringify(storedCampaigns[i]))
      await dbPut('camps',CAMP.list[i]);
  }

  if(!CAMP.list.length){
    const c=await createCampaign('My campaign');
    CAMP.id=c.id;
  }else{
    const appState=previousState;
    CAMP.id=(appState&&appState.campaignId&&CAMP.list.some(c=>c.id===appState.campaignId))
      ? appState.campaignId:CAMP.list[0].id;
  }
  CAMP.list.forEach(c=>{if(!c.players)c.players=[]; if(!c.enemies)c.enemies=[];});
  renderCampaignSelector();

  const storedScenes=await dbAll('scenes');
  const recs=storedScenes.map(migrateSceneRecord);
  for(let i=0;i<storedScenes.length;i++){
    if(JSON.stringify(recs[i])!==JSON.stringify(storedScenes[i]))
      await dbPut('scenes',recs[i]);
  }
  recs.sort((a,b)=>(a.order||0)-(b.order||0));
  for(const r of recs){
    if(!r.campaignId){r.campaignId=CAMP.id;await dbPut('scenes',r);}
  }
  LIB.scenes=recs.map(r=>({...r,img:null,ready:false,thumbUrl:null,
    shapes:r.shapes||[],walls:r.walls||[],tokens:r.tokens||{},
    lights:r.lights||[],environment:r.environment||null,
    fogMode:r.fogMode||'manual',
    cal:r.cal||{gridPx:50,unitVal:5,unitName:'ft',rule:'cheb'}}));

  const stCamp=await loadCampaignState(CAMP.id);
  const st=(previousState||stCamp)?{...(previousState||{}),...(stCamp||{})}:null;
  if(st){
    if(st.ini){
      S.ini={...S.ini,...st.ini,selId:null,entry:null,undo:[]};
      S.ini.list=(S.ini.list||[]).map(m=>({temp:0,conditions:[],saves:[0,0,0,0,0,0],...m}));
      setInitiativeId(Math.max(1,...S.ini.list.map(m=>m.id||0),0)+1);
    }
    if(st.tableTokens){S.tableTokens=st.tableTokens;$('tableTokens').value=S.tableTokens;}
    S.stepsNever=!!st.stepsNever;
    if(st.snap)S.snap={...S.snap,...st.snap};
    if(st.theme)S.theme=st.theme;
    if(st.ui)S.ui=st.ui;
    if(st.fx){
      CAT.favorites=st.fx.favorites||[];
      CAT.recent=st.fx.recent||[];
      CAT.animationsActive=st.fx.animationsActive!==false;
      $('animOn').checked=CAT.animationsActive;
      if(CAT.loaded)renderCatalog();
    }
    if(st.table){
      T.dpi=st.table.dpi||T.dpi;
      T.cover=!!st.table.cover;
      T.bright=st.table.bright||1;
      T.contrast=st.table.contrast||1;
      $('dpiIn').value=T.dpi;
      $('diagIn').value=st.table.diag||27;
      $('galCover').checked=T.cover;
      $('brIn').value=Math.round(T.bright*100);
      $('coIn').value=Math.round(T.contrast*100);
      $('brLbl').textContent=Math.round(T.bright*100)+'%';
      $('coLbl').textContent=Math.round(T.contrast*100)+'%';
      if(st.table.hpMode){S.ini.hpMode=st.table.hpMode;$('iniHp').value=st.table.hpMode;}
      T.diagonalCalibrated=!!st.table.diagonalCalibrated;
      T.tableIsOpen=!!st.table.tableIsOpen;
    }
  }

  renderPlayers();renderEnemies();renderLibrary();renderFxList();renderInitiativeList();
  await loadCatalog();

  let i=st&&st.active?LIB.scenes.findIndex(x=>x.id===st.active):-1;
  if(i<0&&campaignScenes().length)i=LIB.scenes.indexOf(campaignScenes()[0]);
  if(i>=0)await selectScene(i);
  draw();
}
