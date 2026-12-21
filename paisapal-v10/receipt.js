// Keep a receipt in view while typing the expense. The photo is not read or saved.
const rcBox = popup('<h2>Add from receipt</h2><input type="file" accept="image/*" aria-label="Receipt photo"><img alt="Your receipt" hidden><form><input type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="Total amount (₹)" required><select aria-label="Category"></select><input maxlength="60" placeholder="Shop name"><button class="wide">Save expense</button></form><button class="wide close">Cancel</button>');
const [photo, total, shop] = rcBox.querySelectorAll('input'), pic = rcBox.querySelector('img'), cat = rcBox.querySelector('select');
cat.replaceChildren(...Object.keys(ICONS).filter(c => !INCOME.includes(c)).map(c => new Option(c)));
photo.onchange = () => { const f = photo.files[0]; pic.hidden = !f; if (f) pic.src = URL.createObjectURL(f); };
rcBox.querySelector('form').onsubmit = e => {
  e.preventDefault();
  items.push({id: Date.now(), type: 'expense', category: cat.value, amount: Number(total.value), note: shop.value.trim(), date: ymd(new Date())});
  save(); render(); e.target.reset(); photo.value = ''; pic.hidden = true; rcBox.close();
};
toolButton('Add receipt', () => rcBox.showModal());
