// This month in short
const wrapBox = panel('insights', 'wrapbox');
function drawWrapped() {
  const out = monthItems().filter(x => !isIn(x));
  if (!out.length) { wrapBox.innerHTML = '<b>Your month</b><p>No expenses yet this month.</p>'; return; }
  const cats = {};
  out.forEach(x => cats[x.category] = (cats[x.category] || 0) + x.amount);
  const top = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
  const big = out.reduce((a, b) => b.amount > a.amount ? b : a);
  wrapBox.innerHTML = `<b>Your month</b><p>You spent ${money(sum(out))} in ${out.length} payments.</p><p>Most went on ${esc(top[0])}: ${money(top[1])}.</p><p>Biggest payment: ${money(big.amount)} (${esc(big.note || big.category)}).</p>`;
}
document.querySelector('nav [data-v="insights"]').addEventListener('click', drawWrapped);
drawWrapped();
