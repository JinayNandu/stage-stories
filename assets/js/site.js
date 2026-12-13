/* Stage Stories — public site.
   Every page is a thin HTML shell; the words, prices, events, photos and
   testimonials all live in content/site.json so Juhi can change them from
   her update page without touching code. */
(() => {
  'use strict';

  const ROOT = new URL('../../', document.currentScript.src).href; // site root at any base path
  const PAGE = document.body.dataset.page || 'home';
  const main = document.getElementById('main');
  const LANGS = ['English', 'Hindi', 'Gujarati'];

  /* ---------------------------------------------------------------- helpers */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
  // *word* becomes the italic accent used in headings
  const rich = (s) => esc(s).replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  const handles = (html) => html.replace(/(^|[\s(])@([A-Za-z0-9_](?:[A-Za-z0-9._]*[A-Za-z0-9_])?)/g,
    '$1<a class="link" href="https://www.instagram.com/$2/" target="_blank" rel="noopener">@$2</a>');
  const paras = (s) => String(s ?? '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p>${handles(rich(p)).replace(/\n/g, '<br>')}</p>`).join('');
  const url = (p) => (!p ? '' : /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(p) ? p : ROOT + String(p).replace(/^\/+/, ''));
  const digits = (s) => String(s ?? '').replace(/\D/g, '');

  const parseDate = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fmtDate = (iso, opts) => parseDate(iso).toLocaleDateString('en-AU', opts || { day: 'numeric', month: 'long', year: 'numeric' });
  const fmtMonth = (iso) => parseDate(iso).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });

  // Times of day, as the "HH:MM" a time field gives: "17:30" reads "5:30 pm".
  const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || ''));
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const fmtTime = (t) => { const h = Number(t.slice(0, 2)); const m = t.slice(3, 5); return `${((h + 11) % 12) + 1}${m === '00' ? '' : `:${m}`} ${h < 12 ? 'am' : 'pm'}`; };
  const listWords = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  // "How long do you need me?", with the minutes each answer is taken to mean
  // when a start time is checked against hours that are already booked.
  const LENGTHS = { 'Not sure yet': 180, 'About 2 hours': 120, 'About 3 hours': 180, 'About 4 hours': 240, '5 hours or more': 300 };

  // The mark on a form field that must be filled in. Screen readers are told
  // through the field's own "required", so the asterisk itself is hidden from them.
  const REQ = '<span class="req" aria-hidden="true">*</span>';

  // Country codes offered beside the WhatsApp number: home first, then the
  // places family and guests most often write from. Anyone else picks "Other
  // country" and types the number in full, starting with +.
  const DIAL = [
    ['61', 'Australia'], ['91', 'India'], ['64', 'New Zealand'],
    ['973', 'Bahrain'], ['880', 'Bangladesh'], ['1', 'Canada'], ['86', 'China'], ['679', 'Fiji'], ['33', 'France'],
    ['49', 'Germany'], ['852', 'Hong Kong'], ['62', 'Indonesia'], ['353', 'Ireland'], ['39', 'Italy'], ['81', 'Japan'],
    ['254', 'Kenya'], ['965', 'Kuwait'], ['60', 'Malaysia'], ['230', 'Mauritius'], ['977', 'Nepal'], ['31', 'Netherlands'],
    ['968', 'Oman'], ['92', 'Pakistan'], ['63', 'Philippines'], ['974', 'Qatar'], ['966', 'Saudi Arabia'], ['65', 'Singapore'],
    ['27', 'South Africa'], ['94', 'Sri Lanka'], ['255', 'Tanzania'], ['66', 'Thailand'], ['256', 'Uganda'],
    ['971', 'United Arab Emirates'], ['44', 'United Kingdom'], ['1', 'United States'], ['84', 'Vietnam'],
  ];
  // The number as it is sent: "+61 412345678". A number typed in full (starting
  // with + or 00) is taken as it stands, whatever the picker says; otherwise the
  // picked code goes in front and the leading 0 of the local form is dropped.
  const fullPhone = (code, typed) => {
    const t = String(typed || '').trim();
    if (t.startsWith('+')) return `+${digits(t)}`;
    if (t.startsWith('00')) return `+${digits(t).slice(2)}`;
    if (!/^\d+$/.test(code)) return '';
    return `+${code} ${digits(t).replace(/^0/, '')}`;
  };

  /* ------------------------------------------------------------------ icons */
  const PATHS = {
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7"/>',
    chat: '<path d="M3 6.500A2.500 2.500 0 0 1 5.500 4h8A2.500 2.500 0 0 1 16 6.500v4a2.500 2.500 0 0 1-2.500 2.500H8l-3.500 3v-3.200A2.500 2.500 0 0 1 3 10.500z"/><path d="M19 9.500a2.500 2.500 0 0 1 2 2.450v3.550a2.500 2.500 0 0 1-1.500 2.300V21L16 18h-3.500a2.500 2.500 0 0 1-2.200-1.300"/>',
    balloon: '<path d="M12 3a6 6 0 0 1 6 6c0 3.600-3 7-6 7s-6-3.400-6-7a6 6 0 0 1 6-6z"/><path d="M12 16l-1.200 2h2.400L12 16zM12 18c0 1.500-1.500 1.500-1.500 3"/>',
    pen: '<path d="M4 20l1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L8 19l-4 1z"/><path d="M14.500 6.500l3 3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
    heart: '<path d="M12 20s-7-4.400-7-10a4 4 0 0 1 7-2.600A4 4 0 0 1 19 10c0 5.600-7 10-7 10z"/>',
    sparkle: '<path d="M12 3c.6 4.500 1.500 7.400 9 9-7.500 1.600-8.400 4.500-9 9-.6-4.500-1.500-7.400-9-9 7.500-1.600 8.400-4.500 9-9z"/>',
    calendar: '<rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
    check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7.500l8 6 8-6"/>',
    phone: '<path d="M6.500 3.500h3l1.500 4-2 1.500a12 12 0 0 0 6 6l1.500-2 4 1.500v3a2 2 0 0 1-2.200 2A17 17 0 0 1 4.500 5.700a2 2 0 0 1 2-2.200z"/>',
    pin: '<path d="M12 21s-6.500-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.400"/>',
    play: '<path d="M8 5.500v13l11-6.500z" fill="currentColor" stroke="none"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    instagram: '<rect x="3.500" y="3.500" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.300" cy="6.700" r="1" fill="currentColor" stroke="none"/>',
    whatsapp: '<path d="M3.500 20.500l1.300-4.600a8.500 8.500 0 1 1 3.400 3.300l-4.700 1.300z"/><path d="M9 8.500c0 3.500 3 6.500 6.500 6.500l1-1.800-2-1-.8.9c-1.200-.5-2.200-1.500-2.700-2.700l.9-.8-1-2L9 8.500z"/>',
    star: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z"/>',
    copy: '<rect x="8.500" y="8.500" width="12" height="12" rx="2.500"/><path d="M15.500 8.500V6A2.500 2.500 0 0 0 13 3.500H6A2.500 2.500 0 0 0 3.500 6v7A2.500 2.500 0 0 0 6 15.500h2.500"/>',
    users: '<circle cx="9" cy="8.500" r="3.200"/><path d="M3 19.500c.5-3.200 3-5 6-5s5.500 1.800 6 5M16 5.600a3.200 3.200 0 0 1 0 5.900M18 14.900c1.700.7 2.800 2.300 3 4.600"/>',
  };
  const icon = (name, cls = '') =>
    `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || PATHS.sparkle}</svg>`;

  const SPARK = 'M0-12C1-4 4-1 12 0 4 1 1 4 0 12-1 4-4 1-12 0-4-1-1-4 0-12Z';
  const QUOTE_MARK = '<svg class="quote-mark" viewBox="0 0 38 30" fill="currentColor" aria-hidden="true"><path d="M0 30V18.500C0 8.300 5.200 2.100 14.500 0l1.600 4.300C10.800 6 8.300 9.300 8 14h7.500v16zm21.500 0V18.500C21.500 8.300 26.700 2.100 36 0l1.600 4.300C32.300 6 29.800 9.300 29.500 14H37v16z"/></svg>';

  /* ----------------------------------------------------------- small pieces */
  function img(m, o = {}) {
    if (!m || !m.src) return '';
    const full = url(m.src);
    const small = m.thumb ? url(m.thumb) : '';
    const set = small && !o.full
      ? ` srcset="${esc(small)} ${m.tw || 640}w, ${esc(full)} ${m.w || 1400}w" sizes="${o.sizes || '(min-width: 900px) 40vw, 92vw'}"`
      : '';
    const dims = m.w && m.h ? ` width="${m.w}" height="${m.h}"` : '';
    // "focus" says which part of a photo to keep in view where a frame crops it ("80% 40%").
    const focus = m.focus && !o.full && /^[\d.]+% [\d.]+%$/.test(m.focus) ? ` style="object-position:${m.focus}"` : '';
    return `<img src="${esc(o.full ? full : small || full)}"${set}${dims} alt="${esc(o.alt ?? m.alt ?? '')}" loading="${o.eager ? 'eager' : 'lazy'}" decoding="async"${o.cls ? ` class="${o.cls}"` : ''}${focus}>`;
  }

  // Drawn stand-ins, used wherever a photo has not been added yet.
  let artN = 0;
  function art(kind = 'tile') {
    const id = 'art' + (++artN);
    if (kind === 'portrait') {
      return `<svg class="art" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustration of a microphone under a spotlight">
        <defs>
          <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d2176"/><stop offset=".55" stop-color="#3a1245"/><stop offset="1" stop-color="#220a2a"/></linearGradient>
          <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3d6" stop-opacity=".5"/><stop offset="1" stop-color="#ffb224" stop-opacity=".03"/></linearGradient>
          <radialGradient id="${id}f"><stop offset="0" stop-color="#ffb224" stop-opacity=".6"/><stop offset="1" stop-color="#ffb224" stop-opacity="0"/></radialGradient>
          <clipPath id="${id}c"><rect x="162" y="158" width="76" height="112" rx="38"/></clipPath>
        </defs>
        <rect width="400" height="500" fill="url(#${id}g)"/>
        <path d="M172-10h56l138 482H34z" fill="url(#${id}b)"/>
        <ellipse cx="200" cy="462" rx="180" ry="32" fill="url(#${id}f)"/>
        <ellipse cx="200" cy="464" rx="56" ry="9" fill="#1b0722" opacity=".5"/>
        <rect x="195" y="372" width="10" height="86" rx="4" fill="#fff8ee"/>
        <rect x="158" y="451" width="84" height="12" rx="6" fill="#fff8ee"/>
        <rect x="181" y="276" width="38" height="112" rx="14" fill="#f3e6d6"/>
        <rect x="172" y="262" width="56" height="20" rx="8" fill="#e8930c"/>
        <rect x="162" y="158" width="76" height="112" rx="38" fill="#ffb224"/>
        <g clip-path="url(#${id}c)" stroke="#23102b" stroke-opacity=".2" stroke-width="2.400" fill="none"><path d="M150 186h100M150 206h100M150 226h100M150 246h100M181 150v130M200 150v130M219 150v130"/></g>
        <path d="M175 184q5-15 22-18" stroke="#fff" stroke-opacity=".65" stroke-width="4.500" stroke-linecap="round" fill="none"/>
        <g fill="#ffe2a6"><path transform="translate(88 152) scale(1.700)" d="${SPARK}"/><path transform="translate(322 116)" d="${SPARK}"/><path transform="translate(306 306) scale(.8)" d="${SPARK}"/><path transform="translate(98 336) scale(.65)" d="${SPARK}"/></g>
      </svg>`;
    }
    if (kind === 'hello') {
      return `<svg class="art" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Three speech bubbles saying hello in English, Hindi and Gujarati">
        <defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d42a6c"/><stop offset=".6" stop-color="#8a1552"/><stop offset="1" stop-color="#3a1245"/></linearGradient></defs>
        <rect width="400" height="500" fill="url(#${id}g)"/>
        <circle cx="330" cy="150" r="150" fill="#ffb224" opacity=".14"/>
        <g font-weight="560" text-anchor="middle">
          <path d="M96 196l-16 38 44-32z" fill="#fff8ee"/><rect x="50" y="120" width="212" height="86" rx="43" fill="#fff8ee"/>
          <text x="156" y="178" font-family="Fraunces, Georgia, serif" font-size="46" fill="#23102b">Hello</text>
          <path d="M310 312l18 38-46-32z" fill="#ffb224"/><rect x="128" y="234" width="226" height="88" rx="44" fill="#ffb224"/>
          <text x="241" y="293" font-family="'Noto Serif Devanagari', serif" font-size="42" fill="#23102b" lang="hi">नमस्ते</text>
          <path d="M102 432l-16 36 44-30z" fill="#23102b"/><rect x="56" y="352" width="232" height="88" rx="44" fill="#23102b"/>
          <text x="172" y="410" font-family="'Noto Serif Gujarati', serif" font-size="40" fill="#fff8ee" lang="gu">કેમ છો</text>
        </g>
        <g fill="#ffe2a6"><path transform="translate(312 104) scale(1.500)" d="${SPARK}"/><path transform="translate(76 300) scale(.8)" d="${SPARK}"/><path transform="translate(336 404)" d="${SPARK}"/></g>
      </svg>`;
    }
    return `<svg class="art" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a1245"/><stop offset="1" stop-color="#8f1650"/></linearGradient></defs>
      <rect width="400" height="300" fill="url(#${id}g)"/>
      <circle cx="340" cy="30" r="130" fill="#ffb224" opacity=".16"/>
      <g fill="#ffb224"><path transform="translate(200 150) scale(3.600)" d="${SPARK}"/></g>
      <g fill="#ffe2a6"><path transform="translate(112 88) scale(1.300)" d="${SPARK}"/><path transform="translate(296 214)" d="${SPARK}"/><path transform="translate(80 224) scale(.7)" d="${SPARK}"/></g>
    </svg>`;
  }

  const sampleChip = () => '<span class="chip chip-sample" title="Placeholder content. Replace it from the update page.">Sample</span>';
  const ticks = (list) => (list && list.length
    ? `<ul class="ticks">${list.map((t) => `<li>${icon('check')}<span>${rich(t)}</span></li>`).join('')}</ul>` : '');
  const head = ({ eyebrow, title, lead, center, tag = 'h2' }) => `
    <div class="section-head${center ? ' center' : ''} reveal">
      ${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}
      <${tag} class="h2">${rich(title)}</${tag}>
      ${lead ? `<p class="lead">${rich(lead)}</p>` : ''}
    </div>`;
  const pageHero = ({ eyebrow, title, lead, actions = '' }) => `
    <section class="page-hero"><div class="wrap">
      <p class="eyebrow">${esc(eyebrow)}</p>
      <h1>${rich(title)}</h1>
      ${lead ? `<p class="lead">${rich(lead)}</p>` : ''}
      ${actions ? `<div class="actions">${actions}</div>` : ''}
    </div></section>`;
  const btn = (label, href, cls = 'btn-primary', arrow = true) =>
    `<a class="btn ${cls}" href="${esc(href)}">${esc(label)}${arrow ? icon('arrow', 'ic-arrow') : ''}</a>`;

  function videoInfo(link) {
    const s = String(link || '').trim();
    if (!s) return null;
    let m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/);
    if (m) {
      return { kind: 'youtube', embed: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1&rel=0&playsinline=1`,
        poster: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`, wide: !/\/shorts\//.test(s) };
    }
    m = s.match(/instagram\.com\/(?:[\w.]+\/)?(reels?|p|tv)\/([\w-]+)/);
    if (m) return { kind: 'instagram', embed: `https://www.instagram.com/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}/embed/`, poster: '', wide: false };
    // A clip kept with the site itself (media/video/...mp4) plays in the page's own player.
    if (/\.(mp4|m4v|webm)(?:[?#].*)?$/i.test(s)) return { kind: 'file', src: url(s), poster: '', wide: false };
    return /^https?:\/\//i.test(s) ? { kind: 'link', href: s } : null;
  }

  /* ---------------------------------------------------------- shared blocks */
  function eventCard(e, i = 0, big = false) {
    const photos = e.photos || [];
    const meta = [e.date ? fmtDate(e.date, { month: 'long', year: 'numeric' }) : '', e.location].filter(Boolean)
      .map((t) => `<span>${esc(t)}</span>`).join('');
    const count = photos.length > 1 ? `${photos.length} photos` : e.video ? 'Video' : '';
    return `<a class="event-card reveal" style="--i:${i % 3}" href="${esc(url('events'))}#${esc(e.id)}" data-event="${esc(e.id)}">
      <div class="event-media">
        ${photos[0] ? img(photos[0], { sizes: big ? '(min-width: 560px) 66vw, 92vw' : '(min-width: 900px) 34vw, (min-width: 560px) 48vw, 92vw', alt: photos[0].alt || e.title }) : art('tile')}
        <div class="event-tags">${e.type ? `<span class="chip chip-dark">${esc(e.type)}</span>` : ''}${e.sample ? sampleChip() : ''}</div>
        ${count ? `<span class="chip chip-dark event-count">${e.video ? icon('play') : ''}${count}</span>` : ''}
      </div>
      <div class="event-body"><h3 class="event-title">${esc(e.title)}</h3><p class="event-meta">${meta}</p></div>
    </a>`;
  }

  // A quote shown in large type steps down a size as it gets longer, so a few
  // sentences read comfortably instead of turning the panel into a wall of text.
  const quoteSize = (q) => { const n = String(q || '').length; return n > 260 ? ' is-longer' : n > 150 ? ' is-long' : ''; };

  // A testimonial that is a video: its picture with a play button, and
  // whatever is known about who is speaking.
  // "bare" leaves out the words under the picture, for where they are shown beside it instead.
  function videoQuote(t, i = 0, bare = false) {
    const who = [t.role, t.eventType].filter(Boolean).join(' · ');
    const cover = t.cover && t.cover.src ? img(t.cover, { alt: t.cover.alt || '' }) : art('tile');
    return `<figure class="quote quote-video${bare ? ' is-bare' : ''} reveal" style="--i:${i % 3}">
      <button type="button" class="vq-play" data-vt="${esc(t.id)}" aria-label="${esc(t.name ? `Play the video from ${t.name}` : 'Play the video testimonial')}">${cover}<span class="play">${icon('play')}</span></button>
      ${bare ? '' : `${t.quote ? `<blockquote>${rich(t.quote)}</blockquote>` : ''}
      <figcaption><span class="quote-who"><b>${esc(t.name || 'In their own words')}</b><span>${esc(who || 'A client, on camera')}</span></span></figcaption>`}
    </figure>`;
  }

  // The panel beside a video on the Testimonials page. It only ever carries
  // that speaker's own words: a line from the video once one has been written
  // down (the testimonial's "What they said"), and until then an invitation to
  // press play. Somebody else's testimonial must never sit here, because next
  // to the picture it reads as what the person in the video said.
  function videoWords(t) {
    const who = [t.role, t.eventType].filter(Boolean).join(' · ');
    const play = `<button class="btn btn-primary btn-sm" type="button" data-vt="${esc(t.id)}">${icon('play')}Play the video</button>`;
    if (!t.quote) {
      return `<div class="vq-words reveal">
        <p class="eyebrow">Video testimonial</p>
        <p class="vq-say">Hear it from ${esc(t.name || 'a client')}, in their own words.</p>
        ${who ? `<p class="vq-who">${esc(who)}</p>` : ''}
        ${play}
      </div>`;
    }
    return `<figure class="quote quote-big vq-words${quoteSize(t.quote)} reveal">
      ${QUOTE_MARK}
      <blockquote>${rich(t.quote)}</blockquote>
      <figcaption><span class="quote-who"><b>${esc(t.name || 'A client')}</b><span>${esc(who || 'From the video')}</span></span></figcaption>
      ${play}
    </figure>`;
  }

  function quoteCard(t, i = 0, big = false) {
    if (t.video) return videoQuote(t, i);
    const initials = String(t.name || '').split(/[^A-Za-zÀ-￿]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '★';
    const who = [t.role, t.eventType].filter(Boolean).join(' · ');
    return `<figure class="quote${big ? ' quote-big' + quoteSize(t.quote) : ''} reveal" style="--i:${i % 3}">
      ${t.sample ? sampleChip() : ''}${QUOTE_MARK}
      <blockquote>${rich(t.quote)}</blockquote>
      <figcaption>
        <span class="avatar">${t.photo && t.photo.src ? img(t.photo, { alt: '' }) : esc(initials)}</span>
        <span class="quote-who"><b>${esc(t.name)}</b>${who ? `<span>${esc(who)}</span>` : ''}</span>
      </figcaption>
    </figure>`;
  }

  const langsSection = (c) => `
    <section class="section langs on-dark"><div class="wrap">
      ${head({ eyebrow: 'English · हिंदी · ગુજરાતી', title: c.langs.title, lead: c.langs.text })}
      <div class="lang-grid">
        ${c.langs.items.map((l, i) => `<div class="lang-card reveal" style="--i:${i}">
          <div class="lang-hello" lang="${esc(l.lang)}">${esc(l.hello)}</div>
          <p class="lang-name">${esc(l.name)}</p>
          <p>${rich(l.text)}</p>
        </div>`).join('')}
      </div>
      <div class="langs-foot reveal"><p>${rich(c.langs.foot)}</p>${btn('Check my availability', url('contact'))}</div>
    </div></section>`;

  const processSection = (c, { dark = false, eyebrow = 'How it works', title = 'From first hello to *show time*' } = {}) => `
    <section class="section${dark ? ' on-dark' : ''}"><div class="wrap">
      ${head({ eyebrow, title })}
      <ol class="steps">${c.process.map((s, i) => `<li class="step reveal" style="--i:${i}"><h3>${esc(s.title)}</h3><p>${rich(s.text)}</p></li>`).join('')}</ol>
    </div></section>`;

  const faqSection = (c, cls = '') => `
    <section class="section ${cls}"><div class="wrap-narrow">
      ${head({ eyebrow: 'Good to know', title: 'Questions I get *a lot*', center: true })}
      <div class="faq">${c.faq.map((f) => `<details class="reveal"><summary>${esc(f.q)}</summary><div class="faq-a">${paras(f.a)}</div></details>`).join('')}</div>
    </div></section>`;

  const ctaSection = (c) => `
    <section class="cta">
      ${c.home.ctaImage ? img(c.home.ctaImage, { cls: 'cta-bg', sizes: '100vw', alt: '' }) : ''}
      <div class="wrap">
        <h2 class="reveal">${rich(c.home.ctaTitle)}</h2>
        <p class="lead reveal">${rich(c.home.ctaText)}</p>
        <div class="actions reveal">${btn('Contact me', url('contact'))}${btn('Services & prices', url('services'), 'btn-outline-light', false)}</div>
      </div>
    </section>`;

  function footer(c) {
    const ct = c.contact || {};
    const rows = [];
    if (ct.email) rows.push(`<li><a href="mailto:${esc(ct.email)}">${icon('mail')}${esc(ct.email)}</a></li>`);
    if (digits(ct.whatsapp)) rows.push(`<li><a href="https://wa.me/${digits(ct.whatsapp)}" target="_blank" rel="noopener">${icon('whatsapp')}WhatsApp</a></li>`);
    if (ct.phone) rows.push(`<li><a href="tel:${esc(String(ct.phone).replace(/[^\d+]/g, ''))}">${icon('phone')}${esc(ct.phone)}</a></li>`);
    if (ct.instagram) rows.push(`<li><a href="https://www.instagram.com/${esc(ct.instagram)}/" target="_blank" rel="noopener">${icon('instagram')}@${esc(ct.instagram)}</a></li>`);
    if (ct.area) rows.push(`<li><a href="${esc(url('contact'))}">${icon('pin')}${esc(ct.area)}</a></li>`);
    return `<div class="wrap">
      <div class="footer-grid">
        <div>
          <a class="brand" href="${esc(ROOT)}">${$('.site-header .brand').innerHTML}</a>
          <p>${esc(c.brand.host)}, ${esc(String(c.brand.role || '').toLowerCase())}. Weddings, cultural nights, family celebrations and corporate events.</p>
          <p class="footer-langs"><span lang="en">Hello</span> · <span lang="hi">नमस्ते</span> · <span lang="gu">કેમ છો</span></p>
        </div>
        <div>
          <h3>Explore</h3>
          <ul>
            <li><a href="${esc(ROOT)}">Home</a></li>
            <li><a href="${esc(url('about'))}">About me</a></li>
            <li><a href="${esc(url('what-i-bring'))}">What I bring</a></li>
            <li><a href="${esc(url('services'))}">Services &amp; prices</a></li>
            <li><a href="${esc(url('events'))}">Events</a></li>
            <li><a href="${esc(url('testimonials'))}">Testimonials</a></li>
            <li><a href="${esc(url('contact'))}">Contact me</a></li>
          </ul>
        </div>
        <div>
          <h3>Say hello</h3>
          <ul class="footer-contact">${rows.join('')}</ul>
        </div>
      </div>
      <div class="footer-bottom"><span>© ${new Date().getFullYear()} ${esc(c.brand.name)}. All rights reserved.</span><span>Emcee · Event host · Storyteller</span></div>
    </div>`;
  }

  /* ------------------------------------------------------------------ pages */
  const byDateDesc = (a, b) => String(b.date || '').localeCompare(String(a.date || ''));

  function home(c) {
    const h = c.home;
    const events = [...(c.events || [])].sort(byDateDesc);
    // "From the stage" shows the most real thing there is: her own events if
    // any have been added, else her own clips and photos, else the samples.
    const pick = (list) => (list.filter((e) => e.featured).length ? list.filter((e) => e.featured) : list).slice(0, 3);
    const featured = pick(events.filter((e) => !e.sample));
    const live = (c.moments || []).filter((m) => !m.sample).slice(0, 4);
    const samples = pick(events);
    // Up to three featured testimonials, a video first. How the row is laid
    // out depends on what is in it, so the cards always finish level: written
    // ones alone sit in an even row; one video stands tall on the left with
    // the written ones stacked beside it; otherwise three equal columns.
    const kind = (c.testimonials || []).filter((t) => t.featured).slice(0, 3);
    const quotes = [...kind.filter((t) => t.video), ...kind.filter((t) => !t.video)];
    const onVideo = quotes.filter((t) => t.video).length;
    const quoteRow = !onVideo ? 'quote-cols' : onVideo === 1 && quotes.length > 1 ? 'quote-grid is-bento' : 'quote-grid';
    const marquee = (h.marquee || []).map((w) => `<span>${esc(w)}</span>`).join('');
    return `
    <section class="hero"><div class="wrap hero-grid">
      <div class="hero-copy">
        <p class="hello"><span class="hello-dot"></span><span class="hello-words" aria-hidden="true"><span lang="en">Hello</span><span lang="hi">नमस्ते</span><span lang="gu">કેમ છો</span></span><span class="sr-only">Hello, namaste, kem chho.</span><span>I'm ${esc(c.brand.host)}</span></p>
        <h1 class="display">${rich(h.heroTitle)}</h1>
        <p class="lead">${rich(h.heroText)}</p>
        <div class="actions">${btn('Check my availability', url('contact'))}${btn('Services & prices', url('services'), 'btn-ghost', false)}</div>
      </div>
      <div class="hero-art">
        <svg class="garland" viewBox="0 0 400 500" aria-hidden="true">
          <path d="M8 500V236a192 192 0 0 1 384 0v264" fill="none" stroke="#ffb224" stroke-width="9" stroke-linecap="round" stroke-dasharray="0 30"/>
          <path d="M8 500V236a192 192 0 0 1 384 0v264" fill="none" stroke="#c2185b" stroke-width="9" stroke-linecap="round" stroke-dasharray="0 30" stroke-dashoffset="15"/>
        </svg>
        <div class="arch">${h.heroImage ? img(h.heroImage, { eager: true, sizes: '(min-width: 900px) 410px, 78vw', alt: h.heroImage.alt || `${c.brand.host}, emcee and event host` }) : art('portrait')}</div>
        <div class="badge-spin" aria-hidden="true">
          <svg class="ring" viewBox="0 0 140 140"><defs><path id="ringpath" d="M70 70m-51 0a51 51 0 1 1 102 0a51 51 0 1 1-102 0"/></defs>
            <text font-family="DM Sans, sans-serif" font-size="11.500" font-weight="700" fill="currentColor"><textPath href="#ringpath" textLength="316">STAGE STORIES ✦ EMCEE ✦ HOST ✦ STORYTELLER ✦</textPath></text></svg>
          ${icon('mic')}
        </div>
        <div class="float-chip float-a" aria-hidden="true"><span class="dot">${icon('chat')}</span><span><strong>3 languages</strong>EN · <span lang="hi">हिं</span> · <span lang="gu">ગુ</span></span></div>
      </div>
    </div></section>

    <div class="marquee" aria-label="Events I host"><div class="marquee-track"><div class="marquee-group">${marquee}</div><div class="marquee-group" aria-hidden="true">${marquee}</div></div></div>

    <section class="section"><div class="wrap split">
      <div class="split-media reveal"><div class="arch">${h.introImage ? img(h.introImage, { sizes: '(min-width: 860px) 420px, 76vw' }) : art('hello')}</div></div>
      <div>
        <div class="reveal"><p class="eyebrow">Meet your host</p><h2 class="h2">${rich(h.introTitle)}</h2></div>
        <div class="prose reveal" style="margin-top:1.400rem">${paras(h.introText)}</div>
        <div class="stats">${(h.stats || []).map((s, i) => `<div class="stat reveal" style="--i:${i}"><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('')}</div>
        <p class="reveal" style="margin-top:1.800rem"><a class="link" href="${esc(url('about'))}">More about me ${icon('arrow')}</a></p>
      </div>
    </div></section>

    ${langsSection(c)}

    <section class="section bg-paper"><div class="wrap">
      <div class="section-head-row">
        ${head({ eyebrow: 'Services & prices', title: 'Pick your kind of *celebration*', lead: 'Clear starting prices, with all three languages included in every booking.' })}
        <a class="link reveal" href="${esc(url('services'))}">Full details &amp; add-ons ${icon('arrow')}</a>
      </div>
      <div class="svc-grid${c.services.items.length === 4 ? ' is-four' : ''}" style="--cols:${c.services.items.length <= 5 ? c.services.items.length : Math.ceil(c.services.items.length / 2)}">${c.services.items.map((s, i) => `
        <a class="svc-card reveal" style="--i:${i % 4}" href="${esc(url('services'))}#${esc(s.id)}">
          <h3>${esc(s.name)}</h3><p>${esc(s.for || s.text)}</p>
          <div class="svc-price"><span>${/\d/.test(s.price) ? 'from ' : ''}<b>${esc(s.price)}</b></span>${icon('arrow', 'ic-arrow')}${s.unit ? `<small>${esc(s.unit)}</small>` : ''}</div>
        </a>`).join('')}</div>
    </div></section>

    ${featured.length ? `<section class="section"><div class="wrap">
      <div class="section-head-row">
        ${head({ eyebrow: 'Stories from the stage', title: 'A few evenings I *loved*' })}
        <a class="link reveal" href="${esc(url('events'))}">All events ${icon('arrow')}</a>
      </div>
      <div class="event-grid featured">${featured.map((e, i) => eventCard(e, i, i === 0)).join('')}</div>
    </div></section>` : live.length ? `<section class="section"><div class="wrap">
      <div class="section-head-row">
        ${head({ eyebrow: 'From the stage', title: 'A few moments, *live*' })}
        <a class="link reveal" href="${esc(url('events'))}">Events and gallery ${icon('arrow')}</a>
      </div>
      <div class="moments moments-row" id="home-moments">${live.map(momentTile).join('')}</div>
    </div></section>` : samples.length ? `<section class="section"><div class="wrap">
      <div class="section-head-row">
        ${head({ eyebrow: 'Stories from the stage', title: 'A few evenings I *loved*' })}
        <a class="link reveal" href="${esc(url('events'))}">All events ${icon('arrow')}</a>
      </div>
      <div class="event-grid featured">${samples.map((e, i) => eventCard(e, i, i === 0)).join('')}</div>
    </div></section>` : ''}

    ${quotes.length ? `<section class="section bg-paper"><div class="wrap">
      <div class="section-head-row">
        ${head({ eyebrow: 'Kind words', title: 'What people say *afterwards*' })}
        <a class="link reveal" href="${esc(url('testimonials'))}">Read more ${icon('arrow')}</a>
      </div>
      <div class="${quoteRow}">${quotes.map((t, i) => quoteCard(t, i)).join('')}</div>
    </div></section>` : ''}

    ${ctaSection(c)}`;
  }

  const bringCards = (c) => c.bring.items.map((b, i) => `
    <div class="bring-card reveal" style="--i:${i % 3}">
      <span class="num">${String(i + 1).padStart(2, '0')}</span>
      <div class="bring-icon">${icon(b.icon)}</div>
      <h3>${esc(b.title)}</h3><p>${rich(b.text)}</p>
    </div>`).join('');

  function about(c) {
    const a = c.about;
    const ig = c.contact && c.contact.instagram;
    return `
    ${pageHero({ eyebrow: 'About me', title: a.title, lead: a.lead })}
    <section class="section" style="padding-top:clamp(1rem,3vw,2.500rem)"><div class="wrap split">
      <div class="split-media pink reveal"><div class="arch">${a.image ? img(a.image, { eager: true, sizes: '(min-width: 860px) 420px, 76vw', alt: a.image.alt || c.brand.host }) : art('portrait')}</div></div>
      <div>
        <div class="prose reveal">${paras(a.body)}</div>
        <p class="sig reveal">${esc(c.brand.host)}</p>
        <div class="actions reveal" style="margin-top:1.800rem">${btn('Contact me', url('contact'))}${btn('What I bring', url('what-i-bring'), 'btn-ghost', false)}</div>
      </div>
    </div></section>

    <section class="section-tight bg-paper"><div class="wrap">
      <dl class="facts">${(a.facts || []).map((f, i) => `<div class="fact reveal" style="--i:${i}"><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>
    </div></section>

    <section class="section"><div class="wrap">
      <div class="split flip">
        <div class="reveal">
          <p class="eyebrow">Off stage</p>
          <h2 class="h2">${rich(a.offTitle)}</h2>
          <div class="prose" style="margin-top:1.200rem">${paras(a.offText)}</div>
          ${ig ? `<p style="margin-top:1.500rem"><a class="btn btn-ghost" href="https://www.instagram.com/${esc(ig)}/" target="_blank" rel="noopener">${icon('instagram')}Follow @${esc(ig)}</a></p>` : ''}
        </div>
        <div class="collage reveal">${(a.offImages || []).slice(0, 4).map((m) => `<div>${img(m, { sizes: '(min-width: 860px) 24vw, 46vw' })}${m.sample ? sampleChip() : ''}</div>`).join('')}</div>
      </div>
    </div></section>

    ${ctaSection(c)}`;
  }

  function bring(c) {
    const b = c.bring;
    return `
    ${pageHero({ eyebrow: 'What I bring to events', title: b.title, lead: b.lead })}
    <section class="section" style="padding-top:clamp(1rem,3vw,2.500rem)"><div class="wrap">
      ${(b.features || []).map((f) => `<div class="feature">
        <div class="feature-media reveal">${f.image ? img(f.image, { sizes: '(min-width: 820px) 46vw, 92vw' }) : art('tile')}${f.chip ? `<span class="chip chip-dark">${esc(f.chip)}</span>` : ''}</div>
        <div class="reveal"><h2>${rich(f.title)}</h2><div class="prose">${paras(f.text)}</div>${ticks(f.points)}</div>
      </div>`).join('')}
    </div></section>

    <section class="section bg-paper"><div class="wrap">
      ${head({ eyebrow: 'And always', title: 'Three more things you can *count on*', center: true })}
      <div class="bring-grid">${bringCards(c)}</div>
    </div></section>

    ${ctaSection(c)}`;
  }

  function services(c) {
    const s = c.services;
    return `
    ${pageHero({ eyebrow: 'Services & prices', title: s.title, lead: s.lead })}
    <section class="section" style="padding-top:clamp(1rem,3vw,2.500rem)"><div class="wrap">
      <div class="tickets">${s.items.map((it) => `
        <article class="ticket${it.popular ? ' is-popular' : ''} reveal" id="${esc(it.id)}">
          ${it.popular ? `<span class="chip chip-gold ticket-flag">${icon('star')}Most booked</span>` : ''}
          <div class="ticket-main">
            <h3>${esc(it.name)}</h3>
            ${it.for ? `<p class="ticket-for">${esc(it.for)}</p>` : ''}
            <p>${rich(it.text)}</p>
            ${ticks(it.includes)}
          </div>
          <div class="ticket-stub">
            <div><div class="price-from">${/\d/.test(it.price) ? 'From' : 'Price'}</div><div class="price">${esc(it.price)}</div><div class="price-unit">${esc(it.unit || '')}</div></div>
            <a class="btn btn-primary btn-sm" href="${esc(url('contact'))}?type=${encodeURIComponent(it.type || '')}">Check a date${icon('arrow', 'ic-arrow')}</a>
          </div>
        </article>`).join('')}</div>
      ${s.note ? `<p class="muted reveal" style="margin-top:1.600rem;max-width:46em">${rich(s.note)}</p>` : ''}
    </div></section>

    <section class="section bg-paper"><div class="wrap">
      ${head({ eyebrow: 'Always included', title: 'Every booking comes with *all of this*' })}
      <div class="reveal"><ul class="ticks included">${(s.included || []).map((t) => `<li>${icon('check')}<span>${rich(t)}</span></li>`).join('')}</ul></div>
      ${(s.addons || []).length ? `<div style="margin-top:clamp(2.500rem,5vw,4rem)">
        <h3 class="h3 reveal" style="margin-bottom:.6rem">Optional extras</h3>
        <div class="addons">${s.addons.map((a) => `<div class="addon reveal"><div><h3>${esc(a.name)}</h3><p>${rich(a.text)}</p></div><b>${esc(a.price)}</b></div>`).join('')}</div>
      </div>` : ''}
    </div></section>

    ${processSection(c)}
    ${faqSection(c, 'bg-paper')}
    ${ctaSection(c)}`;
  }

  function events(c) {
    const list = [...(c.events || [])].sort(byDateDesc);
    const types = [...new Set(list.map((e) => e.type).filter(Boolean))];
    const moments = c.moments || [];
    return `
    ${pageHero({ eyebrow: 'Events', title: 'Stories from the *stage*', lead: 'A look at some of the evenings, afternoons and celebrations I have had the joy of hosting.' })}
    <section class="section" style="padding-top:clamp(.5rem,2vw,1.500rem)"><div class="wrap">
      ${types.length > 1 ? `<div class="filters" role="group" aria-label="Filter events by type">
        <button class="filter" type="button" data-filter="" aria-pressed="true">All</button>
        ${types.map((t) => `<button class="filter" type="button" data-filter="${esc(t)}" aria-pressed="false">${esc(t)}</button>`).join('')}
      </div>` : ''}
      <div class="event-grid" id="event-grid">${list.length ? list.map((e, i) => eventCard(e, i)).join('') : '<p class="empty">Event stories are on their way. Check back soon.</p>'}</div>
    </div></section>

    ${moments.length ? `<section class="section bg-paper"><div class="wrap">
      ${head({ eyebrow: 'Moments', title: 'Snapshots and *clips*', lead: 'Little pieces of the day: sound checks, entrances, dance floors and everything in between.' })}
      <div class="moments" id="moments">${moments.map(momentTile).join('')}</div>
    </div></section>` : ''}

    ${ctaSection(c)}
    <dialog class="story" id="story" aria-label="Event story"></dialog>`;
  }

  function momentTile(m, i) {
    const cap = m.caption ? `<span class="cap">${esc(m.caption)}</span>` : '';
    const chip = m.sample ? sampleChip() : '';
    if (m.kind === 'video') {
      const v = videoInfo(m.url);
      const poster = m.cover && m.cover.src ? img(m.cover, { alt: '' }) : v && v.poster ? `<img src="${esc(v.poster)}" alt="" loading="lazy" decoding="async">` : art('tile');
      return `<button type="button" class="moment is-video reveal" data-moment="${i}" aria-label="Play video${m.caption ? ': ' + esc(m.caption) : ''}">${poster}<span class="play">${icon('play')}</span>${chip}${cap}</button>`;
    }
    return `<button type="button" class="moment reveal" data-moment="${i}" aria-label="View photo${m.caption ? ': ' + esc(m.caption) : ''}">${img(m, { sizes: '(min-width: 900px) 24vw, 46vw', alt: m.caption || m.alt || '' })}${chip}${cap}</button>`;
  }

  function testimonials(c) {
    const list = c.testimonials || [];
    const videos = list.filter((t) => t.video);
    const words = list.filter((t) => !t.video);
    // A video leads the page with its own words beside it, and the written
    // ones follow as a group of their own. With no video, the first written
    // one leads in large type.
    const big = videos.length ? null : words.find((t) => t.featured) || words[0];
    const rest = words.filter((t) => t !== big);
    const lead = videos.length
      ? `<div class="vq-lead">${videoQuote(videos[0], 0, true)}${videoWords(videos[0])}</div>${videos.length > 1 ? `<div class="vq-more">${videos.slice(1).map((t, i) => videoQuote(t, i)).join('')}</div>` : ''}`
      : big ? quoteCard(big, 0, true) : '<p class="empty">Testimonials are on their way.</p>';
    return `
    ${pageHero({ eyebrow: 'Testimonials', title: 'Kind words from *lovely* people', lead: 'The best part of the job is the message that arrives the morning after.' })}
    <section class="section" style="padding-top:clamp(.5rem,2vw,1.500rem)"><div class="wrap">
      ${lead}
      ${videos.length && rest.length ? '<h2 class="vq-sub reveal">And in writing</h2>' : ''}
      ${rest.length ? `<div class="quote-cols" style="margin-top:1.200rem">${rest.map((t, i) => quoteCard(t, i)).join('')}</div>` : ''}
      <div class="notice reveal" style="margin-top:2rem;display:flex;flex-wrap:wrap;gap:.8rem 1.500rem;align-items:center;justify-content:space-between">
        <span><strong>Have I hosted your event?</strong> I would love to hear how it went.</span>
        <a class="link" href="${esc(url('contact'))}#enquiry">Send me a few words ${icon('arrow')}</a>
      </div>
    </div></section>
    ${ctaSection(c)}`;
  }

  function book(c) {
    const ct = c.contact || {};
    const opt = (list, sel) => list.map((o) => `<option${o === sel ? ' selected' : ''}>${esc(o)}</option>`).join('');
    return `
    ${pageHero({ eyebrow: 'Contact me', title: 'Check a date, start a *conversation*', lead: `Pick a date to see if I'm free and tell me about your event. I'll message you on WhatsApp ${ct.replyTime || 'soon'} to take it from there. Nothing is locked in until we've spoken.` })}
    <section class="section-tight" style="padding-top:.5rem"><div class="wrap book-grid">
      <div class="book-side">
        <div class="panel" id="cal-panel">
          <div class="panel-title"><span class="n">1</span><h2>Pick your date</h2></div>
          <div id="cal"></div>
        </div>
      </div>
      <div class="panel" id="enquiry">
        <div class="panel-title"><span class="n">2</span><h2>Tell me about your event</h2></div>
        <form class="form" id="enquiry-form" novalidate>
          <p class="form-key">${REQ} Needed to send your request</p>
          <div class="form-row">
            <div class="field"><label for="f-name">Your name${REQ}</label><input id="f-name" name="name" type="text" autocomplete="name" required><span class="err">Please tell me your name.</span></div>
            <div class="field"><label for="f-email">Email${REQ}</label><input id="f-email" name="email" type="email" autocomplete="email" inputmode="email" required><span class="err">Please enter a valid email address.</span></div>
          </div>
          <div class="field"><label for="f-phone">WhatsApp number${REQ}</label>
            <div class="tel">
              <select id="f-code" name="code" aria-label="Country code" autocomplete="tel-country-code">${DIAL.map(([code, place]) => `<option value="${code}"${code === '61' ? ' selected' : ''}>+${code} ${esc(place)}</option>`).join('')}<option value="other">Other country</option></select>
              <input id="f-phone" name="phone" type="tel" autocomplete="tel-national" inputmode="tel" placeholder="412 345 678" required>
            </div>
            <span class="err">Please enter the number I can WhatsApp you on.</span></div>
          <div class="form-row">
            <div class="field"><label for="f-type">Type of event${REQ}</label><select id="f-type" name="type" required><option value="">Choose one</option>${opt(c.eventTypes || [])}</select><span class="err">Please choose the type of event.</span></div>
            <div class="field"><label for="f-date">Event date${REQ}</label><input id="f-date" name="date" type="date" required><span class="err">Please pick your date.</span></div>
          </div>
          <div class="form-row">
            <div class="field"><label for="f-time">Start time <span class="opt" id="time-mark">(optional)</span></label><input id="f-time" name="time" type="time"><span class="err"></span></div>
            <div class="field"><label for="f-hours">How long do you need me?</label><select id="f-hours" name="hours">${opt(Object.keys(LENGTHS))}</select></div>
          </div>
          <div class="form-row">
            <div class="field"><label for="f-guests">Guests</label><select id="f-guests" name="guests">${opt(['Not sure yet', 'Under 50', '50 to 100', '100 to 200', '200 to 400', 'More than 400'])}</select></div>
            <div class="field"><label for="f-venue">Venue or suburb <span class="opt">(optional)</span></label><input id="f-venue" name="venue" type="text" autocomplete="off" placeholder="Where is it happening?"></div>
          </div>
          <div class="field"><span class="label" id="l-langs">Languages you'd like</span>
            <div class="checks" role="group" aria-labelledby="l-langs">${LANGS.map((l) => `<label class="check"><input type="checkbox" name="langs" value="${l}"${l === 'English' ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div>
          </div>
          <div class="field"><label for="f-msg">Anything else I should know? <span class="opt">(optional)</span></label><textarea id="f-msg" name="message" maxlength="1200" placeholder="The occasion, the vibe you want, who it's for..."></textarea></div>
          <input class="hp" type="text" name="b_note" tabindex="-1" autocomplete="off" aria-hidden="true">
          <div class="send-row" id="send-row"></div>
          <p class="form-note">Your details go only to ${esc(c.brand.host)} and are only used to reply to your request.</p>
        </form>
      </div>
    </div></section>
    ${processSection(c, { eyebrow: 'What happens next', title: 'Four easy *steps*' })}`;
  }

  /* ------------------------------------------------------------ interactions */
  function lightbox(items, start) {
    let i = start;
    let dlg = $('#lightbox');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'lightbox';
      dlg.className = 'lightbox';
      document.body.appendChild(dlg);
      // Emptied on close so a playing video stops; done on the click as well
      // as on the event, because Esc only raises the event.
      dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('.dlg-close')) { dlg.close(); dlg.innerHTML = ''; } });
      dlg.addEventListener('close', () => { dlg.innerHTML = ''; });
    }
    const draw = () => {
      const it = items[i];
      const many = items.length > 1;
      const body = !it.video ? img(it.media, { full: true, eager: true, alt: it.caption || it.media.alt || '' })
        : it.video.kind === 'file'
          ? `<video class="clip" src="${esc(it.video.src)}"${it.video.poster ? ` poster="${esc(it.video.poster)}"` : ''} controls autoplay playsinline preload="auto" aria-label="${esc(it.caption || 'Video')}"></video>`
          : `<iframe class="frame${it.video.wide ? ' wide' : ''}" src="${esc(it.video.embed)}" title="${esc(it.caption || 'Video')}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
      dlg.innerHTML = `<button class="dlg-close" type="button" aria-label="Close">${icon('close')}</button>
        ${many ? `<button class="story-arrow prev" type="button" aria-label="Previous">${icon('left')}</button><button class="story-arrow next" type="button" aria-label="Next">${icon('right')}</button>` : ''}
        ${body}<p class="cap">${esc(it.caption || '')}${many ? ` <span style="opacity:.6">${i + 1} / ${items.length}</span>` : ''}</p>`;
    };
    dlg.onkeydown = (e) => {
      if (items.length < 2) return;
      if (e.key === 'ArrowRight') { i = (i + 1) % items.length; draw(); }
      if (e.key === 'ArrowLeft') { i = (i - 1 + items.length) % items.length; draw(); }
    };
    dlg.onclick = (e) => {
      if (e.target.closest('.next')) { i = (i + 1) % items.length; draw(); }
      else if (e.target.closest('.prev')) { i = (i - 1 + items.length) % items.length; draw(); }
    };
    draw();
    if (!dlg.open) dlg.showModal();
  }

  function playVideo(link, caption, cover) {
    const v = videoInfo(link);
    if (!v) return;
    if (v.kind === 'link') { window.open(v.href, '_blank', 'noopener'); return; }
    if (cover && cover.src) v.poster = url(cover.src);
    lightbox([{ video: v, caption }], 0);
  }

  // A grid of gallery tiles: a photo opens in the viewer with the other photos, a video plays.
  function wireMoments(grid, moments) {
    if (!grid) return;
    grid.addEventListener('click', (e) => {
      const tile = e.target.closest('[data-moment]');
      if (!tile) return;
      const m = moments[Number(tile.dataset.moment)];
      if (m.kind === 'video') { playVideo(m.url, m.caption, m.cover); return; }
      const photos = moments.filter((x) => x.kind !== 'video');
      lightbox(photos.map((x) => ({ media: x, caption: x.caption })), photos.indexOf(m));
    });
  }

  // A video testimonial plays when its picture is pressed, on whichever page it appears.
  function wireVideoQuotes(c) {
    main.addEventListener('click', (e) => {
      const b = e.target.closest('[data-vt]');
      if (!b) return;
      const t = (c.testimonials || []).find((x) => x.id === b.dataset.vt);
      if (t) playVideo(t.video, [t.name, t.role].filter(Boolean).join(', ') || 'Video testimonial', t.cover);
    });
  }

  function wireEvents(c) {
    const list = c.events || [];
    const dlg = $('#story');
    const grid = $('#event-grid');
    let cur = null;
    let idx = 0;

    const stage = () => {
      const p = (cur.photos || [])[idx];
      $('.story-stage', dlg).innerHTML = p ? img(p, { full: true, eager: true, alt: p.alt || cur.title }) : art('tile');
      $$('.story-thumbs button', dlg).forEach((b, n) => b.setAttribute('aria-current', n === idx ? 'true' : 'false'));
    };
    const step = (d) => { const n = (cur.photos || []).length; if (n > 1) { idx = (idx + d + n) % n; stage(); } };

    const open = (id, push = true) => {
      cur = list.find((e) => e.id === id);
      if (!cur) return;
      idx = 0;
      const photos = cur.photos || [];
      const meta = [cur.date ? fmtDate(cur.date) : '', cur.location].filter(Boolean).map((t) => `<span>${esc(t)}</span>`).join('');
      dlg.innerHTML = `
        <button class="dlg-close" type="button" aria-label="Close">${icon('close')}</button>
        <div class="story-gallery">
          <div class="story-stage"></div>
          ${photos.length > 1 ? `<button class="story-arrow prev" type="button" aria-label="Previous photo">${icon('left')}</button><button class="story-arrow next" type="button" aria-label="Next photo">${icon('right')}</button>
          <div class="story-thumbs">${photos.map((p, n) => `<button type="button" data-n="${n}" aria-label="Photo ${n + 1}">${img(p, { alt: '' })}</button>`).join('')}</div>` : ''}
        </div>
        <div class="story-body">
          <div class="event-tags" style="position:static">${cur.type ? `<span class="chip chip-rani">${esc(cur.type)}</span>` : ''}${cur.sample ? sampleChip() : ''}</div>
          <h2>${esc(cur.title)}</h2>
          <p class="event-meta">${meta}</p>
          <div class="prose">${paras(cur.summary)}</div>
          ${(cur.languages || []).length ? `<p class="quote-tags">${cur.languages.map((l) => `<span class="chip">${icon('chat')}${esc(l)}</span>`).join('')}</p>` : ''}
          <div class="actions">
            ${cur.video ? `<button class="btn btn-rani btn-sm" type="button" data-video>${icon('play')}Watch the video</button>` : ''}
            <a class="btn btn-primary btn-sm" href="${esc(url('contact'))}?type=${encodeURIComponent(cur.type || '')}">Planning something similar?${icon('arrow', 'ic-arrow')}</a>
          </div>
        </div>`;
      stage();
      if (!dlg.open) dlg.showModal();
      if (push) history.replaceState(null, '', '#' + id);
    };

    const clearHash = () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); };
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg || e.target.closest('.dlg-close')) { dlg.close(); return clearHash(); }
      if (e.target.closest('.next')) return step(1);
      if (e.target.closest('.prev')) return step(-1);
      const t = e.target.closest('.story-thumbs button');
      if (t) { idx = Number(t.dataset.n); return stage(); }
      if (e.target.closest('[data-video]')) playVideo(cur.video, cur.title);
    });
    dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
    dlg.addEventListener('close', clearHash);
    let x0 = null;
    dlg.addEventListener('touchstart', (e) => { x0 = e.target.closest('.story-stage') ? e.touches[0].clientX : null; }, { passive: true });
    dlg.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 45) step(dx < 0 ? 1 : -1); x0 = null; }, { passive: true });

    grid.addEventListener('click', (e) => {
      const card = e.target.closest('[data-event]');
      if (!card || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      open(card.dataset.event);
    });

    $$('.filter').forEach((b) => b.addEventListener('click', () => {
      $$('.filter').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      const f = b.dataset.filter;
      const shown = [...list].sort(byDateDesc).filter((e) => !f || e.type === f);
      grid.innerHTML = shown.map((e, i) => eventCard(e, i)).join('');
      reveal(grid);
    }));

    wireMoments($('#moments'), c.moments || []);

    if (location.hash.length > 1) open(decodeURIComponent(location.hash.slice(1)), false);
  }

  function wireBook(c) {
    const av = c.availability || {};
    const ct = c.contact || {};
    const endpoint = String((c.enquiries || {}).endpoint || '');
    const booked = new Set(av.booked || []);
    // Hours already taken on days that still have room, in minutes from
    // midnight: { '2027-03-14': [{ from: 1020, to: 1320, label: '5 pm to 10 pm' }] }
    const taken = {};
    (av.partial || []).forEach((p) => {
      if (!p || booked.has(p.date) || !isTime(p.from) || !isTime(p.to) || p.from === p.to) return;
      const from = mins(p.from);
      const to = mins(p.to) > from ? mins(p.to) : 1440; // an evening that runs past midnight
      (taken[p.date] = taken[p.date] || []).push({ from, to, label: `${fmtTime(p.from)} to ${fmtTime(p.to)}` });
    });
    Object.keys(taken).forEach((d) => taken[d].sort((a, b) => a.from - b.from));
    const takenText = (iso) => listWords(taken[iso].map((b) => b.label));

    const today = new Date(); today.setHours(0, 0, 0, 0);
    const todayIso = isoOf(today);
    const minDate = new Date(today); minDate.setDate(minDate.getDate() + (av.minNoticeDays ?? 2));
    const lastMonth = new Date(today.getFullYear(), today.getMonth() + (av.monthsAhead ?? 18), 1);
    const firstMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    let view = new Date(firstMonth);
    let sel = '';

    const cal = $('#cal');
    const form = $('#enquiry-form');
    const dateInput = form.elements.date;
    dateInput.min = isoOf(minDate);

    const long = (iso) => fmtDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const stateOf = (iso) => {
      const d = parseDate(iso);
      if (d < today) return 'past';
      if (booked.has(iso)) return 'booked';
      if (d < minDate) return 'soon';
      return taken[iso] ? 'part' : 'free';
    };
    const status = () => {
      if (!sel) return `<div class="cal-status">${icon('calendar')}<span>Tap a highlighted date to see if I'm free. Weekends go first, so the earlier the better.</span></div>`;
      const st = stateOf(sel);
      if (st === 'free') return `<div class="cal-status is-good">${icon('check')}<span><strong>${long(sel)}</strong> looks free. Send your details and I'll confirm it with you.</span></div>`;
      if (st === 'part') return `<div class="cal-status is-part">${icon('clock')}<span><strong>${long(sel)}</strong> is partly booked: ${takenText(sel)} ${taken[sel].length > 1 ? 'are' : 'is'} taken. If your event is at another time, send your details.</span></div>`;
      if (st === 'booked') return `<div class="cal-status is-bad">${icon('calendar')}<span><strong>${long(sel)}</strong> is already booked. Please try another date.</span></div>`;
      if (st === 'soon') return `<div class="cal-status is-bad">${icon('clock')}<span><strong>${long(sel)}</strong> is very soon. Send your details anyway and I'll tell you if I can make it.</span></div>`;
      return `<div class="cal-status is-bad">${icon('calendar')}<span>That date has already passed. Pick one that is still to come.</span></div>`;
    };

    const draw = () => {
      const y = view.getFullYear();
      const m = view.getMonth();
      const lead = (new Date(y, m, 1).getDay() + 6) % 7; // weeks start on Monday
      const days = new Date(y, m + 1, 0).getDate();
      let cells = '<span></span>'.repeat(lead);
      for (let d = 1; d <= days; d++) {
        const date = new Date(y, m, d);
        const iso = isoOf(date);
        const st = stateOf(iso);
        const wk = date.getDay() === 0 || date.getDay() === 6;
        const words = st === 'part' ? `partly booked, ${takenText(iso)} taken`
          : { past: 'in the past', booked: 'booked', soon: 'too soon to book here', free: 'available' }[st];
        const open = st === 'free' || st === 'part';
        cells += `<button type="button" class="cal-day is-${st}${wk ? ' is-weekend' : ''}${iso === todayIso ? ' is-today' : ''}${iso === sel ? ' is-selected' : ''}" data-date="${iso}"${open ? '' : ' disabled'} aria-pressed="${iso === sel}" aria-label="${long(iso)}, ${words}">${d}</button>`;
      }
      cal.innerHTML = `
        <div class="cal-head">
          <button class="cal-nav" type="button" data-nav="-1" aria-label="Previous month"${view <= firstMonth ? ' disabled' : ''}>${icon('left')}</button>
          <div class="cal-month" aria-live="polite">${view.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' })}</div>
          <button class="cal-nav" type="button" data-nav="1" aria-label="Next month"${view >= lastMonth ? ' disabled' : ''}>${icon('right')}</button>
        </div>
        <div class="cal-grid">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="cal-dow">${d}</div>`).join('')}${cells}</div>
        <div class="cal-legend"><span><i class="k-free"></i>Available</span>${Object.keys(taken).length ? '<span><i class="k-part"></i>Partly booked</span>' : ''}<span><i class="k-booked"></i>Booked</span><span><i class="k-sel"></i>Your date</span></div>
        ${status()}`;
    };

    const clearError = (name) => form.elements[name].closest('.field').classList.remove('has-error');
    const choose = (iso, fromInput) => {
      sel = iso || '';
      if (sel) {
        const d = parseDate(sel);
        const target = new Date(d.getFullYear(), d.getMonth(), 1);
        if (target >= firstMonth && target <= lastMonth) view = target;
      }
      if (!fromInput) dateInput.value = sel;
      clearError('date');
      clearError('time');
      // On a partly booked day the start time is needed too, and its label says so.
      const need = !!taken[sel];
      const mark = $('#time-mark', form);
      form.elements.time.required = need;
      mark.className = need ? 'req' : 'opt';
      mark.textContent = need ? '*' : '(optional)';
      draw();
    };

    cal.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-nav]');
      if (nav) { view = new Date(view.getFullYear(), view.getMonth() + Number(nav.dataset.nav), 1); draw(); $(`[data-nav="${nav.dataset.nav}"]`, cal)?.focus(); return; }
      const day = e.target.closest('.cal-day');
      if (day && !day.disabled) {
        choose(day.dataset.date);
        if (window.matchMedia('(max-width: 940px)').matches) $('#enquiry').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    dateInput.addEventListener('change', () => choose(dateInput.value, true));
    form.elements.hours.addEventListener('change', () => clearError('time'));
    // The hint inside the number box follows the country that is picked.
    form.elements.code.addEventListener('change', () => {
      const code = form.elements.code.value;
      form.elements.phone.placeholder = code === '61' ? '412 345 678' : code === 'other' ? '+ country code and number' : 'Your number';
      clearError('phone');
    });

    // carry over ?type= and ?date= from other pages
    const q = new URLSearchParams(location.search);
    if (q.get('type')) [...form.elements.type.options].forEach((o) => { if (o.value === q.get('type')) o.selected = true; });
    if (/^\d{4}-\d{2}-\d{2}$/.test(q.get('date') || '')) choose(q.get('date')); else draw();

    /* ----- sending -----
       The request goes to the owner's private inbox (its address is in
       content/site.json). She reads it on her update page and replies on
       WhatsApp herself; nothing here opens a chat or an email app. */
    const row = $('#send-row');
    row.innerHTML = endpoint
      ? `<button class="btn btn-primary btn-block" type="submit">Send my request${icon('arrow', 'ic-arrow')}</button>`
      : '<p class="notice warn">Online requests are being switched on. Please check back shortly.</p>';

    const data = () => {
      const f = form.elements;
      return {
        name: f.name.value.trim(), phone: fullPhone(f.code.value, f.phone.value), email: f.email.value.trim(),
        type: f.type.value, date: f.date.value, time: f.time.value, hours: f.hours.value,
        guests: f.guests.value, venue: f.venue.value.trim(),
        langs: $$('input[name="langs"]:checked', form).map((x) => x.value),
        message: f.message.value.trim(),
      };
    };
    const validate = (d) => {
      const bad = [];
      const mark = (name, ok, msg) => {
        const el = form.elements[name];
        const fld = el.closest('.field');
        fld.classList.toggle('has-error', !ok);
        if (!ok) { if (msg) $('.err', fld).textContent = msg; bad.push(el); }
      };
      // The number needs its country code: picked beside it, or typed in full.
      const phone = digits(d.phone);
      let wrong = '';
      if (!d.phone) wrong = 'Please type your full number, starting with + and your country code.';
      else if (phone.length < 8 || phone.length > 15) wrong = 'Please enter the number I can WhatsApp you on.';
      else if (phone.startsWith('61') && phone.length !== 11) wrong = 'Australian numbers have 9 digits after +61 (10 with the 0 in front). If your number is from another country, choose that country in the list beside it.';
      else if (phone.startsWith('91') && phone.length !== 12) wrong = 'Indian numbers have 10 digits after +91. Please check yours.';
      mark('name', d.name.length > 1);
      mark('phone', !wrong, wrong);
      mark('email', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email));
      mark('type', !!d.type);
      const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(d.date) && parseDate(d.date) >= today;
      mark('date', dateOk && !booked.has(d.date), dateOk ? 'That date is already booked. Please pick another.' : 'Please pick your date.');
      // On a day with some hours taken, the start time has to be known and has to fit.
      const blocks = dateOk ? taken[d.date] : null;
      let clash = '';
      if (d.time && !isTime(d.time)) clash = 'Please enter the time like 17:30.';
      else if (blocks && !d.time) clash = 'This date is partly booked, so I need your start time to check it fits.';
      else if (blocks) {
        const from = mins(d.time);
        const to = from + (LENGTHS[d.hours] || 180);
        const hit = blocks.find((b) => from < b.to && to > b.from);
        if (hit) clash = `I'm already booked ${hit.label} that day. Please try another time or date.`;
      }
      mark('time', !clash, clash);
      if (bad.length) bad[0].focus();
      return !bad.length;
    };
    const recap = (d) => {
      const lines = [
        `Event: ${d.type}`,
        `Date: ${fmtDate(d.date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}`,
      ];
      const length = d.hours !== 'Not sure yet' ? d.hours.toLowerCase() : '';
      if (d.time || length) lines.push(`Time: ${[d.time ? fmtTime(d.time) : '', length].filter(Boolean).join(', ')}`);
      if (d.venue) lines.push(`Where: ${d.venue}`);
      if (d.guests !== 'Not sure yet') lines.push(`Guests: ${d.guests}`);
      if (d.langs.length) lines.push(`Languages: ${d.langs.join(', ')}`);
      if (d.message) lines.push('', d.message);
      lines.push('', `WhatsApp: ${d.phone}`, `Email: ${d.email}`);
      return lines.join('\n');
    };

    const panel = $('#enquiry');
    const done = (d) => {
      panel.innerHTML = `<div class="sent" tabindex="-1">
        <div class="tick">${icon('check')}</div>
        <h2>Request sent</h2><p class="lead" style="margin-inline:auto">Thank you, ${esc(d.name.split(/\s+/)[0])}. Your request is with me, and I'll message you on WhatsApp ${esc(ct.replyTime || 'soon')}.</p>
        <pre>${esc(recap(d))}</pre>
        <div class="actions" style="justify-content:center"><a class="btn btn-ghost btn-sm" href="${esc(url('contact'))}">Send another request</a><a class="btn btn-ghost btn-sm" href="${esc(ROOT)}">Back to the home page</a></div>
      </div>`;
      $('.sent', panel).focus({ preventScroll: true });
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const SEND_ERRORS = {
      busy: 'A lot of requests have come in over the last hour. Please try again a little later.',
      invalid: "Something in the form wasn't accepted. Please check your name, number, email and date, then try again.",
    };
    let sending = false;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (sending || !endpoint) return;
      const d = data();
      if (!validate(d)) return;
      const b = $('button[type="submit"]', form);
      const label = b.innerHTML;
      $('.notice.bad', row)?.remove();
      sending = true;
      b.disabled = true;
      b.textContent = 'Sending…';
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), 30000);
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          // Sent as plain text on purpose: that keeps it a "simple" request,
          // and the inbox cannot answer the preflight a JSON type would cause.
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'submit', enquiry: d, hp: form.elements.b_note.value }),
          signal: stop.signal,
        });
        const out = await res.json();
        if (!out || !out.ok) throw new Error((out && out.error) || 'failed');
        done(d);
      } catch (err) {
        b.disabled = false;
        b.innerHTML = label;
        const p = document.createElement('p');
        p.className = 'notice bad';
        p.setAttribute('role', 'alert');
        p.textContent = SEND_ERRORS[err && err.message] || "Sorry, that didn't send. Please check your connection and try again in a minute.";
        row.appendChild(p);
      } finally {
        clearTimeout(timer);
        sending = false;
      }
    });
    form.addEventListener('input', (e) => e.target.closest('.field')?.classList.remove('has-error'));
  }

  /* ------------------------------------------------------------------ chrome */
  function reveal(scope = document) {
    const els = $$('.reveal:not(.is-in)', scope);
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.forEach((el) => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    els.forEach((el) => io.observe(el));
  }

  function chrome() {
    const header = $('.site-header');
    const toggle = $('.nav-toggle');
    const root = document.documentElement;
    const setOpen = (open) => { root.classList.toggle('nav-open', open); toggle.setAttribute('aria-expanded', String(open)); };
    toggle.addEventListener('click', () => setOpen(!root.classList.contains('nav-open')));
    $$('.nav a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
    const stuck = () => header.classList.toggle('is-stuck', window.scrollY > 8);
    window.addEventListener('scroll', stuck, { passive: true });
    stuck();
    const here = { home: './', about: 'about', bring: 'what-i-bring', services: 'services', events: 'events', testimonials: 'testimonials', book: 'contact' }[PAGE];
    if (here) $(`.nav a[href="${here}"]`)?.setAttribute('aria-current', 'page');
  }

  function structuredData(c) {
    const ct = c.contact || {};
    const ld = {
      '@context': 'https://schema.org', '@type': 'ProfessionalService',
      name: c.brand.name, description: `${c.brand.host}, ${c.brand.role}. Weddings, cultural nights, family celebrations and corporate events in English, Hindi and Gujarati.`,
      url: ROOT, areaServed: 'Australia', knowsLanguage: ['en', 'hi', 'gu'],
      ...(ct.base ? { address: { '@type': 'PostalAddress', addressLocality: ct.base, addressCountry: 'AU' } } : {}),
      founder: { '@type': 'Person', name: c.brand.host, jobTitle: 'Emcee' },
    };
    if (ct.email) ld.email = ct.email;
    if (ct.instagram) ld.sameAs = [`https://www.instagram.com/${ct.instagram}/`];
    const s = document.createElement('script');
    s.type = 'application/ld+json';
    s.textContent = JSON.stringify(ld);
    document.head.appendChild(s);
  }

  // A draft stays out of search results: until "Show my site on Google" is
  // switched on (update page > Contact details & settings), ask search engines
  // not to list these pages. Anyone who has the link can still open them.
  function draftGuard(c) {
    if (c.launch && c.launch.listed) return;
    const m = document.createElement('meta');
    m.name = 'robots';
    m.content = 'noindex';
    document.head.appendChild(m);
  }

  /* -------------------------------------------------------------------- boot */
  const RENDER = { home, about, bring, services, events, testimonials, book };

  async function boot() {
    chrome();
    if (!RENDER[PAGE]) return; // static pages such as 404
    let c;
    try {
      const res = await fetch(ROOT + 'content/site.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(String(res.status));
      c = await res.json();
    } catch (err) {
      main.innerHTML = `<section class="lost"><div class="wrap-narrow"><h1 class="h2">This page is taking a moment</h1><p class="lead" style="margin:1rem auto 2rem">Please refresh, or come back in a minute.</p><a class="btn btn-primary" href="${esc(ROOT)}">Back to the home page</a></div></section>`;
      console.error('Could not load site content', err);
      return;
    }
    draftGuard(c);
    main.innerHTML = RENDER[PAGE](c);
    $('#footer').innerHTML = footer(c);
    if (PAGE === 'events') wireEvents(c);
    if (PAGE === 'book') wireBook(c);
    if (PAGE === 'home') wireMoments($('#home-moments'), (c.moments || []).filter((m) => !m.sample).slice(0, 4));
    wireVideoQuotes(c);
    structuredData(c);
    reveal();
    if (location.hash && PAGE !== 'events') requestAnimationFrame(() => $(location.hash)?.scrollIntoView());
  }

  boot();
})();
