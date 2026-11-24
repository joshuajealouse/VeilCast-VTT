export function createHistorySystem({
  S, sc, cloneWalls, cloneTokens, clearSelection, clearSelectedWalls, recalculateVision,
  renderPlayers, syncCtxBar, touchScene, touchFog, draw, renderFxList, toast, syncAll,
  renderInitiativeList, syncHistory
}) {
  let redoing = false;

  function push(kind) {
    if (kind === 'ini') {
      S.history.push({kind: 'ini', scene: '*',
        arr: S.ini.list.map(m => ({...m, conditions: [...(m.conditions || [])],
          saves: [...(m.saves || [0, 0, 0, 0, 0, 0])]}))});
      while (S.history.length > 24) S.history.shift();
      return;
    }
    const scene = sc();
    if (!scene || scene.type !== 'map') return;
    if (!redoing) S.redo = S.redo.filter(entry => entry.scene !== scene.id);
    if (kind === 'fog') {
      // Fog snapshots are kept at their disk resolution to limit the memory used by history.
      const canvas = document.createElement('canvas');
      canvas.width = scene.fogCv.width;
      canvas.height = scene.fogCv.height;
      canvas.getContext('2d').drawImage(scene.fogCv, 0, 0);
      S.history.push({kind: 'fog', scene: scene.id, img: canvas});
      const fogEntries = S.history.filter(entry => entry.kind === 'fog');
      while (fogEntries.length > 4) {
        const oldest = fogEntries.shift();
        S.history.splice(S.history.indexOf(oldest), 1);
      }
    } else if (kind === 'walls') {
      S.history.push({kind: 'walls', scene: scene.id, arr: cloneWalls(scene.walls)});
    } else {
      S.history.push({kind: 'shapes', scene: scene.id, arr: scene.shapes.map(shape => ({...shape})),
        tokens: cloneTokens(scene.tokens)});
    }
    if (S.history.length > 24) S.history.shift();
    syncHistory();
  }

  function snapshot() {
    const scene = sc();
    if (!scene || scene.type !== 'map') return null;
    // Tag each snapshot so it can only be restored to the map it came from.
    return {scene: scene.id, shapes: scene.shapes.map(shape => ({...shape})),
      walls: cloneWalls(scene.walls), tokens: cloneTokens(scene.tokens),
      ini: S.ini.list.map(entry => ({...entry}))};
  }

  function redo() {
    const scene = sc();
    let index = -1;
    for (let i = S.redo.length - 1; i >= 0; i--) {
      if (scene && S.redo[i].scene === scene.id) { index = i; break; }
    }
    if (index < 0) { toast('Nothing to redo.'); return; }
    const entry = S.redo.splice(index, 1)[0];
    redoing = true;
    push('shapes');
    redoing = false;
    scene.shapes.length = 0;
    entry.shapes.forEach(shape => scene.shapes.push(shape));
    if (entry.walls) scene.walls = cloneWalls(entry.walls);
    if (entry.tokens) scene.tokens = cloneTokens(entry.tokens);
    clearSelection();
    clearSelectedWalls();
    touchScene();
    renderFxList();
    recalculateVision();
    renderPlayers();
    syncCtxBar();
    draw();
    toast('Redone.');
    syncHistory();
  }

  function undo() {
    const scene = sc();
    const before = snapshot();
    let entry = null;
    while (S.history.length) {
      const candidate = S.history.pop();
      if (candidate.scene === '*' || (scene && candidate.scene === scene.id)) {
        entry = candidate;
        break;
      }
    }
    if (!entry) return;
    if (entry.kind === 'ini') {
      S.ini.list = entry.arr;
      syncAll();
      renderInitiativeList();
      draw();
      toast('Combat change undone.');
      return;
    }
    if (!scene) return;
    if (entry.kind === 'fog') {
      scene.fogCtx.clearRect(0, 0, scene.w, scene.h);
      scene.fogCtx.drawImage(entry.img, 0, 0, scene.w, scene.h);
      touchFog();
    } else if (entry.kind === 'walls') {
      if (before) S.redo.push(before);
      if (S.redo.length > 12) S.redo.shift();
      scene.walls = entry.arr;
      clearSelectedWalls();
      S.wallDraft = null;
      touchScene();
      recalculateVision();
      syncCtxBar();
    } else {
      if (before) S.redo.push(before);
      if (S.redo.length > 12) S.redo.shift();
      scene.shapes.length = 0;
      entry.arr.forEach(shape => scene.shapes.push(shape));
      if (entry.tokens) {
        scene.tokens = entry.tokens;
        recalculateVision();
        renderPlayers();
      }
      clearSelection();
      touchScene();
      renderFxList();
    }
    draw();
    syncHistory();
  }

  return {push, redo, undo};
}
