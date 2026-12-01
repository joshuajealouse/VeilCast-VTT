export function bindLibraryTab({
  $, S, CAMP, LIB, T, DB, dbGet, dbPut, dbDel, saveSceneMeta, sc, renderLibrary, selectScene,
  renameScene, rotateScene, addSceneFile, importUVTT, showImage, hideImage, releaseScene, setBlack, draw,
  requestConfirm, toast
}) {
  async function importFiles(files, type) {
    const list = [...files];
    if (!list.length) return;
    if (list.length > 1) toast('Importing ' + list.length + ' files…');
    for (const file of list) {
      if (/\.(uvtt|dd2vtt|df2vtt)$/i.test(file.name)) await importUVTT(file);
      else await addSceneFile(file, type);
    }
    if (list.length > 1) toast(list.length + ' scenes added.');
  }

  $('fileMap').onchange = e => { importFiles(e.target.files, 'map'); e.target.value = ''; };
  $('fileArt').onchange = e => { importFiles(e.target.files, 'image'); e.target.value = ''; };
  $('btnRename').onclick = renameScene;
  $('btnRotateLeft').onclick = () => rotateScene(-1);
  $('btnRotateRight').onclick = () => rotateScene(1);
  $('btnBlack').onclick = () => setBlack(!T.black);
  $('librarySearch').oninput = e => { LIB.filter = e.target.value; renderLibrary(); };
  $('btnDuplicateScene').onclick = async () => {
    const source = sc();
    if (!source) { toast('No scene to duplicate.'); return; }
    const record = await dbGet('blobs', source.id + ':img');
    if (!record) { toast('Scene image not found.'); return; }
    const id = 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const duplicatedScene = {
      id, campaignId: CAMP.id, order: LIB.scenes.length, type: source.type,
      name: source.name.replace(/\.[^.]+$/, '') + ' (copy)', w: source.w, h: source.h,
      rotation: source.rotation || 0,
      thumb: source.thumb, cal: {...source.cal}, center: {...source.center}, shapes: [],
      walls: JSON.parse(JSON.stringify(source.walls || [])), tokens: {},
      lights: JSON.parse(JSON.stringify(source.lights || [])),
      fogMode: source.fogMode || 'manual', img: null, ready: false
    };
    LIB.scenes.push(duplicatedScene);
    if (DB.ok) {
      await dbPut('blobs', {key: id + ':img', blob: record.blob});
      await saveSceneMeta(duplicatedScene);
    }
    renderLibrary();
    await selectScene(LIB.scenes.indexOf(duplicatedScene));
    toast('Scene duplicated with its calibration and walls, fog reset.');
  };
  $('trayShow').onclick = () => { if (LIB.imgSel) showImage(LIB.imgSel); };
  $('overlayBack').onclick = hideImage;
  $('btnWipe').onclick = async () => {
    if (!await requestConfirm('Clear library',
      'Every scene in this campaign will be deleted, along with its fog and effects. This cannot be undone.',
      'Clear library', true)) return;
    const campaignScenes = LIB.scenes.filter(s => s.campaignId === CAMP.id);
    campaignScenes.forEach(s => {
      if (s.thumbUrl) URL.revokeObjectURL(s.thumbUrl);
      releaseScene(s);
    });
    LIB.scenes = LIB.scenes.filter(s => s.campaignId !== CAMP.id);
    LIB.idx = -1;
    if (DB.ok) {
      for (const s of campaignScenes) {
        await dbDel('scenes', s.id);
        await dbDel('blobs', s.id + ':img');
        await dbDel('blobs', s.id + ':fog');
      }
    }
    $('empty').style.display = 'flex';
    $('brandInfo').textContent = 'no scene';
    renderLibrary();
    draw();
    toast(campaignScenes.length === 1 ? '1 scene deleted.' : campaignScenes.length + ' scenes deleted.');
  };

  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => {
    e.preventDefault();
    const images = [...e.dataTransfer.files].filter(file => file.type.startsWith('image/'));
    if (images.length) importFiles(images, 'map');
  });

  return { importFiles };
}
