// The game launcher, shared by the hub and the Paradise Run page.
// Any link with data-play opens the live game in a strict box that fills the screen: nothing behind it can scroll.
// The game is not copied here. It loads from its own address, so an update to the game shows up on this site by itself.
(() => {
  const GAME = 'https://paradise-run.neikoliaugustine.workers.dev/';
  const root = document.documentElement;
  let box = null, opener = null;

  // Phones held upright: the box is turned on its side (unless the phone can turn the screen itself, as Android does in full screen)
  const turn = () => box && box.classList.toggle('turned', innerHeight > innerWidth && matchMedia('(pointer: coarse)').matches);

  function open(from) {
    if (box) return;
    opener = from || document.activeElement;
    box = document.createElement('div');
    box.className = 'playbox';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Paradise Run');
    box.innerHTML = `<div class="playbox-in">
      <p class="playbox-wait" role="status">Loading Paradise Run</p>
      <iframe title="Paradise Run game" src="${GAME}" allow="autoplay; gamepad" scrolling="no"></iframe>
      <button class="playbox-x" type="button" aria-label="Leave the game"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="2.5"/></svg></button>
      <div class="playbox-ask" hidden><p>Leave the game?</p><button class="btn" data-leave type="button">Leave</button><button class="btn line" data-stay type="button">Keep playing</button></div>
    </div>`;
    document.body.appendChild(box);
    [...document.body.children].forEach(el => { if (el !== box && !el.inert) { el.inert = true; el.dataset.playInert = ''; } });
    root.classList.add('playing'); turn();

    const frame = box.querySelector('iframe'), wait = box.querySelector('.playbox-wait'), ask = box.querySelector('.playbox-ask'), x = box.querySelector('.playbox-x');
    const slow = setTimeout(() => { wait.innerHTML = `Still loading. You can also <a href="${GAME}">open the game on its own page</a>`; }, 15000);
    frame.addEventListener('load', () => { clearTimeout(slow); wait.hidden = true; frame.focus(); });
    const asking = on => { ask.hidden = !on; x.hidden = on; on ? ask.querySelector('[data-stay]').focus() : frame.focus(); };
    x.addEventListener('click', () => asking(true));
    ask.querySelector('[data-stay]').addEventListener('click', () => asking(false));
    ask.querySelector('[data-leave]').addEventListener('click', () => history.back());

    // The phone's Back button closes the game instead of leaving the site
    history.pushState({ play: 1 }, '');
    // The box goes full screen, not the game inside it: the game on its own would cover the leave button.
    // Full screen has to be asked for during the tap itself. iPhones don't allow it: there the box fills the browser window
    try {
      const ok = box.requestFullscreen && box.requestFullscreen({ navigationUI: 'hide' });
      if (ok) ok.then(() => {
        screen.orientation?.lock?.('landscape').catch(() => {});
        navigator.keyboard?.lock?.(['Escape']).catch(() => {});      // Esc skips scenes in the game; hold it to leave full screen
      }).catch(() => {});
    } catch {}
    dispatchEvent(new Event('sp:play'));
  }

  function close() {
    if (!box) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    box.remove(); box = null;                                         // takes the game with it: no sound or work left behind
    document.querySelectorAll('[data-play-inert]').forEach(el => { el.inert = false; delete el.dataset.playInert; });
    root.classList.remove('playing');
    opener?.focus?.({ preventScroll: true });
    dispatchEvent(new Event('sp:leave'));
  }

  addEventListener('popstate', close);
  addEventListener('resize', turn);
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-play]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;           // open in a new tab still works
    e.preventDefault(); open(a);
  });
})();
