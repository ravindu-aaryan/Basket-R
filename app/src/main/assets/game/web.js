// Browser only (the Android app is already full screen): phones go full screen and sideways when a game starts.
(() => {
  if (/; wv\)/.test(navigator.userAgent) || !matchMedia('(pointer: coarse)').matches) return;
  document.body.classList.add('webphone');
  document.addEventListener('click', async e => {
    if (!e.target.closest('[data-act=play],[data-act=playcam]') || document.fullscreenElement) return;
    try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch (_) { /* iPhone: the player turns it by hand */ }
  }, true);
})();
