import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('starts without runtime errors and switches between tabs', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.stack));

  await page.goto('/');
  expect(errors).toEqual([]);
  await expect(page.locator('#selectedCampaign option')).toHaveCount(1);
  await expect(page.locator('#tab-lib')).toHaveClass(/on/);

  await page.locator('#tabs [data-tab="combat"]').click();
  await expect(page.locator('#tab-combat')).toHaveClass(/on/);
  await expect(page.locator('#tab-lib')).not.toHaveClass(/on/);

  await page.locator('#tabs [data-tab="table"]').click();
  await expect(page.locator('#tab-table')).toHaveClass(/on/);
  expect(errors).toEqual([]);
});

test('shows center here for pan and controls for selection', async ({ page }) => {
  await page.goto('/');

  const contextBar = page.locator('#ctxbar');
  await expect(contextBar).not.toHaveClass(/empty/);
  await expect(page.locator('#grp-pan')).toBeVisible();
  await expect(page.locator('#btnCenterHere')).toBeVisible();
  await page.locator('#btnCenterHere').click();

  await page.locator('#rail button[data-tool="sel"]').click();
  await expect(page.locator('#grp-sel')).toBeVisible();
  await expect(page.locator('#btnDelete')).toBeVisible();
});

test('duplicates an enemy as an independent, undoable combatant', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#selectedCampaign option')).toHaveCount(1);
  await page.locator('#tabs [data-tab="combat"]').click();

  await page.locator('#btnAddCombatant').click();
  await page.locator('#mdName').fill('Lurker');
  await page.locator('#mdInit').fill('12');
  await page.locator('#mdHp').fill('9');
  await page.locator('#mdMax').fill('9');
  await page.locator('#mdSave').click();

  const rows = page.locator('#initiativeList .ini');
  await expect(rows).toHaveCount(1);
  await rows.locator('[title="Duplicate"]').click();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('.hp')).toHaveText('9/9');
  await expect(rows.nth(1).locator('.hp')).toHaveText('9/9');

  await rows.nth(1).click();
  await page.locator('#initiativeList .strip .apply input').fill('3');
  await page.locator('#initiativeList .strip .apply button').click();
  await expect(rows.nth(0).locator('.hp')).toHaveText('9/9');
  await expect(rows.nth(1).locator('.hp')).toHaveText('6/9');

  await page.locator('#btnUndoDamage').click();
  await expect(rows.nth(1).locator('.hp')).toHaveText('9/9');
  await page.locator('#btnUndoDamage').click();
  await expect(rows).toHaveCount(1);
});

test('enemy library edits and deletion do not change initiative entries', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#selectedCampaign option')).toHaveCount(1);
  await page.locator('#tabs [data-tab="combat"]').click();
  await page.evaluate(() => document.getElementById('btnAddEnemy').click());
  await expect(page.locator('#enemy')).not.toHaveClass(/hide/);
  await page.locator('#enemyName').fill('Goblin');
  await page.locator('#enemyHp').fill('8');
  await page.locator('#enemySave').click();

  const libraryEnemy = page.locator('#enemyList .ini');
  await expect(libraryEnemy).toContainText('Goblin');
  await page.evaluate(() => document.querySelector('#enemyList [title="Add to combat"]').click());

  const initiativeEnemy = page.locator('#initiativeList .ini');
  await expect(initiativeEnemy).toContainText('Goblin');
  await expect(initiativeEnemy.locator('.hp')).toHaveText('8/8');

  await page.evaluate(() => document.querySelector('#enemyList [title="Edit enemy"]').click());
  await page.locator('#enemyName').fill('Ogre');
  await page.locator('#enemyHp').fill('20');
  await page.locator('#enemySave').click();
  await expect(libraryEnemy).toContainText('Ogre');
  await expect(initiativeEnemy).toContainText('Goblin');
  await expect(initiativeEnemy.locator('.hp')).toHaveText('8/8');

  await page.evaluate(() => document.querySelector('#enemyList [title="Delete enemy"]').click());
  await page.locator('#dcAceptar').click();
  await expect(page.locator('#enemyList .ini')).toHaveCount(0);
  await expect(initiativeEnemy).toContainText('Goblin');
  await expect(initiativeEnemy.locator('.hp')).toHaveText('8/8');
});

test('pressing Enter in the enemy name searches instead of saving', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#selectedCampaign option')).toHaveCount(1);
  await page.locator('#tabs [data-tab="combat"]').click();
  await page.evaluate(() => document.getElementById('btnAddEnemy').click());
  await expect(page.locator('#enemy')).not.toHaveClass(/hide/);
  await page.locator('#enemyName').fill('Goblin');

  await page.locator('#enemyName').press('Enter');

  await expect(page.locator('#enemy')).not.toHaveClass(/hide/);
  await expect(page.locator('#enemyList .ini')).toHaveCount(0);
});

test('searching Open5e loads and selects a creature', async ({ page }) => {
  let documentLoadCount=0;
  await page.route('https://api.open5e.com/v2/documents/**', route => {
    documentLoadCount++;
    const results=[
      { key: 'CCDX', displayName: 'Creature Codex' },
      { key: 'MM', displayName: 'Monster Manual' }
    ];
    if(documentLoadCount>1) results.push({ key: 'NEW', displayName: 'New Source' });
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ results })
    });
  });
  let creatureSearchUrl;
  await page.route('https://api.open5e.com/v2/creatures/**', route => {
    creatureSearchUrl=route.request().url();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ results: [
        { name: 'Goblin', initiative_bonus: 2, hit_points: 7, key: 'a5e-mm_goblin',
          document: { key: 'CCDX', name: 'Creature Codex' } }
      ] })
    });
  });
  await page.goto('/');
  await expect(page.locator('#selectedCampaign option')).toHaveCount(1);
  await page.locator('#tabs [data-tab="combat"]').click();
  await page.evaluate(() => document.getElementById('btnAddEnemy').click());
  await expect(page.locator('#enemy')).not.toHaveClass(/hide/);
  await page.locator('#enemyDocFilter').click();
  await expect(page.locator('#enemyDocFilterDialog')).not.toHaveClass(/hide/);
  const documentOptions=page.locator('#enemyDocumentList input[type="checkbox"]');
  await expect(documentOptions).toHaveCount(2);
  await page.locator('#enemyDocFilterAll').click();
  await expect(documentOptions).toHaveCount(2);
  await expect(documentOptions.nth(0)).toBeChecked();
  await expect(documentOptions.nth(1)).toBeChecked();
  await page.locator('#enemyDocFilterNone').click();
  await expect(documentOptions.nth(0)).not.toBeChecked();
  await expect(documentOptions.nth(1)).not.toBeChecked();
  await page.locator('#enemyDocumentList input[data-document-key="CCDX"]').check();
  await page.locator('#enemyDocFilterRefresh').click();
  await expect(documentOptions).toHaveCount(3);
  await expect(page.locator('#enemyDocumentList input[data-document-key="CCDX"]')).toBeChecked();
  expect(documentLoadCount).toBe(2);
  await page.locator('#enemyDocFilterDone').click();
  await page.locator('#enemyDocFilter').click();
  await expect(page.locator('#enemyDocumentList input[data-document-key="CCDX"]')).toBeChecked();
  await page.locator('#enemyDocFilterDone').click();
  await page.locator('#enemyName').fill('goblin');
  await page.locator('#enemyName').press('Enter');

  expect(new URL(creatureSearchUrl).searchParams.get('document__key__in')).toBe('CCDX');
  const source = page.locator('#enemySearchResults .creature-document');
  await expect(source).toHaveText('CCDX');
  await expect(source).toHaveAttribute('title', 'Creature Codex');
  await page.locator('#enemySearchResults button').click();

  await expect(page.locator('#enemyName')).toHaveValue('Goblin');
  await expect(page.locator('#enemyHp')).toHaveValue('7');
  await expect(page.locator('#enemyInitiative')).toHaveValue('2');
});

test('offers duplication for every combatant type', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#selectedCampaign option')).toHaveCount(1);
  await page.locator('#tabs [data-tab="combat"]').click();

  const rows = page.locator('#initiativeList .ini');
  for (const [type, name] of [['enemy', 'Bandit'], ['pj', 'Hero'], ['ally', 'Guide']]) {
    await page.locator('#btnAddCombatant').click();
    await page.locator('#mdName').fill(name);
    await page.locator(`#mdSeg button[data-type="${type}"]`).click();
    await page.locator('#mdSave').click();

    const matchingRows = rows.filter({ hasText: name });
    await expect(matchingRows).toHaveCount(1);
    await matchingRows.locator('[title="Duplicate"]').click();
    await expect(matchingRows).toHaveCount(2);
  }
});

test('applies damage to temporary HP first and undo restores combat state', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/');
  await expect(page.locator('#selectedCampaign option')).toHaveCount(1);
  await page.locator('#tabs [data-tab="combat"]').click();

  await page.locator('#btnAddPlayer').click();
  await page.locator('#playerCharacter').fill('Aranwe');
  await page.locator('#playerHp').fill('10');
  await page.locator('#playerMaxHp').fill('20');
  await page.locator('#playerTempHp').fill('2');
  await page.locator('#playerSave').click();
  expect(errors).toEqual([]);

  await expect(page.locator('#playerList')).toContainText('Aranwe');
  await page.locator('#btnAllToCombat').click();
  const combatant = page.locator('#initiativeList .ini').filter({ hasText: 'Aranwe' });
  await expect(combatant).toHaveCount(1);
  await combatant.click();

  await page.locator('#initiativeList .strip .apply input').fill('7');
  await page.locator('#initiativeList .strip .apply button').click();
  await expect(combatant.locator('.hp')).toHaveText('5/20');
  await expect(page.locator('#playerList')).toContainText('5/20');

  await page.locator('#btnUndoDamage').click();
  await expect(page.locator('#initiativeList .ini').filter({ hasText: 'Aranwe' }).locator('.hp'))
    .toHaveText('10/20 +2');
  await expect(page.locator('#playerList')).toContainText('10/20 +2');
  expect(errors).toEqual([]);
});

test('imports a map image into the scene library and displays it', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/');
  await expect(page.locator('#selectedCampaign option')).toHaveCount(1);
  await page.locator('#fileMap').setInputFiles({
    name: 'starter-map.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=',
      'base64'
    )
  });

  await expect(page.locator('#library button[title="starter-map.png"]')).toBeVisible();
  expect(errors).toEqual([]);
  await expect(page.locator('#brandInfo')).toContainText('starter-map');
  await expect(page.locator('#empty')).toHaveCSS('display', 'none');
  expect(errors).toEqual([]);
});

test('rotates selected maps and images and preserves their orientation', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/');
  await expect(page.locator('#selectedCampaign option')).toHaveCount(1);
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 20;
    canvas.height = 10;
    const context = canvas.getContext('2d');
    context.fillStyle = '#e0603c';
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const buffer = Buffer.from(image, 'base64');

  await page.locator('#fileMap').setInputFiles({
    name: 'rotated-map.png', mimeType: 'image/png', buffer
  });
  await expect(page.locator('#brandInfo')).toContainText('20×10');
  await expect(page.locator('#btnRotateRight')).toBeEnabled();
  await page.locator('#btnRotateRight').click();
  await expect(page.locator('#brandInfo')).toContainText('10×20');

  await page.locator('#fileArt').setInputFiles({
    name: 'rotated-art.png', mimeType: 'image/png', buffer
  });
  await page.locator('#library button[title="rotated-art.png"]').click();
  await expect(page.locator('#tray')).toHaveCSS('display', 'block');
  await page.locator('#library button[title="rotated-map.png"]').click();
  await expect(page.locator('#tray')).toHaveCSS('display', 'none');
  await page.locator('#btnRotateRight').click();
  await expect(page.locator('#brandInfo')).toContainText('20×10');
  await page.locator('#library button[title="rotated-art.png"]').click();
  await page.locator('#btnRotateRight').click();

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#btnSave').click();
  const download = await downloadPromise;
  const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(backup.scenes).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: 'rotated-map.png', rotation: 180, w: 20, h: 10 }),
    expect.objectContaining({ name: 'rotated-art.png', rotation: 90, w: 10, h: 20 })
  ]));

  await page.locator('#fileSes').setInputFiles({
    name: 'rotated-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup))
  });
  await expect(page.locator('#selectedCampaign option')).toHaveCount(2);
  await expect(page.locator('#brandInfo')).toContainText('20×10');

  await page.reload();
  await expect(page.locator('#brandInfo')).toContainText('20×10');
  expect(errors).toEqual([]);
});

test('long rest restores a character and can be undone', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#selectedCampaign option')).toHaveCount(1);
  await page.locator('#tabs [data-tab="combat"]').click();

  await page.locator('#btnAddPlayer').click();
  await page.locator('#playerCharacter').fill('Mira');
  await page.locator('#playerHp').fill('8');
  await page.locator('#playerMaxHp').fill('12');
  await page.locator('#playerTempHp').fill('3');
  await page.locator('#playerSave').click();

  await page.locator('#btnLongRest').click();
  await page.locator('#dcAceptar').click();
  await expect(page.locator('#playerList')).toContainText('12/12');
  await expect(page.locator('#playerList')).not.toContainText('+3');

  await page.locator('#btnUndoLongRest').click();
  await expect(page.locator('#playerList')).toContainText('8/12 +3');
});

test('exports and imports a campaign backup without replacing the original', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/');
  await expect(page.locator('#selectedCampaign option')).toHaveCount(1);
  await page.locator('#fileMap').setInputFiles({
    name: 'backup-map.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=',
      'base64'
    )
  });
  await expect(page.locator('#brandInfo')).toContainText('backup-map');

  await page.locator('#tabs [data-tab="combat"]').click();
  await page.locator('#btnAddPlayer').click();
  await page.locator('#playerCharacter').fill('Neris');
  await page.locator('#playerSave').click();
  await expect(page.locator('#playerList')).toContainText('Neris');

  await page.locator('#tabs [data-tab="lib"]').click();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#btnSave').click();
  const download = await downloadPromise;
  const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(backup.campaign.players.map(player => player.character)).toContain('Neris');
  expect(backup.scenes).toHaveLength(1);

  await page.locator('#fileSes').setInputFiles({
    name: 'campaign-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup))
  });
  await expect(page.locator('#selectedCampaign option')).toHaveCount(2);
  await expect(page.locator('#selectedCampaign option:checked')).toHaveText(/imported/);
  await expect(page.locator('#library button[title="backup-map.png"]')).toHaveCount(1);
  await expect(page.locator('#playerList')).toContainText('Neris');
  expect(errors).toEqual([]);
});
