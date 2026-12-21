// AI Financial Coach: a rules engine that reads your real entries on this phone.
// Nothing is random and nothing leaves the device. Every sentence is computed from your data.
const PaisaCoach = (() => {
  const MIN = 100;          // ignore changes smaller than this (rupees); filters noise
  const CUT = 0.2;          // saving suggestion = 20% of the last 30 days in a category
  const DISCRETIONARY = ['Shopping', 'Fun', 'Food', 'Other'];
  const LABEL = {Fun: 'Entertainment'};
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const TYPES = {
    win:    {label: 'Achievement',   icon: '✅', color: '#16a37b'},
    warn:   {label: 'Warning',       icon: '⚠️', color: '#ff5470'},
    tip:    {label: 'Saving tip',    icon: '💡', color: '#7c6cff'},
    trend:  {label: 'Trend',         icon: '📈', color: '#4d9de0'},
    budget: {label: 'Budget advice', icon: '🎯', color: '#ffb629'}
  };

  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const total = l => l.reduce((s, x) => s + Math.round(x.amount * 100), 0) / 100;
  const name = c => LABEL[c] || c;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const shortDate = s => parse(s).toLocaleDateString('en-IN', {day: 'numeric', month: 'short'});
  const monthly = r => r.unit === 'month' ? r.amount / r.every : r.unit === 'week' ? r.amount * 52 / 12 / r.every : r.amount * 365 / 12 / r.every;

  // data: {items, today:'YYYY-MM-DD', budget, caps, recurring:[{note,amount,every,unit,next}], fmt}
  function analyze({items, today, budget = 0, caps = {}, recurring = [], fmt}) {
    const out = [], add = (type, w, text) => out.push({type, w, text});
    const exp = items.filter(x => x.type !== 'income'), inc = items.filter(x => x.type === 'income');
    if (!exp.length) return out;

    const [Y, M, D] = today.split('-').map(Number);
    const mk = today.slice(0, 7), dom = D, dim = new Date(Y, M, 0).getDate();
    const pk = iso(new Date(Y, M - 2, 1)).slice(0, 7), pdim = new Date(Y, M - 1, 0).getDate();
    const inMonth = (l, k) => l.filter(x => x.date.startsWith(k));
    const between = (l, a, b) => l.filter(x => x.date >= a && x.date <= b);
    const cat = (l, c) => total(l.filter(x => x.category === c));

    const monthExp = inMonth(exp, mk), spent = total(monthExp), income = total(inMonth(inc, mk));
    const prevExp = inMonth(exp, pk), prevSpent = total(prevExp), prevIncome = total(inMonth(inc, pk));
    const prevSame = prevExp.filter(x => +x.date.slice(8) <= Math.min(dom, pdim));
    const todaySpent = total(exp.filter(x => x.date === today));

    // Average daily spending and today vs usual
    const avg = spent / dom;
    if (spent > 0) add('trend', 50, `Your average daily spending this month is ${fmt(avg)}.`);
    if (dom > 1) {
      const base = (spent - todaySpent) / (dom - 1);
      if (base > 0 && todaySpent > base * 1.5) add('warn', 78, `You've spent ${fmt(todaySpent)} today, about ${(todaySpent / base).toFixed(1)}× your usual ${fmt(base)} a day.`);
    }

    // This week vs the 7 days before
    const w = total(between(exp, addDays(today, -6), today)), pw = total(between(exp, addDays(today, -13), addDays(today, -7)));
    if (pw > 0) {
      const pct = Math.round((w - pw) / pw * 100);
      if (pct >= 10) add('warn', 72, `You spent ${pct}% more this week than the 7 days before (${fmt(w)} vs ${fmt(pw)}).`);
      else if (pct <= -10) add('win', 56, `You spent ${-pct}% less this week than the 7 days before (${fmt(w)} vs ${fmt(pw)}).`);
    }
    const wk = between(exp, addDays(today, -6), today), pwk = between(exp, addDays(today, -13), addDays(today, -7));
    const wkChange = [...new Set(exp.map(x => x.category))].map(c => [c, cat(wk, c), cat(pwk, c)])
      .filter(([, a, b]) => b > 0 && Math.abs(a - b) >= MIN && Math.abs(a - b) / b >= 0.25)
      .sort((x, y) => Math.abs(y[1] - y[2]) - Math.abs(x[1] - x[2]))[0];
    if (wkChange) {
      const [c, a, b] = wkChange;
      if (a < b) add('trend', 58, `${name(c)} spending decreased this week (${fmt(a)} vs ${fmt(b)} the 7 days before).`);
      else add('warn', 70, `${name(c)} spending increased this week (${fmt(a)} vs ${fmt(b)} the 7 days before).`);
    }

    // Categories this month vs the same days last month
    const cats = [...new Set(monthExp.map(x => x.category))];
    const moves = cats.map(c => [c, cat(monthExp, c), cat(prevSame, c)])
      .filter(([, a, b]) => b > 0 && Math.abs(a - b) >= MIN && Math.abs(a - b) / b >= 0.15);
    moves.filter(m => m[1] > m[2]).sort((x, y) => (y[1] - y[2]) - (x[1] - x[2])).slice(0, 2).forEach(([c, a, b], i) =>
      add('warn', 82 - i * 4, `You spent ${Math.round((a - b) / b * 100)}% more on ${name(c)} than in the same days last month (${fmt(a)} vs ${fmt(b)}).`));
    const down = moves.filter(m => m[1] < m[2]).sort((x, y) => (y[2] - y[1]) - (x[2] - x[1]))[0];
    if (down) add('win', 60, `You spent ${Math.round((down[2] - down[1]) / down[2] * 100)}% less on ${name(down[0])} than in the same days last month (${fmt(down[1])} vs ${fmt(down[2])}).`);

    // Biggest category
    const top = cats.map(c => [c, cat(monthExp, c)]).sort((a, b) => b[1] - a[1])[0];
    if (top && spent > 0) add('trend', 45, `${name(top[0])} is your biggest expense this month: ${fmt(top[1])}, ${Math.round(top[1] / spent * 100)}% of your spending.`);

    // Busiest weekday over the last 8 weeks
    const recent = between(exp, addDays(today, -55), today);
    if (new Set(recent.map(x => x.date)).size >= 5 && recent.some(x => x.date <= addDays(today, -13))) {
      const byDay = DAYS.map((d, i) => [d, total(recent.filter(x => parse(x.date).getDay() === i))]).sort((a, b) => b[1] - a[1])[0];
      const all = total(recent);
      if (byDay[1] > 0) add('trend', 40, `You spend the most on ${byDay[0]}s: ${fmt(byDay[1])}, ${Math.round(byDay[1] / all * 100)}% of the last 8 weeks.`);
    }

    // Income vs expense and savings trend
    const net = income - spent;
    if (income > 0) {
      const rate = Math.round(net / income * 100);
      if (net < 0) add('warn', 95, `You've spent ${fmt(-net)} more than you earned this month.`);
      else if (rate >= 20) add('win', 66, `You've kept ${rate}% of this month's income, ${fmt(net)} saved so far.`);
      else add('trend', 52, `You've spent ${100 - rate}% of this month's income so far.`);
      if (prevIncome > 0 && prevSpent > 0) {
        const f = n => n >= 0 ? `${fmt(n)} saved` : `${fmt(-n)} overspent`;
        add('trend', 50, `Savings trend: ${f(prevIncome - prevSpent)} last month, ${f(net)} so far this month.`);
      }
    } else if (spent > 0) {
      add('tip', 35, `No income is recorded this month. Add your salary so savings can be tracked.`);
    }

    // Monthly budget
    if (budget > 0) {
      const left = budget - spent, daysLeft = dim - dom + 1, pace = avg * dim;
      if (spent > budget) add('warn', 100, `You're ${fmt(-left)} over your monthly budget.`);
      else {
        const used = spent / budget;
        if (used >= 0.75) add('warn', used >= 0.9 ? 92 : 85, `You've used ${Math.round(used * 100)}% of your monthly budget with ${plural(daysLeft, 'day')} left. Keep to about ${fmt(left / daysLeft)} a day.`);
        else add('budget', 60, `You're within budget: ${fmt(left)} left, about ${fmt(left / daysLeft)} a day for the next ${plural(daysLeft, 'day')}.`);
        if (dom >= 7) {
          if (pace > budget) add('budget', 88, `At your current pace you'll spend about ${fmt(pace)} this month, ${fmt(pace - budget)} over budget.`);
          else add('win', 58, `You're on pace to finish the month about ${fmt(budget - pace)} under budget.`);
        }
      }
      if (prevSpent > 0 && prevSpent <= budget) add('win', 40, `Last month's spending of ${fmt(prevSpent)} stayed under your current budget.`);
    } else if (spent > 0) {
      add('budget', 42, `Set a monthly budget in the Budget tab and the coach will track your pace.`);
    }

    // Category budgets
    Object.entries(caps).forEach(([c, cap]) => {
      const used = cat(monthExp, c);
      if (used > cap) add('warn', 96, `${name(c)} is ${fmt(used - cap)} over its ${fmt(cap)} limit.`);
      else if (cap > 0 && used / cap >= 0.75) add('warn', 84, `${name(c)} has used ${Math.round(used / cap * 100)}% of its ${fmt(cap)} limit.`);
    });

    // Saving suggestion: 20% of the best discretionary category over the last 30 days
    const r30 = between(exp, addDays(today, -29), today);
    const pick = DISCRETIONARY.map(c => [c, cat(r30, c)]).sort((a, b) => b[1] - a[1])[0];
    if (pick && pick[1] * CUT >= MIN) add('tip', 62, `Cutting ${name(pick[0])} by ${CUT * 100}% would save about ${fmt(pick[1] * CUT)} a month. You spent ${fmt(pick[1])} on it in the last 30 days.`);

    // Recurring expenses
    if (recurring.length) {
      const m = recurring.reduce((s, r) => s + monthly(r), 0);
      add('trend', 48, `Your recurring expenses commit about ${fmt(m)} a month${income > 0 ? `, ${Math.round(m / income * 100)}% of this month's income` : ''}.`);
      const next = [...recurring].sort((a, b) => a.next.localeCompare(b.next))[0];
      if (next && next.next >= today && next.next <= addDays(today, 7)) add('budget', 66, `Coming up: ${next.note} ${fmt(next.amount)} on ${shortDate(next.next)}. Keep that aside from your budget.`);
    }

    // No-spend days (counted from your first entry, today excluded)
    const first = exp.reduce((m, x) => x.date < m ? x.date : m, today), start = first > mk + '-01' ? first : mk + '-01';
    const spendDays = new Set(monthExp.map(x => x.date));
    let quiet = 0;
    for (let d = start; d < today; d = addDays(d, 1)) if (!spendDays.has(d)) quiet++;
    if (quiet >= 3) add('win', 54, `You've had ${plural(quiet, 'no-spend day')} this month.`);

    return out.sort((a, b) => b.w - a.w);
  }

  return {analyze, TYPES};
})();

// UI layer
(() => {
  const SHOW = 4;
  let lastSig = null, expanded = false, cur = [];
  const fmt = n => money(Math.round(n));

  const sig = () => {
    let h = 7;
    const eat = s => { for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; };
    items.forEach(x => eat(`${x.id}|${x.type}|${x.amount}|${x.category}|${x.date}`));
    eat(JSON.stringify([ymd(new Date()), localStorage.getItem('kharcha-budget'), caps, rules.map(r => [r.id, r.paused, r.n, r.amount])]));
    return h + ':' + items.length;
  };

  function compute() {
    const recurring = rules.filter(r => r.type !== 'income' && !r.paused && !ended(r))
      .map(r => ({note: r.note, amount: r.amount, every: r.every, unit: r.unit, next: when(r, r.n)}));
    return PaisaCoach.analyze({items, today: ymd(new Date()), budget: Number(localStorage.getItem('kharcha-budget')) || 0, caps, recurring, fmt});
  }

  function draw() {
    const list = expanded ? cur : cur.slice(0, SHOW);
    const hasExpenses = items.some(x => x.type !== 'income');
    $('coachList').innerHTML = list.map((x, i) => {
      const t = PaisaCoach.TYPES[x.type];
      return `<article class="ins" style="--t:${t.color};--i:${i}"><span class="ii" aria-hidden="true">${t.icon}</span><div><span class="tag"><i></i>${t.label}</span><p>${esc(x.text)}</p></div></article>`;
    }).join('') || `<p class="coach-empty">${hasExpenses ? 'Not enough data for insights yet. Keep logging for a few days.' : 'Add a few expenses and your coach will start finding patterns in your real spending.'}</p>`;
    const more = cur.length - SHOW;
    $('coachMore').hidden = more <= 0;
    $('coachMore').textContent = expanded ? 'Show fewer' : `Show ${more} more`;
    $('coachSub').textContent = `Based on ${plural(items.length, 'entry')} · Updated ${new Date().toLocaleTimeString('en-IN', {hour: 'numeric', minute: '2-digit'})}`;
  }
  const plural = (n, w) => n === 1 ? `1 ${w}` : w === 'entry' ? `${n} entries` : `${n} ${w}s`;

  function refresh(force) {
    const s = sig();
    if (!force && s === lastSig) return;
    lastSig = s; cur = compute(); draw();
  }

  $('coachRefresh').onclick = e => {
    const b = e.currentTarget, card = $('coach');
    b.classList.remove('spin'); card.classList.remove('sweep'); void b.offsetWidth;
    b.classList.add('spin'); card.classList.add('sweep');
    refresh(true);
  };
  $('coachMore').onclick = () => { expanded = !expanded; draw(); };

  const prev = window.onRender;
  window.onRender = () => { prev?.(); try { refresh(false); } catch (err) { console.error('Coach:', err); } };
  try { refresh(true); } catch (err) { console.error('Coach:', err); }
})();
