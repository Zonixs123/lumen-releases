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

// ------------------------------------------------------------ Neueste Version und Versionsverlauf von GitHub
// Klappt das nicht, bleibt der Knopf ein Link auf die Release-Seite: der geht immer. Der Verlauf
// steht schon in der Seite; von GitHub kommen das Datum und Versionen, die neuer sind als die Seite.
(async () => {
  const repo = (window.LUMEN || {}).repo;
  if (!repo) return;
  const all = `https://github.com/${repo}/releases`, de = document.documentElement.lang === 'de';
  document.getElementById('alle').href = all;
  document.querySelectorAll('[data-download]').forEach(a => { a.href = all + '/latest'; });
  let list;
  try {
    const answer = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=100`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!answer.ok) return;
    list = await answer.json();
  } catch { return; }
  const newer = (a, b) => {
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0);
    return 0;
  };
  // Nur fertige Veröffentlichungen mit einer Setup-Datei, die neueste zuerst.
  list = (Array.isArray(list) ? list : []).filter(r => !r.draft && !r.prerelease).map(r => ({
    version: String(r.tag_name || '').replace(/^v\.?/, ''),
    file: (r.assets || []).find(f => /setup\.exe$/i.test(f.name) && f.browser_download_url.startsWith(all + '/download/')),
    date: new Date(r.published_at), body: String(r.body || ''),
  })).filter(r => /^\d+(\.\d+)+$/.test(r.version) && r.file).sort((a, b) => newer(a.version, b.version));
  if (!list.length) return;
  const top = list[0];
  document.querySelectorAll('[data-version]').forEach(e => { e.textContent = top.version; });
  document.querySelectorAll('[data-groesse]').forEach(e => { e.textContent = `${Math.max(1, Math.round(top.file.size / 1e6))} MB`; });
  document.querySelectorAll('[data-download]').forEach(a => { a.href = top.file.browser_download_url; });

  // Jede Zeile mit "-" oder "*" am Anfang aus dem Text des Releases. Gibt es darin die
  // Überschriften "## English" und "## Deutsch", nimmt jede Sprache ihren Teil.
  const points = body => {
    const parts = body.split(/^#+[ \t]*(english|deutsch)[^\n]*$/im), at = parts.findIndex(p => p.toLowerCase() === (de ? 'deutsch' : 'english'));
    if (at > 0) body = parts[at + 1];
    return body.split(/\r?\n/).map(l => /^\s*[-*]\s+(.+)/.exec(l)).filter(Boolean).map(m => m[1].replace(/[*_`]/g, '').trim()).slice(0, 20);
  };
  const box = document.getElementById('verlauf'), newestHere = box.querySelector('details').dataset.v;
  const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text || '' });
  // Die Seite kann schon hochgeladen sein, bevor es die neue Version gibt: dann steht sie noch nicht im Verlauf.
  box.querySelectorAll('details').forEach(d => { if (newer(d.dataset.v, top.version) < 0) d.remove(); });
  for (const r of list.filter(r => newer(r.version, newestHere) < 0).reverse()) {
    const news = points(r.body);
    if (!news.length) continue;
    const d = make('details'), s = make('summary'), ul = make('ul');
    d.dataset.v = r.version;
    s.append(make('b', r.version), ' ', make('span'), ' ', make('time'));
    ul.append(...news.map(t => make('li', t)));
    d.append(s, ul);
    box.prepend(d);
  }
  const day = new Intl.DateTimeFormat(de ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  box.querySelectorAll('details').forEach((d, i) => {
    d.open = i === 0;
    const r = list.find(r => r.version === d.dataset.v), t = d.querySelector('time');
    if (!r || isNaN(r.date)) return;
    t.dateTime = r.date.toISOString().slice(0, 10);
    t.textContent = day.format(r.date);
  });
})();
