export function bindEffectsTab({ $, S, CAT, sc, touchState, touchScene, draw, clearAnimations,
  push, renderFxList, requestConfirm, toast, renderCatalog }) {
  $('fxGeo').onchange = e => { S.fxGeo = e.target.value; };
  $('fxBlend').onchange = e => {
    S.fxBlend = e.target.value;
    if (S.sel && S.sel.kind === 'effect') { S.sel.blend = S.fxBlend; touchScene(); draw(); }
  };
  $('fxAlpha').oninput = e => {
    S.fxAlpha = parseFloat(e.target.value) / 100;
    if (S.sel && S.sel.kind === 'effect') { S.sel.alpha = S.fxAlpha; touchScene(); draw(); }
  };
  $('animOn').onchange = e => { CAT.animationsActive = e.target.checked; touchState(); draw(); };
  $('catSearch').oninput = e => { CAT.filter = e.target.value; renderCatalog(); };
  $('catLevel').onchange = e => { CAT.level = e.target.value; renderCatalog(); };
  $('btnClearFx').onclick = async () => {
    const scene = sc();
    if (!scene) return;
    const count = scene.shapes.filter(shape => shape.kind === 'effect').length;
    if (!count) { toast('No effects to clear.'); return; }
    if (!await requestConfirm('Clear effects',
      'The ' + count + ' effects on this map will be removed. Fog and measurements are untouched, and this can be undone.',
      'Clear', true)) return;
    push('shapes');
    const keep = scene.shapes.filter(shape => shape.kind !== 'effect');
    scene.shapes.length = 0;
    keep.forEach(shape => scene.shapes.push(shape));
    S.sel = null;
    touchScene();
    renderFxList();
    clearAnimations();
    draw();
    toast('Effects cleared. Ctrl+Z to bring them back.');
  };
  $('btnClearAll').onclick = async () => {
    const scene = sc();
    if (!scene) return;
    if (!scene.shapes.length) { toast('The map is already clear.'); return; }
    if (!await requestConfirm('Clear map',
      'Effects and measurements will be removed. Fog is kept, and this can be undone.',
      'Clear', true)) return;
    push('shapes');
    scene.shapes.length = 0;
    S.sel = null;
    touchScene();
    renderFxList();
    clearAnimations();
    draw();
    toast('Map cleared. Ctrl+Z to bring it back.');
  };
}
