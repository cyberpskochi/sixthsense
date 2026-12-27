/* ============================ PHONE APP ============================
   The site installs as an app: Chrome "Install app" (no download), or the Android app (APK) built by
   GitHub Actions — a Trusted Web Activity that opens this same site full screen, so Google sign-in, the
   access server, the encrypted vault and Drive backup work exactly as in the browser, and every update of
   the site reaches the phones at once.                                                                    */
const APP = {
  prompt: null,
  apkUrl: 'https://github.com/cyberpskochi/sixthsense/releases/latest/download/SIXTH-SENSE.apk',
  siteUrl: 'https://cyberpskochi.github.io/sixthsense/',
  standalone() { try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || document.referrer.startsWith('android-app://') || /[?&]app=1\b/.test(location.search); } catch { return false; } }
};
if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.warn('service worker', e)));
addEventListener('beforeinstallprompt', e => { e.preventDefault(); APP.prompt = e; const b = document.getElementById('apInstall'); if (b) b.hidden = false; });
addEventListener('appinstalled', () => { APP.prompt = null; toast('SIXTH SENSE installed — open it from the home screen', 'ok', 5000); });

VIEWS.phoneapp = el => {
  const inApp = APP.standalone(); const android = /Android/i.test(navigator.userAgent);
  el.innerHTML = pageHead('Phone app', 'SIXTH SENSE on Android phones. The app opens this same site, so sign-in, the access check, the encrypted vault and Drive backup work as in the browser, and it updates by itself whenever the site is updated.') +
    (inApp ? `<div class="notice ok" style="margin-bottom:14px">You are using SIXTH SENSE as an app on this device.</div>` : '') +
    `<div class="grid g3 pa-grid">
      <div class="card"><h3 style="margin-top:0">1 · Android app (APK)</h3>
        <p class="small muted">For officers' Android phones. Scan the code with the phone camera, or open this page on the phone and press the button.</p>
        <img src="icons/qr-apk.png" alt="QR code to download the SIXTH SENSE Android app" class="pa-qr">
        <div class="row" style="margin-top:10px;flex-wrap:wrap"><a class="btn btn-p" href="${APP.apkUrl}" rel="noopener noreferrer">⇩ Download the app (APK)</a><button class="btn-sm" id="apCopy">⧉ Copy link</button></div>
        <div class="small dim" style="margin-top:8px;word-break:break-all">${esc(APP.apkUrl)}</div></div>
      <div class="card"><h3 style="margin-top:0">2 · Install from Chrome (no download)</h3>
        <p class="small muted">On any Android phone or office computer with Chrome: the same app, added to the home screen or desktop.</p>
        <button class="btn-p" id="apInstall" ${APP.prompt ? '' : 'hidden'}>＋ Install SIXTH SENSE</button>
        <div class="pa-steps small"><p>If there is no button: open <b>${esc(APP.siteUrl)}</b> in Chrome, press <b>⋮</b> (top right) and choose <b>Install app</b> or <b>Add to Home screen</b>.</p></div>
        <img src="icons/qr-site.png" alt="QR code to open SIXTH SENSE in the phone browser" class="pa-qr" style="margin-top:6px"></div>
      <div class="card"><h3 style="margin-top:0">First install on a phone</h3>
        <div class="pa-steps small">
          <p><b>Allow the install.</b> Android asks once to allow installing apps from Chrome (or Files). Press <b>Settings</b>, turn on <b>Allow from this source</b>, go back.</p>
          <p><b>Play Protect.</b> Because the app is not from the Play Store, Android may say it is from an unknown developer. Choose <b>More details → Install anyway</b>.</p>
          <p><b>Chrome needed.</b> The app runs on Chrome (already on most Android phones). Keep Chrome updated.</p>
          <p><b>Same login.</b> Sign in with the approved Google account; create a vault passphrase for the phone. Case data stays encrypted on that phone only — move a case between devices with an encrypted backup.</p>
          <p><b>Updates.</b> Nothing to reinstall: the app always opens the latest version of the site.</p>
        </div></div>
    </div>
    ${android && !inApp ? `<div class="notice" style="margin-top:14px">This is an Android phone: press <b>Download the app</b> above, or <b>Install SIXTH SENSE</b> if the button is shown.</div>` : ''}`;
  $('#apCopy', el).onclick = () => copyText(APP.apkUrl, 'Download link');
  $('#apInstall', el).onclick = async () => { if (!APP.prompt) return toast('Use Chrome menu ⋮ → Install app', 'warn'); APP.prompt.prompt(); try { await APP.prompt.userChoice; } catch { } APP.prompt = null; $('#apInstall', el).hidden = true; };
};
