// Online rooms. Nothing touches the network until a room is made or joined.
import { createOnline, findPlayers } from './online.js?v=b68202f2';

window.CatanNet = createOnline({ game: window.StandIn.wrap(window.CatanGame.game), gameId: 'catan', botDelayMs: 700 });
window.dispatchEvent(new Event('catannet'));

// "Find players": lists waiting rooms beside Join. "Make a room and wait" needs an open seat,
// so it sets seat 2 to "Online friend" when no seat is, then presses Make room.
findPlayers({
  online: window.CatanNet, code: '#netCode', join: '#joinBtn', after: '#joinBtn',
  onCreate: () => {
    const sel = document.querySelector('[data-seat]:not([data-seat="0"])');
    if (!document.querySelector('[data-seat] option[value="online"]:checked') && sel) {
      sel.value = 'online'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const sb = document.querySelector('#startBtn'); if (sb) sb.click();
  },
});
