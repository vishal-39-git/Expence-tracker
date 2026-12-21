const $ = id => document.getElementById(id);
const KEY = 'kharcha';
const ICONS = {Food:'🍛',Travel:'🛺',Groceries:'🥦',Bills:'💡',Shopping:'🛍️',Health:'💊',Fun:'🎬',Other:'📦',Salary:'💰',Bonus:'🎁','Other income':'💵'};
const INCOME = ['Salary','Bonus','Other income'];
const COLORS = ['#0f8b7e','#ffb629','#ff6f91','#35c9b0','#4d9de0','#f4743b','#9ccc3c','#a79dc0'];
let items = [], range = 'month', editing = null;
try { items = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { alert('Could not save. Check phone storage.'); } };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const money = n => (n < 0 ? '-₹' : '₹') + Math.abs(n).toLocaleString('en-IN', {maximumFractionDigits:2});
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const sum = l => l.reduce((s,x) => s + Math.round(x.amount*100), 0) / 100;
const isIn = x => x.type === 'income';

// Miniature figurines: caps, backpacks and a round display base
const fig = (x, size, shirt, pants, cap, pack, extra = '') => `<g transform="translate(${x} 128) scale(${size})"><ellipse rx="22" ry="5" fill="#0007"/><g class="float" style="animation-delay:-${x/90}s">
<path d="M-7-38L-11-5M6-38L12-5" stroke="${pants}" stroke-width="10" stroke-linecap="round"/><path d="M-16-2h10M8-2h11" stroke="#3b2a20" stroke-width="7" stroke-linecap="round"/>
<rect x="-23" y="-74" width="18" height="32" rx="8" fill="${pack}"/><rect x="-26" y="-81" width="23" height="9" rx="4" fill="#3f7d52"/>
<path d="M-11-72q11-7 23 0l-2 36h-19z" fill="${shirt}"/><path d="M-5-72l2 28" stroke="#0005" stroke-width="3"/>
<path d="M10-68l9 16-3 12" fill="none" stroke="#d99a72" stroke-width="6" stroke-linecap="round"/>
<circle cy="-84" r="10" fill="#e3a77e"/><path d="M-10-84q0-8 5-8l1 11z" fill="#4a2d1d"/><path d="M-11-87q1-13 14-11t8 9h8v4h-30z" fill="${cap}"/><circle cx="5" cy="-83" r="1.5" fill="#222"/>${extra}</g></g>`;
function scene(who) {
  const red = '#d93a35', blue = '#5b7f9e', sand = '#b9ad8e', mustard = '#e8a81c';
  const bench = '<g fill="#c9782f"><path d="M100 78h120v8H100zM100 91h120v8H100zM96 105h128v9H96z"/><path d="M104 78h6v52h-6zM210 78h6v52h-6z" fill="#333"/></g>';
  const cast = {
    wave: bench + fig(62,.9,'#eee',blue,'#fff',mustard) + fig(160,1.1,sand,'#8a7a55',red,red) + fig(258,.9,red,blue,'#fff','#555'),
    search: fig(130,1,'#3f8f6b',blue,mustard,'#555','<circle cx="28" cy="-52" r="12" fill="#bfe6ff99" stroke="#222" stroke-width="4"/>') + fig(230,.85,red,sand,'#fff',mustard),
    chart: fig(100,1,'#eee',blue,red,mustard) + '<rect x="170" y="45" width="90" height="75" rx="8" fill="#fff"/><path d="M182 110V88h16v22zM207 110V72h16v38zM232 110V56h16v54z" fill="#0f8b7e"/>',
    bag: bench + fig(150,1.1,mustard,'#44546a',red,'#356','<path d="M20-45q-20 28 6 30t5-30z" fill="#c9a066"/><text x="24" y="-21" font-size="14" text-anchor="middle">₹</text>')
  };
  return `<svg viewBox="30 20 260 130" aria-hidden="true"><ellipse cx="160" cy="128" rx="130" ry="20" fill="#394245"/>${cast[who]}</svg>`;
}
document.querySelectorAll('.scene').forEach(el => el.innerHTML = scene(el.dataset.who));

function bounds() {
  const today = ymd(new Date());
  if (range === 'today') return [today, today];
  if (range === 'week') { const d = new Date(); d.setDate(d.getDate() - (d.getDay()+6)%7); return [ymd(d), today]; }
  if (range === 'month') return [today.slice(0,8)+'01', today.slice(0,8)+'31'];
  if (range === 'custom') return [$('from').value || '0000', $('to').value || '9999'];
  return ['0000', '9999'];
}

function render() {
  const month = items.filter(x => x.date.startsWith(ymd(new Date()).slice(0,7)));
  const spent = month.filter(x => !isIn(x)), out = sum(spent);
  $('balance').textContent = money(sum(items.filter(isIn)) - sum(items.filter(x => !isIn(x))));
  $('in').textContent = money(sum(month.filter(isIn)));
  $('out').textContent = money(out);

  let budget = 0;
  try { budget = Number(localStorage.getItem('kharcha-budget')) || 0; } catch {}
  const left = budget - out;
  $('used').style.width = budget ? Math.min(out/budget*100, 100) + '%' : '0';
  $('left').textContent = !budget ? 'Set a limit for this month.' : left < 0 ? `Over budget by ${money(-left)}` : `${money(left)} left this month`;
  $('say').textContent = budget && left < 0 ? 'We crossed the budget!' : budget && out > budget*.8 ? 'Careful, budget is almost over.' : 'Hi! What did you spend today?';

  const [a,b] = bounds(), q = $('search').value.trim().toLowerCase();
  const shown = items.filter(x => x.date >= a && x.date <= b && (x.note+' '+x.category).toLowerCase().includes(q))
    .sort((x,y) => y.date.localeCompare(x.date) || y.id - x.id);
  $('summary').textContent = `Spent ${money(sum(shown.filter(x => !isIn(x))))}, received ${money(sum(shown.filter(isIn)))}`;
  $('list').innerHTML = shown.map(x => `<button class="item" data-id="${Number(x.id)}"><span>${ICONS[x.category] || '📦'}</span><div>${esc(x.note || x.category)}<small>${esc(x.date.split('-').reverse().join('/'))}, ${esc(x.category)}</small></div><b class="${isIn(x) ? 'plus' : ''}">${isIn(x) ? '+' : '-'}${money(Number(x.amount))}</b></button>`).join('') || '<p>Nothing here yet. Tap + to add.</p>';

  const cats = Object.keys(ICONS).filter(c => !INCOME.includes(c)).map(c => [c, sum(spent.filter(x => x.category === c))]).filter(c => c[1]).sort((x,y) => y[1]-x[1]);
  let at = 0;
  const parts = cats.map(([,v],i) => `${COLORS[i]} ${at}% ${at += v/out*100}%`);
  $('donut').style.background = parts.length ? `conic-gradient(${parts})` : '#8b7bb533';
  $('legend').innerHTML = cats.map(([c,v],i) => `<p><i style="background:${COLORS[i]}"></i>${c} <b>${money(v)}</b></p>`).join('') || 'No spending this month.';

  const week = [...Array(7)].map((_,i) => { const d = new Date(); d.setDate(d.getDate()-6+i); return [d.toLocaleDateString('en-IN',{weekday:'narrow'}), sum(items.filter(x => !isIn(x) && x.date === ymd(d)))]; });
  const max = Math.max(1, ...week.map(w => w[1]));
  $('week').innerHTML = week.map(([d,v]) => `<div><small>${v ? Math.round(v) : ''}</small><em style="height:${v/max*60+4}px"></em><small>${d}</small></div>`).join('');
  window.onRender?.();
}

const fill = () => $('category').replaceChildren(...Object.keys(ICONS).filter(c => INCOME.includes(c) === ($('type').value === 'income')).map(c => new Option(c)));
function openSheet(x, type = 'expense') {
  editing = x || null;
  $('form').reset();
  $('type').value = x ? x.type || 'expense' : type;
  fill();
  $('heading').textContent = x ? 'Edit entry' : type === 'income' ? 'Add income' : 'Add expense';
  $('del').hidden = !x;
  $('date').value = x ? x.date : ymd(new Date());
  if (x) { $('amount').value = x.amount; $('category').value = x.category; $('note').value = x.note; }
  $('sheet').showModal();
}
$('type').onchange = fill;
$('add').onclick = () => openSheet();
$('salary').onclick = () => {
  openSheet(null, 'income');
  const last = items.filter(x => x.category === 'Salary').sort((a,b) => b.date.localeCompare(a.date))[0];
  if (last) $('amount').value = last.amount;
};
$('cancel').onclick = () => $('sheet').close();
const done = () => { save(); $('sheet').close(); render(); };
$('form').onsubmit = e => {
  e.preventDefault();
  const x = {id: editing ? editing.id : Date.now(), type: $('type').value, amount: Number($('amount').value), category: $('category').value, date: $('date').value, note: $('note').value.trim()};
  items = items.filter(i => i.id !== x.id).concat(x);
  done();
};
$('del').onclick = () => { if (confirm('Delete this entry?')) { items = items.filter(i => i.id !== editing.id); done(); } };
$('list').onclick = e => { const el = e.target.closest('.item'); if (el) openSheet(items.find(i => i.id == el.dataset.id)); };
let amount = 0, lastId;
const mark = el => document.querySelectorAll('[data-a]').forEach(c => c.classList.toggle('on', c === el));
$('other').oninput = () => { amount = Number($('other').value); mark(); };
$('quick').onclick = e => {
  const el = e.target.closest('button');
  if (!el) return;
  if (el.dataset.a) { amount = Number(el.dataset.a); $('other').value = ''; mark(el); $('say').textContent = `₹${amount} picked. Now tap what it was for.`; return; }
  if (el.id === 'undo') { items = items.filter(x => x.id !== lastId); el.hidden = true; save(); render(); return; }
  if (!(amount > 0)) { $('say').textContent = 'Pick an amount first.'; return; }
  const [category, note] = el.dataset.i.split('|');
  lastId = Date.now();
  items.push({id: lastId, type: 'expense', category, amount, note, date: ymd(new Date())});
  save(); render();
  $('say').textContent = `Bill created: ${note} ${money(amount)} ✅`;
  amount = 0; $('other').value = ''; mark(); $('undo').hidden = false;
};
const pick = (box, el) => box.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el));
document.querySelector('nav').onclick = e => {
  const el = e.target.closest('[data-v]');
  if (!el) return;
  pick(document.querySelector('nav'), el);
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === el.dataset.v));
};
$('ranges').onclick = e => {
  if (!e.target.dataset.r) return;
  range = e.target.dataset.r;
  pick($('ranges'), e.target);
  $('custom').hidden = range !== 'custom';
  render();
};
['from','to','search'].forEach(id => $(id).oninput = render);
try { $('budget').value = localStorage.getItem('kharcha-budget') || ''; } catch {}
$('budget').onchange = () => { try { localStorage.setItem('kharcha-budget', $('budget').value); } catch {} render(); };
$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(items)], {type:'application/json'}));
  a.download = `paisapal-${ymd(new Date())}.json`;
  a.click();
};
$('import').onchange = async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(data) || !data.every(x => x.id && x.amount > 0 && typeof x.date === 'string')) throw 0;
    const map = new Map([...items, ...data].map(x => [x.id, x]));
    items = [...map.values()]; save(); render(); alert('Backup restored');
  } catch { alert('This is not a PaisaPal backup file.'); }
  e.target.value = '';
};

let prompt_;
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
$('install').hidden = !!installed;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt_ = e; });
addEventListener('appinstalled', () => { $('install').hidden = true; });
$('install').onclick = async () => {
  if (prompt_) { prompt_.prompt(); await prompt_.userChoice; prompt_ = null; return; }
  if (!window.isSecureContext || location.protocol === 'file:') alert('To download, first put the app online (https), then open that link on your phone.');
  else if (/iphone|ipad|ipod/i.test(navigator.userAgent)) alert('In Safari, tap Share, then "Add to Home Screen".');
  else alert('Open this link in Chrome, tap the ⋮ menu, then "Install app" or "Add to Home screen". If it is already installed, check your app list.');
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
render();
