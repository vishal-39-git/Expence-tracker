// Paste a bank or UPI message; it goes to Pending for approval
const tools = document.createElement('div');
tools.className = 'two tools';
$('salary').after(tools);
const toolButton = (text, run) => { const b = document.createElement('button'); b.className = 'wide'; b.textContent = text; b.onclick = run; tools.append(b); };
const popup = html => { const d = document.createElement('dialog'); d.className = 'pop'; d.innerHTML = html; document.body.append(d); d.querySelector('.close').onclick = () => d.close(); return d; };
const smsBox = popup('<h2>Add from message</h2><textarea rows="4" placeholder="Paste your bank or UPI message here"></textarea><button class="wide go">Read message</button><button class="wide close">Cancel</button>');
toolButton('Paste bank SMS', () => smsBox.showModal());
smsBox.querySelector('.go').onclick = () => {
  const text = smsBox.querySelector('textarea'), before = queue.length;
  if (!text.value.trim()) return text.focus();
  detect(text.value);
  if (queue.length > before) { text.value = ''; smsBox.close(); $('inbox').click(); }
};
