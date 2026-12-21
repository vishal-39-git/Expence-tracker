// Home dashboard layer. Reads the same data as before (items, localStorage) and
// paints on top of render(); it never writes data except the display name.
(() => {
  const NAME_KEY = 'paisapal-name', C = 326.7;
  const LABEL = {Fun: 'Entertainment'};
  const HUE = {Food:'#ff9f1c',Shopping:'#ff6f91',Bills:'#4d9de0',Travel:'#35c9b0',Fun:'#a79dc0',Groceries:'#9ccc3c',Health:'#f4743b',Other:'#8aa0a0'};
  const spendCats = Object.keys(ICONS).filter(c => !INCOME.includes(c));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const go = v => document.querySelector(`nav [data-v="${v}"]`).click();
  const cache = new Map();
  const setHTML = (el, html) => { if (cache.get(el) !== html) { cache.set(el, html); el.innerHTML = html; } };
  let ready = false;

  // Animated counters
  const val = el => { const s = el.textContent, n = parseFloat(s.replace(/[^0-9.]/g, '')) || 0; return s.includes('-') ? -n : n; };
  function tween(el, to, fmt = money) {
    if (el._to === to) return;
    const from = el._shown ?? 0;
    cancelAnimationFrame(el._raf); el._to = to;
    if (reduce || from === to) { el._shown = to; el.textContent = fmt(to); return; }
    const t0 = performance.now(), D = 700;
    const step = t => {
      const p = Math.min((t - t0) / D, 1), e = 1 - Math.pow(1 - p, 3);
      el._shown = from + (to - from) * e;
      el.textContent = fmt(p < 1 ? Math.round(el._shown * 100) / 100 : to);
      if (p < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  }

  function greeting() {
    const d = new Date(), h = d.getHours(), name = read(NAME_KEY, 'Vishal');
    const g = h >= 5 && h < 12 ? 'Good Morning' : h < 17 && h >= 12 ? 'Good Afternoon' : h >= 17 && h < 21 ? 'Good Evening' : 'Good Night';
    $('greet').textContent = name ? `${g}, ${name} 👋` : `${g} 👋`;
    $('gdate').textContent = d.toLocaleDateString('en-IN', {weekday: 'long', day: 'numeric', month: 'long'});
    $('avatar').textContent = name ? name[0].toUpperCase() : '👤';
  }

  const dlabel = s => {
    const [y, m, d] = s.split('-').map(Number), dt = new Date(y, m - 1, d), t = new Date();
    t.setHours(0, 0, 0, 0);
    const diff = Math.round((t - dt) / 864e5);
    return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : dt.toLocaleDateString('en-IN', {day: 'numeric', month: 'short'});
  };

  function paint() {
    greeting();
    ['balance', 'in', 'out', 'today', 'saved'].forEach(id => tween($(id), val($(id))));

    const mk = ymd(new Date()).slice(0, 7);
    const spent = items.filter(x => x.date.startsWith(mk) && !isIn(x)), out = sum(spent);
    let budget = 0;
    try { budget = Number(localStorage.getItem('kharcha-budget')) || 0; } catch {}
    const pct = budget ? out / budget * 100 : 0, left = budget - out;
    $('rbar').style.strokeDashoffset = C * (1 - Math.min(pct, 100) / 100);
    $('ringw').className = 'ringwrap ' + (pct > 100 ? 'over' : pct >= 75 ? 'warn' : '');
    tween($('hpct'), Math.round(pct), v => Math.round(v) + '%');
    $('hbud').textContent = budget ? money(budget) : 'Not set';
    $('hused').textContent = money(out);
    $('hleft').textContent = budget ? (left < 0 ? 'Over by ' + money(-left) : money(left)) : '-';
    $('hleft').classList.toggle('neg', budget > 0 && left < 0);
    $('hset').hidden = !!budget;

    const rows = spendCats.map(c => [c, sum(spent.filter(x => x.category === c))]).sort((a, b) => b[1] - a[1]);
    setHTML($('cats'), rows.map(([c, v]) => {
      const p = out ? Math.round(v / out * 100) : 0;
      return `<div class="cat${v ? '' : ' zero'}" style="--c:${HUE[c]}"><span class="ci">${ICONS[c]}</span><small>${LABEL[c] || c}</small><b>${money(v)}</b><div class="cbar"><i style="width:${p}%"></i></div><small>${p}% of spend</small></div>`;
    }).join(''));

    const rec = [...items].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 5);
    setHTML($('txlist'), rec.map((x, i) => `<div class="tx" style="--i:${i}"><button class="txa" data-edit="${Number(x.id)}" tabindex="-1" aria-label="Edit entry">✏️<span>Edit</span></button><div class="txr" role="button" tabindex="0" data-id="${Number(x.id)}"><span class="ico" style="--c:${isIn(x) ? '#16a37b' : HUE[x.category] || '#8aa0a0'}">${ICONS[x.category] || '📦'}</span><div class="tt">${esc(x.note || x.category)}<small>${dlabel(x.date)}, ${esc(x.category)}</small></div><b class="${isIn(x) ? 'plus' : 'minus'}">${isIn(x) ? '+' : '-'}${money(Number(x.amount))}</b></div></div>`).join('')
      || '<p class="empty">No transactions yet. Tap + to add your first one.</p>');
  }

  // Swipe left on a transaction to reveal Edit
  const list = $('txlist');
  let drag = null, mute = 0;
  const closeRows = except => list.querySelectorAll('.txr').forEach(r => { if (r !== except && r._x) { r._x = 0; r.style.transform = ''; } });
  list.addEventListener('pointerdown', e => {
    const r = e.target.closest('.txr');
    if (!r) return;
    closeRows(r);
    drag = {r, x0: e.clientX, base: r._x || 0, moved: false};
  });
  addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x0;
    if (Math.abs(dx) > 6) drag.moved = true;
    if (!drag.moved) return;
    drag.r.style.transition = 'none';
    drag.r.style.transform = `translateX(${drag.r._x = Math.max(-96, Math.min(0, drag.base + dx))}px)`;
  });
  const endDrag = () => {
    if (!drag) return;
    const {r, moved} = drag;
    r.style.transition = '';
    if (moved) { r._x = r._x < -44 ? -88 : 0; r.style.transform = r._x ? 'translateX(-88px)' : ''; mute = performance.now() + 350; }
    drag = null;
  };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  const open = e => {
    if (performance.now() < mute) return;
    const ed = e.target.closest('[data-edit]'), row = e.target.closest('.txr');
    const id = ed ? ed.dataset.edit : row && row.dataset.id;
    if (!id) return;
    if (row && row._x) return closeRows();
    const x = items.find(i => i.id == id);
    if (x) { closeRows(); openSheet(x); }
  };
  list.addEventListener('click', open);
  list.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.txr')) open(e); });

  // Actions
  $('qa-exp').onclick = () => openSheet();
  $('qa-inc').onclick = () => openSheet(null, 'income');
  $('qa-ana').onclick = () => go('insights');
  $('qa-bud').onclick = () => go('more');
  $('hset').onclick = () => go('more');
  $('seeall').onclick = () => go('history');
  $('fab').onclick = () => openSheet();
  $('avatar').onclick = () => {
    const n = prompt('What should we call you?', read(NAME_KEY, 'Vishal'));
    if (n !== null) { write(NAME_KEY, n.trim().slice(0, 20)); greeting(); }
  };

  // Button ripple
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.qa, #fab, #salary');
    if (!b || reduce) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height), p = document.createElement('span');
    p.className = 'ripple';
    p.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.append(p); setTimeout(() => p.remove(), 650);
  });

  // Hook into the existing render pipeline
  const prev = window.onRender;
  window.onRender = () => { prev?.(); if (ready) paint(); };
  [...$('home').children].forEach((c, i) => c.style.setProperty('--n', i));
  setTimeout(() => {
    ready = true;
    $('sk').classList.add('gone');
    render();
    setTimeout(() => $('sk').remove(), 400);
  }, 500);
})();
