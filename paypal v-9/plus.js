const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { alert('Could not save.'); } };
let rules = read('paisapal-recurring', []), caps = read('paisapal-catbudgets', {}), theme = read('paisapal-theme', '');
const cats = inc => Object.keys(ICONS).filter(c => INCOME.includes(c) === inc);

// Date of the n-th repeat, counted from the start so 31st stays month-end
function when(r, n) {
  const [y,m,d] = r.start.split('-').map(Number), k = n * r.every;
  if (r.unit === 'month') return ymd(new Date(y, m-1+k, Math.min(d, new Date(y, m+k, 0).getDate())));
  return ymd(new Date(y, m-1, d + k * (r.unit === 'week' ? 7 : 1)));
}
const ended = r => r.end && when(r, r.n) > r.end;
function runDue() {
  const today = ymd(new Date());
  rules.forEach(r => {
    while (!r.paused && !ended(r) && when(r, r.n) <= today) {
      const date = when(r, r.n);
      if (!items.some(x => x.rid === r.id && x.date === date))
        items.push({id: r.id + r.n + 1, rid: r.id, type: r.type, category: r.category, amount: r.amount, note: r.note, date});
      r.n++;
    }
  });
  save(); write('paisapal-recurring', rules);
}

window.onRender = () => {
  const today = ymd(new Date()), month = today.slice(0,7);
  const d = new Date(); d.setDate(0); const prev = ymd(d).slice(0,7);
  const spent = (m, c) => sum(items.filter(x => !isIn(x) && x.date.startsWith(m) && (!c || x.category === c)));
  $('today').textContent = money(sum(items.filter(x => !isIn(x) && x.date === today)));
  $('saved').textContent = money((Math.round(sum(items.filter(x => isIn(x) && x.date.startsWith(month)))*100) - Math.round(spent(month)*100)) / 100);
  $('recent').innerHTML = [...items].sort((a,b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0,3)
    .map(x => `<p class="line"><span>${ICONS[x.category] || '📦'} ${esc(x.note || x.category)}</span><b>${isIn(x) ? '+' : '-'}${money(x.amount)}</b></p>`).join('') || '<p>No entries yet.</p>';

  const warn = [], level = (name, used, cap) => { const p = used/cap*100; if (p >= 75) warn.push(`${name} has reached ${p >= 100 ? 100 : p >= 90 ? 90 : 75}% of budget`); };
  const overall = Number(localStorage.getItem('kharcha-budget')) || 0;
  if (overall) level('Monthly spending', spent(month), overall);
  $('cblist').innerHTML = Object.entries(caps).map(([c,cap]) => {
    const used = spent(month, c), p = Math.round(used/cap*100);
    level(c, used, cap);
    return `<div class="line"><span>${ICONS[c]} ${c}: ${money(used)} of ${money(cap)} (${p}%)</span><button data-del="${c}" aria-label="Delete budget">✕</button></div><div class="track"><i style="width:${Math.min(p,100)}%"></i></div>`;
  }).join('') + `<p>This month ${money(spent(month))}, last month ${money(spent(prev))}</p>`;

  const soon = new Date(); soon.setDate(soon.getDate()+3);
  const next = rules.filter(r => !ended(r)).sort((a,b) => when(a,a.n).localeCompare(when(b,b.n)));
  next.filter(r => !r.paused && when(r,r.n) <= ymd(soon)).forEach(r => warn.push(`Upcoming: ${esc(r.note)} ${money(r.amount)} on ${when(r,r.n)}`));
  $('alert').innerHTML = warn.join('<br>');
  $('rlist').innerHTML = next.map(r => `<div class="line"><span>${esc(r.note)} ${money(r.amount)}<small>${r.paused ? 'Paused' : 'Next: ' + when(r,r.n)}</small></span><span><button data-pause="${r.id}">${r.paused ? 'Resume' : 'Pause'}</button><button data-cancel="${r.id}">Cancel</button></span></div>`).join('') || '<p>No upcoming entries.</p>';
};

$('cbcat').replaceChildren(...cats(false).map(c => new Option(c)));
$('cbform').onsubmit = e => { e.preventDefault(); caps[$('cbcat').value] = Number($('cbamt').value); write('paisapal-catbudgets', caps); $('cbamt').value = ''; render(); };
$('cblist').onclick = e => { const c = e.target.dataset.del; if (c) { delete caps[c]; write('paisapal-catbudgets', caps); render(); } };
const rfill = () => $('rcat').replaceChildren(...cats($('rtype').value === 'income').map(c => new Option(c)));
$('rtype').onchange = rfill; rfill(); $('rstart').value = ymd(new Date());
$('rform').onsubmit = e => {
  e.preventDefault();
  if ($('rend').value && $('rend').value < $('rstart').value) return alert('End date is before start date.');
  rules.push({id: Date.now(), n: 0, type: $('rtype').value, category: $('rcat').value, amount: Number($('ramt').value), note: $('rnote').value.trim(), every: Math.max(1, Math.floor($('revery').value)), unit: $('runit').value, start: $('rstart').value, end: $('rend').value});
  runDue(); render(); $('ramt').value = $('rnote').value = '';
};
$('rlist').onclick = e => {
  const {pause, cancel} = e.target.dataset;
  if (cancel && confirm('Cancel this recurring entry? Past entries stay.')) rules = rules.filter(r => r.id != cancel);
  const r = rules.find(r => r.id == pause);
  if (r) {
    r.paused = !r.paused;
    // On resume, skip dates missed while paused
    if (!r.paused) while (when(r, r.n) < ymd(new Date())) r.n++;
  }
  runDue(); render();
};

const apply = () => document.documentElement.dataset.theme = theme;
$('theme').value = theme; apply();
$('theme').onchange = () => { theme = $('theme').value; write('paisapal-theme', theme); apply(); };
$('gear').onclick = () => {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'settings'));
  document.querySelectorAll('nav button').forEach(b => b.classList.remove('on'));
};

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; a.click();
}
$('export').onclick = () => download(`paisapal-${ymd(new Date())}.json`, JSON.stringify({items, rules, caps, pending: read('paisapal-pending', []), theme, budget: $('budget').value}), 'application/json');
$('csv').onclick = () => {
  const cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  download('paisapal.csv', '\ufeff' + [['Date','Type','Category','Note','Amount'], ...items.map(x => [x.date, x.type || 'expense', x.category, x.note, x.amount])].map(r => r.map(cell).join(',')).join('\n'), 'text/csv');
};
$('import').onchange = async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text()), old = Array.isArray(data);
    const list = old ? data : data.items, date = s => /^\d{4}-\d\d-\d\d$/.test(s);
    const ok = x => Number.isFinite(x.id) && x.amount > 0 && x.category in ICONS;
    if (!list.every(x => ok(x) && date(x.date))) throw 0;
    if (!old && !data.rules.every(r => ok(r) && date(r.start) && r.every >= 1 && r.n >= 0 && ['day','week','month'].includes(r.unit))) throw 0;
    items = [...new Map([...items, ...list].map(x => [x.id, x])).values()];
    if (!old) {
      rules = [...new Map([...rules, ...data.rules].map(r => [r.id, r])).values()];
      caps = Object.fromEntries(Object.entries({...caps, ...data.caps}).filter(([c,v]) => c in ICONS && v > 0));
      write('paisapal-catbudgets', caps);
      if (data.budget) { localStorage.setItem('kharcha-budget', Number(data.budget)); $('budget').value = Number(data.budget); }
    }
    runDue(); render(); alert('Backup restored');
  } catch { alert('This is not a valid PaisaPal backup.'); }
  e.target.value = '';
};
$('reset').onclick = () => {
  if (!confirm('Delete ALL entries, budgets and settings? This cannot be undone.')) return;
  ['kharcha','kharcha-budget','paisapal-recurring','paisapal-catbudgets','paisapal-theme','paisapal-pending'].forEach(k => localStorage.removeItem(k));
  location.reload();
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) { runDue(); render(); } });
runDue(); render();
