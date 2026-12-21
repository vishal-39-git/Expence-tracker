/* Smart notifications. Reads app data only; stores its own state under one key. */
(() => {
  const STORE = 'paisapal-notify';
  const state = read(STORE, {});
  const cfg = state.cfg = { on: true, daily: true, time: '20:00', budget: true, bills: true, wins: true, insights: true, ...state.cfg };
  state.list ||= []; state.sent ||= {};
  const ICON = { daily: '📝', budget: '💰', trend: '📊', win: '🎉', tip: '💡', bill: '🧾' };
  const day = (ago = 0) => { const d = new Date(); d.setDate(d.getDate() - ago); return ymd(d); };
  const total = (from, to, cat, type = 'expense') => sum(items.filter(x => (x.type || 'expense') === type && x.date >= from && x.date <= to && (!cat || x.category === cat)));
  const month = back => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - back); return { key: ymd(d).slice(0, 7), name: d.toLocaleString('en-IN', { month: 'long' }) }; };

  function candidates() {
    const out = [], add = (id, cat, title, body) => out.push({ id, cat, title, body });
    const today = day(), m = today.slice(0, 7), now = new Date();
    const monday = (now.getDay() + 6) % 7, week = day(monday);
    const manual = new Set(items.filter(x => !x.rid).map(x => x.date));
    const budget = Number(localStorage.getItem('kharcha-budget')) || 0;

    if (cfg.daily && !manual.has(today) && now.toTimeString().slice(0, 5) >= cfg.time)
      add(`daily-${today}`, 'daily', `${now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'} 👋 Nothing added today`, 'Track your spending now to keep your budget accurate.');

    if (cfg.budget) [['', budget], ...Object.entries(caps)].forEach(([cat, cap]) => {
      if (!(cap > 0)) return;
      const used = total(`${m}-01`, `${m}-31`, cat), pct = Math.round(used / cap * 100);
      if (pct < 80) return;
      const name = cat ? `${cat} budget` : 'monthly budget';
      add(`budget-${m}-${cat}-${used > cap ? 'over' : 80}`, 'budget',
        used > cap ? `Your ${name} is exceeded` : `You have used ${pct}% of your ${name}`,
        used > cap ? `Over by ${money(used - cap)}.` : `Only ${money(cap - used)} remaining this month.`);
    });

    if (cfg.bills) rules.filter(r => !r.paused && r.type === 'expense' && !ended(r)).forEach(r => {
      const due = when(r, r.n), left = Math.round((Date.parse(due) - Date.parse(today)) / 864e5);
      if (left < 0 || left > 3) return;
      add(`bill-${r.id}-${due}-${left <= 1 ? 'soon' : 'early'}`, 'bill',
        `${r.note || r.category} due ${left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`}`,
        `${money(r.amount)} on ${due.split('-').reverse().join('/')}.`);
    });

    if (cfg.insights) {
      // Equal 7-day windows, so a half-finished week is not compared with a full one.
      const cur = total(day(6), today), prev = total(day(13), day(7)), diff = cur - prev;
      if (prev > 0 && Math.abs(diff) >= 100)
        add(`week-${week}`, 'trend', `You spent ${money(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} in the last 7 days`, 'Compared with the 7 days before.');
      const rise = Object.keys(ICONS).filter(c => !INCOME.includes(c)).map(c => {
        const a = total(day(6), today, c), b = total(day(13), day(7), c);
        return { c, d: a - b, p: b ? Math.round((a - b) / b * 100) : 0 };
      }).filter(x => x.p >= 25 && x.d >= 200).sort((a, b) => b.d - a.d)[0];
      if (rise) add(`rise-${week}-${rise.c}`, 'trend', `${rise.c} spending is up ${rise.p}%`, `${money(rise.d)} more than the previous 7 days.`);
      if (total(day(29), today, 'Food') >= 3000)
        add(`tip-${m}`, 'tip', 'Trim food spending by ₹50 a day', 'That can save about ₹1,500 a month.');
      const [a, b] = [1, 2].map(i => {
        const { key, name } = month(i), from = `${key}-01`, to = `${key}-31`, income = total(from, to, '', 'income');
        return { key, name, income, saved: income - total(from, to) };
      });
      if (a.income && b.income && a.saved > b.saved && a.saved > 0)
        add(`saved-${a.key}`, 'tip', `You saved more in ${a.name}`, `${money(a.saved - b.saved)} more than in ${b.name}.`);
    }

    if (cfg.wins) {
      const start = manual.has(today) ? 0 : 1;
      let n = 0;
      while (manual.has(day(start + n))) n++;
      const goal = [30, 14, 7, 3].find(g => n >= g);
      if (goal) add(`streak-${goal}-${day(start + n - 1)}`, 'win', `🔥 ${goal} day tracking streak`, 'Your records are staying up to date.');
      const from = day(monday + 7), to = day(monday + 1), used = total(from, to);
      const logged = [...manual].filter(d => d >= from && d <= to).length;
      if (budget && used && logged >= 3 && used <= budget * 7 / 30)
        add(`under-${from}`, 'win', 'Great job! You stayed under budget last week', `You spent ${money(used)}.`);
    }
    return out;
  }

  async function alertPhone(n) {
    if (window.Notification?.permission !== 'granted') return;
    try { (await navigator.serviceWorker.ready).showNotification(n.title, { body: n.body, icon: 'icon-192.png', tag: n.id }); } catch (e) { console.warn(e); }
  }

  function refresh() {
    if (!items.length && !rules.length) { state.list = []; state.sent = {}; }
    if (cfg.on) {
      const next = candidates(), ids = new Set(next.map(n => n.id)), today = day();
      // Drop today's alerts that are no longer true; older ones stay as history.
      state.list = state.list.filter(n => ids.has(n.id) || ymd(new Date(n.at)) !== today);
      next.forEach(n => {
        const old = state.list.find(x => x.id === n.id);
        if (old) return Object.assign(old, n);
        if (state.sent[n.id]) return;
        state.list.unshift({ ...n, at: Date.now(), read: false });
        state.sent[n.id] = 1;
        alertPhone(n);
      });
      // A removed alert may fire again if its condition returns.
      Object.keys(state.sent).forEach(id => { if (!ids.has(id) && !state.list.some(n => n.id === id)) delete state.sent[id]; });
      state.list = state.list.slice(0, 50);
    }
    write(STORE, state);
    const unread = cfg.on ? state.list.filter(n => !n.read).length : 0;
    badge.hidden = !unread; badge.textContent = unread;
    if (box.open && !settings) draw();
  }

  document.head.insertAdjacentHTML('beforeend', `<style>#bell{position:relative}#nbadge{position:absolute;top:-4px;right:-4px;background:#ff4d6d;color:#fff;border-radius:99px;padding:0 5px;font:700 11px/16px system-ui}
#nbox{max-height:90dvh}#nbox h3{font-size:.85rem;color:var(--mute);margin:14px 0 6px}.ncard{display:flex;gap:12px;width:100%;text-align:left;background:var(--card);padding:13px;border-radius:18px;margin-bottom:8px;animation:rise .3s}
.ncard small{display:block;color:var(--mute)}.ncard.new{box-shadow:inset 4px 0 var(--violet)}.nbar{display:flex;gap:8px;flex-wrap:wrap}.nbar button{background:var(--card);padding:9px 14px;border-radius:12px}
.nset{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0}#nbox .nset input{width:auto}.nempty{text-align:center;padding:40px 0;font-size:1rem}@media(prefers-reduced-motion:reduce){.ncard{animation:none}}</style>`);
  $('inbox').insertAdjacentHTML('beforebegin', '<button id="bell" aria-label="Notifications">🔔<i id="nbadge" hidden></i></button>');
  document.body.insertAdjacentHTML('beforeend', '<dialog id="nbox" aria-label="Notifications"></dialog>');
  const box = $('nbox'), badge = $('nbadge');
  let settings = false;

  const ago = at => { const min = Math.floor((Date.now() - at) / 60000); return min < 1 ? 'Just now' : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.floor(min / 60)} h ago` : new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };
  function draw() {
    const bar = `<h2>${settings ? 'Notification settings' : '🔔 Notifications'}</h2><div class="nbar">${settings ? '<button data-do="back">Back</button>' : '<button data-do="read">Mark all read</button><button data-do="settings">Settings</button>'}<button data-do="bill">Add a bill</button><button data-do="close">Close</button></div>`;
    if (settings) {
      const row = (k, label, type = 'checkbox') => `<label class="nset">${label}<input type="${type}" data-k="${k}" ${type === 'time' ? `value="${esc(cfg[k])}"` : cfg[k] ? 'checked' : ''}></label>`;
      box.innerHTML = bar + row('on', 'Notifications') + row('daily', 'Daily reminder') + row('time', 'Reminder time', 'time') + row('budget', 'Budget alerts') + row('bills', 'Bill reminders') + row('wins', 'Achievements') + row('insights', 'Spending insights and tips')
        + (window.Notification && Notification.permission !== 'granted' ? '<div class="nbar"><button data-do="allow">Allow phone alerts</button></div>' : '')
        + '<p>Reminders are checked while PaisaPal is open, and when you next open it.</p>';
      return;
    }
    let group = '';
    box.innerHTML = bar + (state.list.map(n => {
      const d = ymd(new Date(n.at)), g = d === day() ? 'Today' : d === day(1) ? 'Yesterday' : 'Earlier';
      const head = g === group ? '' : `<h3>${group = g}</h3>`;
      return `${head}<button class="ncard${n.read ? '' : ' new'}" data-id="${esc(n.id)}"><span>${ICON[n.cat]}</span><div><b>${esc(n.title)}</b><small>${esc(n.body)}</small><small>${ago(n.at)}${n.read ? '' : ', unread'}</small></div></button>`;
    }).join('') || '<p class="nempty">🌤️<br>You’re all caught up.<br>Alerts appear as you track your money.</p>');
  }

  $('bell').onclick = () => { settings = false; refresh(); draw(); box.showModal(); };
  box.onclick = async e => {
    const el = e.target.closest('button');
    if (!el) return;
    const { id, do: act } = el.dataset;
    if (act === 'close') return box.close();
    if (act === 'bill') {
      // Bills are the app's own recurring entries, found under Budget.
      box.close();
      document.querySelector('nav [data-v="more"]').click();
      const form = $('rform');
      form.closest('details').open = true;
      return form.scrollIntoView({ behavior: 'smooth' });
    }
    if (act === 'allow') await Notification.requestPermission();
    if (act === 'settings' || act === 'back') settings = act === 'settings';
    state.list.forEach(n => { if (act === 'read' || n.id === id) n.read = true; });
    refresh(); draw();
  };
  box.onchange = e => {
    const { k } = e.target.dataset;
    cfg[k] = k === 'time' ? e.target.value || '20:00' : e.target.checked;
    refresh();
  };

  const prev = window.onRender;
  window.onRender = () => { prev?.(); try { refresh(); } catch (err) { console.error(err); } };
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  refresh();
})();
