/* Stage Stories — update page.

   Everything a visitor sees is stored in content/site.json plus the photos
   in media/. This page edits those and nothing else.

   Where a save goes depends on where the page is opened:
     - on the live site, it is written to the site's GitHub repository with
       the owner's access key (one commit per save; the site republishes
       itself about a minute later);
     - on this computer's preview server (tools/serve.pl), it is written
       straight to the files on disk, so everything can be tried safely.

   Requests sent from the Contact me page are the one thing NOT kept with the
   site, because the site's files are public and a request holds someone's
   name, number and email. They go to a small private inbox in the owner's
   own Google account (admin/inbox.gs.txt is its code); this page reads them
   from there and, when a booking is confirmed, blocks the day or the hours
   on the public calendar in content/site.json.

   No third-party scripts are loaded here: the access key lives in this
   browser's storage, so nothing else should be running on the page. */
(() => {
  'use strict';

  const ROOT = new URL('../', document.currentScript.src).href; // the site root
  // Where things are kept in this browser (see "keys" further down).
  const VAULT = 'stagestories.admin.vault';     // the access key and the inbox key, locked with this device's password
  const STARTER = 'stagestories.admin.starter'; // present while that password is still the one every device starts with
  const OPEN = 'stagestories.admin.open';       // the unlocked keys, for this tab only
  const AWAY = 'stagestories.admin.away';       // when this tab was last put aside
  const KEY = 'stagestories.admin.key';         // earlier versions kept the access key here with no lock on it
  const INBOX = 'stagestories.admin.inbox';     // the inbox key: unlocked here only on the preview server
  const AWAY_LIMIT = 15 * 60 * 1000;            // put aside for longer than this, the page asks for the password again
  const LANGS = ['English', 'Hindi', 'Gujarati'];
  const app = document.getElementById('app');
  // trail: the screens visited, oldest first, so Back returns to the one you
  // actually came from. swap, expect and stay are notes passed to route() by
  // the helpers that move between screens (see "moving around").
  const S = { store: null, content: null, dirty: false, route: '', fresh: new Map(), wired: false, enq: { items: null, at: 0 }, trail: [], swap: false, expect: null, stay: false };

  /* ---------------------------------------------------------------- helpers */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else if (v === true) { if (k in el) el[k] = true; else el.setAttribute(k, ''); }
        else el.setAttribute(k, v);
      }
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
    return el;
  }

  const PATHS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4.500h6V7M6.500 7l1 12.500h9l1-12.500M10 11v5M14 11v5"/>',
    star: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
    out: '<path d="M14 5h5v5M19 5l-8 8M11 6H6.500A1.500 1.500 0 0 0 5 7.500v10A1.500 1.500 0 0 0 6.500 19h10a1.500 1.500 0 0 0 1.500-1.500V13"/>',
    photo: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10.500" r="1.800"/><path d="M4 17l5-4.500 3.500 3 3-2.500L21 17"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.500v5l4.500-2.500z"/>',
    play: '<path d="M8 5.500v13l11-6.500z" fill="currentColor" stroke="none"/>',
    calendar: '<rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
    quote: '<path d="M4 12.500h4.500V17H4zM13.500 12.500H18V17h-4.500z"/><path d="M4 12.500C4 9 6 6.500 9 6M13.500 12.500c0-3.500 2-6 5-6.500"/>',
    tag: '<path d="M4 4.500h7.500l8 8-7.500 7.500-8-8z"/><circle cx="8.500" cy="9" r="1.400"/>',
    text: '<path d="M5 6.500h14M5 12h14M5 17.500h9"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>',
    lock: '<rect x="5" y="10.500" width="14" height="9.500" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
    alert: '<path d="M12 4l9 15.500H3z"/><path d="M12 10v4.500M12 17v.5"/>',
    copy: '<rect x="8.500" y="8.500" width="12" height="12" rx="2.500"/><path d="M15.500 8.500V6A2.500 2.500 0 0 0 13 3.500H6A2.500 2.500 0 0 0 3.500 6v7A2.500 2.500 0 0 0 6 15.500h2.500"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7.500l8 6 8-6"/>',
    whatsapp: '<path d="M3.500 20.500l1.300-4.600a8.500 8.500 0 1 1 3.400 3.300l-4.700 1.300z"/><path d="M9 8.500c0 3.500 3 6.500 6.500 6.500l1-1.800-2-1-.8.9c-1.200-.5-2.200-1.500-2.700-2.700l.9-.8-1-2L9 8.500z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
    inbox: '<path d="M3.500 13.500l2.300-7.200A2 2 0 0 1 7.700 5h8.600a2 2 0 0 1 1.900 1.300l2.300 7.200v4a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M3.500 13.500H8l1.200 2.500h5.600l1.200-2.500h4.500"/>',
  };
  const icon = (name) => {
    const t = document.createElement('template');
    t.innerHTML = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ''}</svg>`;
    return t.content.firstChild;
  };
  const MARK = '<svg viewBox="0 0 30 34" aria-hidden="true"><path d="M3 33V15a12 12 0 0 1 24 0v18" fill="none" stroke="#23102b" stroke-width="2.600" stroke-linecap="round"/><path d="M15 11.500c.5 3.800 1.300 6.200 7.500 7.500-6.200 1.300-7 3.700-7.500 7.500-.5-3.800-1.300-6.200-7.500-7.500 6.200-1.300 7-3.700 7.500-7.500z" fill="#ffb224"/></svg>';

  const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parseDate = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const fmtDate = (iso) => parseDate(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
  const rand = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  const uid = (p) => `${p}-${rand()}`;
  const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const isDay = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''));
  const fmtDay = (iso) => parseDate(iso).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  // Times of day, as the "HH:MM" a time field gives: "17:30" reads "5:30 pm".
  const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || ''));
  const fmtTime = (t) => { const hr = Number(t.slice(0, 2)); const m = t.slice(3, 5); return `${((hr + 11) % 12) + 1}${m === '00' ? '' : `:${m}`} ${hr < 12 ? 'am' : 'pm'}`; };
  const fmtHours = (b) => `${fmtTime(b.from)} to ${fmtTime(b.to)}`;
  // A time some minutes later, wrapping past midnight (an evening can end at 1 am).
  const addMins = (t, n) => { const total = (Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) + n) % 1440; return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`; };
  // A phone number as WhatsApp wants it: digits only, starting with the country code.
  const waNumber = (phone) => {
    let d = String(phone || '').replace(/\D/g, '');
    if (/^0[2-478]\d{8}$/.test(d)) d = `61${d.slice(1)}`;   // an Australian number typed the local way
    else if (/^4\d{8}$/.test(d)) d = `61${d}`;              // ...or without its leading 0
    else if (d.startsWith('00')) d = d.slice(2);
    return d;
  };
  const ago = (iso) => {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (!(s >= 0)) return '';
    if (s < 90) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} minutes ago`;
    if (s < 86400) return `${plural(Math.round(s / 3600), 'hour', 'hours')} ago`;
    if (s < 86400 * 14) return `${plural(Math.round(s / 86400), 'day', 'days')} ago`;
    return `on ${new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  };
  const newKey = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const mediaUrl = (p) => S.fresh.get(p) || (/^(?:https?:|blob:|data:)/.test(p) ? p : ROOT + p);
  const markDirty = () => { S.dirty = true; };
  let seq = 0;
  const nid = () => `f${++seq}`;

  // Every photo object inside a piece of content, however deeply nested.
  function mediaIn(obj, out = []) {
    if (!obj || typeof obj !== 'object') return out;
    if (typeof obj.src === 'string') out.push(obj);
    for (const v of Object.values(obj)) if (v && typeof v === 'object') mediaIn(v, out);
    return out;
  }

  function toast(text, kind = '') {
    const t = h('div', { class: `toast ${kind}`, role: 'status' }, text);
    document.getElementById('toasts').append(t);
    setTimeout(() => t.remove(), kind === 'bad' ? 7000 : 4200);
  }
  function busy(on, text) {
    document.getElementById('busy').hidden = !on;
    if (text) document.getElementById('busy-text').textContent = text;
  }

  /* ----------------------------------------------------------------- stores */
  class Fail extends Error {
    constructor(message, status) { super(message); this.status = status; }
  }

  function localStore() {
    const put = async (path, body, type) => {
      const r = await fetch(`/__local/file?path=${encodeURIComponent(path)}`, { method: 'PUT', headers: { 'X-Stage-Local': '1', 'Content-Type': type }, body });
      if (!r.ok) throw new Fail(`Could not save ${path} on this computer.`, r.status);
    };
    return {
      live: false,
      label: 'Test mode: saving to this computer only',
      async load() {
        const r = await fetch(`${ROOT}content/site.json`, { cache: 'no-store' });
        if (!r.ok) throw new Fail('Could not read the site content.', r.status);
        return r.json();
      },
      async save({ mutate, files, deletes, progress }) {
        for (let i = 0; i < files.length; i++) {
          progress(`Saving photo ${Math.floor(i / 2) + 1} of ${Math.ceil(files.length / 2)}…`);
          await put(files[i].path, files[i].blob, 'image/jpeg');
        }
        progress('Saving your changes…');
        const content = await this.load();
        mutate(content);
        const json = `${JSON.stringify(content, null, 2)}\n`;
        await put('content/site.json', json, 'application/json');
        for (const p of deletes) {
          if (!json.includes(`"${p}"`)) await fetch(`/__local/file?path=${encodeURIComponent(p)}`, { method: 'DELETE', headers: { 'X-Stage-Local': '1' } });
        }
        return content;
      },
    };
  }

  function explain(status, msg) {
    if (status === 401) return 'Your access key is no longer accepted. Unlock again with a new key.';
    if (status === 403 && /rate limit|abuse|secondary/i.test(msg)) return 'GitHub is asking us to slow down. Wait a few minutes and try again.';
    if (status === 403) return 'This access key is not allowed to make changes. It needs "Contents: Read and write" permission for the site.';
    if (status === 404) return 'The site storage could not be found with this access key.';
    if (status === 409 || status === 422) return 'Another change was saved at the same moment. Please try again.';
    if (status >= 500) return 'GitHub is having trouble right now. Wait a minute and try again.';
    return `Something went wrong (${status}). Nothing was changed.`;
  }

  function githubStore(cfg, token) {
    const api = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}`;
    const call = async (path, o = {}) => {
      let res;
      try {
        res = await fetch(api + path, {
          method: o.method || 'GET',
          cache: 'no-store',
          headers: {
            Accept: o.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
            'X-GitHub-Api-Version': '2022-11-28',
            ...(o.body ? { 'Content-Type': 'application/json' } : {}),
          },
          body: o.body ? JSON.stringify(o.body) : undefined,
        });
      } catch {
        throw new Fail("Couldn't reach GitHub. Check your internet connection and try again.", 0);
      }
      if (!res.ok) {
        let msg = '';
        try { msg = (await res.json()).message || ''; } catch { /* no body */ }
        throw new Fail(explain(res.status, msg), res.status);
      }
      return o.raw ? res.text() : res.json();
    };
    const base64 = (blob) => new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1]);
      r.onerror = () => reject(new Fail('A photo could not be read.', 0));
      r.readAsDataURL(blob);
    });
    return {
      live: true,
      cfg,
      token,
      label: 'Connected: changes go live in about a minute',
      check: () => call(''),
      async load() { return JSON.parse(await call(`/contents/content/site.json?ref=${encodeURIComponent(cfg.branch)}`, { raw: true })); },
      // One commit per save: photos, the content file and any removals land
      // together, so the site can never point at a photo that is not there.
      async save({ mutate, files, deletes, message, progress }) {
        const blobs = [];
        for (let i = 0; i < files.length; i++) {
          progress(`Uploading photo ${Math.floor(i / 2) + 1} of ${Math.ceil(files.length / 2)}…`);
          const made = await call('/git/blobs', { method: 'POST', body: { content: await base64(files[i].blob), encoding: 'base64' } });
          blobs.push({ path: files[i].path, sha: made.sha });
        }
        progress('Publishing your changes…');
        for (let attempt = 0; ; attempt++) {
          const head = (await call(`/git/ref/heads/${encodeURIComponent(cfg.branch)}`)).object.sha;
          const parent = await call(`/git/commits/${head}`);
          // Start from what is published right now, not from what this page
          // loaded earlier, so a save from another device is never undone.
          const content = JSON.parse(await call(`/contents/content/site.json?ref=${head}`, { raw: true }));
          mutate(content);
          const json = `${JSON.stringify(content, null, 2)}\n`;
          const gone = deletes.filter((p) => !json.includes(`"${p}"`));
          const entries = (withDeletes) => [
            { path: 'content/site.json', mode: '100644', type: 'blob', content: json },
            ...blobs.map((b) => ({ path: b.path, mode: '100644', type: 'blob', sha: b.sha })),
            ...(withDeletes ? gone.map((p) => ({ path: p, mode: '100644', type: 'blob', sha: null })) : []),
          ];
          let tree;
          try {
            tree = await call('/git/trees', { method: 'POST', body: { base_tree: parent.tree.sha, tree: entries(true) } });
          } catch (e) {
            // Removing a file that is already gone is refused; the save itself is still good.
            if (!gone.length || e.status !== 422) throw e;
            tree = await call('/git/trees', { method: 'POST', body: { base_tree: parent.tree.sha, tree: entries(false) } });
          }
          // A fixed author keeps a personal email address out of the public history.
          const commit = await call('/git/commits', { method: 'POST', body: { message, tree: tree.sha, parents: [head], ...(cfg.author ? { author: cfg.author } : {}) } });
          try {
            await call(`/git/refs/heads/${encodeURIComponent(cfg.branch)}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
            return content;
          } catch (e) {
            if ((e.status === 422 || e.status === 409) && attempt < 2) continue; // someone saved in between: redo on top of theirs
            throw e;
          }
        }
      },
    };
  }

  function repoConfig() {
    const c = { ...(window.STAGE_ADMIN || {}) };
    const host = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
    if (host) {
      c.owner = host[1];
      const seg = location.pathname.split('/').filter(Boolean);
      c.repo = seg.length > 1 ? seg[0] : c.repo || `${host[1]}.github.io`;
    }
    c.branch = c.branch || 'main';
    return c.owner && c.repo ? c : null;
  }

  /* ------------------------------------------------------------------- keys */
  // This page needs two keys: the access key that saves the site, and the key
  // to the enquiry inbox. They are kept on this device locked with a password:
  // what is stored is scrambled, and only the password turns it back. Once the
  // password has been typed the keys stay open for this tab, until it is closed
  // or put aside for a quarter of an hour.
  //
  // The password is a second lock, not a replacement for the private sign-in
  // link. A device has to be given the keys by that link once before there is
  // anything for a password to open. That is deliberate: this page is on the
  // public internet, so a short password on its own would let in anyone who
  // guessed it. A newly signed-in device starts with the starter password from
  // config.js, and the owner changes it under "Password & devices".
  //
  // On the preview server there is no access key and nothing is locked; the
  // inbox key is kept as it always was, so the enquiry screens can be tried.
  const K = { key: '', inbox: '', bits: null, salt: null, locked: false };
  const starterPassword = () => String((window.STAGE_ADMIN || {}).password || 'Juhi');
  const usingStarter = () => K.locked && localStorage.getItem(STARTER) === '1';
  const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const unb64 = (text) => Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0));
  const tabNote = () => JSON.stringify({ key: K.key, inbox: K.inbox, bits: b64(K.bits), salt: b64(K.salt) });

  // Turns a password into the 256 bits that lock and unlock the keys. Slow on
  // purpose (a quarter of a million rounds), so guesses cannot be tried quickly.
  async function bitsFrom(password, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 250000 }, base, 256));
  }

  // Writes the keys back to this device after one of them changes.
  async function keep() {
    if (!K.locked) { // the preview server
      if (K.inbox) localStorage.setItem(INBOX, K.inbox); else localStorage.removeItem(INBOX);
      return;
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const aes = await crypto.subtle.importKey('raw', K.bits, 'AES-GCM', false, ['encrypt']);
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(JSON.stringify({ key: K.key, inbox: K.inbox })));
    localStorage.setItem(VAULT, JSON.stringify({ v: 1, salt: b64(K.salt), iv: b64(iv), data: b64(data) }));
    sessionStorage.setItem(OPEN, tabNote());
  }

  // Locks the keys with a password: a new sign-in, or a change of password.
  async function lockWith(password, keys, starter) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const bits = await bitsFrom(password, salt);
    Object.assign(K, { key: keys.key, inbox: keys.inbox || '', bits, salt, locked: true });
    await keep();
    if (starter) localStorage.setItem(STARTER, '1'); else localStorage.removeItem(STARTER);
    sessionStorage.removeItem(AWAY);
    // Earlier versions kept both keys here with no lock on them.
    localStorage.removeItem(KEY);
    localStorage.removeItem(INBOX);
  }

  // Opens the locked keys with a password. False when it is the wrong one.
  async function openWith(password) {
    try {
      const v = JSON.parse(localStorage.getItem(VAULT));
      const salt = unb64(v.salt);
      const bits = await bitsFrom(password, salt);
      const aes = await crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['decrypt']);
      const keys = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(v.iv) }, aes, unb64(v.data))));
      Object.assign(K, { key: keys.key, inbox: keys.inbox || '', bits, salt, locked: true });
      sessionStorage.setItem(OPEN, tabNote());
      sessionStorage.removeItem(AWAY);
      return true;
    } catch {
      return false;
    }
  }

  // The keys this tab already has open, unless it was put aside for too long.
  function stillOpen() {
    try {
      const away = Number(sessionStorage.getItem(AWAY) || 0);
      sessionStorage.removeItem(AWAY);
      if (away && Date.now() - away > AWAY_LIMIT) { sessionStorage.removeItem(OPEN); return false; }
      const o = JSON.parse(sessionStorage.getItem(OPEN));
      if (!o || !o.key) return false;
      Object.assign(K, { key: o.key, inbox: o.inbox || '', bits: unb64(o.bits), salt: unb64(o.salt), locked: true });
      return true;
    } catch {
      return false;
    }
  }

  // Closes the keys in this tab; the password opens them again.
  function lockNow() {
    sessionStorage.removeItem(OPEN);
    sessionStorage.removeItem(AWAY);
    location.reload();
  }

  // Signing out: this device forgets the keys altogether.
  function forgetKeys() {
    for (const k of [VAULT, STARTER, KEY, INBOX]) localStorage.removeItem(k);
    sessionStorage.removeItem(OPEN);
    sessionStorage.removeItem(AWAY);
    Object.assign(K, { key: '', inbox: '', bits: null, salt: null, locked: false });
  }

  // Notes when the tab is put aside, and locks it if it comes back too late.
  // Typing that has not been saved is never thrown away: the lock waits.
  function watchAway() {
    const mark = () => { if (K.locked) sessionStorage.setItem(AWAY, String(Date.now())); };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { mark(); return; }
      const away = Number(sessionStorage.getItem(AWAY) || 0);
      sessionStorage.removeItem(AWAY);
      if (K.locked && away && Date.now() - away > AWAY_LIMIT && !S.dirty) lockNow();
    });
    window.addEventListener('pagehide', mark);
  }

  async function commit({ message, mutate, files = [], removed = [], quiet = false }) {
    const deletes = [];
    for (const m of removed) for (const p of [m.src, m.thumb]) if (p && p.startsWith('media/uploads/')) deletes.push(p);
    busy(true, 'Saving…');
    try {
      S.content = await S.store.save({ message: String(message).slice(0, 72), mutate, files, deletes, progress: (t) => busy(true, t) });
      for (const f of files) S.fresh.set(f.path, URL.createObjectURL(f.blob));
      S.dirty = false;
      if (!quiet) toast(S.store.live ? 'Saved. Your site will show it in about a minute.' : 'Saved on this computer.');
      return true;
    } catch (e) {
      toast(e instanceof Fail ? e.message : 'Something went wrong. Nothing was changed.', 'bad');
      if (!(e instanceof Fail)) console.error(e);
      return false;
    } finally {
      busy(false);
    }
  }

  /* ----------------------------------------------------------------- photos */
  // Phone photos are far bigger than a web page needs. Each one is redrawn
  // here, in the browser, as a large copy and a small copy before upload.
  async function prepare(file) {
    let src;
    try {
      src = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      src = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error('unreadable'));
        im.src = URL.createObjectURL(file);
      });
    }
    const W = src.width || src.naturalWidth;
    const H = src.height || src.naturalHeight;
    const render = (max, quality) => new Promise((resolve, reject) => {
      const s = Math.min(1, max / Math.max(W, H));
      const w = Math.max(1, Math.round(W * s));
      const hh = Math.max(1, Math.round(H * s));
      const c = document.createElement('canvas');
      c.width = w; c.height = hh;
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, w, hh);
      x.imageSmoothingQuality = 'high';
      x.drawImage(src, 0, 0, w, hh);
      c.toBlob((blob) => (blob ? resolve({ blob, w, h: hh }) : reject(new Error('encode'))), 'image/jpeg', quality);
    });
    const large = await render(1600, 0.82);
    const small = await render(640, 0.78);
    if (src.close) src.close();
    return { large: large.blob, small: small.blob, w: large.w, h: large.h, tw: small.w, preview: URL.createObjectURL(small.blob) };
  }

  const saveCtx = (name) => {
    const d = new Date();
    return { files: [], removed: [], stamp: `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}`, slug: slugify(name) || 'photo' };
  };

  /* --------------------------------------------------------- form controls */
  function wrap(f, id, ...kids) {
    const err = h('p', { class: 'err', hidden: true });
    const el = h('div', { class: 'field' },
      f.label ? h('label', { for: id }, f.label) : null, ...kids,
      f.hint ? h('p', { class: 'hint' }, f.hint) : null, err);
    return { el, setError(msg) { err.hidden = !msg; err.textContent = msg || ''; el.classList.toggle('bad', !!msg); } };
  }

  function inputControl(f, v) {
    const id = nid();
    const input = h('input', {
      id, type: f.type, value: v ?? '', placeholder: f.placeholder || (f.type === 'month' ? 'YYYY-MM' : null),
      autocomplete: 'off', inputmode: f.type === 'number' ? 'numeric' : null, min: f.min, max: f.max,
    });
    const w = wrap(f, id, input);
    return {
      el: w.el, setError: w.setError, focus: () => input.focus(),
      get: () => (f.type === 'number' ? Number(input.value) || 0 : input.value.trim()),
      check() {
        const val = input.value.trim();
        if (f.required && !val) return 'Please fill this in.';
        if (val && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) return 'That email address does not look right.';
        if (val && f.type === 'url' && !/^https?:\/\/\S+$/i.test(val)) return 'Please paste the full link, starting with https://';
        if (val && f.type === 'month' && !/^\d{4}-\d{2}$/.test(val)) return 'Use the form 2026-10 (year, then month).';
        if (val && f.test) return f.test(val);
        return null;
      },
    };
  }

  function photoControl(f, value, single) {
    const original = single ? (value && value.src ? [value] : []) : (value || []);
    let items = original.map((media) => ({ media }));
    const grid = h('div', { class: 'ph-grid' });
    const note = h('p', { class: 'hint', hidden: true });
    const addLabel = h('span');
    const input = h('input', { type: 'file', accept: 'image/*', multiple: !single, class: 'sr-only', tabindex: '-1' });
    const add = h('button', { type: 'button', class: 'ph-add', onclick: () => input.click() }, icon('photo'), addLabel);
    const err = h('p', { class: 'err', hidden: true });

    const draw = () => {
      grid.replaceChildren(...items.map((it, i) => h('div', { class: 'ph' },
        h('img', { src: it.pending ? it.pending.preview : mediaUrl(it.media.thumb || it.media.src), alt: '' }),
        !single && i === 0 && items.length > 1 ? h('span', { class: 'ph-cover' }, 'Cover') : null,
        h('div', { class: 'ph-tools' },
          !single && i > 0 ? h('button', { type: 'button', title: 'Make this the cover photo', 'aria-label': 'Make this the cover photo', onclick: () => { items.unshift(items.splice(i, 1)[0]); draw(); markDirty(); } }, icon('star')) : null,
          h('button', { type: 'button', title: 'Remove this photo', 'aria-label': 'Remove this photo', onclick: () => { items.splice(i, 1); draw(); markDirty(); } }, icon('trash'))))));
      addLabel.textContent = single ? (items.length ? 'Choose a different photo' : 'Choose a photo') : (items.length ? 'Add more photos' : 'Add photos');
    };
    input.addEventListener('change', async () => {
      const files = [...input.files];
      input.value = '';
      for (let i = 0; i < files.length; i++) {
        note.hidden = false;
        note.textContent = `Getting photo ${i + 1} of ${files.length} ready…`;
        try {
          const pending = await prepare(files[i]);
          if (single) items = [];
          items.push({ pending });
          draw();
          markDirty();
        } catch {
          toast(`"${files[i].name}" could not be read. Try a JPG or PNG photo.`, 'bad');
        }
      }
      note.hidden = true;
      err.hidden = true;
    });
    draw();

    return {
      el: h('div', { class: `field${single ? ' ph-single' : ''}` }, f.label ? h('span', { class: 'label' }, f.label) : null, grid, add, input, note, f.hint ? h('p', { class: 'hint' }, f.hint) : null, err),
      setError(msg) { err.hidden = !msg; err.textContent = msg || ''; },
      focus: () => add.focus(),
      check: () => (f.required && !items.length ? 'Please add at least one photo.' : null),
      count: () => items.length,
      get(ctx) {
        const kept = new Set();
        const out = items.map((it) => {
          if (!it.pending) { kept.add(it.media.src); return it.media; }
          const base = `media/uploads/${ctx.stamp}/${ctx.slug}-${rand()}`;
          ctx.files.push({ path: `${base}.jpg`, blob: it.pending.large }, { path: `${base}-sm.jpg`, blob: it.pending.small });
          return { src: `${base}.jpg`, thumb: `${base}-sm.jpg`, w: it.pending.w, h: it.pending.h, tw: it.pending.tw, alt: '' };
        });
        for (const m of original) if (!kept.has(m.src)) ctx.removed.push(m);
        return single ? out[0] || null : out;
      },
    };
  }

  const CONTROL = {
    text: inputControl, email: inputControl, tel: inputControl, url: inputControl,
    date: inputControl, month: inputControl, number: inputControl,
    textarea(f, v) {
      const id = nid();
      const ta = h('textarea', { id, rows: f.rows || 4, value: v ?? '', placeholder: f.placeholder });
      const w = wrap(f, id, ta);
      return { el: w.el, setError: w.setError, focus: () => ta.focus(), get: () => ta.value.trim(), check: () => (f.required && !ta.value.trim() ? 'Please fill this in.' : null) };
    },
    select(f, v) {
      const id = nid();
      let opts = (typeof f.options === 'function' ? f.options(S.content) : f.options).map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
      if (v && !opts.some((o) => o.value === v)) opts = [...opts, { value: v, label: v }];
      const sel = h('select', { id },
        f.required ? null : h('option', { value: '' }, f.blank || 'Not set'),
        opts.map((o) => h('option', { value: o.value, selected: o.value === v }, o.label)));
      const w = wrap(f, id, sel);
      return { el: w.el, setError: w.setError, focus: () => sel.focus(), get: () => sel.value, check: () => (f.required && !sel.value ? 'Please choose one.' : null) };
    },
    toggle(f, v) {
      const input = h('input', { type: 'checkbox', checked: !!v });
      return { el: h('div', { class: 'field' }, h('label', { class: 'switch' }, input, h('i'), h('span', {}, f.label)), f.hint ? h('p', { class: 'hint' }, f.hint) : null), get: () => input.checked };
    },
    lines(f, v) {
      const id = nid();
      const ta = h('textarea', { id, rows: f.rows || Math.max(3, (v || []).length + 1), value: (v || []).join('\n') });
      const w = wrap({ ...f, hint: f.hint || 'One on each line.' }, id, ta);
      return {
        el: w.el, setError: w.setError, focus: () => ta.focus(),
        get: () => ta.value.split('\n').map((s) => s.trim()).filter(Boolean),
        check: () => (f.required && !ta.value.trim() ? 'Please add at least one line.' : null),
      };
    },
    checks(f, v) {
      const set = new Set(v || []);
      const boxes = f.options.map((o) => h('input', { type: 'checkbox', value: o, checked: set.has(o) }));
      return {
        el: h('div', { class: 'field' }, h('span', { class: 'label' }, f.label), h('div', { class: 'pills' }, boxes.map((b) => h('label', { class: 'pill' }, b, h('span', {}, b.value))))),
        get: () => boxes.filter((b) => b.checked).map((b) => b.value),
      };
    },
    photos: (f, v) => photoControl(f, v, false),
    photo: (f, v) => photoControl(f, v, true),
    // A list of small forms: FAQ entries, services, steps and so on.
    list(f, v) {
      const rows = [];
      const box = h('div', { class: 'rep' });
      const titleKey = f.titleKey || f.fields[0].key;
      const label = (val) => String(val || '').replace(/\*/g, '').trim() || f.newLabel || 'New item';
      const sync = () => {
        box.replaceChildren(...rows.map((r) => r.el));
        rows.forEach((r, i) => { r.up.disabled = i === 0; r.down.disabled = i === rows.length - 1; });
      };
      const add = (val, open) => {
        const form = buildFields(f.fields, val);
        const title = h('span', { class: 'rep-title' }, label(val && val[titleKey]));
        const r = { form };
        const move = (d) => (e) => {
          e.preventDefault();
          const i = rows.indexOf(r);
          const j = i + d;
          if (j < 0 || j >= rows.length) return;
          rows.splice(i, 1);
          rows.splice(j, 0, r);
          sync();
          markDirty();
        };
        r.up = h('button', { type: 'button', title: 'Move up', 'aria-label': 'Move up', onclick: move(-1) }, icon('up'));
        r.down = h('button', { type: 'button', title: 'Move down', 'aria-label': 'Move down', onclick: move(1) }, icon('down'));
        const del = h('button', { type: 'button', title: 'Remove', 'aria-label': 'Remove', onclick: (e) => {
          e.preventDefault();
          if (!confirm('Remove this from the list?')) return;
          rows.splice(rows.indexOf(r), 1);
          sync();
          markDirty();
        } }, icon('trash'));
        r.el = h('details', { class: 'rep-row', open: !!open }, h('summary', {}, title, h('span', { class: 'rep-tools' }, r.up, r.down, del)), form.el);
        form.el.addEventListener('input', () => { title.textContent = label(form.controls[titleKey].get()); });
        rows.push(r);
        return r;
      };
      (v || []).forEach((val) => add(val, false));
      sync();
      const more = h('button', { type: 'button', class: 'btn btn-ghost btn-sm rep-add', onclick: () => {
        const r = add(null, true);
        sync();
        markDirty();
        r.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } }, icon('plus'), f.addLabel || 'Add another');
      return {
        el: h('div', { class: 'field' }, h('span', { class: 'label' }, f.label), f.hint ? h('p', { class: 'hint' }, f.hint) : null, box, more),
        setError() {},
        check() {
          for (const r of rows) {
            if (!r.form.check()) { r.el.open = true; r.form.check(); return 'Something in this list needs fixing.'; }
          }
          return null;
        },
        get: (ctx) => rows.map((r) => r.form.get(ctx)),
      };
    },
  };

  function buildFields(fields, obj) {
    const controls = {};
    const el = h('div', { class: 'fields' });
    for (const f of fields) {
      controls[f.key] = CONTROL[f.type](f, obj ? obj[f.key] : undefined);
      el.append(controls[f.key].el);
    }
    return {
      el, controls,
      check() {
        let first = null;
        for (const f of fields) {
          const c = controls[f.key];
          const msg = c.check ? c.check() : null;
          if (c.setError) c.setError(msg);
          if (msg && !first) first = c;
        }
        if (first && first.focus) first.focus();
        return !first;
      },
      // Unknown keys on the original (ids, sizes, flags) are carried through.
      get(ctx) {
        const out = { ...(obj || {}) };
        for (const f of fields) out[f.key] = controls[f.key].get(ctx);
        return out;
      },
    };
  }

  /* ------------------------------------------------------------ field lists */
  const STARS = 'Put *stars* around a word to make it the pink italic one.';
  const types = (c) => c.eventTypes || [];
  const ICONS = [
    { value: 'mic', label: 'Microphone' }, { value: 'chat', label: 'Speech bubbles' }, { value: 'balloon', label: 'Balloon' },
    { value: 'pen', label: 'Pen' }, { value: 'clock', label: 'Clock' }, { value: 'heart', label: 'Heart' },
    { value: 'sparkle', label: 'Sparkle' }, { value: 'star', label: 'Star' }, { value: 'users', label: 'People' }, { value: 'calendar', label: 'Calendar' },
  ];

  // A video is a YouTube or Instagram link, or a clip kept with the site (media/video/...).
  const videoLink = (v) => (/^https?:\/\/\S+$/i.test(v) || /^media\/[\w.\/-]+\.(mp4|m4v|webm)$/i.test(v) ? null : 'Paste the full link, starting with https://');

  const F = {
    event: [
      { key: 'title', label: 'Event name', type: 'text', required: true, placeholder: "e.g. Priya & Arjun's sangeet" },
      { key: 'date', label: 'Date', type: 'date', required: true },
      { key: 'type', label: 'Type of event', type: 'select', options: types },
      { key: 'location', label: 'Where', type: 'text', placeholder: 'Venue or suburb' },
      { key: 'summary', label: 'The story', type: 'textarea', rows: 6, hint: 'A few sentences about the day. Leave an empty line to start a new paragraph.' },
      { key: 'languages', label: 'Languages you hosted in', type: 'checks', options: LANGS },
      { key: 'photos', label: 'Photos', type: 'photos', hint: 'The first photo is the cover. Tap the star on another photo to make it the cover instead.' },
      { key: 'video', label: 'Video link (optional)', type: 'url', placeholder: 'https://', hint: 'Paste a YouTube or Instagram link.' },
      { key: 'featured', label: 'Show on the home page', type: 'toggle', hint: 'The home page shows your three newest events that have this switched on.' },
    ],
    testimonial: [
      { key: 'quote', label: 'What they said', type: 'textarea', rows: 5, hint: 'In their own words. It can be left empty only when their video is added below.' },
      { key: 'name', label: 'Their name', type: 'text', required: true, placeholder: 'e.g. Priya & Arjun' },
      { key: 'role', label: 'Who they are (optional)', type: 'text', placeholder: 'e.g. Bride, or Events lead at a company' },
      { key: 'eventType', label: 'Type of event', type: 'select', options: types },
      { key: 'date', label: 'When (optional)', type: 'month' },
      { key: 'photo', label: 'Their photo (optional)', type: 'photo' },
      { key: 'video', label: 'Their video (optional)', type: 'text', placeholder: 'https://', test: videoLink, hint: 'A YouTube or Instagram link to them talking about the event.' },
      { key: 'cover', label: 'Picture shown before the video plays (optional)', type: 'photo' },
      { key: 'featured', label: 'Show on the home page', type: 'toggle', hint: 'The home page shows the first three that have this switched on.' },
    ],
    video: [
      { key: 'url', label: 'Video link', type: 'text', required: true, placeholder: 'https://', test: videoLink, hint: 'Paste a YouTube or Instagram link.' },
      { key: 'caption', label: 'Caption (optional)', type: 'text' },
      { key: 'cover', label: 'Cover picture (optional)', type: 'photo', hint: 'Instagram videos have no preview picture of their own, so add one if you can.' },
    ],
  };

  // The pages whose words and photos can be edited as one form each.
  const PAGES = {
    services: {
      title: 'Services & prices', sub: 'What you offer and what it costs',
      read: (c) => c.services,
      write(c, v) {
        const seen = new Set();
        for (const it of v.items) {
          let id = it.id || slugify(it.name) || uid('s');
          while (seen.has(id)) id = `${id}-2`;
          seen.add(id);
          it.id = id;
        }
        c.services = v;
        (c.launch ||= {}).pricesConfirmed = true;
      },
      fields: [
        { key: 'title', label: 'Page heading', type: 'text', hint: STARS },
        { key: 'lead', label: 'Sentence under the heading', type: 'textarea', rows: 3 },
        { key: 'items', label: 'Your services', type: 'list', titleKey: 'name', addLabel: 'Add a service', newLabel: 'New service', fields: [
          { key: 'name', label: 'Name', type: 'text', required: true },
          { key: 'for', label: 'Good for', type: 'text', placeholder: 'e.g. Birthdays and family fun days' },
          { key: 'text', label: 'Description', type: 'textarea', rows: 3 },
          { key: 'price', label: 'Starting price', type: 'text', required: true, placeholder: 'e.g. $450', hint: 'Shown after the word "from". Write "Quoted" if it varies.' },
          { key: 'unit', label: 'What that covers', type: 'text', placeholder: 'e.g. up to 3 hours' },
          { key: 'includes', label: "What's included", type: 'lines' },
          { key: 'type', label: 'Event type it books as', type: 'select', options: types, hint: 'Pre-fills the enquiry form when someone taps "Check a date".' },
          { key: 'popular', label: 'Mark as "Most booked"', type: 'toggle' },
        ] },
        { key: 'included', label: 'Included in every booking', type: 'lines' },
        { key: 'addons', label: 'Optional extras', type: 'list', titleKey: 'name', addLabel: 'Add an extra', newLabel: 'New extra', fields: [
          { key: 'name', label: 'Name', type: 'text', required: true },
          { key: 'price', label: 'Price', type: 'text', placeholder: 'e.g. $120' },
          { key: 'text', label: 'One line about it', type: 'text' },
        ] },
        { key: 'note', label: 'Small print under the prices', type: 'textarea', rows: 3 },
      ],
    },
    home: {
      title: 'Home page', sub: 'Headline, your photo, intro',
      read: (c) => c.home,
      write: (c, v) => { c.home = v; },
      fields: [
        { key: 'heroImage', label: 'Your photo at the top of the home page', type: 'photo', hint: 'A portrait (taller than wide) works best. Until you add one, a drawing of a microphone is shown.' },
        { key: 'heroTitle', label: 'Main headline', type: 'text', hint: STARS },
        { key: 'heroText', label: 'Sentence under the headline', type: 'textarea', rows: 4 },
        { key: 'marquee', label: 'Scrolling strip of event types', type: 'lines' },
        { key: 'introImage', label: 'Second photo of you ("Meet your host")', type: 'photo' },
        { key: 'introTitle', label: '"Meet your host" heading', type: 'text', hint: STARS },
        { key: 'introText', label: '"Meet your host" text', type: 'textarea', rows: 6 },
        { key: 'stats', label: 'Three quick facts', type: 'list', titleKey: 'value', addLabel: 'Add a fact', fields: [
          { key: 'value', label: 'Big text', type: 'text', placeholder: 'e.g. 3' },
          { key: 'label', label: 'Small text under it', type: 'text' },
        ] },
        { key: 'ctaTitle', label: 'Heading of the band above the footer', type: 'text', hint: STARS },
        { key: 'ctaText', label: 'Text under that heading', type: 'text' },
        { key: 'ctaImage', label: 'Background photo for that band', type: 'photo' },
      ],
    },
    about: {
      title: 'About me', sub: 'Your story and portrait',
      read: (c) => c.about,
      write: (c, v) => { c.about = v; (c.launch ||= {}).copyReviewed = true; },
      fields: [
        { key: 'image', label: 'Your portrait', type: 'photo', hint: 'Taller than wide works best.' },
        { key: 'title', label: 'Page heading', type: 'text', hint: STARS },
        { key: 'lead', label: 'Sentence under the heading', type: 'text' },
        { key: 'body', label: 'Your story', type: 'textarea', rows: 14, hint: 'Leave an empty line between paragraphs. Writing @yourname makes an Instagram link.' },
        { key: 'facts', label: 'Quick facts', type: 'list', titleKey: 'label', addLabel: 'Add a fact', fields: [
          { key: 'label', label: 'Label', type: 'text', placeholder: 'e.g. Based in' },
          { key: 'value', label: 'Answer', type: 'text' },
        ] },
        { key: 'offTitle', label: '"Off stage" heading', type: 'text', hint: STARS },
        { key: 'offText', label: '"Off stage" text', type: 'textarea', rows: 5 },
        { key: 'offImages', label: '"Off stage" photos (up to four)', type: 'photos' },
      ],
    },
    bring: {
      title: 'What I bring', sub: 'Your strengths, with photos',
      read: (c) => c.bring,
      write: (c, v) => { c.bring = v; },
      fields: [
        { key: 'title', label: 'Page heading', type: 'text', hint: STARS },
        { key: 'lead', label: 'Sentence under the heading', type: 'text' },
        { key: 'features', label: 'The big sections with photos', type: 'list', titleKey: 'title', addLabel: 'Add a section', fields: [
          { key: 'title', label: 'Heading', type: 'text', required: true, hint: STARS },
          { key: 'chip', label: 'Small label on the photo', type: 'text', placeholder: 'e.g. Kids' },
          { key: 'text', label: 'Text', type: 'textarea', rows: 5 },
          { key: 'points', label: 'Bullet points', type: 'lines' },
          { key: 'image', label: 'Photo', type: 'photo' },
        ] },
        { key: 'items', label: 'The short cards', type: 'list', titleKey: 'title', addLabel: 'Add a card', fields: [
          { key: 'title', label: 'Heading', type: 'text', required: true },
          { key: 'text', label: 'Text', type: 'textarea', rows: 3 },
          { key: 'icon', label: 'Little picture', type: 'select', options: ICONS, required: true },
        ] },
      ],
    },
    langs: {
      title: 'Three languages', sub: 'The English, Hindi and Gujarati section',
      read: (c) => c.langs,
      write: (c, v) => { c.langs = v; },
      fields: [
        { key: 'title', label: 'Heading', type: 'text', hint: STARS },
        { key: 'text', label: 'Sentence under the heading', type: 'text' },
        { key: 'items', label: 'The languages', type: 'list', titleKey: 'name', addLabel: 'Add a language', fields: [
          { key: 'name', label: 'Language', type: 'text', required: true },
          { key: 'hello', label: 'Hello in that language', type: 'text', required: true },
          { key: 'text', label: 'When you use it', type: 'textarea', rows: 3 },
        ] },
        { key: 'foot', label: 'Closing line', type: 'text' },
      ],
    },
    process: {
      title: 'How it works', sub: 'The steps from enquiry to event',
      read: (c) => ({ items: c.process }),
      write: (c, v) => { c.process = v.items; },
      fields: [
        { key: 'items', label: 'Steps, in order', type: 'list', titleKey: 'title', addLabel: 'Add a step', fields: [
          { key: 'title', label: 'Step', type: 'text', required: true },
          { key: 'text', label: 'What happens', type: 'textarea', rows: 3 },
        ] },
      ],
    },
    faq: {
      title: 'Questions & answers', sub: 'Shown on the Services page',
      read: (c) => ({ items: c.faq }),
      write: (c, v) => { c.faq = v.items; },
      fields: [
        { key: 'items', label: 'Questions', type: 'list', titleKey: 'q', addLabel: 'Add a question', newLabel: 'New question', fields: [
          { key: 'q', label: 'Question', type: 'text', required: true },
          { key: 'a', label: 'Answer', type: 'textarea', rows: 4, required: true },
        ] },
      ],
    },
  };

  const SETTINGS = {
    read: (c) => ({ ...(c.contact || {}), eventTypes: c.eventTypes || [], minNoticeDays: (c.availability || {}).minNoticeDays ?? 3, listed: !!(c.launch || {}).listed }),
    write(c, v) {
      const { eventTypes, minNoticeDays, listed, ...contact } = v;
      (c.launch ||= {}).listed = !!listed;
      contact.whatsapp = waNumber(contact.whatsapp);
      delete contact.formKey; // from an earlier version of the Contact me form
      contact.instagram = String(contact.instagram || '').replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '');
      c.contact = contact;
      c.eventTypes = eventTypes;
      (c.availability ||= {}).minNoticeDays = Math.max(0, Math.min(60, minNoticeDays));
    },
    fields: [
      { key: 'whatsapp', label: 'WhatsApp number shown on your site (optional)', type: 'tel', placeholder: 'e.g. 0412 345 678', hint: 'Requests from the Contact me page reach you without this. Fill it in only if you want a WhatsApp link at the bottom of every page.' },
      { key: 'email', label: 'Email shown on your site (optional)', type: 'email' },
      { key: 'phone', label: 'Phone number shown on your site (optional)', type: 'tel' },
      { key: 'instagram', label: 'Instagram name', type: 'text', placeholder: 'yourname' },
      { key: 'area', label: 'Where you work', type: 'text', placeholder: 'e.g. Based in Melbourne, travelling Australia-wide' },
      { key: 'replyTime', label: 'How quickly you reply', type: 'text', placeholder: 'within 24 hours', hint: 'Fits the sentence "I\'ll message you on WhatsApp ...".' },
      { key: 'eventTypes', label: 'Types of event people can choose', type: 'lines', required: true },
      { key: 'minNoticeDays', label: 'Shortest notice you accept, in days', type: 'number', min: 0, max: 60, hint: 'Dates sooner than this cannot be picked on the calendar.' },
      { key: 'listed', label: 'Show my site on Google', type: 'toggle', hint: 'Off while the site is a draft: anyone with the link can open it, but search engines are asked not to list it. Switch on once your own words, prices and photos are in.' },
    ],
  };

  const COLL = {
    events: {
      key: 'events', title: 'Events', one: 'event', nameKey: 'title', fields: F.event, icon: 'calendar',
      sort: (a, b) => String(b.date || '').localeCompare(String(a.date || '')),
      line: (e) => ({ title: e.title, sub: [e.date ? fmtDate(e.date) : '', e.type].filter(Boolean).join(' · '), media: (e.photos || [])[0] }),
      blank: () => ({ id: uid('e'), title: '', date: isoOf(new Date()), type: '', location: '', summary: '', languages: ['English'], photos: [], video: '', featured: true }),
    },
    testimonials: {
      key: 'testimonials', title: 'Testimonials', one: 'testimonial', nameKey: 'name', fields: F.testimonial, icon: 'quote',
      sort: () => 0,
      line: (t) => ({ title: t.name || (t.video ? 'Video testimonial (add their name)' : ''), sub: t.quote || (t.video ? 'Video' : ''), media: t.photo || t.cover }),
      blank: () => ({ id: uid('t'), quote: '', name: '', role: '', eventType: '', date: isoOf(new Date()).slice(0, 7), photo: null, video: '', cover: null, featured: true }),
    },
  };

  /* ----------------------------------------------------------- moving around */
  // Back returns to the screen you came from, wherever that was: open a page
  // from the home screen and one Back brings you home again. Each screen also
  // names where it belongs ("back"); that is only used when there is nothing
  // to go back to, such as when the page was opened straight on that screen.
  const nowAt = () => location.hash.replace(/^#\/?/, '');
  const cameFrom = () => (S.trail.length > 1 ? S.trail[S.trail.length - 2] : null);
  // Show another screen in place of this one, so that Back skips the one being left.
  function swapTo(to) {
    if (nowAt() === to) { route(); return; }
    S.swap = true;
    location.replace(`#/${to}`);
  }
  function goBack(fallback) {
    if (S.dirty) {
      if (!confirm('Leave without saving your changes?')) return;
      S.dirty = false;
    }
    const from = cameFrom();
    if (from === null) { swapTo(fallback); return; }
    S.expect = from; // route() checks the browser really went there
    history.back();
  }

  /* ---------------------------------------------------------------- screens */
  function screen(title, back, ...kids) {
    app.replaceChildren(
      h('header', { class: 'bar' },
        back == null ? h('span', { class: 'bar-logo', html: MARK })
          : h('a', { class: 'bar-back', href: `#/${cameFrom() ?? back}`, 'aria-label': 'Back', onclick: (e) => { e.preventDefault(); goBack(back); } }, icon('back')),
        h('h1', {}, title),
        h('a', { class: 'bar-site', href: ROOT, target: '_blank', rel: 'noopener' }, 'View site', icon('out'))),
      h('main', { class: 'wrap' }, ...kids));
  }
  const thumb = (media, fallback) => h('span', { class: 'thumb' }, media && media.src ? h('img', { src: mediaUrl(media.thumb || media.src), alt: '', loading: 'lazy' }) : icon(fallback || 'photo'));
  const row = (href, ic, title, sub) => h('a', { href }, h('span', { class: 'dot' }, icon(ic)), h('span', { class: 'item-text' }, h('b', {}, title), h('small', {}, sub)), icon('right'));

  function checklist(c) {
    const list = [];
    const samples = (k) => (c[k] || []).filter((x) => x.sample).length;
    if (usingStarter()) list.push({ text: 'This device still opens with the starter password. Choose your own.', href: '#/access' });
    if (!inboxAt()) list.push({ text: 'Connect your enquiry inbox. Until then the form on your Contact me page cannot send.', href: '#/enquiries/setup' });
    if (!c.home || !c.home.heroImage) list.push({ text: 'Add your photo to the top of the home page.', href: '#/pages/home' });
    if (!c.launch || !c.launch.copyReviewed) list.push({ text: 'The About page is a first draft written for you. Make it yours.', href: '#/pages/about' });
    if (!c.launch || !c.launch.pricesConfirmed) list.push({ text: 'The prices are placeholders. Check them and save.', href: '#/pages/services' });
    if (samples('testimonials')) list.push({ text: `${plural(samples('testimonials'), 'sample testimonial is', 'sample testimonials are')} showing. Swap in real ones.`, href: '#/testimonials' });
    if (samples('events')) list.push({ text: `${plural(samples('events'), 'sample event is', 'sample events are')} showing. Add your own, then delete these.`, href: '#/events' });
    if (samples('moments')) list.push({ text: `${plural(samples('moments'), 'sample photo is', 'sample photos are')} in the gallery.`, href: '#/moments' });
    if (c.availability && c.availability.sample) list.push({ text: 'Your calendar has made-up bookings. Set your real dates.', href: '#/calendar' });
    const stock = mediaIn([c.home, c.about, c.bring]).filter((m) => m.sample).length;
    if (stock) list.push({ text: `${plural(stock, 'stock photo is', 'stock photos are')} still on your pages.`, href: '#/pages' });
    if (!c.launch || !c.launch.listed) list.push({ text: 'Your site is hidden from Google while it is a draft. Switch "Show my site on Google" on when it is ready.', href: '#/settings' });
    return list;
  }

  function dashboard() {
    const c = S.content;
    const n = (k) => (c[k] || []).length;
    const todo = checklist(c);
    const sampleCount = ['events', 'testimonials', 'moments'].reduce((sum, k) => sum + (c[k] || []).filter((x) => x.sample).length, 0);
    const today = isoOf(new Date());
    const av = c.availability || {};
    const booked = new Set([...(av.booked || []), ...(av.partial || []).map((p) => p.date)].filter((d) => d >= today)).size;
    const quick = (href, ic, title, sub) => h('a', { href }, h('span', { class: 'dot' }, icon(ic)), h('b', {}, title), h('small', {}, sub));
    // Requests from the Contact me page: say how many are waiting as soon as the inbox answers.
    const news = h('small', {}, !inboxAt() ? 'Not connected yet. Tap to set it up.' : !inboxKey() ? 'Link this device to see your requests.' : 'Checking for new requests…');
    const banner = h('a', { class: 'inbox-banner', href: '#/enquiries' }, h('span', { class: 'dot' }, icon('inbox')), h('span', { class: 'item-text' }, h('b', {}, 'Enquiries'), news), icon('right'));
    if (inboxAt() && inboxKey()) {
      loadEnquiries(false).then((items) => {
        const fresh = items.filter((q) => q.status === 'new').length;
        news.textContent = fresh ? `${plural(fresh, 'new request is', 'new requests are')} waiting for you` : 'No new requests';
        banner.classList.toggle('has-new', fresh > 0);
      }).catch(() => { news.textContent = 'Could not check for new requests. Tap to try again.'; });
    }
    const purge = async () => {
      if (!confirm('Remove every sample event, sample photo and sample testimonial from your site?')) return;
      const ok = await commit({ message: 'Remove sample content', mutate: (x) => { for (const k of ['events', 'testimonials', 'moments']) x[k] = (x[k] || []).filter((it) => !it.sample); } });
      if (ok) dashboard();
    };
    screen('Stage Stories', null,
      h('p', { class: `mode ${S.store.live ? 'is-live' : 'is-local'}` }, S.store.label),
      h('h2', { class: 'hello' }, `Hi ${c.brand.host}. What's new?`),
      banner,
      // Each box opens the list of what is already there, with its Add button
      // at the top, so Back from a form always has a list to return to.
      h('div', { class: 'quick' },
        quick('#/events', 'calendar', 'Events', 'Add an event, or change one'),
        quick('#/moments', 'photo', 'Photos & videos', 'Add photos or a video to your gallery'),
        quick('#/testimonials', 'quote', 'Testimonials', 'Add kind words from a client'),
        quick('#/calendar', 'clock', 'My calendar', `${plural(booked, 'upcoming date', 'upcoming dates')} booked or partly booked`)),
      todo.length ? h('section', { class: 'card todo' },
        h('h3', {}, icon('star'), 'Customise your site'),
        h('ul', {}, todo.map((t) => h('li', {}, h('a', { href: t.href }, h('span', {}, t.text), icon('right'))))),
        sampleCount ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: purge }, icon('trash'), 'Remove all sample content') : null) : null,
      h('h3', { class: 'sub' }, 'The rest of your site'),
      h('nav', { class: 'menu' },
        row('#/pages/services', 'tag', PAGES.services.title, PAGES.services.sub),
        row('#/pages', 'text', 'Words & photos on each page', 'Home, About, What I bring, FAQ'),
        row('#/settings', 'cog', 'Contact details & settings', 'What your site says about reaching you'),
        row('#/access', 'lock', 'Password & devices', 'Change your password, lock this page, add a device')));
  }

  function listScreen(col) {
    const items = [...(S.content[col.key] || [])].sort(col.sort);
    screen(col.title, '',
      h('a', { class: 'btn btn-primary btn-block', href: `#/${col.key}/new` }, icon('plus'), `Add ${col.one === 'event' ? 'an' : 'a'} ${col.one}`),
      items.length
        ? h('ul', { class: 'items' }, items.map((it) => {
          const l = col.line(it);
          return h('li', {}, h('a', { class: 'item', href: `#/${col.key}/${it.id}` },
            thumb(l.media, col.icon),
            h('span', { class: 'item-text' }, h('b', {}, l.title || 'Untitled'), h('small', {}, l.sub || '')),
            it.sample ? h('span', { class: 'tag tag-sample' }, 'Sample') : it.featured ? h('span', { class: 'tag tag-home' }, 'Home') : null,
            icon('right')));
        }))
        : h('p', { class: 'empty' }, `Nothing here yet. Add your first ${col.one}.`));
  }

  // A form with a save bar. onSave gets the save context and returns the
  // pieces commit() needs, or null to stay on the page.
  function editor({ title, back, intro, form, saveLabel, onSave, onDelete, deleteLabel }) {
    const el = h('form', { class: 'editor', novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      if (!form.check()) { toast('Please check the highlighted parts.', 'bad'); return; }
      const job = onSave();
      if (!job) return;
      if (await commit(job)) goBack(back);
    } },
    intro ? h('p', { class: 'intro' }, intro) : null,
    form.el,
    h('div', { class: 'savebar' },
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), saveLabel || 'Save changes'),
      onDelete ? h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => {
        if (!confirm(`${deleteLabel || 'Delete this'}? It cannot be undone.`)) return;
        if (await commit(onDelete())) goBack(back);
      } }, icon('trash'), 'Delete') : null));
    el.addEventListener('input', markDirty);
    screen(title, back, el);
  }

  function itemScreen(col, id) {
    const isNew = id === 'new';
    const orig = isNew ? col.blank() : (S.content[col.key] || []).find((x) => x.id === id);
    if (!orig) { swapTo(col.key); return; }
    const form = buildFields(col.fields, orig);
    editor({
      title: isNew ? `New ${col.one}` : `Edit ${col.one}`, back: col.key, form,
      intro: orig.sample ? 'This is sample content. Change it to something real and save, or delete it.' : null,
      saveLabel: isNew ? `Add ${col.one}` : 'Save changes',
      onSave() {
        const ctx = saveCtx(form.controls[col.nameKey].get());
        const item = form.get(ctx);
        if (col.key === 'testimonials' && !item.quote && !item.video) { toast('Add what they said, or their video.', 'bad'); return null; }
        delete item.sample;
        return {
          message: `${isNew ? 'Add' : 'Update'} ${col.one}: ${item[col.nameKey]}`, files: ctx.files, removed: ctx.removed,
          mutate(c) {
            const arr = (c[col.key] ||= []);
            const i = arr.findIndex((x) => x.id === item.id);
            if (i >= 0) arr[i] = item; else arr.unshift(item);
          },
        };
      },
      deleteLabel: `Delete this ${col.one}`,
      onDelete: isNew ? null : () => ({
        message: `Remove ${col.one}: ${orig[col.nameKey]}`, removed: mediaIn(orig),
        mutate(c) { c[col.key] = (c[col.key] || []).filter((x) => x.id !== orig.id); },
      }),
    });
  }

  function momentsScreen() {
    const items = S.content.moments || [];
    screen('Photos & videos', '',
      h('p', { class: 'intro' }, 'Loose photos and clips for the gallery on your Events page. Photos that belong to one event are better added to that event.'),
      h('div', { class: 'two' },
        h('a', { class: 'btn btn-primary', href: '#/moments/photos' }, icon('photo'), 'Add photos'),
        h('a', { class: 'btn btn-ghost', href: '#/moments/video' }, icon('video'), 'Add a video')),
      items.length
        ? h('div', { class: 'tiles' }, items.map((m) => {
          const pic = m.kind === 'video' ? m.cover : m;
          return h('a', { class: 'tile', href: `#/moments/${m.id}`, 'aria-label': m.caption || (m.kind === 'video' ? 'Video' : 'Photo') },
            pic && pic.src ? h('img', { src: mediaUrl(pic.thumb || pic.src), alt: '', loading: 'lazy' }) : null,
            m.kind === 'video' ? h('span', { class: 'play' }, icon('play')) : null,
            m.sample ? h('span', { class: 'tag tag-sample' }, 'Sample') : null);
        }))
        : h('p', { class: 'empty' }, 'Nothing in the gallery yet.'));
  }

  function momentPhotos() {
    const form = buildFields([
      { key: 'photos', label: 'Photos', type: 'photos', required: true },
      { key: 'caption', label: 'Caption (optional)', type: 'text', hint: 'Shown on each photo you add now.' },
    ], { photos: [], caption: '' });
    editor({
      title: 'Add photos', back: 'moments', form, saveLabel: 'Add to the gallery',
      onSave() {
        const ctx = saveCtx(form.controls.caption.get() || 'moment');
        const v = form.get(ctx);
        const fresh = v.photos.map((p) => ({ id: uid('m'), kind: 'photo', ...p, caption: v.caption }));
        return { message: `Add ${plural(fresh.length, 'photo', 'photos')} to the gallery`, files: ctx.files, removed: ctx.removed, mutate(c) { c.moments = [...fresh, ...(c.moments || [])]; } };
      },
    });
  }

  function momentItem(id) {
    const isNew = id === 'video';
    const orig = isNew ? { id: uid('m'), kind: 'video', url: '', caption: '', cover: null } : (S.content.moments || []).find((m) => m.id === id);
    if (!orig) { swapTo('moments'); return; }
    const isVideo = orig.kind === 'video';
    const form = buildFields(isVideo ? F.video : [{ key: 'caption', label: 'Caption (optional)', type: 'text' }], orig);
    if (!isVideo) form.el.prepend(h('div', { class: 'shot' }, h('img', { src: mediaUrl(orig.src), alt: '' })));
    editor({
      title: isNew ? 'Add a video' : isVideo ? 'Edit video' : 'Edit photo', back: 'moments', form,
      intro: orig.sample ? 'This is a sample. Delete it once you have added your own.' : null,
      saveLabel: isNew ? 'Add to the gallery' : 'Save changes',
      onSave() {
        const ctx = saveCtx(form.controls.caption.get() || 'video');
        const item = form.get(ctx);
        delete item.sample;
        return {
          message: `${isNew ? 'Add' : 'Update'} gallery ${isVideo ? 'video' : 'photo'}`, files: ctx.files, removed: ctx.removed,
          mutate(c) {
            const arr = (c.moments ||= []);
            const i = arr.findIndex((m) => m.id === item.id);
            if (i >= 0) arr[i] = item; else arr.unshift(item);
          },
        };
      },
      deleteLabel: isVideo ? 'Delete this video' : 'Delete this photo',
      onDelete: isNew ? null : () => ({
        message: `Remove gallery ${isVideo ? 'video' : 'photo'}`, removed: mediaIn(orig),
        mutate(c) { c.moments = (c.moments || []).filter((m) => m.id !== orig.id); },
      }),
    });
  }

  function calendarScreen() {
    const av = S.content.availability || {};
    const booked = new Set(av.booked || []);        // whole days
    const hours = new Map();                        // date -> [{ from, to }], the hours taken on it
    for (const p of av.partial || []) {
      if (p && isDay(p.date) && isTime(p.from) && isTime(p.to)) hours.set(p.date, [...(hours.get(p.date) || []), { from: p.from, to: p.to }]);
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayIso = isoOf(today);
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    let view = new Date(first);
    let sel = '';
    const box = h('div', { class: 'card' });
    const day = h('div', { class: 'card cal-edit', hidden: true });
    const count = h('p', { class: 'intro' });
    const stateOf = (iso) => (booked.has(iso) ? 'booked' : (hours.get(iso) || []).length ? 'part' : 'free');
    const words = { free: 'free', booked: 'booked all day', part: 'booked for some hours' };

    const draw = () => {
      const y = view.getFullYear();
      const m = view.getMonth();
      const lead = (new Date(y, m, 1).getDay() + 6) % 7;
      const days = new Date(y, m + 1, 0).getDate();
      const cells = [];
      for (let i = 0; i < lead; i++) cells.push(h('span'));
      for (let d = 1; d <= days; d++) {
        const iso = isoOf(new Date(y, m, d));
        const past = iso < todayIso;
        const st = stateOf(iso);
        cells.push(h('button', {
          type: 'button', class: `cal-day is-${st}${past ? ' is-past' : ''}${iso === todayIso ? ' is-today' : ''}${iso === sel ? ' is-sel' : ''}`,
          disabled: past, 'aria-pressed': String(iso === sel), 'aria-label': `${fmtDate(iso)}, ${words[st]}`,
          onclick: () => { sel = iso; draw(); drawDay(); day.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
        }, d));
      }
      box.replaceChildren(
        h('div', { class: 'cal-head' },
          h('button', { type: 'button', class: 'cal-nav', disabled: view <= first, 'aria-label': 'Previous month', onclick: () => { view = new Date(y, m - 1, 1); draw(); } }, icon('back')),
          h('b', {}, view.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' })),
          h('button', { type: 'button', class: 'cal-nav', 'aria-label': 'Next month', onclick: () => { view = new Date(y, m + 1, 1); draw(); } }, icon('right'))),
        h('div', { class: 'cal-grid' }, ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => h('div', { class: 'cal-dow' }, d)), cells),
        h('div', { class: 'cal-key' }, h('span', {}, h('i'), 'Free'), h('span', {}, h('i', { class: 'k-p' }), 'Some hours booked'), h('span', {}, h('i', { class: 'k-b' }), 'Booked all day')));
      const all = [...booked].filter((d) => d >= todayIso).length;
      const some = [...hours.keys()].filter((d) => d >= todayIso && !booked.has(d) && hours.get(d).length).length;
      count.textContent = `Tap a date to set it. ${plural(all, 'upcoming date is', 'upcoming dates are')} booked all day, and ${some} for some hours.`;
    };

    // The panel under the calendar for the date that was tapped.
    const drawDay = () => {
      day.hidden = !sel;
      if (!sel) return;
      const st = stateOf(sel);
      const list = hours.get(sel) || [];
      const set = (to) => {
        if (to === 'free') { booked.delete(sel); hours.delete(sel); }
        if (to === 'booked') booked.add(sel);
        if (to === 'part') { booked.delete(sel); if (!list.length) hours.set(sel, [{ from: '17:00', to: '22:00' }]); }
        markDirty(); draw(); drawDay();
      };
      const pill = (value, label) => h('label', { class: 'pill' },
        h('input', { type: 'radio', name: 'day-state', checked: st === value, onchange: () => set(value) }), h('span', {}, label));
      const rows = st !== 'part' ? null : h('div', { class: 'cal-hours' },
        list.map((b, i) => {
          const from = h('input', { type: 'time', value: b.from, 'aria-label': 'From', onchange: () => { b.from = from.value; markDirty(); } });
          const to = h('input', { type: 'time', value: b.to, 'aria-label': 'Until', onchange: () => { b.to = to.value; markDirty(); } });
          return h('div', { class: 'hour-row' }, from, h('span', {}, 'to'), to,
            h('button', { type: 'button', 'aria-label': 'Remove these hours', onclick: () => { list.splice(i, 1); if (!list.length) hours.delete(sel); markDirty(); draw(); drawDay(); } }, icon('trash')));
        }),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { list.push({ from: '10:00', to: '13:00' }); markDirty(); drawDay(); } }, icon('plus'), 'Add more hours'),
        h('p', { class: 'hint' }, 'Visitors see these hours as taken and can still ask for another time that day. Leave room either side for travel and setting up.'));
      day.replaceChildren(
        h('h3', {}, fmtDay(sel)),
        h('div', { class: 'pills', role: 'radiogroup', 'aria-label': 'This date is' }, pill('free', 'Free'), pill('booked', 'Booked all day'), pill('part', 'Booked for some hours')),
        rows);
    };
    draw();

    const el = h('form', { class: 'editor', onsubmit: async (e) => {
      e.preventDefault();
      const list = [...booked].filter((d) => d >= todayIso).sort();
      const partial = [];
      for (const [d, blocks] of hours) {
        if (d < todayIso) continue;
        for (const b of blocks) {
          if (!isTime(b.from) || !isTime(b.to) || b.from === b.to) {
            sel = d; view = new Date(parseDate(d).getFullYear(), parseDate(d).getMonth(), 1); draw(); drawDay();
            toast(`Check the hours on ${fmtDate(d)}: each needs a start and a finish.`, 'bad');
            return;
          }
          partial.push({ date: d, from: b.from, to: b.to });
        }
      }
      partial.sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from));
      const ok = await commit({ message: 'Update calendar', mutate(c) { c.availability = { ...(c.availability || {}), booked: list, partial }; delete c.availability.sample; } });
      if (ok) goBack('');
    } },
    count,
    av.sample ? h('p', { class: 'notice' }, 'The dates marked here are made-up examples. ',
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { booked.clear(); hours.clear(); sel = ''; markDirty(); draw(); drawDay(); } }, 'Clear them all')) : null,
    box,
    day,
    h('p', { class: 'intro' }, 'On the Contact me page, visitors cannot choose a date that is booked all day. On a date with some hours booked they see which hours are taken. Confirming a request under Enquiries fills this in for you.'),
    h('div', { class: 'savebar' }, h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), 'Save my calendar')));
    screen('My calendar', '', el);
  }

  /* --------------------------------------------------------------- enquiries */
  // A request from the Contact me page holds someone's name, number and email,
  // so it is not kept with the site, whose files are public. It goes to a
  // small inbox in the owner's own Google account (inbox.gs.txt is its code).
  // The inbox's address is in content/site.json; the key that opens it is kept
  // on this device only and travels inside the sign-in link.
  const inboxAt = () => String((((S.content || {}).enquiries) || {}).endpoint || '');
  const inboxKey = () => K.inbox;
  const INBOX_SAYS = {
    key: 'This device has the wrong key for your enquiry inbox.',
    gone: 'That request is no longer in your inbox.',
    request: 'Your enquiry inbox could not read that.',
    action: 'Your enquiry inbox is running older code. Open "Inbox settings" and update it.',
    invalid: 'That email address does not look right.',
    noaddress: 'There is no address to send alerts to yet. Type your email first.',
  };
  async function inbox(action, extra = {}, at = inboxAt(), key = inboxKey()) {
    let res;
    try {
      // Plain text on purpose: it keeps this a "simple" request, and the
      // inbox cannot answer the preflight that a JSON content type causes.
      res = await fetch(at, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, key, ...extra }) });
    } catch {
      throw new Fail("Couldn't reach your enquiry inbox. Check your internet connection and try again.", 0);
    }
    let out = null;
    try { out = await res.json(); } catch { /* something other than the inbox answered */ }
    if (!out || typeof out.ok !== 'boolean') throw new Fail('That address did not answer like your enquiry inbox.', res.status);
    if (!out.ok) {
      const said = out.error === 'mail' ? `Google could not send the email${out.detail ? `: ${out.detail}` : '.'}`
        : INBOX_SAYS[out.error] || `Your enquiry inbox hit a problem${out.detail ? `: ${out.detail}` : ''}.`;
      const fail = new Fail(said, 400);
      fail.out = out; // the inbox still reports the state of its alerts with a refusal
      throw fail;
    }
    return out;
  }
  // What the inbox says about its alert emails. The first version of the
  // inbox code said nothing ("old"), which is why a missing address used to
  // go unnoticed.
  function alertInfo(out) {
    let last = null;
    try { last = out.lastAlert ? JSON.parse(out.lastAlert) : null; } catch { /* leave it unknown */ }
    return { old: !(out.version >= 2), to: String(out.alerts || ''), last };
  }
  async function loadEnquiries(force) {
    if (!force && S.enq.items && Date.now() - S.enq.at < 30000) return S.enq.items;
    const out = await inbox('list');
    S.enq = { items: Array.isArray(out.items) ? out.items : [], at: Date.now(), alerts: alertInfo(out) };
    return S.enq.items;
  }
  // A line for the top of the Enquiries screen when the alerts need attention.
  function alertWarning(a) {
    if (!a) return null;
    const link = h('a', { class: 'btn btn-ghost btn-sm', href: '#/enquiries/setup' }, a.old ? 'Update my inbox' : 'Email alerts');
    if (a.old) return h('p', { class: 'notice warn' }, 'Your inbox is running its first version, which cannot tell this page whether its alert emails are going out. A two-minute update fixes that. ', link);
    if (!a.to) return h('p', { class: 'notice warn' }, 'Email alerts are off, so you will not hear when a request arrives. ', link);
    if (a.last && a.last.ok === false) return h('p', { class: 'notice bad' }, `The last alert email could not be sent${a.last.error ? `: ${a.last.error}` : '.'} `, link);
    return null;
  }
  const putEnquiry = (item) => { const list = S.enq.items || []; const i = list.findIndex((q) => q.id === item.id); if (i >= 0) list[i] = item; };
  const dropEnquiry = (id) => { S.enq.items = (S.enq.items || []).filter((q) => q.id !== id); };

  // A confirmed booking on the public calendar: the whole day, or some hours of it.
  function blockCalendar(c, b) {
    const av = (c.availability ||= {});
    const booked = new Set(av.booked || []);
    const partial = (av.partial || []).filter((p) => p && p.date);
    if (b.allDay) booked.add(b.date);
    else if (!partial.some((p) => p.date === b.date && p.from === b.from && p.to === b.to)) partial.push({ date: b.date, from: b.from, to: b.to });
    av.booked = [...booked].sort();
    av.partial = partial.sort((x, y) => (x.date + x.from).localeCompare(y.date + y.from));
  }
  function freeCalendar(c, b) {
    const av = (c.availability ||= {});
    if (b.allDay) av.booked = (av.booked || []).filter((d) => d !== b.date);
    else av.partial = (av.partial || []).filter((p) => !(p.date === b.date && p.from === b.from && p.to === b.to));
  }

  const ENQ_TABS = [['new', 'New'], ['confirmed', 'Booked'], ['closed', 'Closed']];
  const ENQ_EMPTY = {
    new: 'No new requests. When someone fills in the form on your Contact me page, it shows up here and you get an email.',
    confirmed: 'Nothing booked from here yet. Confirm a request and it moves to this list.',
    closed: 'Nothing here. Requests you mark "Not going ahead" and bookings you cancel end up in this list.',
  };

  function enquiriesScreen(tab) {
    if (!inboxAt()) return inboxIntro();
    if (!inboxKey()) return inboxLink();
    const here = S.route;
    const body = h('div', {}, h('p', { class: 'intro wait' }, h('span', { class: 'spin' }), 'Fetching your requests…'));
    screen('Enquiries', '', body);
    const draw = (items) => {
      const count = (s) => items.filter((q) => q.status === s).length;
      const list = items.filter((q) => q.status === tab);
      body.replaceChildren(
        alertWarning(S.enq.alerts),
        h('nav', { class: 'tabs', 'aria-label': 'Which requests' },
          ENQ_TABS.map(([id, label]) => h('a', { href: id === 'new' ? '#/enquiries' : `#/enquiries/${id}`, 'aria-current': id === tab ? 'page' : null, onclick: (e) => { e.preventDefault(); swapTo(id === 'new' ? 'enquiries' : `enquiries/${id}`); } }, label, h('span', {}, String(count(id)))))),
        list.length ? h('div', { class: 'enqs' }, list.map((q) => enquiryCard(q, () => refresh(false)))) : h('p', { class: 'empty' }, ENQ_EMPTY[tab]),
        h('p', { class: 'enq-foot' },
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { body.replaceChildren(h('p', { class: 'intro wait' }, h('span', { class: 'spin' }), 'Fetching your requests…')); refresh(true); } }, 'Check for new requests'),
          h('a', { class: 'btn btn-ghost btn-sm', href: '#/enquiries/setup' }, icon('cog'), 'Inbox settings')));
    };
    const refresh = async (force) => {
      try {
        const items = await loadEnquiries(force);
        if (S.route === here) draw(items);
      } catch (e) {
        if (S.route !== here) return;
        body.replaceChildren(
          h('p', { class: 'notice bad' }, e instanceof Fail ? e.message : 'Something went wrong.'),
          h('p', { class: 'enq-foot' },
            h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => refresh(true) }, 'Try again'),
            h('a', { class: 'btn btn-ghost btn-sm', href: '#/enquiries/setup' }, icon('cog'), 'Inbox settings')));
      }
    };
    refresh(false);
  }

  function enquiryCard(q, redraw) {
    const c = S.content;
    const av = c.availability || {};
    const first = String(q.name || '').trim().split(/\s+/)[0] || 'there';
    const day = isDay(q.date) ? fmtDay(q.date) : String(q.date || '');
    const length = q.hours && q.hours !== 'Not sure yet' ? String(q.hours).toLowerCase() : '';
    const when = [day, isTime(q.time) ? fmtTime(q.time) : '', length].filter(Boolean).join(' · ');
    const facts = [];
    if (q.guests && q.guests !== 'Not sure yet') facts.push(`Guests: ${q.guests}`);
    if (q.venue) facts.push(`Where: ${q.venue}`);
    if ((q.langs || []).length) facts.push(`Languages: ${q.langs.join(', ')}`);
    if (q.kids) facts.push('Kids will be there');
    const wa = waNumber(q.phone);
    const hello = `Hi ${first}, this is ${c.brand.host} from ${c.brand.name}. Thank you for your booking request for ${day}.`;
    // What the calendar already says about that day, leaving out this request's own booking.
    const own = q.booking || {};
    const others = (av.partial || []).filter((p) => p.date === q.date && !(own.date === p.date && !own.allDay && own.from === p.from && own.to === p.to));
    let clash = '';
    if (q.status !== 'confirmed') {
      if ((av.booked || []).includes(q.date)) clash = 'Your calendar already has this whole day booked.';
      else if (others.length) clash = `Your calendar already has ${others.map(fmtHours).join(' and ')} booked that day.`;
    }
    const slot = h('div', { class: 'enq-actions' });

    const run = async (label, job) => {
      busy(true, label);
      try {
        await job();
      } catch (e) {
        toast(e instanceof Fail ? e.message : 'Something went wrong. Nothing was changed.', 'bad');
        if (!(e instanceof Fail)) console.error(e);
      } finally {
        busy(false);
      }
      redraw();
    };
    const setStatus = (status, said) => run('Saving…', async () => {
      putEnquiry((await inbox('update', { id: q.id, patch: { status } })).item);
      toast(said);
    });
    const cancel = async () => {
      if (!confirm('Cancel this booking and free the time on your calendar?')) return;
      const ok = await commit({ message: `Free ${fmtDate(q.booking.date)}`, quiet: true, mutate: (x) => freeCalendar(x, q.booking) });
      if (!ok) return;
      await run('Saving…', async () => {
        putEnquiry((await inbox('update', { id: q.id, patch: { status: 'closed', booking: null } })).item);
        toast('Booking cancelled. That time is free again on your calendar.');
      });
    };
    const remove = async () => {
      if (!confirm(`Delete the request from ${q.name}? It cannot be undone.`)) return;
      await run('Deleting…', async () => {
        await inbox('remove', { id: q.id });
        dropEnquiry(q.id);
        toast('Request deleted.');
      });
    };

    const drawActions = () => {
      const small = (label, fn, cls = 'btn-ghost') => h('button', { class: `btn ${cls} btn-sm`, type: 'button', onclick: fn }, label);
      slot.replaceChildren(
        h('div', { class: 'enq-main' },
          wa ? h('a', { class: 'btn btn-wa', href: `https://wa.me/${wa}?text=${encodeURIComponent(hello)}`, target: '_blank', rel: 'noopener' }, icon('whatsapp'), 'WhatsApp') : null,
          q.status === 'new' ? h('button', { class: 'btn btn-primary', type: 'button', onclick: confirmForm }, icon('check'), 'Confirm booking') : null),
        h('div', { class: 'enq-more' },
          h('a', { class: 'btn btn-ghost btn-sm', href: `mailto:${q.email}?subject=${encodeURIComponent(`Your booking request for ${day}`)}` }, icon('mail'), 'Email'),
          q.status === 'new' ? small('Not going ahead', () => setStatus('closed', 'Moved to Closed.')) : null,
          q.status === 'closed' ? small('Reopen', () => setStatus('new', 'Moved back to New.')) : null,
          q.status === 'confirmed' ? small('Cancel this booking', cancel, 'btn-danger') : null,
          q.status !== 'confirmed' ? small('Delete', remove, 'btn-danger') : null));
    };

    // Confirming puts the booking on the public calendar, as the whole day or
    // as the hours she chooses, and moves the request to Booked.
    const confirmForm = () => {
      const start = isTime(q.time) ? q.time : '17:00';
      const mins = { 'About 2 hours': 120, 'About 3 hours': 180, 'About 4 hours': 240, '5 hours or more': 300 }[q.hours] || 240;
      const ids = [nid(), nid(), nid()];
      const date = h('input', { id: ids[0], type: 'date', value: isDay(q.date) ? q.date : '' });
      const whole = h('input', { type: 'radio', name: `how-${q.id}`, checked: !isTime(q.time) });
      const part = h('input', { type: 'radio', name: `how-${q.id}`, checked: isTime(q.time) });
      const from = h('input', { id: ids[1], type: 'time', value: start });
      const to = h('input', { id: ids[2], type: 'time', value: addMins(start, mins) });
      const hours = h('div', { class: 'two', hidden: !part.checked },
        h('div', { class: 'field' }, h('label', { for: ids[1] }, 'From'), from),
        h('div', { class: 'field' }, h('label', { for: ids[2] }, 'Until'), to));
      const sync = () => { hours.hidden = !part.checked; };
      whole.addEventListener('change', sync);
      part.addEventListener('change', sync);
      const err = h('p', { class: 'notice bad', hidden: true });
      slot.replaceChildren(h('form', { class: 'enq-confirm', novalidate: true, onsubmit: async (e) => {
        e.preventDefault();
        const b = { date: date.value, allDay: whole.checked, from: whole.checked ? '' : from.value, to: whole.checked ? '' : to.value };
        let problem = '';
        if (!isDay(b.date)) problem = 'Choose the day.';
        else if (!b.allDay && (!isTime(b.from) || !isTime(b.to) || b.from === b.to)) problem = 'Choose the hours to block: a start and a finish.';
        err.hidden = !problem;
        err.textContent = problem;
        if (problem) return;
        const ok = await commit({ message: `Book ${fmtDate(b.date)}`, quiet: true, mutate: (x) => blockCalendar(x, b) });
        if (!ok) return;
        busy(true, 'Marking it as booked…');
        try {
          putEnquiry((await inbox('update', { id: q.id, patch: { status: 'confirmed', booking: b } })).item);
          toast(`Booked. ${fmtDate(b.date)} now shows as ${b.allDay ? 'booked' : `taken ${fmtHours(b)}`} on your site.`);
        } catch (e2) {
          toast(`Your calendar is updated, but this request still shows as new: ${e2 instanceof Fail ? e2.message : 'something went wrong.'}`, 'bad');
        } finally {
          busy(false);
        }
        redraw();
      } },
      h('h4', {}, 'Block your calendar'),
      h('div', { class: 'field' }, h('label', { for: ids[0] }, 'Day'), date),
      h('div', { class: 'pills', role: 'radiogroup', 'aria-label': 'How much of the day' },
        h('label', { class: 'pill' }, whole, h('span', {}, 'The whole day')),
        h('label', { class: 'pill' }, part, h('span', {}, 'Only certain hours'))),
      hours,
      h('p', { class: 'hint' }, 'Visitors will see the day as booked, or these hours as taken. Leave room either side for travel and setting up.'),
      err,
      h('div', { class: 'two' },
        h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), 'Confirm'),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: drawActions }, 'Back'))));
    };

    drawActions();
    return h('article', { class: `card enq is-${q.status}` },
      h('header', {}, h('h3', {}, q.name), h('span', { class: `tag tag-${q.status}` }, { new: 'New', confirmed: 'Booked', closed: 'Closed' }[q.status] || q.status)),
      h('p', { class: 'enq-what' }, q.type),
      h('p', { class: 'enq-when' }, icon('calendar'), when),
      facts.length ? h('ul', { class: 'enq-facts' }, facts.map((f) => h('li', {}, f))) : null,
      q.message ? h('blockquote', {}, q.message) : null,
      q.booking ? h('p', { class: 'notice good' }, `On your calendar: ${isDay(q.booking.date) ? fmtDay(q.booking.date) : ''}, ${q.booking.allDay ? 'the whole day' : fmtHours(q.booking)}.`) : null,
      clash ? h('p', { class: 'notice' }, clash) : null,
      slot,
      h('p', { class: 'enq-meta' }, `${q.phone} · ${q.email} · sent ${ago(q.received)}`));
  }

  // Nothing connected yet: say what this is for and lead into the set-up.
  function inboxIntro() {
    screen('Enquiries', '',
      h('section', { class: 'card' },
        h('h2', { style: 'font-size:1.4rem;margin-bottom:.6rem' }, 'Requests from your Contact me page'),
        h('p', {}, 'When someone fills in the form on your Contact me page, their request lands here and you get an email. You message them on WhatsApp, and once it is agreed you confirm the booking, which blocks that day, or just those hours, on your public calendar.'),
        h('p', { class: 'notice' }, 'Your inbox is not connected yet, so the form on your site cannot send.'),
        h('a', { class: 'btn btn-primary btn-block', href: '#/enquiries/setup', style: 'margin-top:1rem' }, 'Set up the inbox')));
  }

  // The inbox exists but this device has no key for it.
  function inboxLink() {
    const input = h('input', { id: 'inbox-key', type: 'password', autocomplete: 'off', placeholder: 'Paste the inbox key' });
    const msg = h('p', { class: 'notice bad', hidden: true });
    screen('Enquiries', '',
      h('form', { class: 'card', onsubmit: async (e) => {
        e.preventDefault();
        const key = input.value.trim();
        if (!key) return;
        busy(true, 'Checking…');
        try {
          await inbox('ping', {}, inboxAt(), key);
          K.inbox = key;
          await keep();
          busy(false);
          route();
        } catch (err) {
          busy(false);
          msg.hidden = false;
          msg.textContent = err instanceof Fail ? err.message : 'That did not work. Please try again.';
        }
      } },
      h('h2', { style: 'font-size:1.4rem;margin-bottom:.6rem' }, 'Link this device'),
      h('p', {}, 'Your requests are private, so each device needs the inbox key once. The easy way: on the device where the inbox was set up, open Password & devices, choose "Use another device", and send yourself the new sign-in link.'),
      h('div', { class: 'field', style: 'margin:1rem 0' }, h('label', { for: 'inbox-key' }, 'Or paste the inbox key'), input),
      msg,
      h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Link this device')));
  }

  function inboxSetup() {
    const c = S.content;
    const connected = !!inboxAt();
    const here = S.route;
    const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    const email = h('input', { id: 'in-email', type: 'email', value: (c.contact || {}).email || '', placeholder: 'you@example.com', autocomplete: 'email' });
    const address = h('input', { id: 'in-url', type: 'url', value: inboxAt(), placeholder: 'https://script.google.com/macros/s/…/exec', autocomplete: 'off' });
    const msg = h('p', { class: 'notice bad', hidden: true });
    const say = (text) => { msg.hidden = !text; msg.textContent = text || ''; };
    const codeBox = h('textarea', { class: 'code-box', rows: 7, readonly: true, hidden: true, 'aria-label': 'Your inbox code' });

    const copyCode = async (e) => {
      const btn = e.currentTarget;
      const to = email.value.trim();
      // Without an address the inbox sends no alerts at all, so it is not optional.
      if (!EMAIL.test(to)) { toast('First type the email address your alerts should go to.', 'bad'); email.focus(); return; }
      // The new code must carry the key the inbox already has, and only a linked device knows it.
      if (connected && !inboxKey()) { toast('Link this device to your inbox first: open Enquiries and follow the steps there.', 'bad'); return; }
      let code;
      try {
        const r = await fetch(new URL('inbox.gs.txt', location.href), { cache: 'no-store' });
        if (!r.ok) throw new Error(String(r.status));
        code = await r.text();
      } catch {
        toast('Could not load the inbox code. Check your connection and try again.', 'bad');
        return;
      }
      // One key per inbox: made the first time, then reused, so pasting the
      // code again later never locks other devices out.
      let key = inboxKey();
      if (!key) { key = newKey(); K.inbox = key; await keep(); }
      const plain = (s) => String(s).replace(/['\\\r\n]/g, '');
      code = code.replace("'__KEY__'", `'${key}'`).replace("'__EMAIL__'", `'${plain(to)}'`).replace("'__SITE__'", `'${plain(ROOT)}'`);
      codeBox.value = code;
      try {
        await navigator.clipboard.writeText(code);
        btn.lastChild.textContent = 'Copied. Now paste it into Google';
      } catch {
        codeBox.hidden = false;
        codeBox.focus();
        codeBox.select();
        toast('Copy everything in the box that has just appeared.');
      }
    };

    /* ----- email alerts: shown once the inbox is connected ----- */
    const alertsCard = h('section', { class: 'card alerts' });
    const steps = h('details', { class: 'more', open: !connected });
    const lastText = (a) => {
      if (!a.to) return 'Alerts are off: there is no address to send them to.';
      if (a.last && a.last.ok === false) return `The last alert could not be sent (${ago(a.last.at)})${a.last.error ? `: ${a.last.error}` : '.'}`;
      if (a.last && a.last.ok) return `The last alert was sent ${ago(a.last.at)}.`;
      return 'No alert has been sent yet.';
    };
    const drawAlerts = (a) => {
      const title = h('h2', {}, 'Email alerts');
      if (!a) { alertsCard.replaceChildren(title, h('p', { class: 'wait' }, h('span', { class: 'spin' }), 'Asking your inbox…')); return; }
      if (a.problem) { alertsCard.replaceChildren(title, h('p', { class: 'notice bad' }, a.problem)); return; }
      if (a.old) {
        steps.open = true;
        alertsCard.replaceChildren(title, h('p', { class: 'notice warn' }, 'Your inbox is running its first version. That version only sends alerts if an email address was typed in when it was set up, and it cannot tell this page whether they are going out. Update it with the steps below. It takes about two minutes, and the requests you already have are kept.'));
        return;
      }
      const to = h('input', { id: 'al-to', type: 'email', value: a.to, placeholder: 'you@example.com', autocomplete: 'email' });
      const run = async (label, extra, done) => {
        busy(true, label);
        try {
          const now = alertInfo(await inbox('alerts', extra));
          S.enq.alerts = now;
          busy(false);
          toast(done(now));
          drawAlerts(now);
        } catch (e) {
          busy(false);
          toast(e instanceof Fail ? e.message : 'Something went wrong. Nothing was changed.', 'bad');
          if (e.out && e.out.version >= 2) { S.enq.alerts = alertInfo(e.out); drawAlerts(S.enq.alerts); }
        }
      };
      alertsCard.replaceChildren(title,
        h('p', {}, 'Each new request is emailed to this address as it arrives.'),
        h('div', { class: 'field' }, h('label', { for: 'al-to' }, 'Send alerts to'), to),
        h('p', { class: `hint${!a.to || (a.last && a.last.ok === false) ? ' is-bad' : ''}` }, lastText(a)),
        h('div', { class: 'two' },
          h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => run('Saving…', { to: to.value.trim() }, (n) => (n.to ? `Alerts will go to ${n.to}.` : 'Alerts are switched off.')) }, 'Save'),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => run('Sending a test…', { to: to.value.trim(), test: true }, (n) => `Test sent to ${n.to}. Look in your inbox, and in spam.`) }, icon('mail'), 'Send me a test')));
    };

    const connect = async (e) => {
      e.preventDefault();
      const at = address.value.trim();
      say('');
      if (!/^https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+\/|macros\/)s\/[\w-]+\/exec$/.test(at)) { say('That does not look like the web app address. It starts with https://script.google.com/ and ends with /exec.'); return; }
      if (!inboxKey()) { say(connected ? 'Link this device to your inbox first: open Enquiries and follow the steps there.' : 'Press "Copy my inbox code" first, and paste that code into Google.'); return; }
      busy(true, 'Checking your inbox…');
      let out;
      try {
        out = await inbox('ping', {}, at);
      } catch (err) {
        busy(false);
        say(`${err instanceof Fail ? err.message : 'That did not work.'} In Google, check that "Who has access" is set to Anyone and that the code is the one copied from this page. After changing the code, publish it again as a new version.`);
        return;
      }
      busy(false);
      if (at !== inboxAt()) {
        const ok = await commit({ message: 'Connect the enquiry inbox', quiet: true, mutate: (x) => { x.enquiries = { ...(x.enquiries || {}), endpoint: at }; } });
        if (!ok) return;
      }
      const a = alertInfo(out);
      S.enq = { items: null, at: 0, alerts: a };
      if (a.old) {
        say('Your inbox answered, but it is still running its first version. In Google, check that you pasted the new code over the old, saved it, and published it with Deploy > Manage deployments > the pencil > Version: New version.');
        if (connected) drawAlerts(a);
        return;
      }
      if (connected) {
        toast(a.to ? `Your inbox is up to date. Alerts go to ${a.to}.` : 'Your inbox is up to date.');
        drawAlerts(a);
        steps.open = false;
        return;
      }
      toast(S.store.live ? 'Connected. The form on your Contact me page will start sending in about a minute.' : 'Connected.');
      swapTo('enquiries');
    };

    const step = (n, title, ...kids) => h('li', {}, h('span', { class: 'n' }, String(n)), h('div', {}, h('h3', {}, title), ...kids));
    const copyStep = step(1, 'Copy your inbox code',
      h('div', { class: 'field' }, h('label', { for: 'in-email' }, 'Email address for "new request" alerts'), email,
        h('p', { class: 'hint' }, 'Needed, or no alerts are sent. It stays private: it goes into your inbox code, not onto your site.')),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: copyCode }, icon('copy'), 'Copy my inbox code'),
      codeBox);
    const lastStep = (title, label) => step(4, title,
      h('div', { class: 'field' }, h('label', { for: 'in-url' }, 'Web app URL'), address),
      msg,
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), label));
    const firstTime = [
      copyStep,
      step(2, 'Paste it into Google',
        h('ol', { class: 'substeps' },
          h('li', {}, 'Open ', h('a', { href: 'https://script.new', target: '_blank', rel: 'noopener' }, 'script.new'), ' in a new tab, signed in to your own Google account (a personal one, not a work one).'),
          h('li', {}, 'Click "Untitled project" at the top and call it Stage Stories inbox.'),
          h('li', {}, 'Click into the code, select all of it, and paste over it. Save with Ctrl+S.'))),
      step(3, 'Switch it on',
        h('ol', { class: 'substeps' },
          h('li', {}, 'Top right: Deploy, then New deployment. Click the cog beside "Select type" and choose Web app.'),
          h('li', {}, 'Set "Execute as" to Me, and "Who has access" to Anyone. Press Deploy.'),
          h('li', {}, 'Press Authorize access and pick your account. If Google says it hasn\'t verified this app, click Advanced, then "Go to Stage Stories inbox (unsafe)", then Allow. Google says that because the program is your own and not a published app. The one permission it needs is to send you the alert emails.'),
          h('li', {}, 'Copy the Web app URL that appears.'))),
      lastStep('Paste the address here', 'Connect my inbox'),
    ];
    const update = [
      copyStep,
      step(2, 'Paste it over the old code',
        h('ol', { class: 'substeps' },
          h('li', {}, 'Open ', h('a', { href: 'https://script.google.com/home', target: '_blank', rel: 'noopener' }, 'script.google.com'), ' in the Google account that holds your inbox, and open Stage Stories inbox.'),
          h('li', {}, 'Click into the code, select all of it, and paste over it. Save with Ctrl+S.'))),
      step(3, 'Publish it as a new version',
        h('ol', { class: 'substeps' },
          h('li', {}, 'Top right: Deploy, then Manage deployments.'),
          h('li', {}, 'Click the pencil, and under Version choose New version. Press Deploy.'),
          h('li', {}, 'The web address stays the same. If Google asks you to authorize again, allow it.'))),
      lastStep('Check it here', 'Check my inbox'),
    ];

    steps.append(
      h('summary', {}, connected ? 'Update the inbox code, or move it' : 'Set up the inbox'),
      h('form', { class: 'editor', novalidate: true, onsubmit: connect }, h('ol', { class: 'steps' }, connected ? update : firstTime)));

    screen('Enquiry inbox', 'enquiries',
      h('p', { class: 'intro' }, connected
        ? 'Requests from your Contact me page are kept privately in your own Google account, and each new one is emailed to you.'
        : 'Requests from your Contact me page are kept privately in your own Google account, and each new one is emailed to you. Setting this up takes about five minutes and is done once.'),
      connected ? alertsCard : null,
      steps,
      connected ? null : h('p', { class: 'intro', style: 'margin-top:1.2rem' }, 'Afterwards, send yourself a fresh sign-in link from Contact details & settings, "Use another device". It carries the inbox key, so your phone can open your requests too.'));

    if (!connected) return;
    if (!inboxKey()) { drawAlerts({ problem: 'This device is not linked to your inbox yet. Open Enquiries and follow the steps there, then come back.' }); return; }
    drawAlerts(null);
    inbox('ping').then((out) => { if (S.route === here) drawAlerts(alertInfo(out)); })
      .catch((e) => { if (S.route === here) drawAlerts({ problem: e instanceof Fail ? e.message : 'Could not reach your inbox.' }); });
  }

  function pagesScreen() {
    screen('Words & photos', '',
      h('p', { class: 'intro' }, 'Choose the part of the site you want to change.'),
      h('nav', { class: 'menu' }, ['home', 'about', 'bring', 'langs', 'services', 'process', 'faq'].map((k) => row(`#/pages/${k}`, 'text', PAGES[k].title, PAGES[k].sub))));
  }

  function pageScreen(key) {
    const p = PAGES[key];
    if (!p) { swapTo('pages'); return; }
    const orig = p.read(S.content);
    const form = buildFields(p.fields, orig);
    editor({
      title: p.title, back: key === 'services' ? '' : 'pages', form,
      onSave() {
        const ctx = saveCtx(key);
        const v = form.get(ctx);
        return { message: `Update ${p.title}`, files: ctx.files, removed: ctx.removed, mutate: (c) => p.write(c, v) };
      },
    });
  }

  function settingsScreen() {
    const form = buildFields(SETTINGS.fields, SETTINGS.read(S.content));
    editor({
      title: 'Contact & settings', back: '', form,
      onSave() {
        const v = form.get(saveCtx('settings'));
        return { message: 'Update contact details and settings', mutate: (c) => SETTINGS.write(c, v) };
      },
    });
  }

  // The password that opens this page on this device, and the devices that
  // hold the keys. None of it is part of the site, so nothing here is saved
  // to the site's files.
  function accessScreen() {
    if (!S.store.live) {
      screen('Password & devices', '',
        h('section', { class: 'card' },
          h('p', {}, 'Test mode. You are on the preview server, so changes are written to the files on this computer and nothing is published. There are no keys here, so there is nothing to lock.')));
      return;
    }
    const now = h('input', { id: 'pw-now', type: 'password', autocomplete: 'off' });
    const next = h('input', { id: 'pw-new', type: 'password', autocomplete: 'new-password' });
    const again = h('input', { id: 'pw-again', type: 'password', autocomplete: 'new-password' });
    const msg = h('p', { class: 'notice bad', hidden: true });
    const say = (text) => { msg.textContent = text || ''; msg.hidden = !text; };
    const change = async (e) => {
      e.preventDefault();
      const was = now.value.trim();
      const want = next.value.trim();
      if (!was || !want || !again.value.trim()) return say('Fill in all three boxes.');
      if (want.length < 6) return say('Choose a new password with at least 6 letters or numbers.');
      if (want !== again.value.trim()) return say('The two new passwords are not the same.');
      if (want === starterPassword()) return say('That is the starter password. Choose one of your own.');
      busy(true, 'Changing your password…');
      const keys = { key: K.key, inbox: K.inbox };
      const right = await openWith(was);
      if (right) await lockWith(want, keys, false);
      busy(false);
      if (!right) return say('The password you use now is not right. Capital letters count.');
      toast('Password changed on this device.');
      accessScreen();
    };
    // The link carries the access key and, once the enquiry inbox exists, its key too.
    const link = `${location.origin}${location.pathname}#key=${encodeURIComponent(K.key)}${inboxKey() ? `&inbox=${encodeURIComponent(inboxKey())}` : ''}`;
    const reveal = h('div', { hidden: true },
      h('p', { class: 'notice bad', style: 'margin:.8rem 0' }, 'Anyone who has this link can change your site and read your enquiries. Only send it to yourself. The new device will start with the starter password.'),
      h('code', { class: 'code' }, link),
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', style: 'margin-top:.6rem', onclick: async (e) => {
        try { await navigator.clipboard.writeText(link); e.currentTarget.lastChild.textContent = 'Copied'; } catch { toast('Press and hold the link to copy it.'); }
      } }, icon('copy'), 'Copy the link'));
    screen('Password & devices', '',
      h('form', { class: 'card access', onsubmit: change },
        h('h3', {}, 'Your password'),
        h('p', {}, 'This page asks for your password each time you open it on this device, and again when you come back after 15 minutes away.'),
        usingStarter() ? h('p', { class: 'notice' }, 'This device still opens with the starter password. Choose your own now.') : null,
        h('div', { class: 'field' }, h('label', { for: 'pw-now' }, 'The password you use now'), now),
        h('div', { class: 'field' }, h('label', { for: 'pw-new' }, 'New password'), next, h('p', { class: 'hint' }, 'At least 6 letters or numbers. Capital letters count.')),
        h('div', { class: 'field' }, h('label', { for: 'pw-again' }, 'New password again'), again),
        msg,
        h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Save new password'),
        h('p', { class: 'hint' }, 'The password belongs to this device. If you also use this page on another phone or laptop, change it there too.'),
        h('p', { class: 'hint' }, 'Forgotten it? Open your private sign-in link again. That lets you in and puts the password on this device back to the starter one.')),
      h('section', { class: 'card access' },
        h('h3', {}, 'This device'),
        h('p', {}, `Signed in. Your changes are saved to ${S.store.cfg.owner}/${S.store.cfg.repo} and appear on the site about a minute later.`),
        h('button', { type: 'button', class: 'btn btn-ghost btn-block', onclick: lockNow }, icon('lock'), 'Lock now'),
        h('button', { type: 'button', class: 'btn btn-ghost btn-block', onclick: () => { reveal.hidden = !reveal.hidden; } }, 'Use another device'),
        reveal,
        h('button', { type: 'button', class: 'btn btn-danger btn-block', onclick: () => {
          if (!confirm('Sign out on this device? You will need your private sign-in link to get back in.')) return;
          forgetKeys();
          location.hash = '';
          location.reload();
        } }, 'Sign out of this device')));
  }

  /* ------------------------------------------------------- lock and startup */
  function lock(error) {
    const input = h('input', { id: 'key', type: 'password', autocomplete: 'off', placeholder: 'Paste your access key' });
    const msg = h('p', { class: 'notice bad', hidden: !error }, error || '');
    const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, icon('lock'), 'Unlock');
    app.replaceChildren(h('div', { class: 'lock' }, h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      const token = input.value.trim();
      if (!token) return;
      btn.disabled = true;
      msg.hidden = true;
      const problem = await unlock(token);
      btn.disabled = false;
      if (problem) { msg.textContent = problem; msg.hidden = false; }
    } },
    h('div', { class: 'seal' }, icon('lock')),
    h('h1', {}, 'Update my site'),
    h('p', {}, 'This page is for the owner of Stage Stories. Paste your access key to unlock it on this device.'),
    h('div', { class: 'field' }, h('label', { for: 'key', class: 'sr-only' }, 'Access key'), input),
    msg, btn,
    h('p', { class: 'note' }, 'The key is kept on this device only. No key? Ask whoever set up your site for a sign-in link.'),
    h('p', { class: 'note' }, h('a', { href: ROOT }, 'Back to the website')))));
  }

  async function unlock(token) {
    const cfg = repoConfig();
    if (!cfg) return 'This site has not been connected to its storage yet.';
    const store = githubStore(cfg, token);
    try {
      await store.check();
    } catch (e) {
      if (e.status === 401) return 'That access key was not accepted. Check that you pasted all of it.';
      return e instanceof Fail ? e.message : 'That did not work. Please try again.';
    }
    // A device that is already open (its old key stopped working) keeps its
    // password; a device being set up starts with the starter one.
    if (K.locked) { K.key = token; await keep(); } else await lockWith(starterPassword(), { key: token, inbox: K.inbox }, true);
    S.store = store;
    await start();
    return null;
  }

  // A device that already holds the keys: ask for the password that opens them.
  function askPassword() {
    const input = h('input', { id: 'pw', type: 'password', autocomplete: 'off', placeholder: 'Your password' });
    const msg = h('p', { class: 'notice bad', hidden: true });
    const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, icon('lock'), 'Unlock');
    app.replaceChildren(h('div', { class: 'lock' }, h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      const password = input.value.trim();
      if (!password) return;
      btn.disabled = true;
      msg.hidden = true;
      const right = await openWith(password);
      btn.disabled = false;
      if (!right) {
        msg.textContent = 'That password is not right. Capital letters count.';
        msg.hidden = false;
        input.select();
        return;
      }
      S.store = githubStore(repoConfig(), K.key);
      await start();
    } },
    h('div', { class: 'seal' }, icon('lock')),
    h('h1', {}, 'Update my site'),
    h('p', {}, 'Type your password to open the update page on this device.'),
    h('div', { class: 'field' }, h('label', { for: 'pw', class: 'sr-only' }, 'Password'), input),
    msg, btn,
    h('p', { class: 'note' }, 'Forgotten it? Open your private sign-in link again. That lets you in and puts the password on this device back to the starter one.'),
    h('p', { class: 'note' }, h('a', { href: ROOT }, 'Back to the website')))));
    input.focus();
  }

  function route() {
    const target = nowAt();
    if (S.stay) { S.stay = false; return; }   // we only stepped back onto the screen that is already showing
    if (S.expect !== null) {
      // Back was pressed. If the browser's history had something else in
      // that place, go where the trail says instead.
      const want = S.expect;
      S.expect = null;
      if (target !== want) { location.replace(`#/${want}`); return; }
    }
    if (S.dirty && target !== S.route) {
      if (!confirm('Leave without saving your changes?')) {
        // Undo the move without redrawing, so what was typed is still there.
        S.swap = false;
        S.stay = true;
        if (target === cameFrom()) history.forward(); else history.back();
        return;
      }
    }
    S.dirty = false;
    // Keep the trail in step: a swap replaces the current screen, a move to
    // the screen we came from is a step back, anything else is a step on.
    if (S.swap) S.trail[Math.max(0, S.trail.length - 1)] = target;
    else if (target === cameFrom()) S.trail.pop();
    else if (S.trail[S.trail.length - 1] !== target) S.trail.push(target);
    S.swap = false;
    S.route = target;
    window.scrollTo(0, 0);
    const [a, b] = target.split('/');
    if (a === 'events' || a === 'testimonials') return b ? itemScreen(COLL[a], b) : listScreen(COLL[a]);
    if (a === 'moments') return b === 'photos' ? momentPhotos() : b ? momentItem(b) : momentsScreen();
    if (a === 'calendar') return calendarScreen();
    if (a === 'enquiries') return b === 'setup' ? inboxSetup() : enquiriesScreen(b === 'confirmed' || b === 'closed' ? b : 'new');
    if (a === 'pages') return b ? pageScreen(b) : pagesScreen();
    if (a === 'settings') return settingsScreen();
    if (a === 'access') return accessScreen();
    return dashboard();
  }

  async function start() {
    app.replaceChildren(h('div', { class: 'lock' }, h('div', { class: 'busy-card' }, h('span', { class: 'spin' }), h('p', {}, 'Opening your site…'))));
    try {
      S.content = await S.store.load();
    } catch (e) {
      // The access key has stopped working (they last a year). The password
      // and the inbox key stay as they are; only a new access key is needed.
      if (e.status === 401) { lock(e.message); return; }
      app.replaceChildren(h('div', { class: 'lock' }, h('div', { class: 'card' },
        h('h1', {}, 'Could not open your site'),
        h('p', {}, e instanceof Fail ? e.message : 'Something unexpected happened.'),
        h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => location.reload() }, 'Try again'),
        S.store.live ? h('p', { class: 'note' }, h('a', { href: '#', onclick: (ev) => { ev.preventDefault(); lock(); } }, 'Use a different access key')) : null)));
      return;
    }
    if (!S.wired) {
      S.wired = true;
      watchAway();
      window.addEventListener('hashchange', route);
      window.addEventListener('beforeunload', (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
    }
    route();
  }

  async function boot() {
    // A sign-in link carries the keys after the # so they never reach a server:
    // #key=<access key>, and &inbox=<enquiry inbox key> once there is one.
    const home = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    // The keys are never handled on an address that is not encrypted: go to
    // the https one first, taking the whole address (and any link) along.
    if (location.protocol === 'http:' && !home) { location.replace(`https:${location.href.slice(5)}`); return undefined; }
    const sign = new URLSearchParams(location.hash.slice(1));
    const link = sign.get('key') ? { key: sign.get('key'), inbox: sign.get('inbox') || '' } : null;
    if (link) history.replaceState(null, '', location.pathname + location.search);
    // On the preview server the page saves to this computer. Adding ?github
    // to the address tries the real connection from here instead.
    const here = home && !new URLSearchParams(location.search).has('github');
    const local = here && await fetch('/__local/ping', { cache: 'no-store' }).then((r) => r.ok).catch(() => false);
    if (local) {
      K.inbox = (link && link.inbox) || localStorage.getItem(INBOX) || '';
      await keep();
      S.store = localStore();
      return start();
    }
    const cfg = repoConfig();
    if (!cfg) return lock('This site has not been connected to its storage yet.');
    if (!(window.crypto && crypto.subtle)) {
      app.replaceChildren(h('div', { class: 'lock' }, h('div', { class: 'card' },
        h('h1', {}, 'Please update your browser'),
        h('p', {}, 'This browser cannot keep your keys locked, so the update page will not open in it. Update it, or use Chrome, Safari, Edge or Firefox.'))));
      return undefined;
    }
    const older = localStorage.getItem(KEY);
    if (link) {
      // A link made before the enquiry inbox existed has no inbox key in it.
      // Keep the one this device already holds, wherever it can still be read.
      if (!link.inbox && localStorage.getItem(VAULT) && (stillOpen() || await openWith(starterPassword()))) link.inbox = K.inbox;
      if (!link.inbox) link.inbox = localStorage.getItem(INBOX) || '';
      // The private link signs the device in, and is also the way back in when
      // a password is forgotten: either way it starts with the starter password.
      await lockWith(starterPassword(), link, true);
    } else if (!localStorage.getItem(VAULT) && older) {
      // Signed in before passwords existed: the keys move behind the starter
      // password now, and it is asked for from the next visit on.
      await lockWith(starterPassword(), { key: older, inbox: localStorage.getItem(INBOX) || '' }, true);
    } else if (!localStorage.getItem(VAULT)) {
      return lock();
    } else if (!stillOpen()) {
      return askPassword();
    }
    S.store = githubStore(cfg, K.key);
    return start();
  }

  boot();
})();
