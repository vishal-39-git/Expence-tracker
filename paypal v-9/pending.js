let queue = read('paisapal-pending', []), status = 'pending', editId;
const keep = () => write('paisapal-pending', queue);

function parse(text) {
  const amt = text.match(/(?:₹|\brs\.?|\binr)\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (!amt || /fail|declin|request|will be|otp/i.test(text)) return;
  const type = /debited|you paid|paid\b.*\bto\b|sent|spent/i.test(text) ? 'expense' : /received|credited|paid you/i.test(text) ? 'income' : '';
  const amount = Number(amt[1].replace(/,/g, ''));
  if (!type || !(amount > 0)) return;
  const who = text.match(new RegExp(`\\b(?:${type === 'income' ? 'from' : 'to|at'})\\s+(.+?)(?=\\s+(?:on|via|using|ref|upi|for)\\b|\\.(?:\\s|$)|[,;(\\n]|$)`, 'i'));
  const note = (who ? who[1] : 'Unknown').slice(0, 60);
  const category = type === 'income' ? 'Other income' : /tea|chai|cafe|food|hotel|restaurant|swiggy|zomato/i.test(note) ? 'Food' : /uber|ola|rapido|metro|petrol|fuel/i.test(note) ? 'Travel' : /mart|grocer|kirana/i.test(note) ? 'Groceries' : 'Other';
  const d = text.match(/\b(\d{1,2})[-\/](\d{1,2})[-\/](\d{4}|\d\d)\b/);
  const date = d ? `${d[3].length === 2 ? '20' + d[3] : d[3]}-${d[2].padStart(2,'0')}-${d[1].padStart(2,'0')}` : ymd(new Date());
  const ref = (text.match(/(?:ref(?:erence)?|utr|txn|transaction id)(?:\s*(?:no|id))?[\s.:#-]*([a-z]*\d[a-z0-9]{5,})/i) || [])[1] || '';
  const app = (text.match(/google pay|gpay|phonepe|paytm|bhim/i) || [])[0];
  return {type, amount, note, category, date, ref, source: $('source').value || app || 'Unknown', key: text.toLowerCase().replace(/\s+/g, ' ').trim()};
}

function detect(text) {
  const t = parse(text);
  if (!t) return alert('No completed payment found in this message.');
  if (t.ref && queue.some(q => q.ref === t.ref)) return alert('Already added: same reference number.');
  const alike = queue.some(q => !(t.ref && q.ref) && q.date === t.date && (q.key === t.key || (q.amount === t.amount && q.note === t.note && q.type === t.type)));
  if (alike && !confirm('This looks like a duplicate. Add anyway?')) return;
  const now = new Date().toISOString();
  queue.push({...t, id: Date.now(), at: now, status: 'pending', log: [{status: 'pending', at: now}]});
  keep(); $('msg').value = ''; draw();
}

function decide(ids, result) {
  queue.filter(q => ids.includes(q.id) && q.status === 'pending').forEach(q => {
    q.status = result; q.log.push({status: result, at: new Date().toISOString()});
    if (result === 'approved' && !items.some(x => x.id === q.id))
      items.push({id: q.id, type: q.type, amount: q.amount, category: q.category, note: q.note, date: q.date});
  });
  save(); keep(); render(); draw();
}

function draw() {
  const open = queue.filter(q => q.status === 'pending');
  $('badge').hidden = !open.length; $('badge').textContent = open.length;
  $('psum').textContent = `${open.length} pending: ${money(sum(open.filter(q => !isIn(q))))} out, ${money(sum(open.filter(isIn)))} in`;
  $('bulk').hidden = status !== 'pending' || !open.length;
  $('plist').innerHTML = queue.filter(q => q.status === status).reverse().map(q => `<div class="panel card ${q.status}" data-id="${Number(q.id)}">${q.id === editId ? `
    <input name="amount" type="number" step="0.01" value="${Number(q.amount)}" aria-label="Amount"><input name="note" value="${esc(q.note)}" aria-label="Merchant">
    <select name="type" aria-label="Type">${['expense','income'].map(v => `<option ${v === q.type ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <select name="category" aria-label="Category">${Object.keys(ICONS).map(v => `<option ${v === q.category ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <input name="date" type="date" value="${esc(q.date)}" aria-label="Date"><button data-do="done">Save changes</button>` : `
    <label class="line">${q.status === 'pending' ? '<input type="checkbox">' : ''}<span>${esc(q.note)}<small>${esc(q.date)}, detected ${new Date(q.at).toLocaleString('en-IN')}<br>${esc(q.source)}, ${esc(q.category)}, ${esc(q.type)}</small></span><b>${money(q.amount)}</b></label>
    <small class="tag">${esc(q.status)}</small>${q.status === 'pending' ? '<div class="chips"><button data-do="approved">Approve</button><button data-do="edit">Edit</button><button data-do="rejected">Reject</button></div>' : ''}`}</div>`).join('') || `<p>No ${status} transactions.</p>`;
}

$('detect').onclick = () => detect($('msg').value);
$('plist').onclick = e => {
  const act = e.target.dataset.do, card = e.target.closest('.card');
  if (!act) return;
  const q = queue.find(q => q.id == card.dataset.id);
  if (act === 'edit') { editId = q.id; return draw(); }
  if (act === 'done') {
    const v = n => card.querySelector(`[name=${n}]`).value;
    if (!(v('amount') > 0) || !v('date')) return alert('Enter an amount and date.');
    if ((v('type') === 'income') !== INCOME.includes(v('category'))) return alert('Choose a category that matches the type.');
    Object.assign(q, {amount: Number(v('amount')), note: v('note').trim(), type: v('type'), category: v('category'), date: v('date')});
    editId = null; keep(); return draw();
  }
  card.classList.add('leave');
  setTimeout(() => decide([q.id], act), 250);
};
$('bulk').onclick = e => {
  const all = e.target.id === 'all', result = e.target.id === 'selno' ? 'rejected' : 'approved';
  const ids = [...$('plist').querySelectorAll('.card')].filter(c => all || c.querySelector(':checked')).map(c => Number(c.dataset.id));
  if (!ids.length) return alert('Select transactions first.');
  if (confirm(`Mark ${ids.length} transaction(s) as ${result}?`)) decide(ids, result);
};
$('pfilter').onclick = e => { if (e.target.dataset.s) { status = e.target.dataset.s; editId = null; pick($('pfilter'), e.target); draw(); } };
const show = () => {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'pending'));
  document.querySelectorAll('nav button').forEach(b => b.classList.remove('on'));
};
$('inbox').onclick = show;

const restore = $('import').onchange;
$('import').onchange = async e => {
  const file = e.target.files[0];
  await restore(e);
  try {
    const list = JSON.parse(await file.text()).pending || [];
    list.filter(q => Number.isFinite(q.id) && q.amount > 0 && Array.isArray(q.log) && ['pending','approved','rejected'].includes(q.status)).forEach(q => {
      const i = queue.findIndex(x => x.id === q.id);
      if (i < 0) queue.push(q); else if (queue[i].status === 'pending') queue[i] = q;
    });
    keep(); draw();
  } catch {}
};
draw();
// Messages arrive as #text=... (kept on the phone, never sent to the web server) or from the Share menu
function receive() {
  const hash = location.hash.startsWith('#text=') ? location.hash.slice(6) : '';
  let text = new URLSearchParams(location.search).get('text') || hash;
  if (!text) return;
  if (hash) try { text = decodeURIComponent(hash); } catch {}
  history.replaceState(null, '', location.pathname);
  show(); detect(text);
}
addEventListener('hashchange', receive);
receive();
