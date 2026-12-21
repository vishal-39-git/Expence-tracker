/* PaisaPal Voice Expense Entry. Additive: it never touches storage itself. */
(() => {
  'use strict';
  const words = s => s.split(' ');
  const CATEGORIES = [
    ['Travel', words('petrol diesel fuel cng पेट्रोल डीजल')],
    ['Groceries', words('grocery groceries kirana ration sabzi sabji veggies vegetables milk doodh dmart bigbasket blinkit zepto किराना राशन सब्जी दूध')],
    ['Food', words('chai tea coffee lunch dinner breakfast snacks samosa food khana nashta swiggy zomato restaurant चाय खाना नाश्ता')],
    ['Travel', words('auto bus cab taxi metro train uber ola rickshaw ऑटो बस')],
    ['Bills', words('bill electricity bijli recharge wifi internet cylinder jio airtel बिजली बिल रिचार्ज')],
    ['Bills', words('rent kiraya किराया')],
    ['Health', words('medicine dawai doctor hospital pharmacy दवाई दवा डॉक्टर')],
    ['Shopping', words('shopping clothes kapde shoes amazon flipkart myntra कपडे')],
    ['Fun', words('movie netflix hotstar spotify फिल्म')],
    ['Other', words('fees school college book books course फीस')],
    ['Salary', words('salary सैलरी तनख्वाह वेतन')],
  ];
  const MERCHANTS = words('swiggy zomato amazon flipkart myntra uber ola dmart bigbasket blinkit zepto jio airtel netflix hotstar spotify');
  const GOT = words('received got credited earned mila mili mile मिला मिली मिले');
  const SPENT = words('spent paid bought kharcha kharch diya diye dala bhara खर्च दिया दिए डाला भरा');
  const INCOME_NOUNS = words('salary income refund cashback bonus सैलरी तनख्वाह वेतन');
  const NUM = { one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,paanch:5,dedh:1.5,dhai:2.5,पांच:5,डेढ:1.5,ढाई:2.5 };
  // Also ordinary words ("de do"), so numbers only before sau/hazaar/lakh.
  const WEAK = { ek:1,do:2,teen:3,char:4,das:10,एक:1,दो:2,तीन:3,चार:4,दस:10 };
  const MULT = { hundred:100,sau:100,सौ:100,thousand:1000,hazaar:1000,hazar:1000,k:1000,हजार:1000,lakh:100000,lac:100000,लाख:100000 };
  const RUPEE = words('₹ rs inr rupee rupees rupaye rupay रुपये रुपए रुपया');
  const UNIT = words('day days din दिन litre liter litres kg gb baje');

  const clean = text => text.normalize('NFD').replace(/\u093C/g, '').toLowerCase()
    .replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d))
    .replace(/(\d),(?=\d)/g, '$1').replace(/₹/g, ' ₹ ')
    .replace(/(\d)(?=(k|rs)\b)/g, '$1 ').replace(/\brs\.?(?=\d)/g, 'rs ')
    .split(/[\s,!?;:।"()-]+|\.(?!\d)/).filter(Boolean);

  function amounts(t) {
    const out = [];
    let g = null;
    const flush = end => {
      if (!g) return;
      if (!UNIT.includes(t[end])) out.push({ value: g.total + g.cur, money: RUPEE.includes(t[g.start - 1]) || RUPEE.includes(t[end]) });
      g = null;
    };
    t.forEach((w, i) => {
      const n = /^\d+(\.\d+)?$/.test(w) ? Number(w) : NUM[w] ?? (MULT[t[i + 1]] ? WEAK[w] : undefined);
      if (n !== undefined) {
        if (g && g.last !== 'mult' && !(g.last >= 20 && g.last % 10 === 0 && n < 10)) flush(i);
        g ??= { total: 0, cur: 0, start: i };
        g.cur += n; g.last = n;
      } else if (MULT[w] && (g || w !== 'k')) {
        g ??= { total: 0, cur: 0, start: i };
        if (MULT[w] === 100) g.cur = (g.cur || 1) * 100;
        else { g.total += (g.cur || 1) * MULT[w]; g.cur = 0; }
        g.last = 'mult';
      } else flush(i);
    });
    flush(t.length);
    return out;
  }

  const localDate = (daysAgo = 0) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  };

  function parse(text) {
    const t = clean(text);
    const has = list => list.some(w => t.includes(w));
    const found = amounts(t);
    const best = found.find(a => a.money) || [...found].sort((a, b) => b.value - a.value)[0];
    const type = has(GOT) ? 'income' : has(SPENT) ? 'expense' : has(INCOME_NOUNS) ? 'income' : 'expense';
    let category = 'Other', item = '';
    for (const [name, keys] of CATEGORIES) {
      const hit = t.find(w => keys.includes(w));
      if (hit) { category = name; item = hit; break; }
    }
    const ago = text.match(/(\d+)\s*(days? ago|din pehle|दिन पहले)/i);
    const days = ago ? Number(ago[1])
      : has(words('parso parson परसों')) || /day before yesterday/i.test(text) ? 2
      : has(words('yesterday kal कल')) ? 1 : 0;
    const at = t.indexOf('at');
    const merchant = t.find(w => MERCHANTS.includes(w)) || (at >= 0 && !/^\d/.test(t[at + 1] || '') ? t[at + 1] || '' : '');
    if (type === 'income') category = category === 'Salary' ? 'Salary' : t.includes('bonus') || t.includes('बोनस') ? 'Bonus' : 'Other income';
    else if (category === 'Salary') category = 'Other';
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    return {
      type, category, amount: best ? best.value : null, date: localDate(days),
      title: cap(item || (type === 'income' ? 'income' : 'expense')),
      merchant: cap(merchant), heard: text.trim(),
      notes: [cap(item), merchant && merchant !== item ? cap(merchant) : ''].filter(Boolean).join(', ').slice(0, 60), unsure: found.length > 1,
    };
  }

  const CSS = `
.pv-open{width:100%;flex-shrink:0}
.pv{box-sizing:border-box;width:min(440px,100%);max-height:90dvh;margin:auto auto 0;border:0;border-radius:24px 24px 0 0;padding:20px 20px calc(20px + env(safe-area-inset-bottom));background:var(--bg);color:var(--ink);text-align:center}
.pv::backdrop{background:#0009}
.pv button,.pv input,.pv select{font:inherit;padding:10px 14px;border-radius:12px;border:1px solid #8886;background:transparent;color:inherit}
.pv .pv-main{background:#0f8f7a;color:#fff;border-color:#0f8f7a}
.pv label{display:grid;gap:4px;text-align:left;margin:8px 0}
.pv-row{display:flex;gap:8px;justify-content:center;margin-top:14px;flex-wrap:wrap}
.pv-mic{width:84px;height:84px;margin:20px auto;border-radius:50%;background:#0f8f7a;display:grid;place-items:center;font-size:34px;animation:pv-pulse 1.4s infinite}
.pv-wave{display:flex;gap:5px;height:36px;justify-content:center;align-items:center}
.pv-wave i{width:5px;height:100%;border-radius:3px;background:#0f8f7a;animation:pv-wave .9s ease-in-out infinite}
.pv-amt{font-size:40px;font-weight:700;margin:6px}
.pv-ok{width:80px;height:80px;margin:20px auto;border-radius:50%;background:#0f8f7a;color:#fff;font-size:44px;line-height:80px;animation:pv-pop .45s cubic-bezier(.2,1.6,.4,1)}
@keyframes pv-pulse{0%{box-shadow:0 0 0 0 #0f8f7a88}100%{box-shadow:0 0 0 22px #0f8f7a00}}
@keyframes pv-wave{0%,100%{transform:scaleY(.2)}50%{transform:scaleY(1)}}
@keyframes pv-pop{from{transform:scale(0)}}
@media (prefers-reduced-motion:reduce){.pv *{animation:none!important}}`;

  function el(tag, props = {}, ...kids) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  }
  const button = (label, onclick, className = '') => el('button', { type: 'button', textContent: label, onclick, className });

  function init({ save, anchor, categoriesFor }) {
    if (typeof save !== 'function') throw new Error('PaisaVoice.init needs a save(entry) function');
    anchor ??= [...document.querySelectorAll('button,a')].find(b => /add expense/i.test(b.textContent));
    if (!anchor) throw new Error('PaisaVoice: Add expense button not found, pass { anchor }');
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    let rec = null, lang = 'en-IN';
    const dialog = el('dialog', { className: 'pv' });
    dialog.setAttribute('aria-label', 'Voice entry');
    const show = (...nodes) => dialog.replaceChildren(...nodes);
    const stop = () => {
      if (!rec) return;
      rec.onresult = rec.onerror = rec.onend = null;
      rec.abort(); rec = null;
    };
    const close = () => dialog.close();
    dialog.addEventListener('close', stop);

    function ask(message, text = '') {
      stop();
      const input = el('input', { value: text, placeholder: 'Spent 250 on petrol' });
      show(el('p', { textContent: message }), el('label', {}, 'Type it instead', input),
        el('div', { className: 'pv-row' }, button('Cancel', close),
          ...(Recognition ? [button('Speak again', listen)] : []),
          button('Continue', () => input.value.trim() && confirm(parse(input.value)), 'pv-main')));
    }

    function listen() {
      stop();
      if (!Recognition) return ask('This browser can’t take voice input.');
      const heard = el('p', { textContent: 'Listening…' });
      heard.setAttribute('aria-live', 'polite');
      const wave = el('div', { className: 'pv-wave' }, ...[0, 1, 2, 3, 4, 5, 6].map(i => {
        const bar = el('i'); bar.style.animationDelay = `${-i * 0.13}s`; return bar;
      }));
      const toggle = button(lang === 'en-IN' ? 'Switch to हिन्दी' : 'Switch to English / Hinglish', () => {
        lang = lang === 'en-IN' ? 'hi-IN' : 'en-IN'; listen();
      });
      let text = '', error = '';
      show(el('div', { className: 'pv-mic', textContent: '🎤' }), wave, heard,
        el('div', { className: 'pv-row' }, toggle, button('Done', () => rec?.stop(), 'pv-main'), button('Cancel', close)));
      rec = new Recognition();
      Object.assign(rec, { lang, interimResults: true });
      rec.onresult = e => { text = [...e.results].map(r => r[0].transcript).join(' '); heard.textContent = text; };
      rec.onerror = e => { error = e.error; };
      rec.onend = () => {
        if (error === 'not-allowed') ask('Microphone is blocked. Allow it in your browser’s site settings.');
        else if (error === 'network') ask('Voice recognition needs an internet connection.', text);
        else if (text) confirm(parse(text));
        else ask('Didn’t catch that.');
      };
      try { rec.start(); } catch { ask('Couldn’t start the microphone.'); }
    }

    function confirm(entry, editing = !entry.amount) {
      stop();
      const field = (label, key, props = {}, options) => {
        const input = options
          ? el('select', {}, ...options.map(o => el('option', { value: o, textContent: o })))
          : el('input', props);
        input.value = entry[key] ?? '';
        input.onchange = () => {
          entry[key] = key === 'amount' ? Number(input.value) : input.value;
          if (key === 'type') confirm(entry, true);
        };
        return el('label', {}, label, input);
      };
      const categories = categoriesFor(entry.type);
      if (!categories.includes(entry.category)) entry.category = categories.includes('Other') ? 'Other' : categories.at(-1);
      const kind = entry.type === 'income' ? 'Income' : 'Expense';
      const day = entry.date === localDate() ? 'Today' : entry.date === localDate(1) ? 'Yesterday' : entry.date;
      const body = editing ? [
        field('Type', 'type', {}, ['expense', 'income']),
        field('Amount (₹)', 'amount', { type: 'number', min: '0.01', step: 'any' }),
        field('Category', 'category', {}, categories),
        field('Date', 'date', { type: 'date', max: localDate() }),
        field('Note', 'notes', { maxLength: 60 }),
      ] : [
        el('p', { textContent: entry.title }),
        el('p', { className: 'pv-amt', textContent: `₹${entry.amount.toLocaleString('en-IN')}` }),
        el('p', { textContent: [day, entry.category, entry.merchant].filter(Boolean).join(', ') }),
        el('p', { textContent: `Heard: “${entry.heard}”` }),
        ...(entry.unsure ? [el('p', { textContent: 'I heard more than one number. Check the amount.' })] : []),
      ];
      const status = el('p', { role: 'alert' });
      const ok = button('Confirm', async () => {
        if (!(entry.amount > 0) || !entry.date) { status.textContent = 'Enter an amount and a date.'; return; }
        ok.disabled = true;
        try {
          await save(entry);
          const done = el('div', {}, el('div', { className: 'pv-ok', textContent: '✓' }), el('p', { textContent: `${kind} saved` }));
          show(done);
          setTimeout(() => done.isConnected && close(), 1500);
        } catch (err) {
          console.error(err);
          ok.disabled = false;
          status.textContent = 'Not saved. Try again.';
        }
      }, 'pv-main');
      show(el('h2', { textContent: `Add ${kind}?` }), ...body, status,
        el('div', { className: 'pv-row' }, button('Cancel', close),
          ...(editing ? [] : [button('Edit', () => confirm(entry, true))]), ok));
    }

    const open = button('🎤 Speak an expense or income', () => { dialog.showModal(); listen(); }, 'wide pv-open');
    document.head.append(el('style', { textContent: CSS }));
    document.body.append(dialog);
    // Placed below the action row so the existing button layout stays as is.
    anchor.parentElement.after(open);
  }

  const api = { init, parse };
  if (typeof window !== 'undefined') window.PaisaVoice = api;

  // PaisaPal wiring: items, save, render, INCOME and ICONS come from app.js.
  if (typeof document !== 'undefined') init({
    anchor: document.getElementById('qa-exp'),
    categoriesFor: type => Object.keys(ICONS).filter(c => INCOME.includes(c) === (type === 'income')),
    save: ({ type, amount, category, date, notes }) => {
      const id = Date.now();
      items.push({ id, type, amount: Math.round(amount * 100) / 100, category, date, note: notes.trim() });
      save();
      // app.js save() alerts instead of throwing, so verify the write.
      if (!(localStorage.getItem(KEY) || '').includes(`"id":${id}`)) {
        items = items.filter(x => x.id !== id);
        throw new Error('Storage write failed');
      }
      render();
    },
  });
  if (typeof module !== 'undefined') module.exports = api;
})();
