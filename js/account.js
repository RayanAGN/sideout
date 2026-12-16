/* Sideout · js/account.js
   Sign-in (email code, Google) and installing the app on a phone.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Sign in (lazy: browse freely, sign in only when an action needs an account) ============ */
const GUEST = 'guest';
const isGuest = () => S.me === GUEST || !S.users[S.me];
function migrateAuth() {
  if (!S.users[GUEST]) S.users[GUEST] = { id: GUEST, first: '', last: '', name: T('Guest'), email: '', level: '', guest: true };
  if (!S.authV) {
    S.authV = 1;
    S.me = GUEST;
  }
}
/* Actions that need an account, with the reason shown in the sign-in sheet. */
const NEEDS_ACCOUNT = {
  register: 'to register your team',
  editTeam: 'to manage your team',
  fav: 'to save your favorite players',
  orgMode: 'to organize tournaments',
  newEv: 'to create a tournament',
  orgStart: 'to create a tournament',
  notes: 'to get your notifications',
  cal: 'to add your matches to your calendar',
  score: 'to enter scores',
  confirm: 'to confirm this score',
  dispute: 'to dispute this score'
};
function needAccount(a) {
  if (!isGuest() || !NEEDS_ACCOUNT[a.dataset.act]) return false;
  if (a.type === 'checkbox') a.checked = !a.checked;
  ui.authNext = a;
  ui.auth = { step: 'start', why: NEEDS_ACCOUNT[a.dataset.act] };
  authModal();
  return true;
}
const G_LOGO =
  '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';
const A_LOGO =
  '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.3.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4zM13.9 4.9c.7-.9 1.2-2 1-3.2-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.2.1 2.3-.6 3.1-1.5z"/></svg>';
const PH_ICO =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>';
/* Sign in with a password. A code by email is only used twice: to confirm the address when the account is created,
   and when the password is forgotten (then a new password must be chosen right after). Google stays one tap. */
const errLine = A => (A.err ? `<span class="hint" style="color:var(--bad)">${esc(A.err)}</span>` : '');
const pwField = (id, label, ac, val) =>
  `<div class="field"><label for="${id}">${label}</label><div class="pwbox"><input id="${id}" type="password" autocomplete="${ac}" value="${esc(val || '')}"><button class="pweye" type="button" data-act="pwEye" data-v="${id}" aria-label="${T('Show the password')}">${T('Show')}</button></div></div>`;
const emailField = A =>
  `<div class="field"><label for="au-id">${T('Email')}</label><input id="au-id" type="email" inputmode="email" autocomplete="username" autocapitalize="off" placeholder="nom@exemple.com" value="${esc(A.id || '')}"></div>`;
function authModal() {
  loadGsi().catch(() => {});
  const A = ui.auth || (ui.auth = { step: 'start' }),
    back = to => `<button class="btn ghost sm" data-act="authStep" data-v="${to}" style="align-self:flex-start">‹ ${T('Back')}</button>`;
  let h = '';
  if (A.step === 'start')
    h = `${head(T('Sign in to Sideout'))}
    ${A.why ? `<p class="muted" style="margin:0">${T('You need an account ' + A.why + '.')}</p>` : ''}
    <div class="stack auth" style="gap:10px">
     ${LIVE ? `<div id="g-btn" class="gbtn"><span class="hint">${T('Connecting to Google…')}</span></div>` : `<button class="btn abtn" data-act="authGo" data-v="google">${G_LOGO}<span>${T('Continue with Google')}</span></button>`}
     <button class="btn abtn" data-act="authStep" data-v="login">${T('Continue with my email')}</button>
    </div>
    <p class="hint" style="margin:0;text-align:center">${T('We never post anything and never share your email.')}</p>`;
  else if (A.step === 'login')
    h = `${head(T('Sign in'))}${back('start')}
    ${emailField(A)}${pwField('au-pw', T('Password'), 'current-password')}${errLine(A)}
    <button class="btn primary" data-act="authLogin">${T('Sign in')}</button>
    <div class="row between" style="gap:8px"><button class="btn ghost sm" data-act="authForgot">${T('Forgot password?')}</button><button class="btn ghost sm" data-act="authStep" data-v="signup">${T('New? Create an account')}</button></div>`;
  else if (A.step === 'signup')
    h = `${head(T('Create an account'))}${back('login')}
    ${emailField(A)}${pwField('au-pw', T('Password (8 characters or more)'), 'new-password')}${pwField('au-pw2', T('Type the password again'), 'new-password')}${errLine(A)}
    <button class="btn primary" data-act="authSignup">${T('Create my account')}</button>
    <span class="hint">${T('We email you a code once, to confirm your address.')}</span>`;
  else if (A.step === 'code')
    h = `${head(A.kind === 'reset' ? T('Forgot password') : T('Confirm your email'))}
    <p class="muted" style="margin:0">${T('Code sent to {0}.', `<b>${esc(A.id)}</b>`)}</p>
    <div class="field"><label for="au-code">${T('Code')}</label><input id="au-code" class="otp num" inputmode="numeric" autocomplete="one-time-code" maxlength="10" pattern="[0-9]*" placeholder="••••••••">
     ${A.err ? errLine(A) : `<span class="hint">${LIVE ? T('Check your inbox (and junk mail). The code expires in 1 hour.') : T('Demo: any 6 digits work.')}</span>`}</div>
    <button class="btn primary" data-act="authCode">${T('Continue')}</button>
    <button class="btn ghost sm" data-act="authResend">${T('Resend the code')}</button>`;
  else if (A.step === 'newpass')
    h = `${head(T('Choose a new password'))}
    <p class="muted" style="margin:0">${T('You are signed in. Choose a new password to finish.')}</p>
    ${pwField('au-pw', T('New password (8 characters or more)'), 'new-password')}${pwField('au-pw2', T('Type the password again'), 'new-password')}${errLine(A)}
    <button class="btn primary" data-act="authNewPw">${T('Save my password')}</button>`;
  else if (A.step === 'name')
    h = `${head(T('Last step'))}
    <p class="muted" style="margin:0">${T('Your name, so your teammates and organizers recognize you.')}</p>
    <div class="row" style="gap:10px;flex-wrap:nowrap"><div class="field grow"><label for="au-first">${T('First name')}</label><input id="au-first" autocomplete="given-name" autocapitalize="words" value="${esc(A.first || '')}"></div>
     <div class="field grow"><label for="au-last">${T('Last name')}</label><input id="au-last" autocomplete="family-name" autocapitalize="words" value="${esc(A.last || '')}"></div></div>
    ${errLine(A)}
    <button class="btn primary" data-act="authName">${T('Finish')}</button>`;
  modal(h);
  if (LIVE && A.step === 'start') liveGoogleButton();
  const f =
    $('#modal #au-code') || (A.step !== 'start' && ($('#modal #au-id:placeholder-shown') || $('#modal #au-pw') || $('#modal #au-first')));
  if (f && !f.value) f.focus();
}
function authFinish(uidv) {
  const next = ui.authNext;
  ui.authNext = null;
  ui.auth = null;
  S.me = uidv;
  close();
  toast(T('Welcome, {0}!', me().first));
  render();
  if (next && next.type === 'checkbox') next.checked = !next.checked;
  if (next) setTimeout(() => onClick({ target: next, preventDefault() {}, stopPropagation() {} }), 0);
}
const okMail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
/* After signing in: a forgotten password must be replaced first, then the name if it is missing. */
function afterSignIn(A, named) {
  if (A.kind === 'reset') {
    A.step = 'newpass';
    A.err = '';
    (S.pwReset = S.pwReset || {})[S.me] = true;
    save();
    authModal();
    return;
  }
  if (named) authFinish(S.me);
  else {
    A.step = 'name';
    A.err = '';
    authModal();
  }
}
function demoUser(email) {
  return Object.values(S.users).find(u => !u.guest && !u.test && (u.email || '').toLowerCase() === email);
}
function authAct(act, a) {
  const A = ui.auth || (ui.auth = { step: 'start' }),
    fail = err => {
      A.err = typeof err === 'string' ? err : liveErr(err);
      authModal();
    };
  const readMail = () => {
    const v = ($('#au-id')?.value || A.id || '').trim().toLowerCase();
    A.id = v;
    return v;
  };
  switch (act) {
    case 'authStep':
      if ($('#au-id')) readMail();
      A.step = a.dataset.v;
      A.err = '';
      authModal();
      return true;
    case 'pwEye': {
      const i = $('#' + a.dataset.v);
      if (i) {
        i.type = i.type === 'password' ? 'text' : 'password';
        a.textContent = i.type === 'password' ? T('Show') : T('Hide');
      }
      return true;
    }
    case 'authGo':
      if (a.dataset.v === 'google') {
        googleStart();
        return true;
      }
      return true;
    case 'authLogin': {
      const em = readMail(),
        pw = $('#au-pw').value;
      if (!okMail(em)) return fail(T('This email does not look right.')), true;
      if (!pw) return fail(T('Enter your password.')), true;
      A.kind = 'login';
      if (LIVE) {
        a.disabled = true;
        livePwSignIn(em, pw)
          .then(named => afterSignIn(A, named))
          .catch(err => {
            if (/not confirmed/i.test(String(err?.message))) {
              liveResendSignup(em).catch(() => {});
              A.kind = 'signup';
              A.step = 'code';
              A.err = T('Your email is not confirmed yet: we sent you a new code.');
              authModal();
              return;
            }
            fail(/invalid login|credentials/i.test(String(err?.message)) ? T('Wrong email or password.') : err);
          });
        return true;
      }
      const u = demoUser(em);
      if (!u || (u.pw && u.pw !== pw)) return fail(T('Wrong email or password.')), true;
      authFinish(u.id);
      return true;
    }
    case 'authSignup': {
      const em = readMail(),
        pw = $('#au-pw').value,
        pw2 = $('#au-pw2').value;
      if (!okMail(em)) return fail(T('This email does not look right.')), true;
      if (pw.length < 8) return fail(T('The password needs at least 8 characters.')), true;
      if (pw !== pw2) return fail(T('The two passwords are not the same.')), true;
      A.kind = 'signup';
      A.pw = pw;
      if (LIVE) {
        a.disabled = true;
        liveSignUp(em, pw)
          .then(r => {
            if (r.state === 'exists') return fail(T('An account already uses this email. Sign in, or tap “Forgot password?”.'));
            if (r.state === 'in') return liveSignedIn(r.user).then(named => afterSignIn(A, named));
            A.step = 'code';
            A.err = '';
            authModal();
          })
          .catch(fail);
        return true;
      }
      if (demoUser(em)) return fail(T('An account already uses this email. Sign in, or tap “Forgot password?”.')), true;
      A.step = 'code';
      A.err = '';
      authModal();
      return true;
    }
    case 'authForgot': {
      const em = readMail();
      if (!okMail(em)) return fail(T('Enter your email first, then tap “Forgot password?”.')), true;
      A.kind = 'reset';
      if (LIVE) {
        a.disabled = true;
        liveSendReset(em)
          .then(() => {
            A.step = 'code';
            A.err = '';
            authModal();
          })
          .catch(err =>
            fail(
              /signups not allowed|not found|otp/i.test(String(err?.message)) ? T('No account uses this email. Create one instead.') : err
            )
          );
        return true;
      }
      if (!demoUser(em)) return fail(T('No account uses this email. Create one instead.')), true;
      A.step = 'code';
      A.err = '';
      authModal();
      return true;
    }
    case 'authResend': {
      const p = !LIVE ? Promise.resolve() : A.kind === 'signup' ? liveResendSignup(A.id) : liveSendReset(A.id);
      p.then(() => toast(T('New code sent.'))).catch(err => toast(liveErr(err)));
      return true;
    }
    case 'authCode': {
      const c = ($('#au-code').value || '').replace(/\D/g, '');
      if (LIVE ? c.length < 6 || c.length > 10 : c.length !== 6)
        return fail(LIVE ? T('Enter the whole code from the email.') : T('The code has 6 digits.')), true;
      if (LIVE) {
        a.disabled = true;
        liveVerify(A.id, c, A.kind === 'signup' ? 'signup' : 'email')
          .then(liveSignedIn)
          .then(named => afterSignIn(A, named))
          .catch(fail);
        return true;
      }
      if (A.kind === 'reset') {
        const u = demoUser(A.id);
        S.me = u.id;
        return afterSignIn(A, true), true;
      }
      A.step = 'name';
      A.err = '';
      authModal();
      return true;
    }
    case 'authNewPw': {
      const pw = $('#au-pw').value,
        pw2 = $('#au-pw2').value;
      if (pw.length < 8) return fail(T('The password needs at least 8 characters.')), true;
      if (pw !== pw2) return fail(T('The two passwords are not the same.')), true;
      const done = () => {
        if (S.pwReset) delete S.pwReset[S.me];
        save();
        toast(T('Password saved.'));
        A.kind = 'login';
        afterSignIn(A, !!me()?.first);
      };
      if (LIVE) {
        a.disabled = true;
        liveSetPassword(pw).then(done).catch(fail);
        return true;
      }
      me().pw = pw;
      done();
      return true;
    }
    case 'authName': {
      const first = $('#au-first').value.trim(),
        last = $('#au-last').value.trim();
      A.first = first;
      A.last = last;
      if (!first) return fail(T('Enter at least your first name.')), true;
      if (LIVE) {
        a.disabled = true;
        saveProfile(first, last)
          .then(() => authFinish(S.me))
          .catch(fail);
        return true;
      }
      const id = addUser(first, last, {});
      const u = S.users[id];
      u.name = (first + ' ' + last).trim();
      u.via = 'email';
      u.email = A.id;
      u.pw = A.pw || '';
      authFinish(id);
      return true;
    }
    case 'signIn':
      ui.authNext = null;
      ui.auth = { step: 'start' };
      authModal();
      return true;
    case 'signOut':
      ask(T('Sign out of Sideout on this phone?'), T('Sign out'), () => {
        const tok = ui.gTok;
        ui.gTok = null;
        if (tok && window.google?.accounts?.oauth2)
          try {
            google.accounts.oauth2.revoke(tok, () => {});
          } catch (e) {}
        S.me = GUEST;
        if (S.mode === 'org') S.mode = 'player';
        if (LIVE) liveSignOut();
        toast(T('Signed out.'));
        go('home');
      });
      return true;
  }
  return false;
}
/* Someone who reset a forgotten password and closed the sheet is asked again for the new password. */
function pwResetGuard() {
  if (!isGuest() && (S.pwReset || {})[S.me] && !$('#modal').innerHTML) {
    ui.auth = { step: 'newpass', kind: 'reset', id: me()?.email || '' };
    authModal();
  }
}
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.closest?.('#modal .sheet') && /^au-/.test(e.target.id)) {
    e.preventDefault();
    const b = $('#modal .btn.primary');
    if (b) b.click();
  }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'au-code') return;
  const n = e.target.value.replace(/\D/g, '').length;
  if (
    LIVE ? (n >= 6 && (e.inputType === 'insertFromPaste' || e.inputType === 'insertReplacementText' || !e.inputType)) || n === 8 : n === 6
  )
    $('#modal [data-act="authCode"]')?.click();
});

/* ============ Google sign-in (Google Identity Services, client side, no secret) ============ */
const GOOGLE_CLIENT_ID = '465505353141-8et5c9mb90b2oc17flhoa4hcctjof3sp.apps.googleusercontent.com';
let gsiP = null,
  gTokenClient = null;
function loadGsi() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return (
    gsiP ||
    (gsiP = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => res();
      s.onerror = () => {
        gsiP = null;
        s.remove();
        rej(new Error('gsi'));
      };
      document.head.appendChild(s);
    }))
  );
}
function gClient() {
  if (gTokenClient) return gTokenClient;
  gTokenClient = google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: 'openid email profile',
    callback: r => {
      if (r && r.access_token) googleProfile(r.access_token);
      else toast(T('Google sign-in did not finish. Try again.'));
    },
    error_callback: e => {
      toast(
        e && e.type === 'popup_closed'
          ? T('Google sign-in cancelled.')
          : e && e.type === 'popup_failed_to_open'
            ? T('Your browser blocked the Google window. Allow pop-ups, then try again.')
            : T('Google sign-in did not finish. Try again.')
      );
    }
  });
  return gTokenClient;
}
/* The account chooser must open inside the tap itself, so the library is preloaded when the sign-in sheet opens. */
function googleStart() {
  if (location.protocol === 'file:') {
    toast(T('Google sign-in works on the website only.'));
    return;
  }
  if (!window.google?.accounts?.oauth2) {
    toast(T('Connecting to Google…'));
    loadGsi()
      .then(() => toast(T('Ready. Tap “Continue with Google” again.')))
      .catch(() => toast(T('Could not reach Google. Check your connection.')));
    return;
  }
  try {
    gClient().requestAccessToken({ prompt: 'select_account' });
  } catch (e) {
    toast(T('Google sign-in did not finish. Try again.'));
  }
}
async function googleProfile(token) {
  let p;
  try {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) throw 0;
    p = await r.json();
  } catch (e) {
    toast(T('Google sign-in did not finish. Try again.'));
    return;
  }
  ui.gTok = token;
  googleSignIn(p);
}
function googleSignIn(p) {
  if (!p || !p.sub) return;
  const email = (p.email || '').toLowerCase();
  let u =
    Object.values(S.users).find(x => x.gsub === p.sub) ||
    (email && Object.values(S.users).find(x => !x.guest && !x.test && (x.email || '').toLowerCase() === email));
  if (!u) {
    const first = p.given_name || (p.name || email.split('@')[0] || 'Joueur').split(' ')[0],
      last = p.family_name || '';
    const id = addUser(first, last, {});
    u = S.users[id];
    u.name = (first + ' ' + last).trim();
  }
  Object.assign(u, { gsub: p.sub, email: email || u.email, pic: p.picture || u.pic || '', via: 'google' });
  authFinish(u.id);
}
const avatarHtml = (u, cls) =>
  u.pic
    ? `<img class="${cls || ''}" src="${esc(u.pic)}" alt="" referrerpolicy="no-referrer">`
    : esc((u.first[0] || '') + (u.last[0] || ''));

/* ============ Install the app (PWA) ============ */
let installEvt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/.test(navigator.userAgent) || isIOS();
const inAppBrowser = () => /FBAN|FBAV|Instagram|Messenger|Line\/|GSA\/|; wv\)/.test(navigator.userAgent);
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvt = e;
  showInstallBar();
  if (ui.route === 'me') render();
});
window.addEventListener('appinstalled', () => {
  installEvt = null;
  hideInstallBar();
  toast(T('Sideout is installed. Find it on your home screen.'));
  if (ui.route === 'me') render();
});
/* Browsers that have their own install window (Chrome, Samsung Internet, Edge) get it as soon as it is ready: the bar waits for it.
   Others (Safari on iPhone, Firefox) have no install window, so the bar shows the steps. */
const hasNativeInstall = () => 'onbeforeinstallprompt' in window;
function canOfferInstall() {
  return !isStandalone() && (installEvt || (isMobile() && !hasNativeInstall()));
}
function showInstallBar() {
  if (!canOfferInstall() || $('#instbar') || (S.instLater && Date.now() - S.instLater < 14 * DAY) || $('#holdbar')) return;
  const el = document.createElement('div');
  el.id = 'instbar';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', T('Install the app'));
  el.innerHTML = `<img src="${window.LIVE_SITE ? 'icon-192.png' : 'icon-test-192.png'}" alt="" width="44" height="44" onerror="this.style.visibility='hidden'"><span class="grow"><b>${T('Install the app')}</b><span class="hint">${T('Sideout on your home screen, full screen, one tap away.')}</span></span>
   <button class="btn primary sm" data-act="install">${T('Install')}</button><button class="btn ghost sm ix" data-act="installLater" aria-label="${T('Not now')}">✕</button>`;
  document.body.appendChild(el);
}
function hideInstallBar() {
  $('#instbar')?.remove();
}
async function doInstall() {
  hideInstallBar();
  if (!installEvt && hasNativeInstall() && !isStandalone()) {
    /* the browser may need a few seconds on a first visit */
    toast(T('One moment…'));
    for (let i = 0; i < 16 && !installEvt; i++) await new Promise(r => setTimeout(r, 200));
  }
  if (installEvt) {
    const e = installEvt;
    installEvt = null;
    e.prompt();
    try {
      const r = await e.userChoice;
      if (r.outcome !== 'accepted') toast(T('You can install it any time from your profile.'));
    } catch (err) {}
    return;
  }
  installHelp();
}
function installHelp() {
  const ios = isIOS(),
    box = `<span class="ikey">`;
  const steps = inAppBrowser()
    ? [
        T('This page is open inside another app. Open it in your browser first: tap ⋮ or ··· then “Open in browser”.'),
        T('Then come back to this step.')
      ]
    : ios
      ? [
          T(
            'Tap the Share button {0} at the bottom of Safari.',
            box +
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg></span>'
          ),
          T('Scroll down and tap {0}.', box + T('Add to Home Screen') + '</span>'),
          T('Tap {0} at the top right.', box + T('Add') + '</span>')
        ]
      : [
          T('Tap the menu {0} at the top right of Chrome.', box + '⋮</span>'),
          T('Tap {0} (or {1}).', box + T('Install app') + '</span>', box + T('Add to Home screen') + '</span>'),
          T('Confirm with {0}.', box + T('Install') + '</span>')
        ];
  modal(`${head(T('Install Sideout'))}<ol class="isteps">${steps.map(s => `<li>${s}</li>`).join('')}</ol>
   <p class="hint" style="margin:0">${ios ? T('On iPhone: in Safari or Chrome. If you do not see the Share button, tap ··· first. It does not work from inside Messenger or Instagram.') : T('On a Samsung phone, in Samsung Internet: ☰ then “Add page to”, then “Home screen”.')}</p>
   <button class="btn primary" data-act="close">${T('Got it')}</button>`);
}
function installCard() {
  if (isStandalone())
    return `<section class="card stack"><h2>${T('App')}</h2><span class="muted">✓ ${T('Sideout is installed on this device.')}</span></section>`;
  return `<section class="card stack"><h2>${T('App')}</h2><span class="hint">${T('Sideout on your home screen, full screen, one tap away.')}</span><button class="btn" data-act="install">${T('Install the app')}</button></section>`;
}

/* Supabase error messages, in plain words. */
function liveErr(err) {
  const m = String(err?.message || err || ''),
    st = err?.status;
  if (/should be different|same password/i.test(m)) return T('Choose a password different from the old one.');
  if (/password should|weak|at least/i.test(m)) return T('The password needs at least 8 characters.');
  if (st === 429 || /rate|too many|security purposes/i.test(m)) return T('Too many attempts. Wait a minute, then try again.');
  if (/expired|invalid|token/i.test(m)) return T('This code is not valid or has expired. Ask for a new one.');
  if (/fetch|network|Failed/i.test(m)) return T('Could not reach the Sideout server. Check your connection.');
  return T('Something went wrong. Try again.');
}
