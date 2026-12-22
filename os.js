import { DATA } from './data.js?v=21';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const ICONS = {
  projects: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  skills: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  about: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  work: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a1 1 0 011-1h6a1 1 0 011 1v2M3 13h18"/>',
  contact: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>',
  link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
  replay: '<path d="M4 12a8 8 0 103-6.2"/><path d="M4 4v5h5"/>',
};

export const APPS = [
  { id: 'projects', label: 'Projects', tone: 't-pink' },
  { id: 'skills', label: 'Skills', tone: 't-ice' },
  { id: 'about', label: 'About', tone: 't-white' },
  { id: 'work', label: 'Experience', tone: 't-dark' },
];
export const DOCK = [
  { id: 'contact', label: 'Contact', tone: 't-ice' },
  { id: 'code', label: 'GitHub', tone: 't-glass', href: DATA.links.github },
  { id: 'replay', label: 'Replay story', tone: 't-pink' },
];

const icon = (a, tag = 'button') => {
  const svg = `<span class="ic ${a.tone}"><svg viewBox="0 0 24 24">${ICONS[a.id]}</svg></span><span>${esc(a.label)}</span>`;
  return a.href
    ? `<a class="app" href="${esc(a.href)}" target="_blank" rel="noopener" aria-label="${esc(a.label)}">${svg}</a>`
    : `<${tag} class="app" type="button" data-app="${a.id}" aria-label="${esc(a.label)}">${svg}</${tag}>`;
};

const initials = DATA.short.split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase();

const VIEWS = {
  projects: () => `<div class="pcards">${DATA.projects.map(p => `
    <article class="pcard">
      <div class="pmock" style="--c1:${esc(p.hue[0])};background:linear-gradient(135deg,${esc(p.hue[0])},${esc(p.hue[1])})">
        ${p.kind === 'web'
          ? `<div class="br"><div class="dots"><i></i><i></i><i></i></div><div class="sk"><i class="h"></i><i></i><i></i><i></i></div></div>`
          : p.shot ? `<div class="ph shot"><img src="${esc(p.shot)}" alt="${esc(p.title)} screenshot" loading="lazy"></div>` : `<div class="ph"><div class="sk"><i class="h"></i><i></i><i></i><i></i><i></i></div></div>`}
      </div>
      <div class="ptext">
        <h5>${esc(p.title)} <small>${esc(p.label || (p.kind === 'web' ? 'Web app' : 'Mobile app'))} · ${esc(p.year)}</small></h5>
        <p>${esc(p.summary)}</p>
        <div class="chips">${p.stack.map(s => `<span class="chip k">${esc(s)}</span>`).join('')}</div>
        ${p.url ? `<p><a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener">${p.url.includes('github.com') ? 'View on GitHub' : 'Open project'}</a></p>` : ''}
      </div>
    </article>`).join('')}</div>`,
  skills: () => DATA.stack.map(g => `<div class="sgroup"><h4>${esc(g.group)}</h4><div class="chips">${g.items.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div></div>`).join(''),
  about: () => `${DATA.photo ? `<img class="avatar" src="${esc(DATA.photo)}" alt="${esc(DATA.short)}">` : `<div class="avatar">${esc(initials)}</div>`}<h4>${esc(DATA.name)} · <span dir="rtl">${esc(DATA.nameAr || '')}</span></h4><p class="lead">${esc(DATA.intro)}</p>${DATA.about.map(t => `<p class="lead">${esc(t)}</p>`).join('')}
    <dl class="facts">${DATA.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`,
  work: () => `<div class="tl">${DATA.experience.map(e => `<div><small>${esc(e.when)}</small><b>${esc(e.role)}</b><span>${esc(e.org)}</span><p>${esc(e.text)}</p></div>`).join('')}</div>`,
  contact: () => `<h4>Email</h4><p class="mailbig">${esc(DATA.email)}</p>
    <div class="row"><button class="btn p" type="button" id="copymail">Copy email</button><a class="btn" href="mailto:${esc(DATA.email)}">Open email app</a></div>
    <h4>Write a message</h4>
    <form id="mailform">
      <div class="field"><label for="m-name">Your name</label><input id="m-name" autocomplete="name"></div>
      <div class="field"><label for="m-msg">Your idea</label><textarea id="m-msg" placeholder="I have an idea for an app…"></textarea></div>
      <div class="row"><a class="btn p" id="m-send" href="mailto:${esc(DATA.email)}">Continue in email app</a><button class="btn" type="button" id="m-copy">Copy message</button></div>
      <p class="toast" id="m-toast" aria-live="polite"></p>
    </form>
    <h4>Elsewhere</h4><div class="row"><a class="btn" href="${esc(DATA.links.github)}" target="_blank" rel="noopener">GitHub</a></div>`,
};

export function initOS({ onReplay }) {
  const os = document.getElementById('os');
  const me = document.getElementById('me');
  if (DATA.photo) { me.src = DATA.photo; me.alt = DATA.short; } else me.remove();
  document.getElementById('icons').innerHTML = APPS.map(a => icon(a)).join('');
  const dock = document.getElementById('dock');
  dock.innerHTML = DOCK.map(a => icon(a)).join('');
  dock.style.setProperty('--n', DOCK.length);
  const win = document.getElementById('win');
  const body = document.getElementById('wbody');
  const title = document.getElementById('wtitle');
  let from = null;

  const tick = () => {
    const d = new Date();
    const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
    document.getElementById('clock').textContent = t;
    document.getElementById('bigclock').textContent = t;
    document.getElementById('date').textContent = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  };
  tick(); setInterval(tick, 15000);

  const anim = (el, frames, ms) => el.animate ? el.animate(frames, { duration: ms, easing: 'cubic-bezier(.2,.9,.2,1)' }).finished.catch(() => {}) : Promise.resolve();

  function frameFrom(btn) {
    const a = btn.querySelector('.ic').getBoundingClientRect();
    const w = win.getBoundingClientRect();
    return `translate(${a.left - w.left}px,${a.top - w.top}px) scale(${a.width / w.width},${a.height / w.height})`;
  }

  function open(id, btn) {
    if (id === 'replay') { onReplay(); return; }
    const a = [...APPS, ...DOCK].find(x => x.id === id);
    title.textContent = a.label;
    body.innerHTML = VIEWS[id]();
    body.scrollTop = 0;
    win.hidden = false;
    from = btn;
    win.style.transformOrigin = '0 0';
    anim(win, [{ transform: frameFrom(btn), borderRadius: '30%', opacity: .4 }, { transform: 'none', opacity: 1 }], 520);
    if (id === 'contact') wireContact();
    win.querySelector('.back').focus({ preventScroll: true });
  }
  async function close() {
    if (win.hidden) return;
    if (from) await anim(win, [{ transform: 'none', opacity: 1 }, { transform: frameFrom(from), borderRadius: '30%', opacity: 0 }], 380);
    win.hidden = true;
    from?.focus({ preventScroll: true });
  }

  function wireContact() {
    const name = document.getElementById('m-name'), msg = document.getElementById('m-msg');
    const send = document.getElementById('m-send'), toast = document.getElementById('m-toast');
    const upd = () => {
      const subject = `Project idea${name.value ? ' from ' + name.value : ''}`;
      send.href = `mailto:${DATA.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(msg.value)}`;
    };
    name.addEventListener('input', upd); msg.addEventListener('input', upd);
    document.getElementById('mailform').addEventListener('submit', e => e.preventDefault());
    const copy = async (text, ok) => {
      try { await navigator.clipboard.writeText(text); toast.textContent = ok; }
      catch { toast.textContent = 'Copy was blocked here. Select the text and copy it yourself.'; }
    };
    document.getElementById('copymail').addEventListener('click', () => copy(DATA.email, 'Email copied.'));
    document.getElementById('m-copy').addEventListener('click', () => copy(`${msg.value}\n\n${name.value}`.trim(), 'Message copied. Paste it into an email to ' + DATA.email + '.'));
  }

  os.addEventListener('click', e => {
    const b = e.target.closest('button[data-app]');
    if (b) open(b.dataset.app, b);
    if (e.target.closest('.back')) close();
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  return { close, isOpen: () => !win.hidden };
}
