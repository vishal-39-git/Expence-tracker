// Money health score and shared helpers for the extra tools
const monthItems = () => items.filter(x => x.date.startsWith(ymd(new Date()).slice(0, 7)));
const panel = (parent, id) => { const d = document.createElement('div'); d.className = 'panel'; d.id = id; $(parent).append(d); return d; };
const healthBox = panel('insights', 'healthbox');
function drawHealth() {
  const m = monthItems(), inc = sum(m.filter(isIn)), out = sum(m.filter(x => !isIn(x)));
  const budget = Number(localStorage.getItem('kharcha-budget')) || 0;
  if (!inc) { healthBox.innerHTML = '<b>Money health</b><p>Add this month’s income to see your score.</p>'; return; }
  const save_ = Math.max(0, Math.min(1, (inc - out) / inc / 0.2));
  const keep_ = budget ? Math.min(1, budget / Math.max(out, 1)) : save_;
  const score = Math.round(save_ * 60 + keep_ * 40);
  healthBox.innerHTML = `<b>Money health</b><p class="big">${score}<small> out of 100</small></p><p>${out > inc ? 'You spent more than you earned this month.' : budget && out > budget ? 'You are over your monthly budget.' : score >= 80 ? 'You are doing well this month.' : 'Try to keep a little more of your income.'}</p>`;
}
document.querySelector('nav [data-v="insights"]').addEventListener('click', drawHealth);
drawHealth();
