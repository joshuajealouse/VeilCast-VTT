export function bindPwaController({ $, registerServiceWorker, toast }) {
  registerServiceWorker(()=>toast('A new version is available. Reload to apply it.'));

  let installPrompt=null;
  addEventListener('beforeinstallprompt',e=>{
    e.preventDefault();
    installPrompt=e;
    $('btnInstall').style.display='block';
  });
  $('btnInstall').onclick=async()=>{
    if(!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt=null;
    $('btnInstall').style.display='none';
  };
  addEventListener('appinstalled',()=>{
    $('btnInstall').style.display='none';
  });

  if(navigator.storage&&navigator.storage.persist){
    navigator.storage.persisted().then(ok=>{
      if(!ok) navigator.storage.persist().catch(()=>{});
    });
  }
}
