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
const TOKEN_TYPES = ['ink','ink-deep','panel','panel-2','panel-3','field','line','text',
  'text-soft','muted','muted-2','measure','measure-soft','fog','fog-soft','danger',
  'danger-soft','danger-2','frame','frame-soft','point','ring',
  /* Separate channels for translucent canvas strokes. */
  'ink-deep-rgb','measure-rgb','measure-soft-rgb','fog-rgb','danger-rgb','frame-rgb','point-rgb','text-rgb','ink-rgb','line-rgb','ring-rgb'];
const PAL = {};
const camel = s => s.replace(/-(\w)/g, (_,c)=>c.toUpperCase());
function readPalette(){
  const cs = getComputedStyle(document.documentElement);
  for(const f of TOKEN_TYPES){
    const v = cs.getPropertyValue('--'+f).trim();
    if(v) PAL[camel(f)] = v;
  }
}
readPalette();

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
function applyUI(f, save){
  const v = [0.85,1,1.15].includes(f) ? f : 1;
  S.ui=v;
  document.documentElement.style.setProperty('--ui', String(v));
  if(save) touchState();
  resize();
}
function applyTheme(id, save){
  const t = THEMES.find(x=>x.id===id) || THEMES[0];
  /* The default theme already lives in :root and needs no attribute or additional block. */
  if(t===THEMES[0]) delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t.id;
  S.theme = t.id;
  readPalette();
  const note=$('themeNote'); if(note) note.textContent=t.note||'';
  drawTableTheme();
  if(save) touchState();
  draw();
}
/* The table window writes its stylesheet only once when opened. If the theme changes
   later, repaint its background or players will keep seeing the previous theme. */
function drawTableTheme(){
  if(!tableOpen() || !T.win.document.body) return;
  T.win.document.body.style.background = PAL.inkDeep;
  const tip=T.win.document.getElementById('tip');
  if(tip) tip.style.color = PAL.muted2;
}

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
const contextBar = createContextBar({
  $, S, CAT: effectCatalog.catalog, COLORS, EFFECTS, cv,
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

/* ============ occlusion: walls that block vision ============ */
/* Store walls per scene as vertices in map-pixel coordinates, matching the UVTT
   objects_line_of_sight field so imported and hand-drawn walls can coexist. */
const walls = () => { const s=sc(); return s ? (s.walls || (s.walls=[])) : []; };

/* A wall is a chain of segments: segment i runs from vertex i to i+1, and the final
   segment of a closed polygon returns to the first vertex. Mark doors per segment so
   a single hallway wall can open at just one segment. */
const segCount = w => { const n=w.pts.length; return n<2 ? 0 : (w.closed && n>2 ? n : n-1); };
const segPts   = (w,i) => [w.pts[i], w.pts[(i+1) % w.pts.length]];

/* Each segment stores its state: "open" marks a door, and "dir" specifies which side
   it blocks (0 for both, +1 or -1 for one). Populate this on first access, migrating
   either the older "open" index list or the earlier wall-wide "open" flag. This also
   handles saved walls and UVTT portals. */
function segmentsOf(w){
  const n = segCount(w);
  if(!Array.isArray(w.segs)){
    const open = Array.isArray(w.open) ? w.open
                   : (w.open ? Array.from({length:n},(_,i)=>i) : []);
    w.segs = Array.from({length:n}, (_,i)=>({open: open.includes(i), dir:0}));
    delete w.open; delete w.open;
  }
  /* Preserve matching indices if the vertex count changes. */
  if(w.segs.length !== n){
    const previous = w.segs;
    w.segs = Array.from({length:n}, (_,i)=>previous[i] || {open:false, dir:0});
  }
  return w.segs;
}
const segmentOpen = (w,i) => { const t=segmentsOf(w)[i]; return !!(t && t.open); };
const segDir     = (w,i) => { const t=segmentsOf(w)[i]; return t ? (t.dir||0) : 0; };

function distancePointToSegment(p, a, b){
  const dx=b.x-a.x, dy=b.y-a.y;
  const l2=dx*dx+dy*dy;
  if(l2===0) return dist(p,a);
  let t=((p.x-a.x)*dx+(p.y-a.y)*dy)/l2;
  t=Math.max(0,Math.min(1,t));
  return Math.hypot(p.x-(a.x+t*dx), p.y-(a.y+t*dy));
}
/* Return the specific segment that was hit, not just its wall. */
function wallAt(wp, tol){
  const list=walls();
  for(let k=list.length-1;k>=0;k--){
    const w=list[k], n=segCount(w);
    for(let i=0;i<n;i++){
      const [a,b]=segPts(w,i);
      if(distancePointToSegment(wp,a,b)<=tol) return {wall:w, seg:i};
    }
  }
  return null;
}
function vertexAt(wp, tol){
  for(const w of walls())
    for(let i=0;i<w.pts.length;i++)
      if(dist(wp,w.pts[i])<=tol) return {wall:w, i};
  return null;
}
/* Insert a vertex into a segment and return its index. Splitting a segment shifts later
   indices, so split the state list too. Both halves inherit the original segment's door
   and direction settings. */
/* Occlusion selection is a list of {wall, seg} segments. It commonly includes several
   at once, such as a hallway or all sides of a room; a single segment is a one-item list. */
const selectedSegment   = (w,i) => S.selectedWalls.some(t=>t.wall===w && t.seg===i);
const selectedWall = w => S.selectedWalls.some(t=>t.wall===w);
const selectedWalls = () => [...new Set(S.selectedWalls.map(t=>t.wall))];
function clearSelectedWalls(){ S.selectedWalls=[]; }
/* Shapes and tokens are released together because they form one selection, even though
   they live in separate lists, like wall segments. */
function clearSelection(){ S.sel=null; S.selMulti=[]; S.selTokens=[]; }
/* Copy positions individually so the snapshot does not share objects with the scene;
   otherwise moving a token would also rewrite the history. */
function cloneTokens(t){
  const o={};
  for(const k in (t||{})) o[k]={x:t[k].x, y:t[k].y};
  return o;
}
/* A cheap wall-state fingerprint that changes when a vertex moves, a door opens, or a
   direction reverses. Computing it is far cheaper than recasting rays and avoids
   manually invalidating the cache wherever walls change. */
function wallFootprint(){
  let h=0;
  for(const w of walls()){
    h = (h*31 + w.pts.length + (w.closed?1:0))|0;
    for(const p of w.pts) h = (h*31 + Math.round(p.x*4)*7 + Math.round(p.y*4))|0;
    if(Array.isArray(w.segs))
      for(const t of w.segs) h = (h*31 + (t.open?1:0) + (t.dir||0)*3)|0;
  }
  return h;
}
function selectSegment(w,i,sumar){
  if(!sumar){ S.selectedWalls=[{wall:w, seg:i}]; return; }
  const k=S.selectedWalls.findIndex(t=>t.wall===w && t.seg===i);
  if(k<0) S.selectedWalls.push({wall:w, seg:i}); else S.selectedWalls.splice(k,1);
}
function selectWall(w){
  S.selectedWalls = Array.from({length:segCount(w)}, (_,i)=>({wall:w, seg:i}));
}

/* Deep-copy walls, including points and per-segment state. This is small compared with a
   fog snapshot, so it fits in history without special handling. */
function cloneWalls(list){
  return (list||[]).map(w=>{
    const c={...w, pts:w.pts.map(p=>({...p}))};
    if(Array.isArray(w.segs)) c.segs=w.segs.map(t=>({...t}));
    return c;
  });
}

function insertVertex(w, seg, p){
  const t = segmentsOf(w)[seg];                      // migrate before changing anything
  if(!t) return null;
  const inherited = {open:t.open, dir:t.dir};
  w.pts.splice(seg+1, 0, p);
  w.segs.splice(seg+1, 0, inherited);
  return seg+1;
}

function closeWall(){
  const d=S.wallDraft;
  if(!d || d.pts.length<2){ S.wallDraft=null; draw(); return; }
  push('walls');
  walls().push({pts:d.pts, closed: d.mode==='polygon' && d.pts.length>2, segs:[]});
  S.wallDraft=null; touchScene(); recalculateVision(); draw(); syncCtxBar();
  toast('Wall added. '+walls().length+' in this scene.');
}
function drawWalls(c, view, dpr, o){
  const list=walls();
  const d=S.wallDraft;
  if(!list.length && !d) return;
  c.save();
  c.setTransform(dpr*view.k,0,0,dpr*view.k, dpr*view.x, dpr*view.y);
  c.lineCap='round'; c.lineJoin='round';

  /* Draw each segment separately so an open door can be distinguished from the rest of
     its wall. */
  for(const w of list){
    const nSeg = segCount(w);
    for(let i=0;i<nSeg;i++){
      const [a,b] = segPts(w,i);
      const open = segmentOpen(w,i);
      const sel = selectedSegment(w,i);
      c.beginPath();
      c.moveTo(a.x,a.y); c.lineTo(b.x,b.y);
      c.strokeStyle = open ? 'rgba('+PAL.frameRgb+',.85)'
        : sel ? PAL.measure : (S.wallsOnly ? 'rgba('+PAL.measureSoftRgb+',.95)' : 'rgba('+PAL.measureSoftRgb+',.55)');
      c.lineWidth = (sel?3.4:2.2)/view.k;
      if(open) c.setLineDash([9/view.k,7/view.k]);
      c.stroke();
      c.setLineDash([]);

      /* A one-way segment has short marks on its blocked side. The normal (-sy, sx) points
         toward the positive side, and dir selects which side. */
      const d = segDir(w,i);
      if(d){
        const sx=b.x-a.x, sy=b.y-a.y, L=Math.hypot(sx,sy)||1;
        const nx=(-sy/L)*d, ny=(sx/L)*d, largo=7/view.k;
        c.beginPath();
        for(const f of [0.25,0.5,0.75]){
          const px=a.x+sx*f, py=a.y+sy*f;
          c.moveTo(px,py); c.lineTo(px+nx*largo, py+ny*largo);
        }
        c.strokeStyle = open ? 'rgba('+PAL.frameRgb+',.9)' : 'rgba('+PAL.fogRgb+',.95)';
        c.lineWidth = 1.6/view.k;
        c.stroke();
      }
    }
    if(S.tool==='occlusion'){
      c.fillStyle = selectedWall(w) ? PAL.measure : 'rgba('+PAL.measureSoftRgb+',.8)';
      for(const p of w.pts){ c.beginPath(); c.arc(p.x,p.y,3.4/view.k,0,Math.PI*2); c.fill(); }
    }
  }

  if(d && d.pts.length){
    c.beginPath();
    c.moveTo(d.pts[0].x, d.pts[0].y);
    for(let i=1;i<d.pts.length;i++) c.lineTo(d.pts[i].x, d.pts[i].y);
    if(S.cursorWorld) c.lineTo(S.cursorWorld.x, S.cursorWorld.y);
    c.strokeStyle=PAL.frame; c.lineWidth=2.4/view.k;
    c.setLineDash([7/view.k,5/view.k]); c.stroke(); c.setLineDash([]);
    c.fillStyle=PAL.frame;
    for(const p of d.pts){ c.beginPath(); c.arc(p.x,p.y,3.6/view.k,0,Math.PI*2); c.fill(); }
  }
  c.restore();
  c.setTransform(dpr,0,0,dpr,0,0);
}



function drawLights(c,view,dpr){
  const s=sc();if(!s||!s.lights||!s.lights.length||!S.showLights)return;
  c.save();c.setTransform(dpr*view.k,0,0,dpr*view.k,dpr*view.x,dpr*view.y);
  for(const l of s.lights){
    const col='#'+String(l.color).slice(-6);
    c.beginPath();c.arc(l.x,l.y,Math.max(l.range,4),0,Math.PI*2);
    c.strokeStyle=col+'44';c.lineWidth=1.2/view.k;
    c.setLineDash([6/view.k,5/view.k]);c.stroke();c.setLineDash([]);
    c.beginPath();c.arc(l.x,l.y,(cal().gridPx||50)*0.12,0,Math.PI*2);
    c.fillStyle=col+'CC';c.fill();
  }
  c.restore();c.setTransform(dpr,0,0,dpr,0,0);
}
function drawVision(c,view,dpr){
  visionSystem.drawVision(c,view,dpr,tokenSystem.tokenOf,tokenSystem.playerColor);
}

renderer = createRenderer({
  $, cv, ctx, S, T, PAL, sc, isMap, cal, shapes, players:()=>campaignSystem.players(), tokenOf, dist, w2s, shapePath, FILLED, bbox, shapeLabel, patTile, videoFrame, drawAnim,
  drawWalls:wallSystem.drawWalls, drawLights, drawVision, drawTokens, tableScale, tableOpen, drawTable, turnIdx:(...args)=>combatSystem.turnIdx(...args),
  conditionIcon:(...args)=>combatSystem.conditionIcon(...args), dprMain
});
const { renderScene, drawInitiative } = renderer;

/* ============ view and framing ============ */
function resize(){
  const dpr=dprMain();
  cv.width=Math.round(innerWidth*dpr); cv.height=Math.round(innerHeight*dpr);
  cv.style.width=innerWidth+'px'; cv.style.height=innerHeight+'px';
  ctx.setTransform(dpr,0,0,dpr,0,0);
  draw();
}
addEventListener('resize', resize);

function fitView(){
  const s=sc(); if(!s || !s.ready) return;
  const k=Math.min(innerWidth/s.w, innerHeight/s.h)*0.94;
  S.view={k, x:(innerWidth-s.w*k)/2, y:(innerHeight-s.h*k)/2};
  draw(); updateScaleBar();
}
function zoomAt(cx,cy,f){
  const k2=Math.max(0.05,Math.min(20,S.view.k*f)), r=k2/S.view.k;
  S.view.x=cx-(cx-S.view.x)*r; S.view.y=cy-(cy-S.view.y)*r; S.view.k=k2;
  draw(); updateScaleBar();
}
function updateScaleBar(){
  const s=sc();
  const thereIs = s && s.type==='map';
  $('scalebar').style.visibility = thereIs ? 'visible' : 'hidden';
  if(thereIs){
    $('sbBar').style.width=Math.max(20,cal().gridPx*S.view.k*2)+'px';
    $('sbLabel').textContent=fmt(cal().unitVal*2);
  }
  $('stZoom').textContent = Math.round(S.view.k*100)+'%';
  const open = tableOpen();
  $('stTable').textContent = open ? 'table open' : 'table closed';
  $('stTable').className = open ? 'open' : '';
}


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
  blobFromCanvas, loadImage, loadBitmap, scaleCanvas, MAX_SIDE, MAX_THUMBNAIL, MAX_FOG, saveSceneMeta, createFog, saveFog, saveState, saveNotice, flush, loadScene, releaseScene, releaseOthers, updateSpacing } = appStorage;

const sceneLibrary = createSceneLibrary({
  $, S, CAMP, LIB, DB, T, loadBitmap, scaleCanvas, blobFromCanvas, MAX_SIDE, MAX_THUMBNAIL, dbPut, dbDel, saveSceneMeta, updateSpacing, flush,
  clearSelection, clearSelectedWalls, loadScene, releaseOthers, clearAnimations, setBlack, fitView, renderFxList, syncCtxBar:(...args)=>syncCtxBar(...args), touchState, touchScene, requestConfirm, draw, renderSteps, fogMode, cal, sc, toast
});
const { addSceneFile, selectScene, reorderScene, renderLibrary, chooseImage, renderTray, showImage, hideImage, sceneOverlay, updateNoticeOverlay,
  deleteScene, renameScene, syncSceneInputs } = sceneLibrary;
let importUVTT;
importUVTT=createUvttImport({
  $,toast,addSceneFile,saveSceneMeta,syncSceneInputs,renderLibrary,
  recalculateVision,draw
}).importUVTT;
bindLibraryTab({
  $, S, CAMP, LIB, T, DB, dbGet, dbPut, dbDel, saveSceneMeta, sc, renderLibrary, selectScene,
  renameScene, addSceneFile, importUVTT, showImage, hideImage, releaseScene, draw,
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
/* Dynamic mode rebuilds all fog from tokens on every recalculation, so manual painting
   disappears immediately. Do nothing and explain why instead. */
let dynamicNotice=0;
function fogPintable(){
  if(fogMode()!=='dynamic') return true;
  const currentTime=performance.now();
  if(currentTime-dynamicNotice>2500){
    dynamicNotice=currentTime;
    toast('Dynamic fog is rebuilt from the tokens, so painting it has no effect. Switch to manual or exploration to paint.');
  }
  return false;
}

function fogOp(fn){
  const s=sc(); if(!s||s.type!=='map') return;
  if(!fogPintable()) return;
  touchFog();
  const c=s.fogCtx;
  c.globalCompositeOperation = S.fogMode==='hide' ? 'source-over' : 'destination-out';
  c.strokeStyle=PAL.inkDeep; c.fillStyle=PAL.inkDeep;
  fn(c);
  c.globalCompositeOperation='source-over';
}
const fogStroke=(a,b)=>fogOp(c=>{ c.lineWidth=S.brush*2; c.lineCap='round'; c.lineJoin='round';
  c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y); c.stroke(); });
const fogRect=(a,b)=>fogOp(c=>c.fillRect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(b.x-a.x),Math.abs(b.y-a.y)));
const fogCell=p=>fogOp(c=>{ const cc=cal(), g=cc.gridPx, ox=cc.ox||0, oy=cc.oy||0;
  c.fillRect(Math.floor((p.x-ox)/g)*g+ox, Math.floor((p.y-oy)/g)*g+oy, g, g); });
const fogPoly=pts=>fogOp(c=>{ c.beginPath(); c.moveTo(pts[0].x,pts[0].y);
  for(let i=1;i<pts.length;i++) c.lineTo(pts[i].x,pts[i].y); c.closePath(); c.fill(); });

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
  renderCampaignSelector, renderTokenSelector, renderPlayers, addToCombat, allToCombat, syncPlayer, longRest, undoLongRest, deleteCampaign,
  openPlayer, closePlayer, savePlayer } = campaignSystem;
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
  allToCombat, longRest, undoLongRest, closePlayer, savePlayer, openPlayer,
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
  renderInitiativeList, syncHistory
});

/* animation: pings, fades, and expired effects */
function animate(){
  const fading=performance.now()-T.fadeT<FADE+40;
  const hasAnimations = CAT.animationsActive && !document.hidden &&
                  (shapes().some(s=>s.anim&&!s.hidden) || (S.draft&&S.draft.anim));
  if(hasAnimations) refreshAnimations();
  if(S.pings.length||fading||hasAnimations){
    const now=performance.now();
    S.pings=S.pings.filter(g=>now-g.t<1100);
    draw();
  }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

/* Without a pointer position, place the copy one square away, as Ctrl+V normally does.
   With a pointer position from the map menu, place it there and use the first item as
   the reference so a group keeps its shape. */
/* ============ pin by choosing a player ============ */
/* Pinning previously required selecting a token first, so an effect placed without one
   had to be deleted and placed again with the mode enabled. Now the app waits for the
   effect to be selected, then for a player. */
function startPinning(formas){
  const fx=(formas||[]).filter(x=>x.kind==='effect');
  if(!fx.length){ toast('Pick an effect first.'); return; }
  if(!players().some(j=>tokenOf(j))){
    toast('No player tokens on this map yet — place one with J first.'); return;
  }
  S.pinning=fx;
  const name = fx.length===1 ? (fx[0].name || shapeLabel(fx[0]) || 'this effect')
                            : fx.length+' effects';
  $('anchorText').innerHTML='Select a player to anchor <b></b> to.';
  $('anchorText').querySelector('b').textContent=name;
  $('anchorNotice').classList.add('on');
  toolCursor(); draw();
}
function cancelPinning(callado){
  if(!S.pinning) return;
  S.pinning=null;
  $('anchorNotice').classList.remove('on');
  toolCursor(); draw();
  if(!callado) toast('Pinning cancelled.');
}
function finishPinning(j){
  const fx=S.pinning; if(!fx) return;
  push('shapes');
  fx.forEach(x=>{ x.pin=j.id; });
  S.pinning=null;
  $('anchorNotice').classList.remove('on');
  toolCursor();
  touchScene(); syncCtxBar(); draw();
  toast(fx.length===1 ? 'Pinned to '+j.character+'. It follows them now.'
                      : fx.length+' effects pinned to '+j.character+'.');
}
$('anchorCancel').onclick=()=>cancelPinning();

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
$('btnPin').onclick=()=>{
  const fx=S.selMulti.filter(x=>x.kind==='effect');
  if(!fx.length) return;
  if(fx.every(x=>x.pin)){
    push('shapes');
    fx.forEach(x=>delete x.pin);
    touchScene(); syncCtxBar(); draw();
    toast(fx.length===1 ? 'Effect released.' : fx.length+' effects released.');
    return;
  }
  const j=S.selTokens[0];
  if(!j){ startPinning(fx); return; }     // with no token selected, choose one
  push('shapes');
  fx.forEach(x=>{ x.pin=j.id; });
  touchScene(); syncCtxBar(); draw();
  toast(fx.length===1 ? 'Effect pinned to '+j.character+'.'
                      : fx.length+' effects pinned to '+j.character+'.');
};
const SLOT_POS = {effect:'effect', occlusion:'occlusion', token:'token'};
const positionSlot = t => SLOT_POS[t] || 'measure';
$('selectedPosition').onchange = e=>{
  S.snap[positionSlot(S.tool)] = e.target.value;
  touchState(); draw();
};
$('allPositions').onclick = ()=>{
  const v=$('selectedPosition').value;
  /* Pin-to-token only applies to effects; other items use the grid-square center. */
  const g = v==='token' ? 'center' : v;
  S.snap.measure=g; S.snap.occlusion=g; S.snap.token=g; S.snap.effect=v;
  touchState(); syncCtxBar(); draw();
  toast('Every tool now places on '+$('selectedPosition').selectedOptions[0].textContent.toLowerCase()+'.');
};
$('measureShape').onchange=e=>{ S.measureShape=e.target.value; $('wallWrap').style.visibility = S.measureShape==='wall'?'visible':'hidden'; };
$('measureDistance').oninput=e=>{ S.measureDistance=Math.max(0,parseFloat(e.target.value)||0); };
$('persist').onchange=e=>{ S.persist=e.target.checked; };
$('wallW').oninput=e=>{ S.wallW=Math.max(0.5,parseFloat(e.target.value)||1); if(S.sel){S.sel.w=S.wallW; draw();} };
$('btnAnchor').onclick=()=>{ if(S.anchor){ S.anchor=null; syncCtxBar(); draw(); } else setTool('anchor'); };
$('btnClearMeasures').onclick=()=>{ const s=sc(); if(!s) return; push('shapes');
  const keep=s.shapes.filter(x=>x.kind==='effect'); s.shapes.length=0; keep.forEach(x=>s.shapes.push(x));
  S.sel=null; draw(); };


$('btnDelete').onclick=()=>{
  const group = S.selMulti.length ? [...S.selMulti] : (S.sel?[S.sel]:[]);
  const toks = [...S.selTokens];
  if(!group.length && !toks.length) return;
  push('shapes');
  const a=sc().shapes;
  group.forEach(x=>{ const i=a.indexOf(x); if(i>=0) a.splice(i,1); });
  /* Deleting a token removes it from THIS scene, never from the campaign. Its token data
     and hit points remain intact and return when it is placed again. */
  const t=tokens();
  toks.forEach(j=>{ delete t[j.id]; releaseAnchors(j.id); });
  clearSelection();
  touchScene(); renderFxList(); syncCtxBar();
  if(toks.length){ recalculateVision(); renderPlayers(); }
  draw();
  if(toks.length) toast(toks.length===1 ? toks[0].character+' taken off the map. Ctrl+Z to undo.'
                                        : toks.length+' tokens taken off the map. Ctrl+Z to undo.');
};
$('btnMoveUp').onclick=()=>{
  if(!S.sel) return; push('shapes');
  const a=sc().shapes, i=a.indexOf(S.sel);
  if(i>=0 && i<a.length-1){ a.splice(i,1); a.push(S.sel); touchScene(); draw(); }
};
$('btnMoveDown').onclick=()=>{
  if(!S.sel) return; push('shapes');
  const a=sc().shapes, i=a.indexOf(S.sel);
  if(i>0){ a.splice(i,1); a.unshift(S.sel); touchScene(); draw(); }
};
$('btnDup').onclick=()=>{ if(!S.sel) return; push('shapes');
  const g=cal().gridPx, c={...S.sel, a:{x:S.sel.a.x+g,y:S.sel.a.y+g}, b:{x:S.sel.b.x+g,y:S.sel.b.y+g}};
  sc().shapes.push(c); S.sel=c; renderFxList(); draw(); };

$('fogHide').onclick=()=>{ S.fogMode='hide'; setTool('fog'); };
$('fogShow').onclick=()=>{ S.fogMode='show'; setTool('fog'); };
$('fogShape').onchange=e=>{ S.fogShape=e.target.value; S.lasso=null; toolCursor(); syncCtxBar(); draw(); };
$('brushSize').oninput=e=>{ S.brush=parseFloat(e.target.value);
  $('brushLbl').textContent=(Math.round(S.brush*2/cal().gridPx*10)/10)+' squares'; draw(); };
$('fogOpacity').oninput=e=>{ S.fogOpacity=parseFloat(e.target.value)/100; $('opLbl').textContent=e.target.value+'%'; draw(); };
$('wallMode').onchange=e=>{ S.wallMode=e.target.value; S.wallDraft=null; draw(); };
$('wallNew').onclick=()=>{ S.wallNew=!S.wallNew; S.wallDraft=null;
  if(S.wallNew) clearSelectedWalls();
  syncCtxBar(); draw(); };
$('wallsOnly').onchange=e=>{ S.wallsOnly=e.target.checked; draw(); };
$('wallDoor').onclick=()=>{
  if(!S.selectedWalls.length){ toast('Tap a wall segment to turn it into a door.'); return; }
  push('walls');
  /* Normalize all selected items: if any is closed, open all; if all are open, close all.
     This makes a mixed selection consistent. */
  const shouldOpen = S.selectedWalls.some(t=>!segmentsOf(t.wall)[t.seg].open);
  for(const t of S.selectedWalls) segmentsOf(t.wall)[t.seg].open = shouldOpen;
  touchScene(); recalculateVision(); draw(); syncCtxBar();
  const n=S.selectedWalls.length;
  toast(shouldOpen ? (n>1 ? n+' segments opened: vision passes through them.'
                     : 'Door open: vision passes through this segment.')
              : (n>1 ? n+' segments closed: blocking again.'
                     : 'Door closed: this segment blocks again.'));
};
/* A wall can block both sides or either side alone. */
$('wallDirection').onclick=()=>{
  if(!S.selectedWalls.length){ toast('Tap a wall segment to make it one-way.'); return; }
  push('walls');
  /* The first item sets the cycle step for the rest, keeping a whole hallway oriented
     consistently. The sign follows each segment's drawn direction, so walls drawn at once
     remain aligned. */
  const t0=segmentsOf(S.selectedWalls[0].wall)[S.selectedWalls[0].seg];
  const dir = t0.dir===0 ? 1 : (t0.dir===1 ? -1 : 0);
  for(const t of S.selectedWalls) segmentsOf(t.wall)[t.seg].dir = dir;
  touchScene(); recalculateVision(); draw(); syncCtxBar();
  const n=S.selectedWalls.length;
  toast(dir===0 ? (n>1 ? n+' segments block from both sides.' : 'Segment blocks from both sides.')
                : (n>1 ? n+' segments are one-way: they block only from the marked side.'
                       : 'One-way: blocks only from the marked side.'));
};
function deleteSelectedWalls(){
  const list=selectedWalls();
  if(!list.length){ toast('Tap a wall to select it.'); return; }
  push('walls');
  const arr=walls();
  for(const w of list){ const i=arr.indexOf(w); if(i>=0) arr.splice(i,1); }
  clearSelectedWalls();
  touchScene(); recalculateVision(); draw(); syncCtxBar();
  toast(list.length>1 ? list.length+' walls deleted.' : 'Wall deleted.');
}
$('deleteWall').onclick=deleteSelectedWalls;
$('clearWalls').onclick=async ()=>{
  const n=walls().length;
  if(!n){ toast('No walls in this scene.'); return; }
  if(!await requestConfirm('Delete all walls',
      'All '+n+' walls in this scene will be deleted, doors included. This can be undone.',
      'Delete', true)) return;
  const s=sc(); push('walls'); s.walls=[]; clearSelectedWalls();
  touchScene(); recalculateVision(); draw(); syncCtxBar();
};
$('playerTokenSelect').onchange=e=>{
  S.tokenSel = players().find(j=>j.id===e.target.value) || null;
  if(S.tokenSel) $('tokenVision').value = S.tokenSel.vision!=null ? S.tokenSel.vision : 30;
  draw();
};
$('tokenVision').oninput=e=>{
  if(!S.tokenSel) return;
  S.tokenSel.vision=Math.max(0,parseFloat(e.target.value)||0);
  touchCampaign(); recalculateVision(); draw();
};
$('showVision').onchange=e=>{ S.showVision=e.target.checked; draw(); };
$('showLights').onchange=e=>{ S.showLights=e.target.checked; draw(); };
$('tableTokens').onchange=e=>{ S.tableTokens=e.target.value; touchState(); draw(); };
/* This was the last destructive action without undo: it removed a token from the scene
   outside history, leaving no way to restore it except placing it again manually. */
$('removeToken').onclick=()=>{
  if(!S.tokenSel){ toast('Pick a player first.'); return; }
  if(!tokenOf(S.tokenSel)){ toast(S.tokenSel.character+' has no token on this map.'); return; }
  push('shapes');
  const who=S.tokenSel.character;
  delete tokens()[S.tokenSel.id];
  releaseAnchors(S.tokenSel.id);
  S.selTokens=S.selTokens.filter(j=>j!==S.tokenSel);
  touchScene(); recalculateVision(); renderPlayers(); syncCtxBar(); draw();
  toast(who+' taken off the map. Ctrl+Z to undo.');
};
$('fogMode').onchange=e=>{
  const s=sc(); if(!s) return;
  s.fogMode=e.target.value; touchScene();
  if(s.fogMode==='manual'){ toast('Manual fog: paint it with the brush.'); return; }
  if(s.fogMode==='dynamic'){
    /* Dynamic mode rebuilds the entire fog each time. */
    recalculateVision(); draw();
    toast('Dynamic vision: only what tokens can see right now.');
    return;
  }
  const n=players().filter(j=>tokenOf(j)).length;
  recalculateVision(); draw();
  toast(n ? 'Exploration on: '+n+' tokens revealed their surroundings.'
          : 'Exploration on: place tokens to reveal the map.');
};
$('fogReset').onclick=async ()=>{
  const s=sc(); if(!s||s.type!=='map') return;
  if(!await requestConfirm('Reset exploration',
      'The whole map goes back under fog and everything explored so far is cleared. This can be undone.',
      'Reset', true)) return;
  push('fog'); touchFog();
  s.fogCtx.globalCompositeOperation='source-over';
  s.fogCtx.fillStyle=PAL.inkDeep; s.fogCtx.fillRect(0,0,s.w,s.h);
  draw(); toast('Exploration reset.');
};
$('fogAll').onclick=()=>{ const s=sc(); if(!s||s.type!=='map'||!fogPintable()) return; push('fog'); touchFog();
  s.fogCtx.globalCompositeOperation='source-over'; s.fogCtx.fillStyle=PAL.inkDeep; s.fogCtx.fillRect(0,0,s.w,s.h); draw(); };
$('fogNone').onclick=()=>{ const s=sc(); if(!s||s.type!=='map'||!fogPintable()) return; push('fog'); touchFog();
  s.fogCtx.clearRect(0,0,s.w,s.h); draw(); };

$('shortcutsClose').onclick=()=>$('shortcuts').classList.add('hide');
$('shortcuts').onclick=e=>{ if(e.target===$('shortcuts')) $('shortcuts').classList.add('hide'); };
$('btnUndo').onclick=()=>undo();
$('btnRedo').onclick=()=>redo();
/* History and redo are per scene, so the button checks what this map can actually undo,
   not the raw stack sizes. */
function syncHistory(){
  const s=sc();
  if(!$('btnUndo')) return;
  const thereIs = S.history.some(e => e.scene==='*' || (s && e.scene===s.id));
  const canRedo = !!s && S.redo.some(r => r.scene===s.id);
  $('btnUndo').disabled=!thereIs;
  $('btnRedo').disabled=!canRedo;
}


createBackupTools({
  $, S, CAMP, LIB, T, DB, dbGet, dbPut, migrateCombatant, migrateSceneRecord, saveSceneMeta, applyFilter, createCampaign, renderCampaignSelector, renderPlayers, players, activeCampaign, campaignScenes, touchCampaign, touchState, toast, addSceneFile, renderInitiativeList, flush, renderLibrary, selectScene, draw,
  setInitiativeId:value=>{iniUid=value;}
});

/* ============ keyboard ============ */
bindKeyboardController({
  $, S, T, LIB, CAT, sc, s2w, evPos, setTool, toolCursor, openShortcuts,
  clearSelection, clearSelectedWalls, closeMapMenu, cancelPinning, renderCatalog,
  hideReadout, syncCtxBar, draw, undo, redo, paste, closeLasso, closeWall:wallSystem.closeWall,
  deleteSelectedWalls, setBlack, nextTurn, selectScene, entryKey, clearEntry,
  nudgeTable, toast
});
$('toggle').onclick=()=>$('panel').classList.remove('hidden');

/* ============ app integration ============ */
bindPwaController({ $, registerServiceWorker, toast });

startApplication({
  $, S, CAMP, LIB, T, CAT, setTool, resize, DB, dbOpen, loadAppState,
  prepareFolding, dbAll, migrateCampaignRecord, dbPut, createCampaign,
  migrateSceneRecord, renderCampaignSelector, loadCampaignState,
  renderPlayers, renderLibrary, renderFxList, renderInitiativeList,
  campaignScenes, loadCatalog, selectScene, renderCatalog, draw,
  applyTheme, applyUI, setInitiativeId:value=>{iniUid=value;}
});
})();