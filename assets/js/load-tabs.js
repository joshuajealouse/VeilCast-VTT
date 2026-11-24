const tabs = [
  ['tab-lib-host', 'assets/html/library.html'],
  ['tab-fx-host', 'assets/html/effects.html'],
  ['tab-combat-host', 'assets/html/combat.html'],
  ['tab-table-host', 'assets/html/table.html']
];

try {
  const contents = await Promise.all(tabs.map(async ([hostId, path]) => {
    const response = await fetch(path);
    if (!response.ok) throw new Error('Could not load ' + path + ': HTTP ' + response.status);
    return [hostId, await response.text()];
  }));
  for (const [hostId, html] of contents) {
    const host = document.getElementById(hostId);
    if (!host) throw new Error('Missing tab content host: ' + hostId);
    host.outerHTML = html;
  }
  await import('./main.js');
} catch (error) {
  console.error('Could not initialize the tab content.', error);
  const message = document.createElement('p');
  message.setAttribute('role', 'alert');
  message.textContent = 'Could not load the application panels. Please reload the page.';
  document.getElementById('panel')?.append(message);
}
