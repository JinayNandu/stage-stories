/* Stage Stories — update page.

   Everything a visitor sees is stored in content/site.json plus the photos
   in media/. This page edits those and nothing else.

   Where a save goes depends on where the page is opened:
     - on the live site, it is written to the site's GitHub repository with
       the owner's access key (one commit per save; the site republishes
       itself about a minute later);
     - on this computer's preview server (tools/serve.pl), it is written
       straight to the files on disk, so everything can be tried safely.

   No third-party scripts are loaded here: the access key lives in this
   browser's storage, so nothing else should be running on the page. */
(() => {
  'use strict';

  const ROOT = new URL('../', document.currentScript.src).href; // the site root
  const KEY = 'stagestories.admin.key';
  const LANGS = ['English', 'Hindi', 'Gujarati'];
  const app = document.getElementById('app');
  const S = { store: null, content: null, dirty: false, route: '', fresh: new Map(), wired: false };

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

  async function commit({ message, mutate, files = [], removed = [] }) {
    const deletes = [];
    for (const m of removed) for (const p of [m.src, m.thumb]) if (p && p.startsWith('media/uploads/')) deletes.push(p);
    busy(true, 'Saving…');
    try {
      S.content = await S.store.save({ message: String(message).slice(0, 72), mutate, files, deletes, progress: (t) => busy(true, t) });
      for (const f of files) S.fresh.set(f.path, URL.createObjectURL(f.blob));
      S.dirty = false;
      toast(S.store.live ? 'Saved. Your site will show it in about a minute.' : 'Saved on this computer.');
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
      { key: 'quote', label: 'What they said', type: 'textarea', rows: 5, required: true },
      { key: 'name', label: 'Their name', type: 'text', required: true, placeholder: 'e.g. Priya & Arjun' },
      { key: 'role', label: 'Who they are (optional)', type: 'text', placeholder: 'e.g. Bride, or Events lead at a company' },
      { key: 'eventType', label: 'Type of event', type: 'select', options: types },
      { key: 'date', label: 'When (optional)', type: 'month' },
      { key: 'photo', label: 'Their photo (optional)', type: 'photo' },
      { key: 'featured', label: 'Show on the home page', type: 'toggle', hint: 'The home page shows the first three that have this switched on.' },
    ],
    video: [
      { key: 'url', label: 'Video link', type: 'url', required: true, placeholder: 'https://', hint: 'Paste a YouTube or Instagram link.' },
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
        { key: 'items', label: 'The six short cards', type: 'list', titleKey: 'title', addLabel: 'Add a card', fields: [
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
    kids: {
      title: 'Good with children', sub: 'The yellow band on the home page',
      read: (c) => c.kids,
      write: (c, v) => { c.kids = v; },
      fields: [
        { key: 'title', label: 'Heading', type: 'text', hint: STARS },
        { key: 'text', label: 'Text', type: 'textarea', rows: 4 },
        { key: 'points', label: 'Bullet points', type: 'lines' },
        { key: 'image', label: 'Photo', type: 'photo' },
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
      title: 'Questions & answers', sub: 'Shown on the Services and Book me pages',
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
      let wa = String(contact.whatsapp || '').replace(/\D/g, '');
      if (/^0[2-478]\d{8}$/.test(wa)) wa = `61${wa.slice(1)}`; // an Australian number typed the local way
      contact.whatsapp = wa;
      contact.instagram = String(contact.instagram || '').replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '');
      c.contact = contact;
      c.eventTypes = eventTypes;
      (c.availability ||= {}).minNoticeDays = Math.max(0, Math.min(60, minNoticeDays));
    },
    fields: [
      { key: 'whatsapp', label: 'WhatsApp number for enquiries', type: 'tel', placeholder: 'e.g. 0412 345 678', hint: 'Enquiries open in WhatsApp, already written out, ready for the person to send to you.' },
      { key: 'email', label: 'Email for enquiries', type: 'email' },
      { key: 'phone', label: 'Phone number shown on the site (optional)', type: 'tel' },
      { key: 'instagram', label: 'Instagram name', type: 'text', placeholder: 'yourname' },
      { key: 'area', label: 'Where you work', type: 'text', placeholder: 'e.g. Based in Melbourne, travelling Australia-wide' },
      { key: 'replyTime', label: 'How quickly you reply', type: 'text', placeholder: 'within 24 hours', hint: 'Fits the sentence "I\'ll reply ...".' },
      { key: 'formKey', label: 'Enquiry form key (optional)', type: 'text', hint: 'A Web3Forms access key. With it, the form on the Book me page emails you directly instead of opening WhatsApp or email.' },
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
      line: (t) => ({ title: t.name, sub: t.quote, media: t.photo }),
      blank: () => ({ id: uid('t'), quote: '', name: '', role: '', eventType: '', date: isoOf(new Date()).slice(0, 7), photo: null, featured: true }),
    },
  };

  /* ---------------------------------------------------------------- screens */
  function screen(title, back, ...kids) {
    app.replaceChildren(
      h('header', { class: 'bar' },
        back == null ? h('span', { class: 'bar-logo', html: MARK }) : h('a', { class: 'bar-back', href: `#/${back}`, 'aria-label': 'Back' }, icon('back')),
        h('h1', {}, title),
        h('a', { class: 'bar-site', href: ROOT, target: '_blank', rel: 'noopener' }, 'View site', icon('out'))),
      h('main', { class: 'wrap' }, ...kids));
  }
  const thumb = (media, fallback) => h('span', { class: 'thumb' }, media && media.src ? h('img', { src: mediaUrl(media.thumb || media.src), alt: '', loading: 'lazy' }) : icon(fallback || 'photo'));
  const row = (href, ic, title, sub) => h('a', { href }, h('span', { class: 'dot' }, icon(ic)), h('span', { class: 'item-text' }, h('b', {}, title), h('small', {}, sub)), icon('right'));

  function checklist(c) {
    const list = [];
    const ct = c.contact || {};
    const samples = (k) => (c[k] || []).filter((x) => x.sample).length;
    if (!ct.whatsapp && !ct.email && !ct.formKey) list.push({ text: 'Add your WhatsApp number or email, so enquiries can reach you.', href: '#/settings' });
    if (!c.home || !c.home.heroImage) list.push({ text: 'Add your photo to the top of the home page.', href: '#/pages/home' });
    if (!c.launch || !c.launch.copyReviewed) list.push({ text: 'The About page is a first draft written for you. Make it yours.', href: '#/pages/about' });
    if (!c.launch || !c.launch.pricesConfirmed) list.push({ text: 'The prices are placeholders. Check them and save.', href: '#/pages/services' });
    if (samples('testimonials')) list.push({ text: `${plural(samples('testimonials'), 'sample testimonial is', 'sample testimonials are')} showing. Swap in real ones.`, href: '#/testimonials' });
    if (samples('events')) list.push({ text: `${plural(samples('events'), 'sample event is', 'sample events are')} showing. Add your own, then delete these.`, href: '#/events' });
    if (samples('moments')) list.push({ text: `${plural(samples('moments'), 'sample photo is', 'sample photos are')} in the gallery.`, href: '#/moments' });
    if (c.availability && c.availability.sample) list.push({ text: 'Your calendar has made-up bookings. Set your real dates.', href: '#/calendar' });
    const stock = mediaIn([c.home, c.about, c.kids, c.bring]).filter((m) => m.sample).length;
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
    const booked = ((c.availability || {}).booked || []).filter((d) => d >= today).length;
    const quick = (href, ic, title, sub) => h('a', { href }, h('span', { class: 'dot' }, icon(ic)), h('b', {}, title), h('small', {}, sub));
    const purge = async () => {
      if (!confirm('Remove every sample event, sample photo and sample testimonial from your site?')) return;
      const ok = await commit({ message: 'Remove sample content', mutate: (x) => { for (const k of ['events', 'testimonials', 'moments']) x[k] = (x[k] || []).filter((it) => !it.sample); } });
      if (ok) dashboard();
    };
    screen('Stage Stories', null,
      h('p', { class: `mode ${S.store.live ? 'is-live' : 'is-local'}` }, S.store.label),
      h('h2', { class: 'hello' }, `Hi ${c.brand.host}. What's new?`),
      h('div', { class: 'quick' },
        quick('#/events/new', 'calendar', 'Add an event', 'Photos, the story, a video'),
        quick('#/moments/photos', 'photo', 'Add photos', 'Straight into the gallery'),
        quick('#/moments/video', 'video', 'Add a video', 'A YouTube or Instagram link'),
        quick('#/testimonials/new', 'quote', 'Add a testimonial', 'Kind words from a client')),
      todo.length ? h('section', { class: 'card todo' },
        h('h3', {}, icon('alert'), 'Before you share your site'),
        h('ul', {}, todo.map((t) => h('li', {}, h('a', { href: t.href }, h('span', {}, t.text), icon('right'))))),
        sampleCount ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: purge }, icon('trash'), 'Remove all sample content') : null) : null,
      h('h3', { class: 'sub' }, 'Everything on your site'),
      h('nav', { class: 'menu' },
        row('#/events', 'calendar', 'Events', `${plural(n('events'), 'event', 'events')} on your site`),
        row('#/moments', 'photo', 'Photos & videos', `${plural(n('moments'), 'item', 'items')} in the gallery`),
        row('#/testimonials', 'quote', 'Testimonials', `${plural(n('testimonials'), 'testimonial', 'testimonials')}`),
        row('#/calendar', 'calendar', 'My calendar', `${plural(booked, 'upcoming date', 'upcoming dates')} marked booked`),
        row('#/pages/services', 'tag', PAGES.services.title, PAGES.services.sub),
        row('#/pages', 'text', 'Words & photos on each page', 'Home, About, What I bring, FAQ'),
        row('#/settings', 'cog', 'Contact details & settings', 'How enquiries reach you')));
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
      if (await commit(job)) location.hash = `#/${back}`;
    } },
    intro ? h('p', { class: 'intro' }, intro) : null,
    form.el,
    h('div', { class: 'savebar' },
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), saveLabel || 'Save changes'),
      onDelete ? h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => {
        if (!confirm(`${deleteLabel || 'Delete this'}? It cannot be undone.`)) return;
        if (await commit(onDelete())) location.hash = `#/${back}`;
      } }, icon('trash'), 'Delete') : null));
    el.addEventListener('input', markDirty);
    screen(title, back, el);
  }

  function itemScreen(col, id) {
    const isNew = id === 'new';
    const orig = isNew ? col.blank() : (S.content[col.key] || []).find((x) => x.id === id);
    if (!orig) { location.hash = `#/${col.key}`; return; }
    const form = buildFields(col.fields, orig);
    editor({
      title: isNew ? `New ${col.one}` : `Edit ${col.one}`, back: col.key, form,
      intro: orig.sample ? 'This is sample content. Change it to something real and save, or delete it.' : null,
      saveLabel: isNew ? `Add ${col.one}` : 'Save changes',
      onSave() {
        const ctx = saveCtx(form.controls[col.nameKey].get());
        const item = form.get(ctx);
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
    if (!orig) { location.hash = '#/moments'; return; }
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
    const booked = new Set(av.booked || []);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayIso = isoOf(today);
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    let view = new Date(first);
    const box = h('div', { class: 'card' });
    const count = h('p', { class: 'intro' });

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
        const on = booked.has(iso);
        cells.push(h('button', {
          type: 'button', class: `cal-day${past ? ' is-past' : ''}${on ? ' is-booked' : ''}${iso === todayIso ? ' is-today' : ''}`,
          disabled: past, 'aria-pressed': String(on), 'aria-label': `${fmtDate(iso)}, ${on ? 'booked' : 'free'}`,
          onclick: () => { if (on) booked.delete(iso); else booked.add(iso); markDirty(); draw(); },
        }, d));
      }
      box.replaceChildren(
        h('div', { class: 'cal-head' },
          h('button', { type: 'button', class: 'cal-nav', disabled: view <= first, 'aria-label': 'Previous month', onclick: () => { view = new Date(y, m - 1, 1); draw(); } }, icon('back')),
          h('b', {}, view.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' })),
          h('button', { type: 'button', class: 'cal-nav', 'aria-label': 'Next month', onclick: () => { view = new Date(y, m + 1, 1); draw(); } }, icon('right'))),
        h('div', { class: 'cal-grid' }, ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => h('div', { class: 'cal-dow' }, d)), cells),
        h('div', { class: 'cal-key' }, h('span', {}, h('i'), 'Free'), h('span', {}, h('i', { class: 'k-b' }), 'Booked')));
      const n = [...booked].filter((d) => d >= todayIso).length;
      count.textContent = `Tap a date to mark it booked. Tap it again to free it. ${plural(n, 'upcoming date is', 'upcoming dates are')} marked booked.`;
    };
    draw();

    const el = h('form', { class: 'editor', onsubmit: async (e) => {
      e.preventDefault();
      const list = [...booked].filter((d) => d >= todayIso).sort();
      const ok = await commit({ message: 'Update calendar', mutate(c) { c.availability = { ...(c.availability || {}), booked: list }; delete c.availability.sample; } });
      if (ok) location.hash = '#/';
    } },
    count,
    av.sample ? h('p', { class: 'notice' }, 'The dates marked here are made-up examples. ',
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { booked.clear(); markDirty(); draw(); } }, 'Clear them all')) : null,
    box,
    h('p', { class: 'intro' }, 'Visitors see booked dates crossed out on the Book me page, and cannot choose them.'),
    h('div', { class: 'savebar' }, h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), 'Save my calendar')));
    screen('My calendar', '', el);
  }

  function pagesScreen() {
    screen('Words & photos', '',
      h('p', { class: 'intro' }, 'Choose the part of the site you want to change.'),
      h('nav', { class: 'menu' }, ['home', 'about', 'bring', 'langs', 'kids', 'services', 'process', 'faq'].map((k) => row(`#/pages/${k}`, 'text', PAGES[k].title, PAGES[k].sub))));
  }

  function pageScreen(key) {
    const p = PAGES[key];
    if (!p) { location.hash = '#/pages'; return; }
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
    const main = app.querySelector('main');
    const device = h('section', { class: 'card', style: 'margin-top:1.500rem' }, h('h3', { style: 'font-size:1.150rem;margin-bottom:.6rem' }, 'This device'));
    if (S.store.live) {
      const link = `${location.origin}${location.pathname}#key=${encodeURIComponent(S.store.token)}`;
      const reveal = h('div', { hidden: true },
        h('p', { class: 'notice bad', style: 'margin:.8rem 0' }, 'Anyone who has this link can change your site. Only send it to yourself.'),
        h('code', { class: 'code' }, link),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', style: 'margin-top:.6rem', onclick: async (e) => {
          try { await navigator.clipboard.writeText(link); e.currentTarget.lastChild.textContent = 'Copied'; } catch { toast('Press and hold the link to copy it.'); }
        } }, icon('copy'), 'Copy the link'));
      device.append(
        h('p', {}, `Unlocked. Your changes are saved to ${S.store.cfg.owner}/${S.store.cfg.repo} and appear on the site about a minute later.`),
        h('div', { class: 'two' },
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { reveal.hidden = !reveal.hidden; } }, 'Use another device'),
          h('button', { type: 'button', class: 'btn btn-danger btn-sm', onclick: () => {
            if (!confirm('Lock the update page on this device?')) return;
            localStorage.removeItem(KEY);
            location.hash = '';
            location.reload();
          } }, icon('lock'), 'Lock this device')),
        reveal);
    } else {
      device.append(h('p', {}, 'Test mode. You are on the preview server, so changes are written to the files on this computer and nothing is published.'));
    }
    main.append(device);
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
    localStorage.setItem(KEY, token);
    S.store = store;
    await start();
    return null;
  }

  function route() {
    const target = location.hash.replace(/^#\/?/, '');
    if (S.dirty && target !== S.route) {
      if (!confirm('Leave without saving your changes?')) { history.replaceState(null, '', `#/${S.route}`); return; }
    }
    S.dirty = false;
    S.route = target;
    window.scrollTo(0, 0);
    const [a, b] = target.split('/');
    if (a === 'events' || a === 'testimonials') return b ? itemScreen(COLL[a], b) : listScreen(COLL[a]);
    if (a === 'moments') return b === 'photos' ? momentPhotos() : b ? momentItem(b) : momentsScreen();
    if (a === 'calendar') return calendarScreen();
    if (a === 'pages') return b ? pageScreen(b) : pagesScreen();
    if (a === 'settings') return settingsScreen();
    return dashboard();
  }

  async function start() {
    app.replaceChildren(h('div', { class: 'lock' }, h('div', { class: 'busy-card' }, h('span', { class: 'spin' }), h('p', {}, 'Opening your site…'))));
    try {
      S.content = await S.store.load();
    } catch (e) {
      if (e.status === 401) { localStorage.removeItem(KEY); lock(e.message); return; }
      app.replaceChildren(h('div', { class: 'lock' }, h('div', { class: 'card' },
        h('h1', {}, 'Could not open your site'),
        h('p', {}, e instanceof Fail ? e.message : 'Something unexpected happened.'),
        h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => location.reload() }, 'Try again'),
        S.store.live ? h('p', { class: 'note' }, h('a', { href: '#', onclick: (ev) => { ev.preventDefault(); localStorage.removeItem(KEY); location.reload(); } }, 'Use a different access key')) : null)));
      return;
    }
    if (!S.wired) {
      S.wired = true;
      window.addEventListener('hashchange', route);
      window.addEventListener('beforeunload', (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
    }
    route();
  }

  async function boot() {
    // A sign-in link carries the key after the # so it never reaches a server.
    const m = location.hash.match(/^#key=(.+)$/);
    if (m) {
      localStorage.setItem(KEY, decodeURIComponent(m[1]));
      history.replaceState(null, '', location.pathname);
    }
    // On the preview server the page saves to this computer. Adding ?github
    // to the address tries the real connection from here instead.
    const here = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && !new URLSearchParams(location.search).has('github');
    const local = here && await fetch('/__local/ping', { cache: 'no-store' }).then((r) => r.ok).catch(() => false);
    if (local) { S.store = localStore(); return start(); }
    const cfg = repoConfig();
    const token = localStorage.getItem(KEY);
    if (!cfg) return lock('This site has not been connected to its storage yet.');
    if (!token) return lock();
    S.store = githubStore(cfg, token);
    return start();
  }

  boot();
})();
