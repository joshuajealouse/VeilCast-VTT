export function bindCombatTab({ $, S, draw, toast, touchState, pushIniUndo,
  renderInitiativeList, openCombatant, allToCombat, longRest, undoLongRest,
  closePlayer, savePlayer, openPlayer, closeEnemy, enemySearch, saveEnemy, openEnemy,
  openEnemyDocumentFilter, refreshEnemyDocuments, closeEnemyDocumentFilter, clearEnemyDocumentFilter,
  selectAllEnemyDocuments, switchCampaign, createCampaign,
  renderCampaignSelector, requestText, nextTurn, requestConfirm }) {
  $('btnAddCombatant').onclick = () => openCombatant(null);
  $('btnAddPlayer').onclick = () => openPlayer(null);
  $('btnAllToCombat').onclick = allToCombat;
  $('btnLongRest').onclick = longRest;
  $('btnUndoLongRest').onclick = undoLongRest;
  $('playerCancel').onclick = closePlayer;
  $('playerSave').onclick = savePlayer;
  $('player').onclick = e => { if (e.target === $('player')) closePlayer(); };
  $('player').addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') savePlayer();
    if (e.key === 'Escape') closePlayer();
  });
  $('selectedCampaign').onchange = e => switchCampaign(e.target.value);
  $('newCampaign').onclick = async () => {
    const name = await requestText('New campaign', 'Campaign name', 'Untitled campaign');
    if (name === null) return;
    const campaign = await createCampaign(name || 'Untitled campaign');
    renderCampaignSelector();
    await switchCampaign(campaign.id);
    toast('Campaign "' + campaign.name + '" created.');
  };
  $('btnNextTurn').onclick = nextTurn;
  $('btnClearInitiative').onclick = async () => {
    const count = S.ini.list.length;
    if (!count) { toast('No combatants to clear.'); return; }
    if (!await requestConfirm('Clear initiative',
      'All ' + count + ' combatants leave the order, with their hit points, conditions and death saves. Campaign players keep the hit points they have now. This can be undone.',
      'Clear', true)) return;
    pushIniUndo();
    S.ini.list = [];
    S.ini.turnId = null;
    S.ini.selId = null;
    renderInitiativeList();
    draw();
    toast('Initiative cleared. Ctrl+Z to bring it back.');
  };
  $('iniShow').onchange = e => { S.ini.show = e.target.checked; draw(); };
  $('iniCorner').onchange = e => { S.ini.corner = e.target.value; draw(); };
  $('iniSize').oninput = e => {
    S.ini.scale = e.target.value / 100;
    $('iniSizeLbl').textContent = e.target.value + '%';
    draw();
  };
  $('iniHp').onchange = e => { S.ini.hpMode = e.target.value; draw(); };
  $('btnAddEnemy').onclick = () => openEnemy(null);
  $('enemySearch').onclick = enemySearch;
  $('enemyDocFilter').onclick = openEnemyDocumentFilter;
  $('enemyDocFilterRefresh').onclick = refreshEnemyDocuments;
  $('enemyDocFilterNone').onclick = clearEnemyDocumentFilter;
  $('enemyDocFilterAll').onclick = selectAllEnemyDocuments;
  $('enemyDocFilterDone').onclick = closeEnemyDocumentFilter;
  $('enemyCancel').onclick = closeEnemy;
  $('enemySave').onclick = saveEnemy;
  $('enemyDocFilterDialog').onclick = e => {
    if (e.target === $('enemyDocFilterDialog')) closeEnemyDocumentFilter();
  };
  $('enemyDocFilterDialog').addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') closeEnemyDocumentFilter();
  });
  $('enemy').onclick = e => { if (e.target === $('enemy')) closeEnemy(); };
  $('enemy').addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      if (e.target === $('enemyName')) {
        e.preventDefault();
        enemySearch();
      } else {
        saveEnemy();
      }
    }
    if (e.key === 'Escape') closeEnemy();
  });
}
