// Full screen on phones and tablets: the browser's bars go when a flight begins, and Full screen in the pause menu brings them back. The choice is
// kept. (An iPhone's browser has no such mode; the game added to its home screen opens without bars.) And while the birds
// are in the air the screen stays awake, also when nobody touches it.
const D = document, root = D.documentElement, can = !!(D.fullscreenEnabled && root.requestFullscreen), KEY = 'gw-full';
const app = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches && !D.fullscreenElement;
const wish = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } }, keep = (v) => { try { localStorage.setItem(KEY, v); } catch (e) { /* storage unavailable */ } };
const enter = () => root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
export function fullscreen(touch) {
  const L = [...D.querySelectorAll('.full-btn')]; D.body.classList.toggle('can-full', can && !app());
  const paint = () => { const on = !!D.fullscreenElement; D.body.classList.toggle('is-full', on); for (const b of L) b.textContent = on ? 'Leave full screen' : 'Full screen'; };
  for (const b of L) b.addEventListener('click', () => { if (D.fullscreenElement) { keep('off'); D.exitFullscreen().catch(() => {}); } else { keep('on'); enter(); } b.blur(); }); D.addEventListener('fullscreenchange', paint); paint();
  let lock = null; const awake = async () => { try { if (!lock && navigator.wakeLock && !D.hidden) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { lock = null; } };
  let flying = false; D.addEventListener('visibilitychange', () => { if (!D.hidden && flying) awake(); });
  // a flight begins (from a tap): fill the screen, if the player has not chosen otherwise
  return () => { flying = true; awake(); if (can && touch() && !D.fullscreenElement && !app() && wish()) enter(); };
}
