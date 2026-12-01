export function bindTableTab({ $, S, T, sc, s2w, touchState, touchScene, renderSteps,
  autoDpi, updateTableInfo, applyFilter, setTool, setBlack, openTable, closeTable,
  tableOpen, draw, cal, updateScaleBar }) {
  $('gridPx').oninput = e => {
    cal().gridPx = Math.max(4, parseFloat(e.target.value) || 50);
    cal().calibrated = true;
    touchScene();
    updateScaleBar();
    renderSteps();
    draw();
  };
  $('unitVal').oninput = e => {
    cal().unitVal = Math.max(0.1, parseFloat(e.target.value) || 5);
    touchScene();
    updateScaleBar();
    draw();
  };
  $('unitName').oninput = e => {
    cal().unitName = e.target.value || 'ft';
    touchScene();
    updateScaleBar();
    draw();
  };
  $('ruleSel').onchange = e => { cal().rule = e.target.value; touchScene(); draw(); };
  $('gridOx').oninput = e => { cal().ox = parseFloat(e.target.value) || 0; touchScene(); draw(); };
  $('gridOy').oninput = e => { cal().oy = parseFloat(e.target.value) || 0; touchScene(); draw(); };
  $('showGrid').onchange = e => { S.showGrid = e.target.checked; draw(); };
  $('btnCalibrate').onclick = () => setTool('calibrate');
  $('btnTable').onclick = () => { tableOpen() ? closeTable() : openTable(); };
  $('diagIn').oninput = () => {
    T.diagonalCalibrated = true;
    touchState();
    renderSteps();
    autoDpi();
  };
  $('dpiIn').oninput = e => {
    T.dpi = Math.max(20, parseFloat(e.target.value) || 96);
    touchState();
    updateTableInfo();
  };
  $('btnTestGrid').onclick = () => {
    T.test = !T.test;
    $('btnTestGrid').classList.toggle('on', T.test);
    draw();
  };
  $('btnFrame').onclick = () => { S.tool === 'frame' ? setTool('pan') : setTool('frame'); };
  const centerHere = () => {
    const scene = sc();
    if (!scene || scene.type !== 'map') return;
    scene.center = s2w({x: innerWidth / 2, y: innerHeight / 2});
    touchScene();
    draw();
  };
  $('btnCenterTable').onclick = centerHere;
  $('btnCenterHere').onclick = centerHere;
  $('showFrame').onchange = e => { S.showFrame = e.target.checked; draw(); };
  $('brIn').oninput = e => {
    T.bright = e.target.value / 100;
    $('brLbl').textContent = e.target.value + '%';
    applyFilter();
  };
  $('coIn').oninput = e => {
    T.contrast = e.target.value / 100;
    $('coLbl').textContent = e.target.value + '%';
    applyFilter();
  };
  $('galCover').onchange = e => { T.cover = e.target.checked; draw(); };
}
