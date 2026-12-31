/* The interactive parts of the portfolio. Everything runs in the browser; no server is called. */

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- logic ---------- */

/* Idempotency, following Conduit AI's flow: look for an earlier answer, do the work,
   then insert the billing row. The insert is the only step that must be atomic.
   In PostgreSQL that is a partial unique index on (org_id, idempotency_key); here it is
   a Map check with no await inside it, so nothing can run between check and write. */
class Gateway {
  constructor(work) {
    this.work = work;
    this.rows = [];         // the billing ledger
    this.byKey = new Map(); // stands in for the unique index
  }
  insertRow(key, answer) {
    if (key !== null && this.byKey.has(key)) return false; // unique violation
    this.rows.push({ key, answer });
    if (key !== null) this.byKey.set(key, answer);
    return true;
  }
  async handle(key) {
    if (key !== null && this.byKey.has(key)) return { answer: this.byKey.get(key), billed: false };
    const answer = await this.work();
    const billed = this.insertRow(key, answer);
    return { answer: billed ? answer : this.byKey.get(key), billed };
  }
}

/* A new random key and IV every time, so the same text never encrypts to the same bytes. */
async function encrypt(text) {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const out = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
  return Array.from(new Uint8Array(out), b => b.toString(16).padStart(2, '0')).join(' ');
}

/* ---------- page ---------- */

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };

  /* Conduit: ten retries of one payment */
  $('pay').onclick = async () => {
    const boxes = [...$('reqs').children], safe = $('safe').checked;
    const gw = new Gateway(() => sleep(120));
    const show = () => { $('bill').textContent = gw.rows.length; $('billWord').textContent = gw.rows.length === 1 ? 'charge' : 'charges'; };
    $('pay').disabled = $('safe').disabled = true;
    boxes.forEach(b => { b.className = ''; });
    show();
    $('payMsg').textContent = 'Retrying...';
    await Promise.all(boxes.map(async (box, i) => {
      await sleep(i * 220); // each retry comes after the last answer, so Conduit can replay it
      box.className = 'sent';
      const r = await gw.handle(safe ? 'payment-1' : null);
      box.className = r.billed ? 'paid' : 'dup';
      show();
    }));
    $('payMsg').textContent = safe
      ? '10 requests arrived and you paid once. Now switch Conduit off.'
      : 'Without it, you paid 10 times for one thing.';
    $('pay').disabled = $('safe').disabled = false;
  };

  /* CipherVault: encrypt as you type */
  let latest = 0;
  async function showHex() {
    const mine = ++latest;
    if (!globalThis.crypto || !crypto.subtle) { $('hex').textContent = 'This browser blocks encryption on this page.'; return; }
    const hex = await encrypt($('secret').value);
    if (mine === latest) $('hex').textContent = hex; // ignore results that arrive out of order
  }
  $('secret').oninput = showHex;
  showHex();

  /* Infracore: the 6,000ms bar really takes 6 seconds */
  $('raceBtn').onclick = async () => {
    const race = $('race'), start = performance.now();
    $('raceBtn').disabled = true;
    race.className = 'race reset';
    race.getBoundingClientRect(); // apply the reset before starting
    race.className = 'race go';
    $('t2').textContent = '~40ms';
    while (performance.now() - start < 6000) {
      $('t1').textContent = Math.round(performance.now() - start).toLocaleString('en-US') + 'ms';
      await sleep(60);
    }
    $('t1').textContent = '6,000ms';
    $('raceBtn').disabled = false;
  };

  /* Clock in Pune */
  const tick = () => {
    const t = new Date().toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
    $('clock').textContent = `It's ${t} for me in Pune.`;
  };
  tick();
  setInterval(tick, 15000);

  /* Theme */
  $('theme').onclick = () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    save('theme', next);
  };

  /* Quick menu */
  const jump = $('jump'), items = [...$('found').children];
  const visible = () => items.filter(li => !li.hidden);
  const mark = n => items.forEach(li => li.firstElementChild.classList.toggle('on', li === visible()[n]));
  let at = 0;
  const filter = () => {
    const q = $('find').value.trim().toLowerCase();
    items.forEach(li => { li.hidden = !li.textContent.toLowerCase().includes(q); });
    mark(at = 0);
  };
  const openMenu = () => { if (!jump.open) { $('find').value = ''; filter(); jump.showModal(); } };
  $('menu').onclick = openMenu;
  $('find').oninput = filter;
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openMenu(); }
  });
  $('find').onkeydown = e => {
    const n = visible().length;
    if (!n) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); mark(at = (at + 1) % n); }
    if (e.key === 'ArrowUp') { e.preventDefault(); mark(at = (at + n - 1) % n); }
    if (e.key === 'Enter') { e.preventDefault(); visible()[at].firstElementChild.click(); }
  };
  jump.onclick = e => { if (e.target === jump || e.target.closest('a')) jump.close(); };
}
