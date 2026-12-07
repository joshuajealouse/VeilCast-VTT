import { CAMP, COLORS, EFFECTS, FADE, LIB, S, T } from './modules/state.js';
import { dist, s2w, w2s } from './modules/geometry.js';
import { registerServiceWorker } from './modules/service-worker.js';
import { StorageRepository } from './modules/storage.js';
import { EffectCatalog } from './modules/effect-catalog.js';
import { createRenderer } from './modules/renderer.js';
import { createBackupTools } from './modules/backup.js';
import { createShapeGeometry } from './modules/shape-geometry.js';
import { createAppStorage } from './modules/app-storage.js';
import { createUi } from './modules/ui.js';
import { createSceneLibrary } from './modules/scene-library.js';
import { createCampaignSystem } from './modules/campaigns.js';
import { createCombatSystem } from './modules/combat.js';
import { createTableView } from './modules/table-view.js';
import { bindLibraryTab } from './modules/library-tab.js';
import { bindEffectsTab } from './modules/effects-tab.js';
import { bindCombatTab } from './modules/combat-tab.js';
import { bindTableTab } from './modules/table-tab.js';
import { createHistorySystem } from './modules/history.js';
import { bindKeyboardController } from './modules/keyboard-controller.js';
import { bindPwaController } from './modules/pwa-controller.js';
import { startApp as startApplication } from './modules/app-startup.js';
import { createSelectionController } from './modules/selection-controller.js';
import { createContextBar } from './modules/context-bar.js';
import { createMapMenu } from './modules/map-menu.js';
import { bindAppMenus } from './modules/app-menus.js';
import { createOnboarding } from './modules/onboarding.js';
import { createEffectList } from './modules/effect-list.js';
import { bindMapInteraction } from './modules/map-interaction.js';
import { createWallSystem } from './modules/wall-system.js';
import { createTokenSystem } from './modules/token-system.js';
import { createVisionSystem } from './modules/vision-system.js';
import { createUvttImport } from './modules/uvtt-import.js';
import { createThemeController } from './modules/theme-controller.js';
import { createFogController } from './modules/fog-controller.js';
import { bindSelectionActions } from './modules/selection-actions.js';
import { bindMapToolControls } from './modules/map-tool-controls.js';
import { createPinningController } from './modules/pinning-controller.js';
import { createMapView } from './modules/map-view.js';

(() => {
"use strict";

const cv = document.getElementById('stage');
const ctx = cv.getContext('2d');
const hit = document.createElement('canvas').getContext('2d');
const readout = document.getElementById('readout');
const $ = id => document.getElementById(id);
let iniUid=1;
let renderer;
function draw(){ renderer.draw(); }
const dprMain = () => Math.min(window.devicePixelRatio||1, 2);

/* ============ palette ============ */
/* Canvas rendering cannot read CSS variables, and querying them for every stroke would
   be costly at 60fps across two windows. Resolve them here at startup and when the
   theme changes, never during drawing. */
const PAL = {};
const ui = createUi({ $, S, touchState, getPalette:()=>PAL });
const { toast, requestText, requestConfirm, openShortcuts, prepareFolding } = ui;
const { openMapMenu, closeMapMenu } = createMapMenu({ $, cv });


/* A theme is a :root[data-theme] block that only redefines tokens. Adding one means
   adding a block and a line here, without changing code. */
/* The default theme lives in :root without an attribute, so it needs no extra block. */
const THEMES = [
  {id:'ember',     name:'Ember',     note:'Warm amber over neutral greys, with the fog turned cool. The default.'},
  {id:'slate',     name:'Slate',     note:'Cold blues over near-black. The original look, tuned for a dark room.'},
  {id:'parchment', name:'Parchment', note:'Ink on cream for a lit room. The table screen stays dark either way.'}
];
const themeController=createThemeController({
  $,S,T,PAL,THEMES,touchState,resize:()=>resize(),tableOpen,draw
});
const {applyTheme,applyUI,setPointerColor,resetPointerColor}=themeController;

/* These are not theme tokens. The rule colors are chosen by the director for each
   measurement; effect colors describe the effect, and token colors distinguish players.
   Repainting them on a theme change would change their meaning. */
/* ============ state ============ */
/* active scene and its shortcuts */
const sc  = () => LIB.scenes[LIB.idx] || null;
const isMap = () => { const s=sc(); return !!s && s.type==='map'; };
const cal = () => { const s=sc(); return s && s.cal ? s.cal : {gridPx:50,unitVal:5,unitName:'ft',rule:'cheb'}; };
const shapes = () => { const s=sc(); return s && s.shapes ? s.shapes : []; };

/* ============ geometry and measurements ============ */
/* Tools without their own snap setting—pinning the origin or moving a handle—use the
   measurement setting they derive from. */
function snapFor(tool){
  if(tool==='effect')   return S.snap.effect;
  if(tool==='occlusion') return S.snap.occlusion;
  if(tool==='token')    return S.snap.token;
  return S.snap.measure;
}
function snapPoint(p, mode){
  const m = mode || snapFor(S.tool);
  const c=cal(), g=c.gridPx, ox=c.ox||0, oy=c.oy||0;
  /* Pin-to-token is another placement mode: snap to a nearby player instead of the grid.
     If there is no nearby player, leave the effect where it was dropped. */
  if(m==='token'){
    const j=nearbyToken(p);
    const t=j?tokenOf(j):null;
    return t ? {x:t.x, y:t.y} : p;
  }
  if(m==='none' || !g) return p;
  const rx=p.x-ox, ry=p.y-oy;
  if(m==='corner') return {x:Math.round(rx/g)*g+ox, y:Math.round(ry/g)*g+oy};
  return {x:(Math.floor(rx/g)+0.5)*g+ox, y:(Math.floor(ry/g)+0.5)*g+oy};
}
function measure(a,b){
  const c=cal(), g=c.gridPx||1;
  const dx=Math.abs(b.x-a.x)/g, dy=Math.abs(b.y-a.y)/g;
  let sq;
  if(c.rule==='euclid') sq=Math.hypot(dx,dy);
  else if(c.rule==='cheb') sq=Math.max(dx,dy);
  else { const lo=Math.min(dx,dy), hi=Math.max(dx,dy); sq=hi+Math.floor(lo/2); }
  return sq*c.unitVal;
}
function fmt(v){ return (Math.round(v*10)/10).toString()+' '+cal().unitName; }

/* ============ procedural textures ============ */
const PAT = new Map();
function patTile(kind,color,g){
  const t = Math.max(12, Math.round(g/2));
  const key = kind+'|'+color+'|'+t;
  if(PAT.has(key)) return PAT.get(key);
  const cn=document.createElement('canvas'); cn.width=t; cn.height=t;
  const x=cn.getContext('2d');
  x.strokeStyle=color; x.fillStyle=color; x.lineWidth=Math.max(1,t/16); x.lineCap='round';
  const dot=(px,py,r)=>{x.beginPath();x.arc(px,py,r,0,Math.PI*2);x.fill();};
  if(kind==='hatch'){ x.beginPath(); for(let i=-t;i<t*2;i+=t/3){ x.moveTo(i,0); x.lineTo(i+t,t);} x.stroke(); }
  else if(kind==='dots'){ dot(t*0.25,t*0.25,t/12); dot(t*0.75,t*0.75,t/12); dot(t*0.75,t*0.25,t/18); dot(t*0.25,t*0.75,t/18); }
  else if(kind==='waves'){ x.beginPath();
    for(const yy of [t*0.3,t*0.8]){ x.moveTo(0,yy); x.quadraticCurveTo(t*0.25,yy-t*0.16,t*0.5,yy); x.quadraticCurveTo(t*0.75,yy+t*0.16,t,yy); }
    x.stroke(); }
  else if(kind==='flame'){ x.beginPath();
    for(const [ox,oy,s] of [[t*0.28,t*0.72,0.9],[t*0.74,t*0.42,0.65]]){
      x.moveTo(ox,oy); x.quadraticCurveTo(ox-t*0.16*s,oy-t*0.22*s,ox,oy-t*0.44*s);
      x.quadraticCurveTo(ox+t*0.16*s,oy-t*0.22*s,ox,oy); }
    x.fill(); }
  else if(kind==='shard'){ x.beginPath();
    x.moveTo(t*0.5,t*0.08); x.lineTo(t*0.5,t*0.92); x.moveTo(t*0.18,t*0.3); x.lineTo(t*0.82,t*0.7);
    x.moveTo(t*0.82,t*0.3); x.lineTo(t*0.18,t*0.7); x.stroke(); }
  else if(kind==='noise'){ let s=7; const rnd=()=>{ s=(s*1103515245+12345)&0x7fffffff; return (s%1000)/1000; };
    for(let i=0;i<14;i++) dot(rnd()*t,rnd()*t,t/22); }
  else if(kind==='brick'){ x.beginPath();
    x.moveTo(0,t*0.5); x.lineTo(t,t*0.5); x.moveTo(0,0); x.lineTo(t,0);
    x.moveTo(t*0.5,0); x.lineTo(t*0.5,t*0.5); x.moveTo(0,t*0.5); x.lineTo(0,t); x.moveTo(t,t*0.5); x.lineTo(t,t);
    x.stroke(); }
  else if(kind==='rays'){ x.beginPath();
    for(const px of [t*0.2,t*0.5,t*0.8]){ x.moveTo(px,t*0.12); x.lineTo(px,t*0.88); } x.stroke(); }
  PAT.set(key,cn); return cn;
}



/* ============ animated effects (JB2A catalog) ============ */
const effectCatalog = new EffectCatalog({
  storage:{
    get:(store,key)=>dbGet(store,key),
    put:(store,value)=>dbPut(store,value),
    get ok(){ return DB.ok; }
  },
  getActiveScene:()=>sc(),
  getDraft:()=>S.draft,
  getSelectedEffect:()=>S.animSel,
  touchState,
  draw,
  setTool:(...args)=>setTool(...args),
  syncCtxBar:(...args)=>syncCtxBar(...args),
  toast,
  attachTip,
  onSelectEffect:(effect)=>{ S.animSel=effect; S.fxGeo=effect.g; }
});

const CAT = effectCatalog.catalog;
const ANIM = effectCatalog.animations;
function loadCatalog(){ return effectCatalog.load(); }
function anim(id){ return effectCatalog.anim(id); }
function releaseAnimation(id){ effectCatalog.release(id); }
function clearAnimations(){ effectCatalog.clearUnused(); }
function videoFrame(id){ return effectCatalog.videoFrame(id); }
function refreshAnimations(){ effectCatalog.refresh(); }
function filteredCatalog(){ return effectCatalog.filtered(); }
function markRecent(path){ effectCatalog.markRecent(path); }
function toggleFavorite(effect){ effectCatalog.toggleFavorite(effect); }
function renderCatalog(){ effectCatalog.render(); }

let wallSystem;
let pinningController;
const contextBar = createContextBar({
  $, S, CAT: effectCatalog.catalog, COLORS, EFFECTS, PAL, setPointerColor, resetPointerColor, cv,
  snapFor,
  walls:(...args)=>wallSystem.walls(...args),
  segCount:(...args)=>wallSystem.segCount(...args),
  segmentsOf:(...args)=>wallSystem.segmentsOf(...args),
  clearSelectedWalls:(...args)=>wallSystem.clearSelectedWalls(...args),
  clearSelection, closeMapMenu, cancelPinning,
  hideReadout, shapeLabel:(...args)=>shapeLabel(...args),
  renderTokenSelector:(...args)=>renderTokenSelector(...args),
  renderCatalog, draw
});
const { setTool, toolCursor, syncCtxBar, segment } = contextBar;
/* Drawn with the same geometry as the other effects. */
function drawAnim(c, view, dpr, s, cn, alpha){
  const gp = cal().gridPx || 50;
  c.save();
  c.setTransform(dpr*view.k,0,0,dpr*view.k, dpr*view.x, dpr*view.y);
  c.globalAlpha = alpha * (s.alpha!=null ? s.alpha : 1);
  if(s.blend && s.blend!=='normal') c.globalCompositeOperation = s.blend;
  c.imageSmoothingQuality='high';
  const rel = cn.height/cn.width;

  if(s.geo==='cone' || s.geo==='wall'){
    /* Directional catalog effects point to the right. */
    const L = dist(s.a,s.b)||1;
    const ang = Math.atan2(s.b.y-s.a.y, s.b.x-s.a.x);
    const W = L, H = W*rel;
    c.translate(s.a.x, s.a.y); c.rotate(ang);
    c.drawImage(cn, 0, -H/2, W, H);
  } else {
    const measure = s.geo==='area'
      ? 2*(Math.max(Math.abs(s.b.x-s.a.x), Math.abs(s.b.y-s.a.y))||1)
      : 2*(dist(s.a,s.b)||1);
    const W = measure, H = W*rel;
    c.translate(s.a.x, s.a.y);
    c.drawImage(cn, -W/2, -H/2, W, H);
  }
  c.restore();
  c.setTransform(dpr,0,0,dpr,0,0);
}

const shapeGeometry = createShapeGeometry({ $, dist, cal, measure, fmt });
const { shapePath, FILLED, polySquares, bbox, shapeLabel } = shapeGeometry;
pinningController=createPinningController({
  $,S,shapeLabel,players:()=>campaignSystem?.players?.()||[],
  tokenOf:(...args)=>tokenOf(...args),push:(...args)=>push(...args),
  touchScene,syncCtxBar,draw,toolCursor,toast
});

wallSystem = createWallSystem({
  S, PAL, sc, dist,
  push:(...args)=>push(...args),
  touchScene,
  recalculateVision:(...args)=>recalculateVision(...args),
  draw,
  syncCtxBar:(...args)=>syncCtxBar(...args),
  toast
});
let visionSystem;
let tokenSystem;
visionSystem=createVisionSystem({
  S,PAL,sc,dist,cal,players:()=>campaignSystem?.players?.()||[],wallSystem,touchFog
});
tokenSystem=createTokenSystem({
  S,PAL,sc,cal,dist,players:()=>campaignSystem?.players?.()||[],
  translateShape:(...args)=>translateShape(...args),touchFog,touchScene,
  updateVisionWhileMoving:(j,pos)=>visionSystem.updateVisionWhileMoving(j,pos,tokenSystem.tokenOf)
});
const {
  tokens,tokenOf,playerColor,initialsOf,visionRadius,moveToken,tokenAt,
  nearbyToken,dragAnchored,pinned,releaseAnchors,drawTokens
}=tokenSystem;
const {
  fogMode,mapSegments,rayHit,visiblePolygon,revealPolygon,revealToken
}=visionSystem;
function recalculateVision(){visionSystem.recalculateVision(tokenSystem.tokenOf);}
function updateVisionWhileMoving(j,pos){visionSystem.updateVisionWhileMoving(j,pos,tokenSystem.tokenOf);}
const fogController=createFogController({
  $,S,PAL,sc,cal,push,touchScene,touchFog,draw,toast,
  recalculateVision,players:()=>campaignSystem?.players?.()||[],tokenOf
});
const {stroke:fogStroke,rect:fogRect,cell:fogCell,poly:fogPoly,pintable:fogPintable}=fogController;

/* Occlusion wall helpers are provided by createWallSystem. */
function clearSelection(){S.sel=null;S.selMulti=[];S.selTokens=[];}
function cloneTokens(tokens){
  const copy={};
  for(const id in (tokens||{}))copy[id]={x:tokens[id].x,y:tokens[id].y};
  return copy;
}



function drawVision(c,view,dpr){
  visionSystem.drawVision(c,view,dpr,tokenSystem.tokenOf,tokenSystem.playerColor);
}

renderer = createRenderer({
  $, cv, ctx, S, T, PAL, sc, isMap, cal, shapes, players:()=>campaignSystem.players(), tokenOf, dist, w2s, shapePath, FILLED, bbox, shapeLabel, patTile, videoFrame, drawAnim,
  drawWalls:wallSystem.drawWalls, drawVision, drawTokens, tableScale, tableOpen, drawTable, turnIdx:(...args)=>combatSystem.turnIdx(...args),
  conditionIcon:(...args)=>combatSystem.conditionIcon(...args), dprMain
});
const { renderScene, drawInitiative } = renderer;
const mapView=createMapView({
  $,S,T,FADE,CAT,sc,cal,fmt,shapes,tableOpen:()=>tableOpen(),draw,
  refreshAnimations
});
const {resize,fitView,zoomAt,updateScaleBar}=mapView;

/* ============ view and framing ============ */


const DIRTY_STATE = {scene:false, fog:false, state:false, campaign:false};
function touchScene(){ DIRTY_STATE.scene=true; }
function touchFog(){ DIRTY_STATE.fog=true; }
function touchState(){ DIRTY_STATE.state=true; }
let renderFxList=()=>{};
let renderSteps=()=>{};

const appStorage = createAppStorage({
  StorageRepository, $, CAMP, LIB, S, T, PAL, CAT, sc, DIRTY_STATE,
  saveCampaign:()=>campaignSystem.saveCampaign()
});
const { storage, DB, dbOpen, dbPut, dbGet, dbDel, dbAll, migrateCampaignRecord, migrateSceneRecord, migrateStateRecord, migrateCombatant, loadAppState, loadCampaignState,
  blobFromCanvas, loadImage, loadBitmap, scaleCanvas, rotateImageQuarter, normalizeRotation, MAX_SIDE, MAX_THUMBNAIL, MAX_FOG, saveSceneMeta, createFog, saveFog, saveState, saveNotice, flush, loadScene, releaseScene, releaseOthers, updateSpacing } = appStorage;

const sceneLibrary = createSceneLibrary({
  $, S, CAMP, LIB, DB, T, loadBitmap, scaleCanvas, blobFromCanvas, rotateImageQuarter, normalizeRotation, createFog, saveFog, MAX_SIDE, MAX_THUMBNAIL, MAX_FOG, dbPut, dbDel, saveSceneMeta, updateSpacing, flush,
  clearSelection, clearSelectedWalls:wallSystem.clearSelectedWalls, loadScene, releaseOthers, clearAnimations, setBlack, fitView, renderFxList, syncCtxBar:(...args)=>syncCtxBar(...args), touchState, touchScene, requestConfirm, draw, renderSteps, fogMode, cal, sc, toast
});
const { addSceneFile, selectScene, reorderScene, renderLibrary, chooseImage, renderTray, showImage, hideImage, sceneOverlay, updateNoticeOverlay,
  deleteScene, renameScene, syncSceneInputs, rotateScene } = sceneLibrary;
let importUVTT;
importUVTT=createUvttImport({
  $,toast,addSceneFile,saveSceneMeta,syncSceneInputs,renderLibrary,
  recalculateVision,draw
}).importUVTT;
bindLibraryTab({
  $, S, CAMP, LIB, T, DB, dbGet, dbPut, dbDel, saveSceneMeta, sc, renderLibrary, selectScene,
  renameScene, rotateScene, addSceneFile, importUVTT, showImage, hideImage, releaseScene, draw,
  setBlack, requestConfirm, toast
});
bindEffectsTab({
  $, S, CAT, sc, touchState, touchScene, draw, clearAnimations, push, renderFxList,
  requestConfirm, toast, renderCatalog
});

/* History is initialized after campaign and combat systems are available below. */
let historySystem;
function push(kind){ return historySystem.push(kind); }
function redo(){ return historySystem.redo(); }
function undo(){ return historySystem.undo(); }

const effectList = createEffectList({
  $, S, sc, shapes, touchScene, clearAnimations,
  push:(...args)=>push(...args), draw
});
renderFxList=effectList.renderFxList;

/* ============ fog ============ */

/* ============ first steps ============ */
/* Accurate scale distinguishes this app, but depends on two values users may not know:
   grid calibration and monitor size. Without them, the whole table can be out of scale.
   The checklist updates itself and disappears when no longer needed. */
function calibrationMark(){
  return campaignScenes().some(x => x.type==='map' && x.cal && x.cal.calibrated);
}
/* Two dismissal levels: the close button hides help until the next campaign or reload;
   "Don't show this again" disables it permanently. Steps 1 and 2 are campaign-specific,
   so a new campaign restores them unless help was permanently disabled. */
let resetOnboarding=()=>{};
const campaignSystem = createCampaignSystem({
  $, S, CAMP, LIB, DB, DIRTY_STATE, T, PAL, dbPut, dbDel, loadCampaignState, flush,
  renderInitiativeList:(...args)=>combatSystem.renderInitiativeList(...args), renderLibrary, selectScene, draw, toast, touchState, requestConfirm, releaseScene, tokenOf,
  newInitiativeId:()=>iniUid++, onCreateCampaign:()=>resetOnboarding()
});
const { activeCampaign, players, playerById, saveCampaign, touchCampaign, createCampaign, switchCampaign, campaignScenes,
  renderCampaignSelector, renderTokenSelector, renderPlayers, renderEnemies, enemies, addToCombat, allToCombat, syncPlayer, longRest, undoLongRest, deleteCampaign,
  openPlayer, closePlayer, savePlayer, openEnemy, closeEnemy, enemySearch, openEnemyDocumentFilter, refreshEnemyDocuments,
  closeEnemyDocumentFilter, clearEnemyDocumentFilter, selectAllEnemyDocuments, saveEnemy } = campaignSystem;
const onboarding=createOnboarding({
  $, S, T, campaignScenes, calibrationMark, touchState, toast
});
renderSteps=onboarding.renderSteps;
resetOnboarding=onboarding.reset;
bindAppMenus({
  $, S, THEMES, applyTheme, applyUI, activeCampaign, touchCampaign,
  renderCampaignSelector, toast, requestText, deleteCampaign
});

/* Use a custom tooltip; the browser's native one is delayed and sometimes missing. */
function attachTip(el, text){
  el.addEventListener('mouseenter', ()=>{
    const t=$('tip');
    t.textContent=text; t.style.display='block';
    const r=el.getBoundingClientRect(), tw=t.offsetWidth;
    t.style.left=Math.max(6, Math.min(innerWidth-tw-6, r.left+r.width/2-tw/2))+'px';
    t.style.top=Math.max(6, r.top-t.offsetHeight-6)+'px';
  });
  el.addEventListener('mouseleave', ()=>{ $('tip').style.display='none'; });
  el.addEventListener('click', ()=>{ $('tip').style.display='none'; });
}

let combatSystem;
combatSystem = createCombatSystem({
  $, S, PAL, push, undo, draw, toast, touchState, syncPlayer, renderPlayers, attachTip,
  newInitiativeId:()=>iniUid++
});
const { CONDITIONS, CONDITION_MAP, conditionIcon, turnIdx, syncAll, renderInitiativeList,
  pushIniUndo, entryKey, clearEntry, nextTurn, openCombatant } = combatSystem;
bindCombatTab({
  $, S, draw, toast, touchState, pushIniUndo, renderInitiativeList, openCombatant,
  allToCombat, longRest, undoLongRest, closePlayer, savePlayer, openPlayer, closeEnemy, enemySearch, saveEnemy, openEnemy,
  openEnemyDocumentFilter, refreshEnemyDocuments, closeEnemyDocumentFilter, clearEnemyDocumentFilter, selectAllEnemyDocuments,
  switchCampaign, createCampaign, renderCampaignSelector, requestText, nextTurn,
  requestConfirm
});

const selectionController = createSelectionController({
  $, S, sc, cal, w2s, s2w, dist, shapePath, FILLED, hit,
  tokenAt, renderPlayers, push, syncCtxBar, clearSelection, draw,
  touchScene, renderFxList, toast
});
const { hitTest, handleAt, translateShape, selectionAtPoint, paste } = selectionController;

/* ============ selection ============ */
/* ============ table view ============ */
let tableViewSystem;
function tableOpen(){ return tableViewSystem.tableOpen(); }
function tableScale(){ return tableViewSystem.tableScale(); }
function drawTable(){ tableViewSystem.drawTable(); }
function setBlack(value){ tableViewSystem.setBlack(value); }
tableViewSystem = createTableView({
  $, S, T, PAL, FADE, cal, sc, sceneOverlay, renderScene, drawInitiative, draw, touchState, touchScene, renderSteps, toast, updateScaleBar
});
const { openTable, closeTable, sizeTable, autoDpi, updateTableInfo, applyFilter, nudgeTable, syncTableUI } = tableViewSystem;
bindTableTab({
  $, S, T, sc, s2w, touchState, touchScene, renderSteps, autoDpi, updateTableInfo,
  applyFilter, setTool, setBlack, openTable, closeTable, tableOpen, draw, cal, updateScaleBar
});
historySystem = createHistorySystem({
  S, sc, cloneWalls:wallSystem.cloneWalls, cloneTokens, clearSelection, clearSelectedWalls:wallSystem.clearSelectedWalls, recalculateVision,
  renderPlayers, syncCtxBar, touchScene, touchFog, draw, renderFxList, toast, syncAll,
  renderInitiativeList, syncHistory:(...args)=>syncHistory(...args)
});

/* ============ pinning ============ */
function startPinning(formas){return pinningController?.start(formas);}
function cancelPinning(silent){return pinningController?.cancel(silent);}
function finishPinning(j){return pinningController?.finish(j);}

/* ============ interaction ============ */
const interactionController=bindMapInteraction({
  $, cv, S, PAL, CAT, sc, s2w, cal, dist, bbox, shapeLabel,
  snapPoint, snapFor, zoomAt, draw, push, toast, setTool, syncCtxBar,
  toolCursor, openMapMenu, hideReadout, showReadout, selectionAtPoint,
  hitTest, wallAt:wallSystem.wallAt, vertexAt:wallSystem.vertexAt, selectWall:wallSystem.selectWall, selectSegment:wallSystem.selectSegment, clearSelectedWalls:wallSystem.clearSelectedWalls,
  insertVertex:wallSystem.insertVertex, closeWall:wallSystem.closeWall, fogStroke, fogCell, fogRect, fogPoly, fogMode,
  recalculateVision, moveToken, tokenAt, players, tokenOf, nearbyToken,
  finishPinning, renderPlayers, renderFxList, renderCatalog, renderSteps,
  updateScaleBar, translateShape, pinned, releaseAnchors, startPinning,
  paste, touchScene, fmt
});
const { evPos, closeLasso }=interactionController;

function showReadout(sp,t){
  if(!t){ hideReadout(); return; }
  readout.textContent=t; readout.style.display='block';
  readout.style.left=(sp.x+18)+'px'; readout.style.top=(sp.y-34)+'px';
  readout.style.color = S.tool==='calibrate' ? PAL.danger : (S.draft?S.draft.color:S.color);
}
function hideReadout(){ readout.style.display='none'; }

/* ============ controls ============ */
const selectionActions=bindSelectionActions({
  $,S,sc,cal,push,draw,touchScene,touchState,touchCampaign,clearSelection,
  syncCtxBar,renderFxList,renderPlayers,recalculateVision,tokens,tokenOf,
  releaseAnchors,toast,requestConfirm,wallSystem,undo,redo,setTool,toolCursor,startPinning
});
const {syncHistory,deleteSelection,deleteWalls}=selectionActions;
bindMapToolControls({
  $,S,sc,cal,players,tokenOf,touchState,touchCampaign,touchScene,draw,setTool,
  syncCtxBar,toolCursor,clearSelectedWalls:wallSystem.clearSelectedWalls,
  recalculateVision,renderPlayers,toast
});
fogController.setConfirm(async()=>{
  return requestConfirm('Reset exploration',
    'The whole map goes back under fog and everything explored so far is cleared. This can be undone.',
    'Reset',true);
});
fogController.bind();


createBackupTools({
  $, S, CAMP, LIB, T, DB, dbGet, dbPut, migrateCombatant, migrateSceneRecord, saveSceneMeta, applyFilter, createCampaign, renderCampaignSelector, renderPlayers, renderEnemies, players, enemies, activeCampaign, campaignScenes, touchCampaign, touchState, toast, addSceneFile, releaseScene, renderInitiativeList, flush, renderLibrary, selectScene, draw,
  setInitiativeId:value=>{iniUid=value;}
});

/* ============ keyboard ============ */
bindKeyboardController({
  $, S, T, LIB, CAT, sc, s2w, evPos, setTool, toolCursor, openShortcuts,
  clearSelection, clearSelectedWalls:wallSystem.clearSelectedWalls, closeMapMenu, cancelPinning, renderCatalog,
  hideReadout, syncCtxBar, draw, undo, redo, paste, closeLasso, closeWall:wallSystem.closeWall,
  deleteSelectedWalls:deleteWalls, setBlack, nextTurn, selectScene, entryKey, clearEntry,
  nudgeTable, toast
});
$('toggle').onclick=()=>$('panel').classList.remove('hidden');

/* ============ app integration ============ */
bindPwaController({ $, registerServiceWorker, toast });

startApplication({
  $, S, CAMP, LIB, T, CAT, setTool, resize, DB, dbOpen, loadAppState,
  prepareFolding, dbAll, migrateCampaignRecord, dbPut, createCampaign,
  migrateSceneRecord, renderCampaignSelector, loadCampaignState,
  renderPlayers, renderEnemies, renderLibrary, renderFxList, renderInitiativeList,
  campaignScenes, loadCatalog, selectScene, renderCatalog, draw,
  applyTheme, applyUI, setInitiativeId:value=>{iniUid=value;}
});
})();