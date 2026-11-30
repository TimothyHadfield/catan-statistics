// Catan accounts for In-person play's "Past games": sign in (Google or email + password) on the shared free
// Firebase project th-board-games, and keep finished games on the account (one write per finished game).
// Same pattern as Mystery Face (Board and Card Games/Mystery_Face/js/account.js).
//
// Same Firebase app name as Catan's online rooms ("online-catan", js/net.js -> online.js), so one uid: a
// player who already played online has an anonymous login, and signing up LINKS it (same uid).
// Nothing touches the network until the Past games sheet opens (or a game ends after signing in before).
//
// Firestore: games/catan/users/{uid}/history/{gameId} = { at: ms, data: JSON of the record (js/history.js) }
// Rules: Board and Card Games/_online/firestore.rules part 8 (only that uid, never anonymous, <= 200 KB).
// Exposed as window.CatanAccount (tracker.html is a Babel page, not a module); 'catanaccount' event on change.
import { FIREBASE_CONFIG } from './online.js?v=a3d0418b';

const CDN = 'https://www.gstatic.com/firebasejs/12.16.0/';
const APP_NAME = 'online-catan', GAME_ID = 'catan';
const FLAG = 'catan:acct'; // this browser has signed in before: restore the session when needed

let M = null, auth = null, db = null, loadP = null;
const emit = () => { try { window.dispatchEvent(new Event('catanaccount')); } catch (e) {} };

function user() {
  const u = auth && auth.currentUser;
  if (!u || u.isAnonymous) return null;
  return { uid: u.uid, email: u.email || '', name: u.displayName || '' };
}
const wasSignedIn = () => { try { return localStorage.getItem(FLAG) === '1'; } catch (e) { return false; } };
function remember() { try { if (user()) localStorage.setItem(FLAG, '1'); else localStorage.removeItem(FLAG); } catch (e) {} }

// emulator: {host, authPort, firestorePort} for tests (or ?emu=host:auth:fs in the page URL)
function load(emulator) {
  if (loadP) return loadP;
  loadP = (async () => {
    let mods;
    try { mods = await Promise.all([import(CDN + 'firebase-app.js'), import(CDN + 'firebase-auth.js'), import(CDN + 'firebase-firestore.js')]); }
    catch (e) { loadP = null; throw new Error('Accounts need the internet. Check your connection and try again.'); }
    const [A, U, F] = mods;
    M = { A, U, F };
    const existing = A.getApps().find(a => a.name === APP_NAME);
    const app = existing || A.initializeApp(FIREBASE_CONFIG, APP_NAME);
    auth = U.getAuth(app); db = F.getFirestore(app);
    if (emulator && !existing) {
      U.connectAuthEmulator(auth, `http://${emulator.host}:${emulator.authPort}`, { disableWarnings: true });
      F.connectFirestoreEmulator(db, emulator.host, emulator.firestorePort);
    }
    await auth.authStateReady();
    U.onAuthStateChanged(auth, () => { remember(); emit(); });
    remember(); // onAuthStateChanged fires once right away, which tells the page
    return true;
  })();
  return loadP;
}

const MSG = {
  'auth/invalid-email': 'That email doesn\'t look right.',
  'auth/missing-password': 'Type a password.',
  'auth/weak-password': 'Use at least 6 characters for the password.',
  'auth/email-already-in-use': 'That email already has an account: sign in instead.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'No account with that email: create one.',
  'auth/too-many-requests': 'Too many tries. Wait a minute and try again.',
  'auth/popup-blocked': 'The sign-in window was blocked. Tap the button again.',
  'auth/popup-closed-by-user': 'Sign-in was closed.',
  'auth/cancelled-popup-request': 'Sign-in was closed.',
  'auth/network-request-failed': 'No connection. Try again.',
  'auth/operation-not-allowed': 'That kind of sign-in isn\'t turned on yet.',
};
const plain = e => MSG[e && e.code] || (e && e.message) || 'Something went wrong. Try again.';
const ready = () => (auth ? null : { ok: false, message: 'Still loading. Try again.' });

async function google() {
  const r = ready(); if (r) return r;
  const { U } = M, prov = new U.GoogleAuthProvider(), cur = auth.currentUser;
  try {
    if (cur && cur.isAnonymous) {
      try { await U.linkWithPopup(cur, prov); }
      catch (e) { if (e.code !== 'auth/credential-already-in-use') throw e; await U.signInWithCredential(auth, U.GoogleAuthProvider.credentialFromError(e)); }
    } else await U.signInWithPopup(auth, prov);
    remember(); emit(); return { ok: true };
  } catch (e) { return { ok: false, message: plain(e) }; }
}
async function emailSignUp(email, pw) {
  const r = ready(); if (r) return r;
  const { U } = M;
  try {
    const cur = auth.currentUser;
    if (cur && cur.isAnonymous) await U.linkWithCredential(cur, U.EmailAuthProvider.credential(String(email).trim(), pw));
    else await U.createUserWithEmailAndPassword(auth, String(email).trim(), pw);
    remember(); emit(); return { ok: true };
  } catch (e) { return { ok: false, message: plain(e) }; }
}
async function emailSignIn(email, pw) {
  const r = ready(); if (r) return r;
  try { await M.U.signInWithEmailAndPassword(auth, String(email).trim(), pw); remember(); emit(); return { ok: true }; }
  catch (e) { return { ok: false, message: plain(e) }; }
}
async function signOut() {
  if (!auth) return { ok: true };
  try { await M.U.signOut(auth); remember(); emit(); return { ok: true }; }
  catch (e) { return { ok: false, message: plain(e) }; }
}

// ------------------------------------------------------------------ finished games on the account
const col = uid => M.F.collection(db, 'games', GAME_ID, 'users', uid, 'history');
const gdoc = (uid, id) => M.F.doc(db, 'games', GAME_ID, 'users', uid, 'history', id);

async function saveGame(rec) {
  const u = user(); if (!u) return { ok: false, message: 'Not signed in.' };
  const data = JSON.stringify(rec);
  if (data.length > 200000) return { ok: false, message: 'This game is too big to save on the account.' };
  try { await M.F.setDoc(gdoc(u.uid, rec.id), { at: rec.at, data }); return { ok: true }; }
  catch (e) { return { ok: false, message: 'Couldn\'t save to your account. It\'s kept on this device.' }; }
}
async function listGames() {
  const u = user(); if (!u) return { ok: false, message: 'Not signed in.' };
  try {
    const snap = await M.F.getDocs(col(u.uid)), games = [];
    snap.docs.forEach(d => { try { games.push(JSON.parse(d.data().data)); } catch (e) {} });
    return { ok: true, games };
  } catch (e) { return { ok: false, message: 'Couldn\'t load your games. Check your connection.' }; }
}

function emuFromUrl() {
  try { const m = /[?&]emu=([^&:]+):(\d+):(\d+)/.exec(location.search); return m ? { host: m[1], authPort: +m[2], firestorePort: +m[3] } : null; } catch (e) { return null; }
}

window.CatanAccount = { load: () => load(emuFromUrl()), user, wasSignedIn, google, emailSignUp, emailSignIn, signOut, saveGame, listGames, loaded: () => !!auth };
emit();
