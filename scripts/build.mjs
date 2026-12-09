// يبني index.html من data/council.json — صفحة واحدة فيها كل المحتوى، بدون أي طلب شبكة.
import { readFileSync, writeFileSync } from 'node:fs';

const DATA = JSON.parse(readFileSync('data/council.json', 'utf8'));

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const TZ = 'Africa/Cairo';

function cairoParts(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return { day: +get('day'), month: +get('month'), year: +get('year'), hour: +get('hour'), minute: get('minute') };
}

function fmtTime(iso) {
  const p = cairoParts(iso);
  if (!p) return '';
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const suffix = p.hour < 12 ? 'ص' : 'م';
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year} · ${h12}:${p.minute} ${suffix}`;
}

function fmtDate(iso) {
  const p = cairoParts(iso);
  if (!p) return '';
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}`;
}

// عناوين الأقسام في نص الإيشو
const SECTION_KEYS = [
  ['الهدف', 'goal'],
  ['الحالة', 'state'],
  ['آخر نتيجة', 'result'],
  ['الخطوة الجاية', 'next'],
  ['ملاحظات', 'notes'],
];

function parseSections(body) {
  const text = (body || '').replace(/\r/g, '');
  const lines = text.split('\n');
  const out = [];
  let current = null;
  for (const raw of lines) {
    const line = raw.trim();
    const hit = SECTION_KEYS.find(([label]) => line === label || line === `## ${label}`);
    if (hit) {
      current = { label: hit[0], key: hit[1], lines: [] };
      out.push(current);
      continue;
    }
    if (!current) {
      if (line) {
        current = { label: '', key: 'intro', lines: [] };
        out.push(current);
        current.lines.push(line);
      }
      continue;
    }
    current.lines.push(raw.replace(/\s+$/, ''));
  }
  return out
    .map((s) => ({ label: s.label, key: s.key, text: s.lines.join('\n').trim() }))
    .filter((s) => s.text.length > 0);
}

// أول سطر في الكومنت هو اسم الوكيل ودوره
function parseComment(c) {
  const text = (c.text || '').trim();
  const lines = text.split('\n');
  let name = '';
  let role = '';
  let rest = text;
  const first = (lines[0] || '').trim();
  const dash = first.split(/\s+—\s+/);
  if (dash.length >= 2 && dash[0].length <= 45 && dash[1].length <= 70) {
    name = dash[0].trim();
    role = dash[1].trim();
    rest = lines.slice(1).join('\n').trim();
  } else if (first.length > 0 && first.length <= 30 && !/[،.:؛]/.test(first) && lines.length > 1) {
    name = first;
    rest = lines.slice(1).join('\n').trim();
  }
  if (!name) name = c.author || 'zagendypharma';
  const owner = /^د\.?\s*جندي/.test(name) || (!role && name === 'zagendypharma');
  return { name, role, owner, at: c.at || null, time: fmtTime(c.at), text: rest };
}

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const ICONS = { sgh: '🏥', egx: '📈', bashair: '🕌', gendymed: '🩺', masareef: '💰', agents: '🤖', misc: '🗂️' };
const STATUS_ORDER = ['active', 'done', 'paused', 'blocked', 'cancelled'];

const projects = DATA.projects.map((p) => {
  const counts = {};
  for (const t of p.topics) counts[t.status] = (counts[t.status] || 0) + 1;
  const summary = STATUS_ORDER.filter((s) => counts[s]).map((s) => `${counts[s]} ${p.topics.find((t) => t.status === s).statusLabel}`);
  const lastActivity = [p.updatedAt, ...p.comments.map((c) => c.at), ...p.topics.map((t) => t.updatedAt)]
    .filter(Boolean)
    .sort()
    .pop();
  return {
    key: p.key,
    issue: p.issue,
    name: p.name,
    nameEn: p.nameEn,
    purpose: p.purpose,
    icon: ICONS[p.key] || '📁',
    summary,
    topicsCount: p.topics.length,
    lastActivity: lastActivity ? fmtDate(lastActivity) : '',
    sections: parseSections(p.body),
    comments: p.comments.map(parseComment),
    topics: p.topics.map((t) => ({
      issue: t.issue,
      name: t.name,
      status: t.status,
      statusLabel: t.statusLabel,
      updatedAt: t.updatedAt ? fmtDate(t.updatedAt) : '',
      sections: parseSections(t.body),
      comments: t.comments.map(parseComment),
    })),
  };
});

const payload = {
  generatedAt: DATA.generatedAt,
  generatedLabel: fmtTime(DATA.generatedAt),
  sourceRepo: DATA.sourceRepo,
  projects,
};

const json = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>مجلس مشاريع Mproj</title>
<style>
:root{
  --bg:#f2f3f5; --panel:#ffffff; --line:#e3e6ea; --ink:#111b21; --muted:#667781;
  --accent:#2f7d5c; --own:#e7f6e9; --agent:#ffffff; --shadow:0 1px 2px rgba(11,20,26,.08);
}
html[data-theme="dark"]{
  --bg:#0e1621; --panel:#17212b; --line:#22303d; --ink:#e9edef; --muted:#8fa6b8;
  --accent:#4bb98b; --own:#1f3b30; --agent:#1b2733; --shadow:0 1px 2px rgba(0,0,0,.4);
}
*{box-sizing:border-box}
html,body{height:100%}
body{
  margin:0; background:var(--bg); color:var(--ink);
  font-family:"Segoe UI","Noto Sans Arabic","Noto Kufi Arabic",Tahoma,Arial,sans-serif;
  font-size:15px; line-height:1.7;
}
.app{display:flex; height:100vh; overflow:hidden}
/* الشريط الجانبي */
.side{
  width:330px; flex:0 0 330px; background:var(--panel); border-left:1px solid var(--line);
  display:flex; flex-direction:column; min-height:0;
}
.side-head{display:flex; align-items:center; gap:8px; padding:12px 14px; border-bottom:1px solid var(--line)}
.side-head h1{font-size:16px; margin:0; font-weight:700}
.side-head p{margin:2px 0 0; font-size:12px; color:var(--muted)}
.side-head .grow{flex:1; min-width:0}
.icon-btn{
  border:0; background:transparent; color:var(--muted); font-size:18px; cursor:pointer;
  width:34px; height:34px; border-radius:50%; display:grid; place-items:center;
}
.icon-btn:hover{background:rgba(127,127,127,.14)}
.search{padding:8px 12px}
.search input{
  width:100%; border:1px solid var(--line); background:var(--bg); color:var(--ink);
  border-radius:999px; padding:8px 14px; font:inherit; font-size:14px; outline:none;
}
.list{flex:1; overflow-y:auto; min-height:0}
.row{display:flex; align-items:center; gap:10px; padding:10px 14px; cursor:pointer; border-bottom:1px solid var(--line)}
.row:hover{background:rgba(127,127,127,.08)}
.row.active{background:rgba(47,125,92,.12)}
.avatar{
  width:44px; height:44px; flex:0 0 44px; border-radius:50%; display:grid; place-items:center;
  font-size:20px; background:rgba(47,125,92,.14);
}
.row .meta{flex:1; min-width:0}
.row .name{font-weight:600; font-size:14.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
.row .sub{font-size:12.5px; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
.badge{
  min-width:22px; height:22px; padding:0 7px; border-radius:11px; background:var(--accent); color:#fff;
  font-size:12px; display:grid; place-items:center; font-weight:600;
}
.dot{width:9px; height:9px; border-radius:50%; flex:0 0 9px}
.st-active{background:#1f9d55}.st-done{background:#3390ec}.st-paused{background:#d97706}
.st-blocked{background:#dc2626}.st-cancelled{background:#6b7280}.st-unknown{background:#9ca3af}
.side-foot{padding:10px 14px; border-top:1px solid var(--line); font-size:11.5px; color:var(--muted)}
/* نافذة المحادثة */
.chat{flex:1; display:flex; flex-direction:column; min-width:0; min-height:0; background:var(--bg)}
.chat-head{
  display:flex; align-items:center; gap:10px; padding:10px 16px; background:var(--panel);
  border-bottom:1px solid var(--line); min-height:60px;
}
.chat-head .grow{flex:1; min-width:0}
.chat-head h2{margin:0; font-size:15.5px; font-weight:700}
.chat-head p{margin:2px 0 0; font-size:12.5px; color:var(--muted)}
.messages{flex:1; overflow-y:auto; padding:16px; display:flex; flex-direction:column; gap:10px}
.empty{
  margin:auto; text-align:center; color:var(--muted); font-size:14px; max-width:420px;
  background:var(--panel); border-radius:12px; padding:18px 20px; box-shadow:var(--shadow);
}
.bubble{
  max-width:min(680px,86%); background:var(--agent); border-radius:12px; padding:9px 12px;
  box-shadow:var(--shadow); align-self:flex-start; white-space:pre-wrap; word-wrap:break-word;
}
.bubble.own{align-self:flex-end; background:var(--own)}
.bubble .who{display:flex; align-items:baseline; gap:6px; margin-bottom:2px}
.bubble .who b{font-size:13px; color:var(--accent)}
.bubble .who span{font-size:11.5px; color:var(--muted)}
.bubble .txt{font-size:14.5px}
.bubble .time{font-size:11px; color:var(--muted); margin-top:4px; text-align:left}
.card{
  align-self:stretch; background:var(--panel); border-radius:14px; padding:14px 16px; box-shadow:var(--shadow);
}
.card h3{margin:0 0 4px; font-size:15px}
.card .en{font-size:12px; color:var(--muted); margin:0 0 10px}
.card .sec{margin-top:10px}
.card .sec .lbl{font-size:12.5px; font-weight:700; color:var(--accent); margin-bottom:2px}
.card .sec .val{font-size:14px; white-space:pre-wrap}
.chips{display:flex; flex-wrap:wrap; gap:6px; margin-top:8px}
.chip{
  font-size:12px; padding:2px 9px; border-radius:999px; background:rgba(127,127,127,.12);
  color:var(--muted); display:inline-flex; align-items:center; gap:5px;
}
.day-sep{align-self:center; font-size:11.5px; color:var(--muted); background:rgba(127,127,127,.12); padding:2px 10px; border-radius:999px}
@media (max-width:820px){
  .app{display:block; position:relative}
  .side{width:100%; flex:none; height:100vh; border-left:0}
  .chat{position:fixed; inset:0; height:100vh; z-index:5}
  .chat.hidden{display:none}
  .side.hidden{display:none}
}
</style>
</head>
<body>
<div class="app">
  <aside class="side" id="side">
    <div class="side-head">
      <button class="icon-btn" id="back" hidden title="رجوع">›</button>
      <div class="grow">
        <h1 id="sideTitle">مجلس مشاريع Mproj</h1>
        <p id="sideSub"></p>
      </div>
      <button class="icon-btn" id="theme" title="تبديل المظهر">◐</button>
    </div>
    <div class="search"><input id="q" type="search" placeholder="ابحث في المشاريع…" autocomplete="off"></div>
    <div class="list" id="list"></div>
    <div class="side-foot" id="foot"></div>
  </aside>
  <main class="chat" id="chat">
    <div class="chat-head">
      <button class="icon-btn" id="chatBack" hidden title="رجوع">›</button>
      <div class="grow">
        <h2 id="chatTitle">مجلس مشاريع Mproj</h2>
        <p id="chatSub"></p>
      </div>
    </div>
    <div class="messages" id="messages"></div>
  </main>
</div>
<script type="application/json" id="data">${json}</script>
<script>
(function(){
  var DATA = JSON.parse(document.getElementById('data').textContent);
  var state = { project: null, topic: null, q: '' };
  var el = function(id){ return document.getElementById(id); };
  function esc(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function projectByKey(k){ for (var i=0;i<DATA.projects.length;i++) if (DATA.projects[i].key===k) return DATA.projects[i]; return null; }
  function topicByIssue(p,n){ for (var i=0;i<p.topics.length;i++) if (String(p.topics[i].issue)===String(n)) return p.topics[i]; return null; }

  function renderList(){
    var list = el('list'), html = '', q = state.q.trim();
    if (!state.project){
      el('back').hidden = true;
      el('sideTitle').textContent = 'مجلس مشاريع Mproj';
      var total = DATA.projects.reduce(function(n,p){ return n + p.topics.length; }, 0);
      el('sideSub').textContent = DATA.projects.length + ' مشاريع · ' + total + ' مشروعًا فرعيًا';
      DATA.projects.forEach(function(p){
        if (q && (p.name + ' ' + p.nameEn + ' ' + p.topics.map(function(t){return t.name;}).join(' ')).toLowerCase().indexOf(q.toLowerCase()) < 0) return;
        html += '<div class="row" data-key="' + esc(p.key) + '">' +
          '<div class="avatar">' + p.icon + '</div>' +
          '<div class="meta"><div class="name">' + esc(p.name) + '</div>' +
          '<div class="sub">' + esc(p.summary.join(' · ') || 'لا توجد بنود') + '</div></div>' +
          '<div class="badge">' + p.topicsCount + '</div></div>';
      });
    } else {
      var p = state.project;
      el('back').hidden = false;
      el('sideTitle').textContent = p.name;
      el('sideSub').textContent = p.topicsCount + ' مشروعًا فرعيًا';
      html += '<div class="row" data-open="' + esc(p.key) + '">' +
        '<div class="avatar">' + p.icon + '</div>' +
        '<div class="meta"><div class="name">نظرة عامة على المشروع</div>' +
        '<div class="sub">ملخص الإيشو والنقاش (' + p.comments.length + ')</div></div></div>';
      p.topics.forEach(function(t){
        if (q && t.name.toLowerCase().indexOf(q.toLowerCase()) < 0) return;
        html += '<div class="row' + (state.topic && state.topic.issue===t.issue ? ' active':'') + '" data-topic="' + esc(t.issue == null ? '' : t.issue) + '">' +
          '<div class="avatar"><span class="dot st-' + esc(t.status) + '"></span></div>' +
          '<div class="meta"><div class="name">' + esc(t.name) + '</div>' +
          '<div class="sub">' + esc(t.statusLabel) + (t.comments.length ? ' · ' + t.comments.length + ' رسالة' : '') + '</div></div></div>';
      });
    }
    list.innerHTML = html || '<div class="empty" style="margin:24px 16px">لا نتائج</div>';
  }

  function sectionHtml(sections){
    return sections.map(function(s){
      return '<div class="sec">' + (s.label ? '<div class="lbl">' + esc(s.label) + '</div>' : '') +
        '<div class="val">' + esc(s.text) + '</div></div>';
    }).join('');
  }

  function bubbles(comments){
    if (!comments.length) return '';
    return comments.map(function(c){
      return '<div class="bubble' + (c.owner ? ' own' : '') + '">' +
        '<div class="who"><b>' + esc(c.name) + '</b>' + (c.role ? '<span>' + esc(c.role) + '</span>' : '') + '</div>' +
        '<div class="txt">' + esc(c.text) + '</div>' +
        (c.time ? '<div class="time">' + esc(c.time) + '</div>' : '') +
        '</div>';
    }).join('');
  }

  function renderChat(){
    var m = el('messages'), p = state.project, t = state.topic;
    el('chatBack').hidden = !state.project;
    if (!p){
      el('chatTitle').textContent = 'مجلس مشاريع Mproj';
      el('chatSub').textContent = 'اختر مشروعًا من القائمة';
      m.innerHTML = '<div class="empty">مرحبًا يا دكتور في مجلس مشاريع Mproj.<br>' +
        'اختر مشروعًا من القائمة لعرض بنوده وحالة كل بند والنقاش المسجّل عليه.</div>';
      return;
    }
    if (!t){
      el('chatTitle').textContent = p.name;
      el('chatSub').textContent = p.summary.join(' · ');
      var html = '<div class="card"><h3>' + esc(p.name) + '</h3>' +
        '<p class="en">' + esc(p.nameEn) + '</p>' +
        (p.sections.length ? sectionHtml(p.sections) : '<div class="sec"><div class="val">' + esc(p.purpose) + '</div></div>') +
        '<div class="chips">' + p.topics.map(function(x){ return '<span class="chip"><span class="dot st-' + esc(x.status) + '"></span>' + esc(x.statusLabel) + '</span>'; }).slice(0,0).join('') +
        '<span class="chip">' + p.topicsCount + ' مشروعًا فرعيًا</span></div></div>';
      html += bubbles(p.comments);
      if (!p.comments.length) html += '<div class="empty">لا يوجد نقاش مسجّل على هذا المشروع بعد.</div>';
      m.innerHTML = html;
      return;
    }
    el('chatTitle').textContent = t.name;
    el('chatSub').textContent = t.statusLabel + (t.updatedAt ? ' · آخر تحديث ' + t.updatedAt : '');
    var body = '<div class="card"><h3>' + esc(t.name) + '</h3>' +
      '<div class="chips"><span class="chip"><span class="dot st-' + esc(t.status) + '"></span>' + esc(t.statusLabel) + '</span>' +
      (t.issue ? '<span class="chip">#' + esc(t.issue) + '</span>' : '') + '</div>' +
      (t.sections.length ? sectionHtml(t.sections) : '') + '</div>';
    body += bubbles(t.comments);
    if (!t.comments.length) body += '<div class="empty">لا توجد رسائل في هذا البند بعد — الحالة والنقاش بيتحدّثوا من إيشو المشروع.</div>';
    m.innerHTML = body;
  }

  function syncUrl(){
    var h = '';
    if (state.project) h = '#/' + state.project.key + (state.topic ? '/t/' + state.topic.issue : '');
    if (location.hash !== h) history.replaceState(null, '', h || location.pathname + location.search);
  }
  function applyUrl(){
    var parts = (location.hash || '').replace(/^#\\/?/, '').split('/').filter(Boolean);
    state.project = null; state.topic = null;
    if (parts[0]) { var p = projectByKey(parts[0]); if (p) { state.project = p; if (parts[1]==='t' && parts[2]) state.topic = topicByIssue(p, parts[2]); } }
    renderList(); renderChat();
  }
  function openProject(key){ var p = projectByKey(key); if(!p) return; state.project = p; state.topic = null; el('q').value=''; state.q=''; renderList(); renderChat(); syncUrl(); document.querySelector('.chat').classList.remove('hidden'); document.getElementById('side').classList.add('hidden'); }
  function openTopic(issue){ if(!state.project) return; state.topic = topicByIssue(state.project, issue); renderList(); renderChat(); syncUrl(); }

  el('list').addEventListener('click', function(e){
    var row = e.target.closest('.row'); if (!row) return;
    if (row.dataset.topic !== undefined && row.dataset.topic !== '') { openTopic(row.dataset.topic); return; }
    if (row.dataset.open) { state.topic = null; renderList(); renderChat(); syncUrl(); return; }
    if (row.dataset.key) { openProject(row.dataset.key); return; }
  });
  el('q').addEventListener('input', function(e){ state.q = e.target.value; renderList(); });
  el('back').addEventListener('click', function(){ state.project = null; state.topic = null; el('q').value=''; state.q=''; renderList(); renderChat(); syncUrl(); document.getElementById('side').classList.remove('hidden'); });
  el('chatBack').addEventListener('click', function(){
    if (state.topic){ state.topic = null; renderList(); renderChat(); syncUrl(); }
    else { state.project = null; el('q').value=''; state.q=''; renderList(); renderChat(); syncUrl(); document.getElementById('side').classList.remove('hidden'); }
  });
  el('theme').addEventListener('click', function(){
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'light' : 'dark');
    try { localStorage.setItem('mproj_view_theme', dark ? 'light' : 'dark'); } catch(e){}
  });
  try { var saved = localStorage.getItem('mproj_view_theme'); if (saved) document.documentElement.setAttribute('data-theme', saved); } catch(e){}
  window.addEventListener('hashchange', applyUrl);

  el('foot').innerHTML = 'قراءة فقط · مولّد آليًا من مستودع Mproj<br>آخر تحديث: ' + esc(DATA.generatedLabel);
  if (window.innerWidth <= 820) document.querySelector('.chat').classList.add('hidden');
  if (location.hash) applyUrl(); else { renderList(); renderChat(); }
})();
</script>
</body>
</html>
`;

writeFileSync('index.html', html, 'utf8');
console.log(`تم بناء index.html (${(html.length / 1024).toFixed(0)} كيلوبايت) — ${projects.length} مشاريع، ${projects.reduce((n, p) => n + p.topics.length, 0)} بندًا، ${projects.reduce((n, p) => n + p.comments.length + p.topics.reduce((m, t) => m + t.comments.length, 0), 0)} رسالة.`);
