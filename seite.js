'use strict';
document.documentElement.classList.add('js');

// ------------------------------------------------------------ Kategorien
(() => {
  const tabs = [...document.querySelectorAll('[role=tab]')];
  const show = (tab, focus) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (focus) tab.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t));
    t.addEventListener('keydown', e => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      show(tabs[(i + step + tabs.length) % tabs.length], true);
    });
  });
  if (tabs[0]) show(tabs[0]);
})();

// Die gewählte Sprache merken; beim Wechsel an derselben Stelle bleiben.
document.querySelectorAll('[data-sprache]').forEach(a => a.addEventListener('click', () => {
  try { localStorage.setItem('lumen-lang', a.dataset.sprache); } catch {}
  const near = [...document.querySelectorAll('section[id]')].filter(x => x.getBoundingClientRect().top < innerHeight / 2).pop();
  if (near) a.hash = near.id;
}));

// Ein Link auf eine Frage klappt sie auf.
const openTarget = () => {
  const d = location.hash && document.getElementById(location.hash.slice(1));
  if (d && d.tagName === 'DETAILS') d.open = true;
};
addEventListener('hashchange', openTarget);
document.querySelectorAll('a[href="#warnung"]').forEach(a => a.addEventListener('click', () => { document.getElementById('warnung').open = true; }));
openTarget();

// ------------------------------------------------------------ Links unten
(() => {
  const c = window.LUMEN || {}, box = document.getElementById('links');
  for (const [text, url] of [['GitHub', c.repo && `https://github.com/${c.repo}`], ['Discord', c.discord], [T.imprint, c.impressum], [T.privacy, c.datenschutz]]) {
    if (!url) continue;
    const a = document.createElement('a');
    a.href = url;
    a.textContent = text;
    box.append(a);
  }
})();

// ------------------------------------------------------------ Neueste Version von GitHub
// Klappt das nicht, bleibt der Knopf ein Link auf die Release-Seite: der geht immer.
(async () => {
  const repo = (window.LUMEN || {}).repo;
  if (!repo) return;
  const all = `https://github.com/${repo}/releases`;
  document.getElementById('alle').href = all;
  document.querySelectorAll('[data-download]').forEach(a => { a.href = all + '/latest'; });
  let r;
  try {
    const answer = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!answer.ok) return;
    r = await answer.json();
  } catch { return; }
  const version = String(r.tag_name || '').replace(/^v\.?/, '');
  const file = (r.assets || []).find(f => /setup\.exe$/i.test(f.name));
  if (!/^\d+(\.\d+)+$/.test(version) || !file || !file.browser_download_url.startsWith(all + '/download/')) return;
  document.querySelectorAll('[data-version]').forEach(e => { e.textContent = version; });
  document.querySelectorAll('[data-groesse]').forEach(e => { e.textContent = `${Math.max(1, Math.round(file.size / 1e6))} MB`; });
  document.querySelectorAll('[data-download]').forEach(a => { a.href = file.browser_download_url; });
  // Die Neuerungen: jede Zeile mit "-" oder "*" am Anfang aus dem Text des Releases. Gibt es darin
  // die Überschriften "## English" und "## Deutsch", nimmt jede Sprache ihren Teil.
  let body = String(r.body || '');
  const parts = body.split(/^#+[ \t]*(english|deutsch)[^\n]*$/im), at = parts.findIndex(p => p.toLowerCase() === (document.documentElement.lang === 'de' ? 'deutsch' : 'english'));
  if (at > 0) body = parts[at + 1];
  const news = body.split(/\r?\n/).map(l => /^\s*[-*]\s+(.+)/.exec(l)).filter(Boolean).map(m => m[1].replace(/[*_`]/g, '').trim());
  const list = document.getElementById('neuerungen');
  if (news.length) {
    list.replaceChildren(...news.slice(0, 20).map(t => Object.assign(document.createElement('li'), { textContent: t })));
  } else if (version !== '1.18.0') {
    list.replaceChildren(Object.assign(document.createElement('li'), { textContent: T.other }));
  }
})();
