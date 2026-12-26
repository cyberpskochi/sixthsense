/* ------------------------ access-control backend (Apps Script) ------------------------
   Holds only the approved-user list and an activity log in the admin's Google Sheet.
   The backend verifies every Google access token with Google, so identities cannot be
   forged from the browser. No case data is ever sent to it.                          */
const ADM = { users: [], logs: [], pending: 0, mainAdmin: '' };
const Backend = {
  ip: '',
  url() { const u = String(CONFIG.BACKEND_URL || ''); return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) ? u : ''; },
  on() { return !!this.url() && GAuth.configured(); },
  v: 1, q: [], lastSend: 0,
  /* Many officers at once: Google runs at most 30 requests of the access server at the same time. A request that
     meets a busy server (network error, "too many" reply, HTTP 429 / 5xx, or a page that is not JSON) is retried
     after a short random wait, so a burst of logins at 10 am queues up instead of failing.                    */
  async call(action, data = {}, tries = 4) {
    for (let k = 0; ; k++) {
      try { return await this.once(action, data); }
      catch (e) { if (!e.retry || k >= tries - 1) throw e; await sleep(Math.min(8000, 700 * 2 ** k) + Math.random() * 900); }
    }
  },
  async once(action, data) {
    const tok = await GAuth.ensure();
    let r;
    try { r = await fetch(this.url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({}, data, { action, token: tok, ip: this.ip })), redirect: 'follow', cache: 'no-store', credentials: 'omit' }); }
    catch (e) { const er = new Error('Cannot reach the SIXTH SENSE access server'); er.retry = true; throw er; }
    let j; try { j = await r.json(); } catch { const er = new Error(r.status === 429 || r.status >= 500 ? 'Access server busy — please try again' : 'Access server returned an invalid reply (check the deployment is "Anyone")'); er.retry = r.status === 429 || r.status >= 500 || r.ok; throw er; }
    if (!j.ok) { const er = new Error(j.error || 'Access server error'); er.retry = /too many|simultaneous|invoked|try again|lock|timed out|timeout|exceeded|busy|unavailable/i.test(er.message); throw er; }
    if (j.v) this.v = j.v;
    return j;
  },
  /* Activity log entries wait in the browser and go to the server together (with the 5-minute access check, or after
     a minute) — one request and one quota write instead of one per action.                                        */
  log(action, detail = '') {
    if (!this.on() || !GAuth.valid() || !S.user || S.user.role === 'pending') return;
    const e = { action: String(action).slice(0, 60), detail: String(detail).slice(0, 300), ts: new Date().toISOString() };
    if (this.v < 2) { this.call('log', { entry: e }, 2).catch(() => {}); return; } // older access server: one by one
    this.q.push(e); if (this.q.length > 120) this.q.splice(0, this.q.length - 120);
    if (/^SIGN OUT|^VAULT RESET/.test(e.action)) this.flush(); else if (!this.ft) this.ft = setTimeout(() => { this.ft = null; this.flush(); }, 60000 + Math.random() * 20000);
  },
  async flush() { if (!this.q.length || !this.on() || !GAuth.valid()) return; const batch = this.q.splice(0, 60); try { await this.call('log', { entries: batch }, 3); this.lastSend = Date.now(); } catch (e) { this.q.unshift(...batch); } },
  async publicIP() { try { const r = await fetch('https://api.ipify.org?format=json', { cache: 'no-store', credentials: 'omit' }); return (await r.json()).ip || ''; } catch { return ''; } },
  log(action, detail = '') { if (!this.on() || !GAuth.valid() || !S.user || S.user.role === 'pending') return; this.call('log', { entry: { action, detail: String(detail).slice(0, 300) } }).catch(() => {}); }
};
/* Heartbeat: a blocked or deleted user is signed out within ~5 minutes. Each browser picks its own random moment
   (so 100 officers who opened the app together do not all call at once) and a hidden tab waits until it is visible. */
const Heartbeat = {
  last: Date.now(),
  async beat() {
    if (!Backend.on() || !S.user || !S.user.google || !GAuth.valid()) return; this.last = Date.now();
    try {
      const entries = Backend.v >= 2 ? Backend.q.splice(0, 60) : [];
      let r; try { r = await Backend.call('check', entries.length ? { entries } : {}, 3); } catch (e) { if (entries.length) Backend.q.unshift(...entries); throw e; }
      if (r.status !== 'approved') { signOut('Your access has been withdrawn by the admin.'); return; }
      if (r.role !== S.user.role) { S.user.role = r.role; if ($('#nav')) renderShell(), go(S.view === 'users' && r.role !== 'admin' ? (S.cur ? 'dashboard' : 'cases') : S.view); }
    } catch (e) { /* network hiccup — try again next time */ }
  },
  tick() { setTimeout(async () => { if (!document.hidden) await Heartbeat.beat(); Heartbeat.tick(); }, 300000 + Math.random() * 60000); }
};
setTimeout(() => Heartbeat.tick(), Math.random() * 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - Heartbeat.last > 330000) Heartbeat.beat(); });
