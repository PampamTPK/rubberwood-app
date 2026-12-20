/* บัญชีไม้ยาง — บัญชีรายวันสำหรับธุรกิจรับซื้อไม้ยางเหมาแปลง
 * ข้อมูลทั้งหมดเก็บในเครื่อง (IndexedDB) ไม่ส่งออกไปที่ไหน
 */
'use strict';

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 });
const r2 = (n) => Math.round((n || 0) * 100) / 100;
const money = (n) => nf.format(Math.abs(r2(n))) + ' บาท';
const fmt = (n) => nf.format(r2(n));
const tons = (n) => nf.format(Math.round((n || 0) * 1000) / 1000) + ' ตัน';
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoOf(new Date());
const parseISO = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return isoOf(d); };
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const TH_MONTHS_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const TH_DAYS_FULL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const thDate = (iso) => { const d = parseISO(iso); return `${d.getDate()} ${TH_MONTHS[d.getMonth()]} ${String(d.getFullYear() + 543).slice(2)}`; };
const thDayLong = (iso) => { const d = parseISO(iso); return `วัน${TH_DAYS_FULL[d.getDay()]} ${d.getDate()} ${TH_MONTHS[d.getMonth()]}`; };
const monthLabel = (ym) => { const [y, m] = ym.split('-').map(Number); return `${TH_MONTHS_FULL[m - 1]} ${y + 543}`; };
const ymOf = (iso) => iso.slice(0, 7);
const shiftYM = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/[,฿\s]/g, '')); return isFinite(n) ? n : 0; };
const sum = (arr, f) => arr.reduce((a, x) => a + (f ? f(x) : x), 0);
const Cap = window.Capacitor;
const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const plugin = (name) => (isNative && Cap.Plugins ? Cap.Plugins[name] : null);

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 2400);
}

// ---------- storage (IndexedDB) ----------
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('rubberwood', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('files'); };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode); const s = t.objectStore(store);
      const req = fn(s); t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error);
    });
  },
  get(store, key) { return this.tx(store, 'readonly', (s) => s.get(key)); },
  put(store, key, val) { return this.tx(store, 'readwrite', (s) => s.put(val, key)); },
  del(store, key) { return this.tx(store, 'readwrite', (s) => s.delete(key)); },
  keys(store) { return this.tx(store, 'readonly', (s) => s.getAllKeys()); },
  clear(store) { return this.tx(store, 'readwrite', (s) => s.clear()); },
};

const freshState = () => ({
  v: 1, plots: [], sales: [], expenses: [], workers: [], wages: [], workerPays: [], mills: [],
  settings: { curPlotId: null, lastMillId: null }, lastBackup: null,
});
let S = freshState();

async function load() {
  await DB.open();
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* ignore */ }
  const saved = await DB.get('kv', 'state');
  if (saved) { S = Object.assign(freshState(), saved); S.settings = { ...freshState().settings, ...(saved.settings || {}) }; }
}
async function save() { await DB.put('kv', 'state', S); }

// ---------- domain ----------
const KINDS = { log: { name: 'ไม้ท่อน', e: '🪵' }, fire: { name: 'ไม้ฟืน', e: '🔥' } };
const CATS = {
  fuel: { name: 'ค่าน้ำมัน', e: '⛽' },
  repair: { name: 'ซ่อมรถ-เลื่อย', e: '🔧' },
  owner: { name: 'จ่ายเจ้าของสวน', e: '🤝' },
  other: { name: 'อื่นๆ', e: '📝' },
};
const STATUSES = {
  look: 'ไปดูแปลง', nego: 'กำลังต่อรอง', deposit: 'มัดจำแล้ว', cutting: 'กำลังตัด', done: 'ตัดเสร็จ', closed: 'ปิดบัญชีแล้ว', nobuy: 'ไม่ซื้อ',
};
const STATUS_ORDER = ['cutting', 'deposit', 'nego', 'look', 'done', 'closed', 'nobuy'];

const plotById = (id) => S.plots.find((p) => p.id === id);
const plotName = (id) => plotById(id)?.name || 'ไม่ระบุแปลง';
const openPlots = () => S.plots.filter((p) => !['closed', 'nobuy'].includes(p.status));
const curPlot = () => { const p = plotById(S.settings.curPlotId); return p && p.status !== 'closed' && p.status !== 'nobuy' ? p : null; };
const millById = (id) => S.mills.find((m) => m.id === id);
const millName = (id) => millById(id)?.name || '';
const workerById = (id) => S.workers.find((w) => w.id === id);
const workerName = (id) => workerById(id)?.name || '?';
const activeWorkers = () => S.workers.filter((w) => !w.archived).sort((a, b) => a.name.localeCompare(b.name, 'th'));

// Daily totals. Wages count on the day worked; money handed to workers does not (it settles the wage balance).
// Paying the plot owner is the cost of buying the plot: counted in the plot's profit, not in the day's.
function dayTotals(pred) {
  const sales = S.sales.filter((x) => pred(x.date));
  const exps = S.expenses.filter((x) => pred(x.date));
  const wages = S.wages.filter((x) => pred(x.date));
  const sold = sum(sales, (x) => x.amount);
  const wageSum = sum(wages, (x) => x.amount);
  const runExp = sum(exps.filter((x) => x.cat !== 'owner'), (x) => x.amount);
  const ownerPaid = sum(exps.filter((x) => x.cat === 'owner'), (x) => x.amount);
  const spent = wageSum + runExp;
  return { sales, exps, wages, sold, wageSum, runExp, ownerPaid, spent, net: sold - spent };
}
// Worker balance: >0 = we still owe them, <0 = they took money in advance.
function workerBalance(wid) {
  return sum(S.wages.filter((x) => x.workerId === wid), (x) => x.amount) - sum(S.workerPays.filter((x) => x.workerId === wid), (x) => x.amount);
}
function balanceText(w, b = workerBalance(w.id)) {
  if (Math.abs(b) < 0.005) return { cls: 'ok', text: 'เคลียร์แล้ว' };
  if (b > 0) return { cls: 'owe', text: `ยังค้างจ่าย ${money(b)}` };
  return { cls: 'adv', text: `เบิกไปก่อน ${money(-b)}` };
}
const unpaidSales = () => S.sales.filter((x) => !x.paid).sort((a, b) => a.date.localeCompare(b.date));
function lastPrice(millId, kind) {
  const m = millById(millId);
  if (m && num(m.price && m.price[kind])) return num(m.price[kind]);
  const last = [...S.sales].filter((x) => x.kind === kind && (!millId || x.millId === millId)).sort((a, b) => (b.date + b.t).localeCompare(a.date + a.t))[0];
  return last ? last.price : 0;
}
function plotStats(p) {
  const sales = S.sales.filter((x) => x.plotId === p.id);
  const exps = S.expenses.filter((x) => x.plotId === p.id);
  const wages = S.wages.filter((x) => x.plotId === p.id);
  const t = { log: 0, fire: 0 }, amt = { log: 0, fire: 0 };
  for (const s of sales) { t[s.kind] += s.tons; amt[s.kind] += s.amount; }
  const sold = amt.log + amt.fire;
  const ownerPaid = sum(exps.filter((x) => x.cat === 'owner'), (x) => x.amount);
  const byCat = {}; for (const c of Object.keys(CATS)) byCat[c] = sum(exps.filter((x) => x.cat === c), (x) => x.amount);
  const wageSum = sum(wages, (x) => x.amount);
  const price = num(p.price);
  const buyCost = Math.max(price, ownerPaid);
  const runCost = wageSum + byCat.fuel + byCat.repair + byCat.other;
  const days = new Set(wages.map((x) => x.date)).size;
  return { t, amt, sold, ownerPaid, byCat, wageSum, price, buyCost, runCost, profit: sold - buyCost - runCost, owed: Math.max(0, price - ownerPaid), days };
}
const estTons = (e) => {
  if (!e) return { log: 0, fire: 0 };
  const n = num(e.count);
  return { log: n * num(e.perLog), fire: n * num(e.perFire) };
};
function estimateCalc(e) {
  const t = estTons(e);
  const revenue = t.log * num(e.priceLog) + t.fire * num(e.priceFire);
  const cost = num(e.days) * num(e.wage) + num(e.fuel);
  return { t, revenue, cost, maxOffer: revenue - cost - num(e.target) };
}

// ---------- photos ----------
function compressImage(file, maxSide = 1400, q = 0.72) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', q));
    };
    img.onerror = (e) => { URL.revokeObjectURL(url); rej(e); };
    img.src = url;
  });
}
// A photo picker block. Returns html; call bindPhoto(root, holder) after mount. holder.photo = data URL or file key.
function photoBlock(label) {
  return `<label class="photo-btn" id="photoBtn"><span id="photoPrev">📷</span><span id="photoLbl">${esc(label)}</span>
    <input type="file" accept="image/*" capture="environment" id="photoIn" hidden></label>`;
}
async function bindPhoto(root, holder) {
  const show = async () => {
    if (!holder.photo) return;
    const src = holder.photo.startsWith('data:') ? holder.photo : await DB.get('files', holder.photo);
    if (src) { $('#photoPrev', root).innerHTML = `<img src="${src}" alt="">`; $('#photoLbl', root).textContent = 'แตะเพื่อเปลี่ยนรูป'; }
  };
  await show();
  $('#photoIn', root).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { holder.photo = await compressImage(f); holder.photoChanged = true; await show(); } catch { toast('เปิดรูปไม่ได้'); }
  };
}
async function storePhoto(rec, holder) {
  if (!holder.photoChanged) return;
  const key = rec.photo || 'p_' + uid();
  await DB.put('files', key, holder.photo); rec.photo = key;
}
async function dropPhoto(rec) { if (rec && rec.photo) { try { await DB.del('files', rec.photo); } catch { /* ignore */ } } }
async function viewPhoto(key) {
  const src = await DB.get('files', key); if (!src) return toast('ไม่พบรูป');
  swapSheet(() => openSheet(`<h2>รูป<button class="x" data-close>×</button></h2><img class="photo-full" src="${src}" alt="">`));
}

// ---------- share / files ----------
const dataURLtoBlob = (u) => { const [h, b] = u.split(','); const mime = h.match(/:(.*?);/)[1]; const bin = atob(b); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: mime }); };
async function shareFile(name, text, mime) {
  try {
    const FS = plugin('Filesystem'), Share = plugin('Share');
    if (FS && Share) {
      const r = await FS.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
      await Share.share({ title: name, url: r.uri, dialogTitle: 'ส่ง/บันทึกไฟล์' });
      return true;
    }
    const file = new File([new Blob([text], { type: mime })], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return true;
  } catch (e) {
    if (e && e.name === 'AbortError') return false;
    console.error(e); toast('ส่งไฟล์ไม่สำเร็จ'); return false;
  }
}

// ---------- sheet (bottom modal) with Android back support ----------
let sheetOpen = false;
function openSheet(html, onMount) {
  $('#sheetBody').innerHTML = html;
  $('#sheetWrap').hidden = false;
  $('.sheet').scrollTop = 0;
  if (!sheetOpen) { history.pushState({ sheet: true }, ''); sheetOpen = true; }
  document.body.style.overflow = 'hidden';
  onMount && onMount($('#sheetBody'));
}
function closeSheet() { if (sheetOpen) history.back(); }
function swapSheet(fn) { if (!sheetOpen) return fn(); closeSheet(); setTimeout(fn, 80); }
window.addEventListener('popstate', () => {
  if (sheetOpen) {
    sheetOpen = false; $('#sheetWrap').hidden = true; $('#sheetBody').innerHTML = ''; document.body.style.overflow = '';
  }
});
$('#sheetWrap').addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
async function done(msg) { await save(); closeSheet(); setTimeout(refresh, 90); if (msg) toast(msg); }
const ask = (msg) => window.confirm(msg);

// ---------- router ----------
let viewDate = todayISO();
let viewMonth = ymOf(todayISO());
const routes = { '': viewHome, summary: viewSummary, plots: viewPlots, plot: viewPlot, settings: viewSettings, workers: viewWorkers, worker: viewWorker, mills: viewMills };
const TAB_OF = { '': 'home', summary: 'summary', plots: 'plots', plot: 'plots', workers: 'home', worker: 'home' };
function render(keepScroll = false) {
  const [, name = '', arg] = location.hash.replace(/^#/, '').split('/');
  const fn = routes[name] || viewHome;
  $$('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === TAB_OF[name]));
  const sub = ['plot', 'settings', 'workers', 'worker', 'mills'].includes(name);
  $('#backBtn').hidden = !sub;
  $('#gearBtn').hidden = sub;
  const showActions = ['', 'summary'].includes(name);
  $('#actionbar').hidden = !showActions; document.body.classList.toggle('no-actions', !showActions);
  $('#topAction').innerHTML = '';
  const y = window.scrollY;
  fn(arg && decodeURIComponent(arg));
  window.scrollTo(0, keepScroll ? y : 0);
}
const refresh = () => render(true);
window.addEventListener('hashchange', () => render());
$('#backBtn').addEventListener('click', () => (history.length > 1 ? history.back() : (location.hash = '#/')));
$('#sellBtn').addEventListener('click', () => saleSheet());
$('#payBtn').addEventListener('click', () => payMenu());
const setTitle = (t) => ($('#title').textContent = t);
const view = (html) => ($('#view').innerHTML = html);

// ---------- วันนี้ (home) ----------
function viewHome() {
  setTitle('บัญชีไม้ยาง');
  const today = todayISO();
  if (viewDate > today) viewDate = today;
  const d = viewDate, T = dayTotals((x) => x === d);
  const isToday = d === today;
  const cp = curPlot();
  const tonsBy = (k) => sum(T.sales.filter((x) => x.kind === k), (x) => x.tons);
  const netCls = !T.sales.length && !T.spent ? 'zero' : T.net >= 0 ? 'pos' : 'neg';
  const netLabel = netCls === 'zero' ? `${isToday ? 'วันนี้' : 'วันนั้น'}ยังไม่มีรายการ` : T.net >= 0 ? `${isToday ? 'วันนี้' : 'วันนั้น'}เหลือ: กำไร` : `${isToday ? 'วันนี้' : 'วันนั้น'}: ขาดทุน`;
  const wagesToday = T.wages.length;
  const owe = sum(activeWorkers().map((w) => workerBalance(w.id)).filter((b) => b > 0));
  const adv = -sum(S.workers.map((w) => workerBalance(w.id)).filter((b) => b < 0));
  const unpaid = unpaidSales();

  // entries of the day, newest first
  const items = [];
  for (const s of T.sales) items.push({ t: s.t || '', html: saleRow(s) });
  if (T.wages.length) items.push({ t: T.wages.reduce((a, w) => (w.t > a ? w.t : a), ''), html: `<div class="row" data-wage="${d}"><span class="ic">👷</span><div class="grow"><div class="t">ค่าแรงลูกน้อง ${T.wages.length} คน</div><div class="s">${esc(T.wages.map((w) => workerName(w.workerId)).join(', '))}</div></div><span class="am out">−${fmt(T.wageSum)}</span></div>` });
  for (const e of T.exps) items.push({ t: e.t || '', html: expRow(e) });
  for (const p of S.workerPays.filter((x) => x.date === d)) items.push({ t: p.t || '', html: `<div class="row" data-wpay="${p.id}"><span class="ic">💵</span><div class="grow"><div class="t">ให้เงิน${esc(workerName(p.workerId))}</div><div class="s">หักจากค่าแรง ไม่นับเป็นรายจ่ายซ้ำ</div></div><span class="am muted">${fmt(p.amount)}</span></div>` });
  items.sort((a, b) => b.t.localeCompare(a.t));

  view(`
    <div class="datenav">
      <button id="prevDay" aria-label="วันก่อน">◀</button>
      <div class="d">${thDayLong(d)} ${parseISO(d).getFullYear() + 543}${isToday ? '<small>วันนี้</small>' : '<small><a class="today-link" id="goToday">กลับไปวันนี้</a></small>'}</div>
      <button id="nextDay" aria-label="วันถัดไป" ${isToday ? 'disabled' : ''}>▶</button>
    </div>
    ${cp ? `<div class="notice info" id="plotPick"><span>🌳</span><span class="grow">กำลังตัด: <b>${esc(cp.name)}</b></span><span class="chev">›</span></div>`
    : `<div class="notice owe" id="plotPick"><span>🌳</span><span class="grow">ยังไม่ได้เลือกแปลงที่กำลังตัด แตะเพื่อเลือก</span><span class="chev">›</span></div>`}
    <div class="money in"><div class="lb">ขายได้</div><div class="am">${money(T.sold)}</div>
      ${T.sales.length ? `<div class="sub">${['log', 'fire'].filter((k) => tonsBy(k)).map((k) => `${KINDS[k].name} ${tons(tonsBy(k))}`).join(' · ')}</div>` : ''}</div>
    <div class="money out"><div class="lb">จ่ายไป</div><div class="am">${money(T.spent)}</div>
      ${T.spent ? `<div class="sub">${[T.wageSum ? `ค่าแรง ${fmt(T.wageSum)}` : '', T.runExp ? `อื่นๆ ${fmt(T.runExp)}` : ''].filter(Boolean).join(' · ')}</div>` : ''}</div>
    <div class="money net ${netCls}"><div class="lb">${netLabel}</div><div class="am">${netCls === 'zero' ? '0 บาท' : money(T.net)}</div></div>
    ${unpaid.length ? `<div class="notice owe" id="unpaidBtn"><span>⏳</span><span class="grow">โรงงานยังไม่จ่าย ${unpaid.length} เที่ยว<br><b>${money(sum(unpaid, (x) => x.amount))}</b></span><span class="chev">›</span></div>` : ''}
    <div class="workers-bar" id="workersBtn"><span class="ic">👷</span><div class="grow">
      <div class="t">ลูกน้อง${wagesToday ? ` · ${isToday ? 'วันนี้' : 'วันนั้น'}ลงค่าแรงแล้ว ${wagesToday} คน` : ''}</div>
      <div class="s">${!S.workers.length ? 'แตะเพื่อเพิ่มรายชื่อลูกน้อง' : [owe ? `ค้างจ่ายรวม ${money(owe)}` : '', adv ? `เบิกไปก่อนรวม ${money(adv)}` : ''].filter(Boolean).join(' · ') || 'ไม่มียอดค้าง'}</div>
    </div><span class="chev">›</span></div>
    <div class="sec">รายการ${isToday ? 'วันนี้' : 'วันนั้น'}</div>
    <div class="list">${items.length ? items.map((x) => x.html).join('') : `<div class="empty">ยังไม่มีรายการ<br>กดปุ่ม <b>ขายไม้</b> หรือ <b>จ่ายเงิน</b> ด้านล่าง</div>`}</div>
  `);
  $('#prevDay').onclick = () => { viewDate = addDays(viewDate, -1); render(); };
  $('#nextDay').onclick = () => { viewDate = addDays(viewDate, 1); render(); };
  const gt = $('#goToday'); if (gt) gt.onclick = () => { viewDate = todayISO(); render(); };
  $('#plotPick').onclick = () => curPlotSheet();
  $('#workersBtn').onclick = () => (location.hash = '#/workers');
  const ub = $('#unpaidBtn'); if (ub) ub.onclick = () => unpaidSheet();
  bindRows($('#view'));
}
function saleRow(s, showDate = false) {
  return `<div class="row" data-sale="${s.id}"><span class="ic">${KINDS[s.kind].e}</span><div class="grow">
    <div class="t">${KINDS[s.kind].name} ${tons(s.tons)} ${s.paid ? '' : '<span class="tag owe">ยังไม่ได้เงิน</span>'}</div>
    <div class="s">${showDate ? thDate(s.date) + ' · ' : ''}${esc([millName(s.millId), plotName(s.plotId)].filter(Boolean).join(' · '))}</div></div>
    <span class="am in">+${fmt(s.amount)}</span></div>`;
}
function expRow(e, showDate = false) {
  const c = CATS[e.cat];
  const owner = e.cat === 'owner';
  return `<div class="row" data-exp="${e.id}"><span class="ic">${c.e}</span><div class="grow">
    <div class="t">${c.name}${e.note ? ' · ' + esc(e.note) : ''}</div>
    <div class="s">${showDate ? thDate(e.date) + ' · ' : ''}${owner ? 'ค่าซื้อแปลง ' + esc(plotName(e.plotId)) + ' (คิดในกำไรของแปลง)' : esc(plotName(e.plotId))}</div></div>
    <span class="am ${owner ? 'muted' : 'out'}">${owner ? '' : '−'}${fmt(e.amount)}</span></div>`;
}
function bindRows(root) {
  $$('[data-sale]', root).forEach((el) => (el.onclick = () => saleSheet(S.sales.find((x) => x.id === el.dataset.sale))));
  $$('[data-exp]', root).forEach((el) => (el.onclick = () => { const e = S.expenses.find((x) => x.id === el.dataset.exp); expenseSheet(e.cat, e); }));
  $$('[data-wage]', root).forEach((el) => (el.onclick = () => wageSheet(el.dataset.wage)));
  $$('[data-wpay]', root).forEach((el) => (el.onclick = () => workerPaySheet(S.workerPays.find((x) => x.id === el.dataset.wpay))));
}

// ---------- shared pickers ----------
function plotChips(sel, { allowNone = true, plots = openPlots() } = {}) {
  const list = [...plots];
  const cur = plotById(sel); if (cur && !list.includes(cur)) list.unshift(cur);
  return `<div class="chips" id="plotChips">${list.map((p) => `<button type="button" class="chip ${p.id === sel ? 'on' : ''}" data-pid="${p.id}">${esc(p.name)}</button>`).join('')}
    ${allowNone ? `<button type="button" class="chip ${!sel ? 'on' : ''}" data-pid="">ไม่ระบุแปลง</button>` : ''}</div>`;
}
function bindChips(root, sel, onPick) {
  $$(sel, root).forEach((b) => (b.onclick = () => { $$(sel, root).forEach((x) => x.classList.remove('on')); b.classList.add('on'); onPick(b); }));
}
function dateField(val) {
  return `<div class="field"><label>วันที่</label><input class="input" type="date" id="fDate" value="${val}" max="${todayISO()}"></div>`;
}

// ---------- ขายไม้ ----------
function saleSheet(rec) {
  const h = rec ? { ...rec } : {
    kind: 'log', tons: '', price: '', plotId: curPlot()?.id || null, millId: millById(S.settings.lastMillId) ? S.settings.lastMillId : (S.mills[0]?.id || null),
    paid: true, date: viewDate, note: '', photo: null,
  };
  let priceTouched = !!rec;
  if (!rec) h.price = lastPrice(h.millId, h.kind) || '';
  const millsHtml = () => `${S.mills.map((m) => `<button type="button" class="chip ${m.id === h.millId ? 'on' : ''}" data-mid="${m.id}">${esc(m.name)}</button>`).join('')}<button type="button" class="chip" id="addMill">＋ เพิ่มโรงงาน</button>`;
  openSheet(`
    <h2>${rec ? 'แก้ไขรายการขาย' : '🪵 ขายไม้'}<button class="x" data-close>×</button></h2>
    <div class="choice-grid">
      ${Object.entries(KINDS).map(([k, v]) => `<button type="button" class="choice ${h.kind === k ? 'on' : ''}" data-kind="${k}"><span class="e">${v.e}</span>${v.name}</button>`).join('')}
    </div>
    <div class="field"><label>น้ำหนัก (ตัน) ตามใบชั่ง</label><input class="input big" id="fTons" inputmode="decimal" placeholder="0" value="${h.tons || ''}"></div>
    <div class="field"><label>ราคาต่อตัน (บาท)</label><input class="input" id="fPrice" inputmode="decimal" placeholder="0" value="${h.price || ''}"></div>
    <div class="result"><div class="lb">ได้เงิน</div><div class="am" id="fAmt">0 บาท</div></div>
    <div class="field"><label>ขายให้โรงงาน</label><div class="chips" id="millChips">${millsHtml()}</div></div>
    <div class="field"><label>ไม้จากแปลง</label>${plotChips(h.plotId)}</div>
    <div class="toggle" id="paidT"><button type="button" data-v="1" class="${h.paid ? 'on' : ''}">ได้เงินแล้ว</button><button type="button" data-v="0" class="${h.paid ? '' : 'on'}">ยังไม่ได้เงิน</button></div>
    ${photoBlock('ถ่ายรูปใบชั่ง (ไม่บังคับ)')}
    <div class="field"><label>หมายเหตุ (ไม่บังคับ)</label><input class="input" id="fNote" value="${esc(h.note)}"></div>
    ${dateField(h.date)}
    <button class="btn" id="saveBtn">บันทึก</button>
    ${rec ? '<button class="btn danger" id="delBtn">ลบรายการนี้</button>' : ''}
  `, (root) => {
    const amt = () => r2(num($('#fTons', root).value) * num($('#fPrice', root).value));
    const upd = () => { $('#fAmt', root).textContent = money(amt()); };
    const refillPrice = () => { if (!priceTouched) { const p = lastPrice(h.millId, h.kind); $('#fPrice', root).value = p || ''; upd(); } };
    upd();
    $('#fTons', root).oninput = upd;
    $('#fPrice', root).oninput = () => { priceTouched = true; upd(); };
    bindChips(root, '[data-kind]', (b) => { h.kind = b.dataset.kind; refillPrice(); });
    const bindMills = () => {
      bindChips(root, '[data-mid]', (b) => { h.millId = b.dataset.mid; refillPrice(); });
      $('#addMill', root).onclick = () => {
        const name = (prompt('ชื่อโรงงาน') || '').trim(); if (!name) return;
        const m = { id: uid(), name, phone: '', price: {} }; S.mills.push(m); h.millId = m.id;
        $('#millChips', root).innerHTML = millsHtml(); bindMills(); refillPrice();
      };
    };
    bindMills();
    bindChips(root, '[data-pid]', (b) => { h.plotId = b.dataset.pid || null; });
    bindChips(root, '#paidT button', (b) => { h.paid = b.dataset.v === '1'; });
    bindPhoto(root, h);
    $('#saveBtn', root).onclick = async () => {
      const t = num($('#fTons', root).value), p = num($('#fPrice', root).value);
      if (!t) { toast('กรอกน้ำหนักก่อน'); $('#fTons', root).focus(); return; }
      if (!p) { toast('กรอกราคาต่อตันก่อน'); $('#fPrice', root).focus(); return; }
      const r = rec || { id: uid(), t: new Date().toISOString() };
      Object.assign(r, { kind: h.kind, tons: t, price: p, amount: r2(t * p), plotId: h.plotId, millId: h.millId, paid: h.paid, note: $('#fNote', root).value.trim(), date: $('#fDate', root).value || viewDate });
      await storePhoto(r, h);
      if (!rec) S.sales.push(r);
      const m = millById(h.millId); if (m) { m.price = m.price || {}; m.price[h.kind] = p; S.settings.lastMillId = m.id; }
      await done(rec ? 'แก้ไขแล้ว' : `บันทึกแล้ว +${fmt(r.amount)} บาท`);
    };
    const del = $('#delBtn', root);
    if (del) del.onclick = async () => { if (!ask('ลบรายการขายนี้?')) return; await dropPhoto(rec); S.sales = S.sales.filter((x) => x !== rec); await done('ลบแล้ว'); };
  });
}

// ---------- จ่ายเงิน ----------
function payMenu() {
  openSheet(`
    <h2>− จ่ายเงิน<button class="x" data-close>×</button></h2>
    <div class="choice-grid">
      <button class="choice wide" data-go="wage"><span class="e">👷</span><span>ค่าแรงลูกน้อง<br><small>ติ๊กว่าใครมาทำงาน${viewDate === todayISO() ? 'วันนี้' : 'วันนั้น'}</small></span></button>
      <button class="choice wide" data-go="wpay"><span class="e">💵</span><span>ให้เงินลูกน้อง<br><small>เบิกก่อน หรือ จ่ายค่าแรงที่ค้าง</small></span></button>
      ${Object.entries(CATS).map(([k, c]) => `<button class="choice" data-go="${k}"><span class="e">${c.e}</span>${c.name}</button>`).join('')}
    </div>`, (root) => {
    $$('[data-go]', root).forEach((b) => (b.onclick = () => {
      const g = b.dataset.go;
      swapSheet(() => (g === 'wage' ? wageSheet(viewDate) : g === 'wpay' ? workerPaySheet() : expenseSheet(g)));
    }));
  });
}
function expenseSheet(cat, rec) {
  const c = CATS[cat];
  const owner = cat === 'owner';
  const defPlot = owner ? (curPlot()?.id || openPlots().find((p) => ['deposit', 'nego'].includes(p.status))?.id || null) : (curPlot()?.id || null);
  const h = rec ? { ...rec } : { amount: '', plotId: defPlot, note: '', date: viewDate, photo: null };
  const ownerInfo = () => {
    const p = plotById(h.plotId); if (!p) return 'เลือกแปลงที่จ่ายค่าซื้อ';
    const st = plotStats(p); const paidOther = st.ownerPaid - (rec && rec.plotId === p.id ? rec.amount : 0);
    return num(p.price) ? `ราคาตกลง ${money(p.price)} · จ่ายไปแล้ว ${money(paidOther)} · เหลือ ${money(Math.max(0, num(p.price) - paidOther))}` : `จ่ายไปแล้ว ${money(paidOther)} (ยังไม่ได้ใส่ราคาตกลง)`;
  };
  openSheet(`
    <h2>${c.e} ${rec ? 'แก้ไข' : ''}${c.name}<button class="x" data-close>×</button></h2>
    <div class="field"><label>จำนวนเงิน (บาท)</label><input class="input big" id="fAmt" inputmode="decimal" placeholder="0" value="${h.amount || ''}"></div>
    <div class="field"><label>${owner ? 'จ่ายค่าแปลง' : 'ของแปลง'}</label>${plotChips(h.plotId, { allowNone: !owner })}</div>
    ${owner ? `<p class="hint" id="ownerInfo">${ownerInfo()}</p>` : ''}
    <div class="field"><label>${owner ? 'หมายเหตุ เช่น มัดจำ, งวดที่ 2' : 'จ่ายค่าอะไร (ไม่บังคับ)'}</label><input class="input" id="fNote" value="${esc(h.note)}"></div>
    ${photoBlock('ถ่ายรูปใบเสร็จ (ไม่บังคับ)')}
    ${dateField(h.date)}
    <button class="btn" id="saveBtn">บันทึก</button>
    ${rec ? '<button class="btn danger" id="delBtn">ลบรายการนี้</button>' : ''}
  `, (root) => {
    bindChips(root, '[data-pid]', (b) => { h.plotId = b.dataset.pid || null; if (owner) $('#ownerInfo', root).textContent = ownerInfo(); });
    bindPhoto(root, h);
    $('#saveBtn', root).onclick = async () => {
      const a = num($('#fAmt', root).value);
      if (!a) { toast('กรอกจำนวนเงินก่อน'); $('#fAmt', root).focus(); return; }
      if (owner && !h.plotId) { toast('เลือกแปลงก่อน'); return; }
      const r = rec || { id: uid(), t: new Date().toISOString(), cat };
      Object.assign(r, { amount: a, plotId: h.plotId, note: $('#fNote', root).value.trim(), date: $('#fDate', root).value || viewDate });
      await storePhoto(r, h);
      if (!rec) S.expenses.push(r);
      if (owner) { const p = plotById(h.plotId); if (p && ['look', 'nego'].includes(p.status)) p.status = 'deposit'; }
      await done(rec ? 'แก้ไขแล้ว' : 'บันทึกแล้ว');
    };
    const del = $('#delBtn', root);
    if (del) del.onclick = async () => { if (!ask('ลบรายการนี้?')) return; await dropPhoto(rec); S.expenses = S.expenses.filter((x) => x !== rec); await done('ลบแล้ว'); };
  });
}

// ---------- ค่าแรงลูกน้อง (per day) ----------
function addWorkerPrompt() {
  const name = (prompt('ชื่อลูกน้อง') || '').trim(); if (!name) return null;
  const w = { id: uid(), name, phone: '', lastWage: 0, archived: false }; S.workers.push(w); return w;
}
function wageSheet(date) {
  const existing = S.wages.filter((x) => x.date === date);
  const sel = {}; for (const w of existing) sel[w.workerId] = w.amount;
  let plotId = existing[0]?.plotId ?? (curPlot()?.id || null);
  const rows = () => {
    const ws = activeWorkers();
    for (const id of Object.keys(sel)) { const w = workerById(id); if (w && w.archived && !ws.includes(w)) ws.push(w); }
    return ws.map((w) => {
      const on = w.id in sel;
      return `<div class="wrow ${on ? 'on' : ''}" data-w="${w.id}"><span class="ck">✓</span><span class="nm">${esc(w.name)}</span>
        <input class="input" inputmode="decimal" placeholder="ค่าแรง" value="${on ? sel[w.id] : (w.lastWage || '')}"></div>`;
    }).join('') || '<p class="empty">ยังไม่มีรายชื่อลูกน้อง กดเพิ่มด้านล่าง</p>';
  };
  openSheet(`
    <h2>👷 ค่าแรงลูกน้อง<button class="x" data-close>×</button></h2>
    <p class="hint">${thDayLong(date)} · ติ๊กคนที่มาทำงาน แล้วแก้ค่าแรงถ้าไม่เท่าครั้งก่อน</p>
    <div id="wRows">${rows()}</div>
    <button class="btn secondary small" id="addW">＋ เพิ่มลูกน้องใหม่</button>
    <div class="field mt"><label>ทำงานที่แปลง</label>${plotChips(plotId)}</div>
    <div class="result"><div class="lb">ค่าแรงรวม <span id="wCount"></span></div><div class="am" id="wTotal">0 บาท</div></div>
    <button class="btn" id="saveBtn">บันทึก</button>
  `, (root) => {
    const readRow = (el) => num($('input', el).value);
    const total = () => {
      let n = 0, t = 0;
      $$('.wrow', root).forEach((el) => { if (el.classList.contains('on')) { n++; t += readRow(el); } });
      $('#wTotal', root).textContent = money(t); $('#wCount', root).textContent = n ? `(${n} คน)` : '';
    };
    const bind = () => {
      $$('.wrow', root).forEach((el) => {
        const toggle = () => { el.classList.toggle('on'); total(); };
        $('.ck', el).onclick = toggle; $('.nm', el).onclick = toggle;
        $('input', el).oninput = () => { if (!el.classList.contains('on')) el.classList.add('on'); total(); };
      });
      total();
    };
    bind();
    $('#addW', root).onclick = () => {
      // keep what was typed
      $$('.wrow', root).forEach((el) => { if (el.classList.contains('on')) sel[el.dataset.w] = readRow(el); else delete sel[el.dataset.w]; });
      const w = addWorkerPrompt(); if (!w) return;
      sel[w.id] = '';
      $('#wRows', root).innerHTML = rows(); bind();
      $(`.wrow[data-w="${w.id}"] input`, root).focus();
    };
    bindChips(root, '[data-pid]', (b) => { plotId = b.dataset.pid || null; });
    $('#saveBtn', root).onclick = async () => {
      const picked = $$('.wrow.on', root).map((el) => ({ id: el.dataset.w, amount: readRow(el) }));
      const missing = picked.find((p) => !p.amount);
      if (missing) { toast(`กรอกค่าแรงของ${workerName(missing.id)}ก่อน`); return; }
      const t = new Date().toISOString();
      const keep = new Map(existing.map((x) => [x.workerId, x]));
      S.wages = S.wages.filter((x) => x.date !== date);
      for (const p of picked) {
        const old = keep.get(p.id);
        S.wages.push({ id: old?.id || uid(), t: old?.t || t, date, workerId: p.id, amount: p.amount, plotId });
        const w = workerById(p.id); if (w) w.lastWage = p.amount;
      }
      await done(picked.length ? `บันทึกค่าแรง ${picked.length} คนแล้ว` : 'ล้างค่าแรงของวันนี้แล้ว');
    };
  });
}

// ---------- ให้เงินลูกน้อง ----------
function workerPaySheet(rec, wid) {
  const h = rec ? { ...rec } : { workerId: wid || null, amount: '', note: '', date: viewDate };
  const pickStep = () => openSheet(`
    <h2>💵 ให้เงินลูกน้อง<button class="x" data-close>×</button></h2>
    <p class="hint">เลือกคนที่รับเงิน</p>
    <div class="list">${activeWorkers().map((w) => { const b = balanceText(w); return `<div class="row" data-pick="${w.id}"><span class="ic">👷</span><div class="grow"><div class="t">${esc(w.name)}</div></div><span class="tag ${b.cls}">${b.text}</span></div>`; }).join('') || '<div class="empty">ยังไม่มีรายชื่อลูกน้อง</div>'}</div>
    <button class="btn secondary" id="addW">＋ เพิ่มลูกน้องใหม่</button>
  `, (root) => {
    $$('[data-pick]', root).forEach((el) => (el.onclick = () => { h.workerId = el.dataset.pick; amountStep(); }));
    $('#addW', root).onclick = async () => { const w = addWorkerPrompt(); if (!w) return; await save(); h.workerId = w.id; amountStep(); };
  });
  const amountStep = () => {
    const w = workerById(h.workerId);
    const before = workerBalance(w.id) + (rec ? rec.amount : 0);
    openSheet(`
      <h2>💵 ${rec ? 'แก้ไข' : ''}ให้เงิน${esc(w.name)}<button class="x" data-close>×</button></h2>
      <p class="hint">ตอนนี้: <span class="tag ${balanceText(w, before).cls}">${balanceText(w, before).text}</span></p>
      <div class="field"><label>ให้เงิน (บาท)</label><input class="input big" id="fAmt" inputmode="decimal" placeholder="0" value="${h.amount || ''}"></div>
      ${before > 0 ? `<div class="chips"><button type="button" class="chip" id="payAll">จ่ายที่ค้างทั้งหมด ${fmt(before)}</button></div>` : ''}
      <div class="result"><div class="lb">หลังให้เงินนี้</div><div class="am" id="after" style="font-size:22px"></div></div>
      <div class="field"><label>หมายเหตุ (ไม่บังคับ)</label><input class="input" id="fNote" value="${esc(h.note)}"></div>
      ${dateField(h.date)}
      <button class="btn" id="saveBtn">บันทึก</button>
      ${rec ? '<button class="btn danger" id="delBtn">ลบรายการนี้</button>' : ''}
    `, (root) => {
      const upd = () => { const a = num($('#fAmt', root).value); $('#after', root).textContent = balanceText(w, before - a).text; };
      upd(); $('#fAmt', root).oninput = upd;
      const pa = $('#payAll', root); if (pa) pa.onclick = () => { $('#fAmt', root).value = r2(before); upd(); };
      $('#saveBtn', root).onclick = async () => {
        const a = num($('#fAmt', root).value);
        if (!a) { toast('กรอกจำนวนเงินก่อน'); return; }
        const r = rec || { id: uid(), t: new Date().toISOString() };
        Object.assign(r, { workerId: w.id, amount: a, note: $('#fNote', root).value.trim(), date: $('#fDate', root).value || viewDate });
        if (!rec) S.workerPays.push(r);
        await done(`บันทึกแล้ว · ${w.name} ${balanceText(w).text}`);
      };
      const del = $('#delBtn', root);
      if (del) del.onclick = async () => { if (!ask('ลบรายการนี้?')) return; S.workerPays = S.workerPays.filter((x) => x !== rec); await done('ลบแล้ว'); };
    });
  };
  if (h.workerId && workerById(h.workerId)) amountStep(); else pickStep();
}

// ---------- โรงงานยังไม่จ่าย ----------
function unpaidSheet() {
  const list = unpaidSales();
  openSheet(`
    <h2>⏳ โรงงานยังไม่จ่าย<button class="x" data-close>×</button></h2>
    <p class="hint">เมื่อได้เงินแล้ว กด "ได้เงินแล้ว" ที่รายการนั้น</p>
    <div class="list">${list.map((s) => `<div class="row"><div class="grow"><div class="t">${KINDS[s.kind].name} ${tons(s.tons)} · ${fmt(s.amount)} บาท</div><div class="s">${thDate(s.date)} · ${esc(millName(s.millId) || 'ไม่ระบุโรงงาน')}</div></div><button class="btn small" data-paid="${s.id}">ได้เงินแล้ว</button></div>`).join('') || '<div class="empty">ไม่มีค้าง</div>'}</div>
  `, (root) => {
    $$('[data-paid]', root).forEach((b) => (b.onclick = async () => {
      const s = S.sales.find((x) => x.id === b.dataset.paid); s.paid = true; s.paidDate = todayISO(); await save();
      b.closest('.row').remove(); toast('บันทึกว่าได้เงินแล้ว'); if (!$('[data-paid]', root)) closeSheet(); setTimeout(refresh, 90);
    }));
  });
}

// ---------- เลือกแปลงที่กำลังตัด ----------
function curPlotSheet() {
  const list = openPlots();
  openSheet(`
    <h2>🌳 แปลงที่กำลังตัด<button class="x" data-close>×</button></h2>
    <p class="hint">รายการขายและค่าใช้จ่ายใหม่จะผูกกับแปลงนี้ให้อัตโนมัติ</p>
    <div class="list">${list.map((p) => `<div class="row" data-cp="${p.id}"><span class="ic">${p.id === S.settings.curPlotId ? '✅' : '🌳'}</span><div class="grow"><div class="t">${esc(p.name)}</div><div class="s">${esc(p.owner || '')}</div></div><span class="status-pill ${p.status}">${STATUSES[p.status]}</span></div>`).join('') || '<div class="empty">ยังไม่มีแปลง</div>'}</div>
    <button class="btn secondary" id="newPlot">＋ เพิ่มแปลงใหม่</button>
  `, (root) => {
    $$('[data-cp]', root).forEach((el) => (el.onclick = async () => {
      const p = plotById(el.dataset.cp); S.settings.curPlotId = p.id;
      if (['look', 'nego', 'deposit'].includes(p.status)) p.status = 'cutting';
      await done(`กำลังตัด: ${p.name}`);
    }));
    $('#newPlot', root).onclick = () => swapSheet(() => plotSheet(null, { makeCurrent: true }));
  });
}

// ---------- สรุป (month) ----------
function viewSummary() {
  setTitle('สรุป');
  const ym = viewMonth, T = dayTotals((d) => d.startsWith(ym));
  const isNow = ym === ymOf(todayISO());
  const netCls = !T.sales.length && !T.spent ? 'zero' : T.net >= 0 ? 'pos' : 'neg';
  const k = (kind) => ({ t: sum(T.sales.filter((x) => x.kind === kind), (x) => x.tons), a: sum(T.sales.filter((x) => x.kind === kind), (x) => x.amount) });
  const byCat = (c) => sum(T.exps.filter((x) => x.cat === c), (x) => x.amount);
  const days = [...new Set([...T.sales, ...T.exps, ...T.wages].map((x) => x.date))].sort().reverse();
  const unpaid = unpaidSales();
  const owe = activeWorkers().map((w) => ({ w, b: workerBalance(w.id) })).filter((x) => Math.abs(x.b) >= 0.005);
  const backupAge = S.lastBackup ? Math.round((parseISO(todayISO()) - parseISO(S.lastBackup)) / 864e5) : null;
  view(`
    <div class="datenav">
      <button id="prevM">◀</button>
      <div class="d">${monthLabel(ym)}${isNow ? '<small>เดือนนี้</small>' : ''}</div>
      <button id="nextM" ${isNow ? 'disabled' : ''}>▶</button>
    </div>
    <div class="money-row">
      <div class="money in"><div class="lb">ขายได้</div><div class="am">${fmt(T.sold)}</div></div>
      <div class="money out"><div class="lb">จ่ายไป</div><div class="am">${fmt(T.spent)}</div></div>
    </div>
    <div class="money net ${netCls}"><div class="lb">${netCls === 'zero' ? 'ยังไม่มีรายการ' : T.net >= 0 ? `${isNow ? 'เดือนนี้' : 'เดือนนั้น'}เหลือ: กำไร` : `${isNow ? 'เดือนนี้' : 'เดือนนั้น'}: ขาดทุน`}</div><div class="am">${money(T.net)}</div></div>
    ${unpaid.length ? `<div class="notice owe" id="unpaidBtn"><span>⏳</span><span class="grow">โรงงานยังไม่จ่าย ${unpaid.length} เที่ยว <b>${money(sum(unpaid, (x) => x.amount))}</b></span><span class="chev">›</span></div>` : ''}
    <div class="card"><h3>🪵 ขายไม้</h3>
      ${Object.keys(KINDS).map((kk) => { const v = k(kk); return `<div class="kv"><span class="k">${KINDS[kk].name} ${tons(v.t)}</span><span class="v">${fmt(v.a)}</span></div>`; }).join('')}
      <div class="kv total"><span class="k">รวม</span><span class="v">${money(T.sold)}</span></div>
    </div>
    <div class="card"><h3>💸 จ่ายไป</h3>
      <div class="kv"><span class="k">👷 ค่าแรงลูกน้อง</span><span class="v">${fmt(T.wageSum)}</span></div>
      ${['fuel', 'repair', 'other'].map((c) => `<div class="kv"><span class="k">${CATS[c].e} ${CATS[c].name}</span><span class="v">${fmt(byCat(c))}</span></div>`).join('')}
      <div class="kv total"><span class="k">รวม</span><span class="v">${money(T.spent)}</span></div>
      ${T.ownerPaid ? `<p class="hint mt" style="margin-bottom:0">🤝 จ่ายค่าซื้อแปลงเดือนนี้ ${money(T.ownerPaid)} (คิดในกำไรของแต่ละแปลง ดูที่แท็บแปลง)</p>` : ''}
    </div>
    ${owe.length ? `<div class="sec">ยอดลูกน้อง</div><div class="list">${owe.map(({ w, b }) => { const t = balanceText(w, b); return `<a class="row" href="#/worker/${w.id}"><span class="ic">👷</span><div class="grow"><div class="t">${esc(w.name)}</div></div><span class="tag ${t.cls}">${t.text}</span></a>`; }).join('')}</div>` : ''}
    <div class="sec">รายวัน</div>
    <div class="list">${days.map((d) => { const D = dayTotals((x) => x === d); return `<div class="row" data-day="${d}"><div class="grow"><div class="t">${thDayLong(d)}</div><div class="s">ขาย ${fmt(D.sold)} · จ่าย ${fmt(D.spent)}</div></div><span class="am ${D.net >= 0 ? 'in' : 'out'}">${D.net >= 0 ? '+' : '−'}${fmt(Math.abs(D.net))}</span></div>`; }).join('') || '<div class="empty">ยังไม่มีรายการในเดือนนี้</div>'}</div>
    <a class="notice info" href="#/settings"><span>💾</span><span class="grow">${backupAge === null ? 'ยังไม่เคยสำรองข้อมูล' : `สำรองข้อมูลล่าสุด ${backupAge === 0 ? 'วันนี้' : backupAge + ' วันก่อน'}`}</span><span class="chev">›</span></a>
  `);
  $('#prevM').onclick = () => { viewMonth = shiftYM(viewMonth, -1); render(); };
  $('#nextM').onclick = () => { viewMonth = shiftYM(viewMonth, 1); render(); };
  const ub = $('#unpaidBtn'); if (ub) ub.onclick = () => unpaidSheet();
  $$('[data-day]').forEach((el) => (el.onclick = () => { viewDate = el.dataset.day; location.hash = '#/'; }));
}

// ---------- ลูกน้อง ----------
function viewWorkers() {
  setTitle('ลูกน้อง');
  const ws = activeWorkers().map((w) => ({ w, b: workerBalance(w.id) }));
  const owe = sum(ws.filter((x) => x.b > 0), (x) => x.b), adv = -sum(ws.filter((x) => x.b < 0), (x) => x.b);
  view(`
    <div class="money-row">
      <div class="money" style="background:var(--owe-soft);border-color:var(--owe)"><div class="lb">ค้างจ่ายลูกน้อง</div><div class="am">${fmt(owe)}</div></div>
      <div class="money" style="background:var(--adv-soft);border-color:var(--adv)"><div class="lb">ลูกน้องเบิกไปก่อน</div><div class="am">${fmt(adv)}</div></div>
    </div>
    <div class="btn-row"><button class="btn" id="wageBtn">👷 ลงค่าแรงวันนี้</button></div>
    <div class="btn-row mt"><button class="btn secondary" id="payW">💵 ให้เงินลูกน้อง</button></div>
    <div class="sec">รายชื่อ (แตะเพื่อดูประวัติ)</div>
    <div class="list">${ws.map(({ w, b }) => { const t = balanceText(w, b); return `<a class="row" href="#/worker/${w.id}"><span class="ic">👷</span><div class="grow"><div class="t">${esc(w.name)}</div>${w.lastWage ? `<div class="s">ค่าแรงล่าสุด ${fmt(w.lastWage)} บาท/วัน</div>` : ''}</div><span class="tag ${t.cls}">${t.text}</span></a>`; }).join('') || '<div class="empty">ยังไม่มีรายชื่อ</div>'}</div>
    <button class="btn secondary" id="addW">＋ เพิ่มลูกน้อง</button>
  `);
  $('#wageBtn').onclick = () => wageSheet(todayISO());
  $('#payW').onclick = () => { viewDate = todayISO(); workerPaySheet(); };
  $('#addW').onclick = async () => { if (addWorkerPrompt()) { await save(); refresh(); } };
}
function viewWorker(id) {
  const w = workerById(id); if (!w) { location.hash = '#/workers'; return; }
  setTitle(w.name);
  const b = workerBalance(w.id), t = balanceText(w, b);
  const hist = [
    ...S.wages.filter((x) => x.workerId === id).map((x) => ({ d: x.date, t: x.t || '', html: `<div class="row" data-wage="${x.date}"><span class="ic">🪓</span><div class="grow"><div class="t">ทำงาน</div><div class="s">${thDate(x.date)} · ${esc(plotName(x.plotId))}</div></div><span class="am owe" style="color:var(--owe)">+${fmt(x.amount)}</span></div>` })),
    ...S.workerPays.filter((x) => x.workerId === id).map((x) => ({ d: x.date, t: x.t || '', html: `<div class="row" data-wpay="${x.id}"><span class="ic">💵</span><div class="grow"><div class="t">ได้รับเงิน${x.note ? ' · ' + esc(x.note) : ''}</div><div class="s">${thDate(x.date)}</div></div><span class="am" style="color:var(--adv)">−${fmt(x.amount)}</span></div>` })),
  ].sort((a, b2) => b2.d.localeCompare(a.d) || b2.t.localeCompare(a.t));
  view(`
    <div class="money" style="background:var(--${t.cls === 'owe' ? 'owe' : t.cls === 'adv' ? 'adv' : 'in'}-soft);border-color:var(--${t.cls === 'owe' ? 'owe' : t.cls === 'adv' ? 'adv' : 'in'})">
      <div class="lb">${esc(w.name)}</div><div class="am" style="font-size:26px">${t.text}</div></div>
    <p class="hint" style="margin-top:4px">ค่าแรงที่ทำได้ (+) ลบด้วยเงินที่ให้ไปแล้ว (−)</p>
    <button class="btn" id="payBtn2">💵 ให้เงิน${esc(w.name)}</button>
    ${w.phone ? `<a class="btn secondary mt" style="display:flex;align-items:center;justify-content:center" href="tel:${esc(w.phone)}">📞 โทร ${esc(w.phone)}</a>` : ''}
    <div class="sec">ประวัติ</div>
    <div class="list">${hist.map((x) => x.html).join('') || '<div class="empty">ยังไม่มีประวัติ</div>'}</div>
    <div class="btn-row"><button class="btn secondary" id="editW">แก้ไขชื่อ/เบอร์</button></div>
    ${Math.abs(b) < 0.005 ? '<button class="btn danger" id="hideW">เอาออกจากรายชื่อ (ไม่ได้ทำงานแล้ว)</button>' : ''}
  `);
  $('#payBtn2').onclick = () => { viewDate = todayISO(); workerPaySheet(null, w.id); };
  $('#editW').onclick = () => openSheet(`
    <h2>แก้ไขลูกน้อง<button class="x" data-close>×</button></h2>
    <div class="field"><label>ชื่อ</label><input class="input" id="fName" value="${esc(w.name)}"></div>
    <div class="field"><label>เบอร์โทร</label><input class="input" id="fPhone" inputmode="tel" value="${esc(w.phone)}"></div>
    <div class="field"><label>ค่าแรงปกติต่อวัน (บาท)</label><input class="input" id="fWage" inputmode="decimal" value="${w.lastWage || ''}"></div>
    <button class="btn" id="saveBtn">บันทึก</button>`, (root) => {
    $('#saveBtn', root).onclick = async () => {
      const n = $('#fName', root).value.trim(); if (!n) return toast('ใส่ชื่อก่อน');
      Object.assign(w, { name: n, phone: $('#fPhone', root).value.trim(), lastWage: num($('#fWage', root).value) });
      await done('บันทึกแล้ว');
    };
  });
  const hw = $('#hideW'); if (hw) hw.onclick = async () => { if (!ask(`เอา${w.name}ออกจากรายชื่อ? ประวัติยังเก็บไว้`)) return; w.archived = true; await save(); location.hash = '#/workers'; };
  bindRows($('#view'));
}

// ---------- แปลง ----------
function viewPlots() {
  setTitle('แปลง');
  const groups = STATUS_ORDER.map((st) => ({ st, list: S.plots.filter((p) => p.status === st) })).filter((g) => g.list.length);
  view(`
    <div class="btn-row"><button class="btn" id="newPlot">＋ เพิ่มแปลง</button><button class="btn secondary" id="estBtn">🧮 ประเมินราคา</button></div>
    ${groups.map((g) => `<div class="sec">${STATUSES[g.st]}</div><div class="list">${g.list.map(plotRow).join('')}</div>`).join('') || '<div class="empty mt">ยังไม่มีแปลง<br>กด "เพิ่มแปลง" เมื่อไปดูแปลงใหม่</div>'}
    <div class="sec">อื่นๆ</div>
    <div class="list">
      <a class="row" href="#/workers"><span class="ic">👷</span><div class="grow"><div class="t">ลูกน้อง</div></div><span class="chev">›</span></a>
      <a class="row" href="#/mills"><span class="ic">🏭</span><div class="grow"><div class="t">โรงงานและราคารับซื้อ</div></div><span class="chev">›</span></a>
    </div>
  `);
  $('#newPlot').onclick = () => plotSheet();
  $('#estBtn').onclick = () => estimateSheet();
  $$('[data-plot]').forEach((el) => (el.onclick = () => (location.hash = '#/plot/' + el.dataset.plot)));
}
function plotRow(p) {
  const st = plotStats(p);
  let s = [p.owner, num(p.rai) ? `${fmt(p.rai)} ไร่` : '', num(p.trees) ? `${fmt(p.trees)} ต้น` : ''].filter(Boolean).join(' · ');
  let right = '';
  if (['cutting', 'done', 'closed'].includes(p.status) && (st.sold || st.runCost)) right = `<span class="am ${st.profit >= 0 ? 'in' : 'out'}">${st.profit >= 0 ? '+' : '−'}${fmt(Math.abs(st.profit))}</span>`;
  else if (p.estimate) right = `<span class="am muted">เสนอไม่เกิน ${fmt(estimateCalc(p.estimate).maxOffer)}</span>`;
  return `<div class="row" data-plot="${p.id}"><span class="ic">${p.id === S.settings.curPlotId && p.status === 'cutting' ? '🪓' : '🌳'}</span><div class="grow"><div class="t">${esc(p.name)}</div><div class="s">${esc(s)}</div></div>${right}</div>`;
}
function viewPlot(id) {
  const p = plotById(id); if (!p) { location.hash = '#/plots'; return; }
  setTitle(p.name);
  const st = plotStats(p), est = p.estimate ? estimateCalc(p.estimate) : null;
  const tonRow = (k) => {
    const e = est ? est.t[k] : 0, a = st.t[k];
    return `<div class="kv"><span class="k">${KINDS[k].name}</span><span class="v">${tons(a)}${e ? ` / ${tons(e)}` : ''}</span></div>${e ? `<div class="bar"><i style="width:${Math.min(100, (a / e) * 100)}%"></i></div>` : ''}`;
  };
  const totalEst = est ? est.t.log + est.t.fire : 0, totalAct = st.t.log + st.t.fire;
  const records = [...S.sales.filter((x) => x.plotId === id).map((x) => ({ d: x.date, t: x.t || '', html: saleRow(x, true) })),
    ...S.expenses.filter((x) => x.plotId === id).map((x) => ({ d: x.date, t: x.t || '', html: expRow(x, true) }))]
    .sort((a, b) => b.d.localeCompare(a.d) || b.t.localeCompare(a.t));
  const hasAny = records.length || S.wages.some((x) => x.plotId === id);
  view(`
    <div class="chips" id="stChips">${Object.entries(STATUSES).map(([k, v]) => `<button class="chip ${p.status === k ? 'on' : ''}" data-st="${k}">${v}</button>`).join('')}</div>
    ${p.status !== 'closed' && p.status !== 'nobuy' && p.id !== S.settings.curPlotId ? '<button class="btn secondary" id="makeCur" style="margin-bottom:12px">🪓 ตั้งเป็นแปลงที่กำลังตัด</button>' : ''}
    ${p.id === S.settings.curPlotId && p.status === 'cutting' ? '<div class="notice info"><span>🪓</span><span class="grow">แปลงนี้คือแปลงที่กำลังตัด</span></div>' : ''}
    <div class="card"><h3>ข้อมูลแปลง</h3>
      ${p.owner ? `<div class="kv"><span class="k">เจ้าของสวน</span><span class="v">${esc(p.owner)}</span></div>` : ''}
      ${p.phone ? `<div class="kv"><span class="k">เบอร์โทร</span><span class="v"><a href="tel:${esc(p.phone)}" style="color:var(--brand)">📞 ${esc(p.phone)}</a></span></div>` : ''}
      ${num(p.rai) ? `<div class="kv"><span class="k">เนื้อที่</span><span class="v">${fmt(p.rai)} ไร่</span></div>` : ''}
      ${num(p.trees) ? `<div class="kv"><span class="k">จำนวนต้น</span><span class="v">${fmt(p.trees)} ต้น</span></div>` : ''}
      ${num(p.age) ? `<div class="kv"><span class="k">อายุต้นยาง</span><span class="v">${fmt(p.age)} ปี</span></div>` : ''}
      ${p.note ? `<div class="kv"><span class="k">หมายเหตุ</span><span class="v">${esc(p.note)}</span></div>` : ''}
      ${p.lat ? `<a class="btn secondary small mt" style="display:inline-flex;align-items:center" href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}" target="_blank">📍 เปิดแผนที่ไปแปลง</a>` : ''}
      ${p.photo ? '<button class="btn secondary small mt" id="seePhoto">🖼 ดูรูปแปลง</button>' : ''}
      <div class="btn-row mt"><button class="btn secondary small" id="editPlot">✏️ แก้ไขข้อมูล</button><button class="btn secondary small" id="estPlot">🧮 ${p.estimate ? 'แก้การประเมิน' : 'ประเมินราคา'}</button></div>
    </div>
    ${est ? `<div class="card"><h3>🧮 ประเมินไว้</h3>
      <div class="kv"><span class="k">ไม้ที่คาดว่าจะได้</span><span class="v">${tons(totalEst)}</span></div>
      <div class="kv"><span class="k">ขายได้ประมาณ</span><span class="v">${fmt(est.revenue)}</span></div>
      <div class="kv"><span class="k">ค่าตัดประมาณ</span><span class="v">${fmt(est.cost)}</span></div>
      <div class="kv total"><span class="k">เสนอซื้อได้ไม่เกิน</span><span class="v">${money(est.maxOffer)}</span></div></div>` : ''}
    <div class="card"><h3>🤝 ค่าซื้อแปลง</h3>
      <div class="kv"><span class="k">ราคาตกลง</span><span class="v">${num(p.price) ? money(p.price) : 'ยังไม่ได้ใส่'}</span></div>
      <div class="kv"><span class="k">จ่ายเจ้าของสวนแล้ว</span><span class="v">${money(st.ownerPaid)}</span></div>
      ${num(p.price) ? `<div class="kv total"><span class="k">ยังค้างจ่าย</span><span class="v" style="color:${st.owed ? 'var(--owe)' : 'var(--in)'}">${money(st.owed)}</span></div>` : ''}
      <button class="btn secondary small mt" id="payOwner">🤝 บันทึกจ่ายเจ้าของสวน</button>
    </div>
    ${(st.sold || st.runCost || est) ? `<div class="card"><h3>🪵 ไม้ที่ขายแล้ว${est ? ' / ที่ประเมินไว้' : ''}</h3>${tonRow('log')}${tonRow('fire')}
      ${est && totalAct && ['done', 'closed'].includes(p.status) ? `<p class="hint mt" style="margin-bottom:0">ได้จริง ${Math.round((totalAct / totalEst) * 100)}% ของที่ประเมิน</p>` : ''}</div>` : ''}
    <div class="card"><h3>💰 กำไรของแปลงนี้${['done', 'closed'].includes(p.status) ? '' : ' (ถึงตอนนี้)'}</h3>
      <div class="kv"><span class="k">ขายได้</span><span class="v" style="color:var(--in)">+${fmt(st.sold)}</span></div>
      <div class="kv"><span class="k">ค่าซื้อแปลง</span><span class="v">−${fmt(st.buyCost)}</span></div>
      <div class="kv"><span class="k">ค่าแรงลูกน้อง${st.days ? ` (${st.days} วัน)` : ''}</span><span class="v">−${fmt(st.wageSum)}</span></div>
      ${['fuel', 'repair', 'other'].filter((c) => st.byCat[c]).map((c) => `<div class="kv"><span class="k">${CATS[c].name}</span><span class="v">−${fmt(st.byCat[c])}</span></div>`).join('')}
      <div class="kv total"><span class="k">${st.profit >= 0 ? 'กำไร' : 'ขาดทุน'}</span><span class="v" style="color:${st.profit >= 0 ? 'var(--in)' : 'var(--out)'}">${money(st.profit)}</span></div>
    </div>
    ${records.length ? `<div class="sec">รายการของแปลงนี้</div><div class="list">${records.slice(0, 60).map((x) => x.html).join('')}</div>` : ''}
    ${!hasAny ? '<button class="btn danger" id="delPlot">ลบแปลงนี้</button>' : ''}
  `);
  $$('[data-st]').forEach((b) => (b.onclick = async () => {
    p.status = b.dataset.st;
    if (p.status === 'cutting') S.settings.curPlotId = p.id;
    else if (S.settings.curPlotId === p.id && ['closed', 'nobuy', 'done'].includes(p.status)) S.settings.curPlotId = null;
    await save(); refresh(); toast(`สถานะ: ${STATUSES[p.status]}`);
  }));
  const mc = $('#makeCur'); if (mc) mc.onclick = async () => { S.settings.curPlotId = p.id; if (p.status !== 'cutting') p.status = 'cutting'; await save(); refresh(); toast('ตั้งเป็นแปลงที่กำลังตัดแล้ว'); };
  $('#editPlot').onclick = () => plotSheet(p);
  $('#estPlot').onclick = () => estimateSheet(p);
  $('#payOwner').onclick = () => { viewDate = todayISO(); expenseSheet('owner', null); setTimeout(() => { const c = $(`#sheetBody [data-pid="${p.id}"]`); if (c) c.click(); }, 30); };
  const sp = $('#seePhoto'); if (sp) sp.onclick = () => viewPhoto(p.photo);
  const dp = $('#delPlot'); if (dp) dp.onclick = async () => { if (!ask(`ลบแปลง ${p.name}?`)) return; await dropPhoto(p); S.plots = S.plots.filter((x) => x !== p); if (S.settings.curPlotId === p.id) S.settings.curPlotId = null; await save(); location.hash = '#/plots'; };
  bindRows($('#view'));
}

async function getPosition() {
  const G = plugin('Geolocation');
  if (G) {
    try { const perm = await G.checkPermissions(); if (perm.location !== 'granted') await G.requestPermissions(); } catch { /* ignore */ }
    const r = await G.getCurrentPosition({ enableHighAccuracy: true, timeout: 20000 });
    return r.coords;
  }
  return new Promise((res, rej) => navigator.geolocation ? navigator.geolocation.getCurrentPosition((r) => res(r.coords), rej, { enableHighAccuracy: true, timeout: 20000 }) : rej(new Error('no geo')));
}
function plotSheet(rec, { makeCurrent = false, estimate = null } = {}) {
  const h = rec ? { ...rec } : { name: '', owner: '', phone: '', rai: '', trees: '', age: '', price: '', note: '', lat: null, lng: null, photo: null, status: makeCurrent ? 'cutting' : 'look' };
  openSheet(`
    <h2>🌳 ${rec ? 'แก้ไขแปลง' : 'เพิ่มแปลงใหม่'}<button class="x" data-close>×</button></h2>
    <div class="field"><label>ชื่อแปลง (เรียกให้จำง่าย)</label><input class="input" id="fName" placeholder="เช่น สวนลุงชม หลังวัด" value="${esc(h.name)}"></div>
    <div class="two">
      <div class="field"><label>เจ้าของสวน</label><input class="input" id="fOwner" value="${esc(h.owner)}"></div>
      <div class="field"><label>เบอร์โทร</label><input class="input" id="fPhone" inputmode="tel" value="${esc(h.phone)}"></div>
    </div>
    <div class="two">
      <div class="field"><label>ไร่</label><input class="input" id="fRai" inputmode="decimal" value="${h.rai || ''}"></div>
      <div class="field"><label>จำนวนต้น</label><input class="input" id="fTrees" inputmode="numeric" value="${h.trees || ''}"></div>
      <div class="field"><label>อายุ (ปี)</label><input class="input" id="fAge" inputmode="numeric" value="${h.age || ''}"></div>
    </div>
    <div class="field"><label>ราคาที่ตกลงซื้อ (บาท) ถ้ายังไม่ตกลง เว้นไว้ก่อน</label><input class="input" id="fPrice" inputmode="decimal" value="${h.price || ''}"></div>
    <button type="button" class="btn secondary small" id="gpsBtn" style="margin-bottom:6px">📍 ${h.lat ? 'บันทึกพิกัดใหม่ (ยืนอยู่ที่แปลง)' : 'บันทึกพิกัดตรงนี้ (ยืนอยู่ที่แปลง)'}</button>
    <p class="hint" id="gpsTxt" style="margin-top:0">${h.lat ? `บันทึกพิกัดไว้แล้ว (${(+h.lat).toFixed(5)}, ${(+h.lng).toFixed(5)})` : ''}</p>
    ${photoBlock('ถ่ายรูปแปลง (ไม่บังคับ)')}
    <div class="field"><label>หมายเหตุ</label><textarea class="input" id="fNote">${esc(h.note)}</textarea></div>
    <button class="btn" id="saveBtn">บันทึก</button>
  `, (root) => {
    bindPhoto(root, h);
    $('#gpsBtn', root).onclick = async () => {
      $('#gpsTxt', root).textContent = 'กำลังหาพิกัด...';
      try { const c = await getPosition(); h.lat = +c.latitude.toFixed(6); h.lng = +c.longitude.toFixed(6); $('#gpsTxt', root).textContent = `บันทึกพิกัดแล้ว (${h.lat.toFixed(5)}, ${h.lng.toFixed(5)})`; }
      catch { $('#gpsTxt', root).textContent = 'หาพิกัดไม่ได้ ลองเปิด GPS แล้วกดใหม่'; }
    };
    $('#saveBtn', root).onclick = async () => {
      const name = $('#fName', root).value.trim(); if (!name) { toast('ใส่ชื่อแปลงก่อน'); $('#fName', root).focus(); return; }
      const r = rec || { id: uid(), created: todayISO(), status: h.status };
      Object.assign(r, {
        name, owner: $('#fOwner', root).value.trim(), phone: $('#fPhone', root).value.trim(), rai: num($('#fRai', root).value) || '', trees: num($('#fTrees', root).value) || '',
        age: num($('#fAge', root).value) || '', price: num($('#fPrice', root).value) || '', note: $('#fNote', root).value.trim(), lat: h.lat, lng: h.lng,
      });
      if (estimate) r.estimate = estimate;
      await storePhoto(r, h);
      if (!rec) { S.plots.push(r); if (makeCurrent) S.settings.curPlotId = r.id; }
      if (r.price && ['look'].includes(r.status)) r.status = 'nego';
      await save(); closeSheet();
      setTimeout(() => { if (!rec && !makeCurrent) location.hash = '#/plot/' + r.id; else refresh(); }, 90);
      toast(rec ? 'บันทึกแล้ว' : 'เพิ่มแปลงแล้ว');
    };
  });
}

// ---------- ประเมินราคาแปลง ----------
function avgDailyWage() {
  const byDay = {}; for (const w of S.wages) byDay[w.date] = (byDay[w.date] || 0) + w.amount;
  const v = Object.values(byDay); return v.length ? Math.round(sum(v) / v.length) : '';
}
const bestPrice = (kind) => Math.max(0, ...S.mills.map((m) => num(m.price && m.price[kind])), lastPrice(null, kind) || 0) || '';
function estimateSheet(plot) {
  const e = plot && plot.estimate ? { ...plot.estimate } : {
    method: num(plot?.rai) || !num(plot?.trees) ? 'rai' : 'tree', count: '', perLog: '', perFire: '',
    priceLog: bestPrice('log'), priceFire: bestPrice('fire'), days: '', wage: avgDailyWage(), fuel: '', target: '',
  };
  if (!e.count && plot) e.count = e.method === 'rai' ? (plot.rai || '') : (plot.trees || '');
  const unit = () => (e.method === 'rai' ? 'ไร่' : 'ต้น');
  const f = (id, label, val, hint = '') => `<div class="field"><label>${label}</label><input class="input" id="${id}" inputmode="decimal" value="${val || ''}">${hint}</div>`;
  openSheet(`
    <h2>🧮 ประเมินราคาแปลง<button class="x" data-close>×</button></h2>
    ${plot ? `<p class="hint">${esc(plot.name)}</p>` : '<p class="hint">ใส่ตัวเลขจากที่ไปดูแปลงมา แอพคำนวณราคาที่เสนอซื้อได้ไม่เกินเท่าไหร่</p>'}
    <div class="toggle" id="mT"><button type="button" data-m="rai" class="${e.method === 'rai' ? 'on' : ''}">คิดต่อไร่</button><button type="button" data-m="tree" class="${e.method === 'tree' ? 'on' : ''}">คิดต่อต้น</button></div>
    <div class="field"><label>จำนวน<span class="u">${unit()}</span></label><input class="input" id="eCount" inputmode="decimal" value="${e.count || ''}"></div>
    <div class="two">${f('ePerLog', `ไม้ท่อน ตันต่อ<span class="u">${unit()}</span>`, e.perLog)}${f('ePerFire', `ไม้ฟืน ตันต่อ<span class="u">${unit()}</span>`, e.perFire)}</div>
    <div class="two">${f('ePriceLog', 'ราคาไม้ท่อน บาท/ตัน', e.priceLog)}${f('ePriceFire', 'ราคาไม้ฟืน บาท/ตัน', e.priceFire)}</div>
    <div class="two">${f('eDays', 'ตัดกี่วัน', e.days)}${f('eWage', 'ค่าแรงทั้งทีม/วัน', e.wage)}</div>
    <div class="two">${f('eFuel', 'ค่าน้ำมันทั้งแปลง', e.fuel)}${f('eTarget', 'อยากได้กำไร', e.target)}</div>
    <div class="card" id="eOut"></div>
    <button class="btn" id="saveBtn">${plot ? 'บันทึกการประเมินในแปลงนี้' : 'บันทึกเป็นแปลงใหม่'}</button>
  `, (root) => {
    const ids = { count: 'eCount', perLog: 'ePerLog', perFire: 'ePerFire', priceLog: 'ePriceLog', priceFire: 'ePriceFire', days: 'eDays', wage: 'eWage', fuel: 'eFuel', target: 'eTarget' };
    const read = () => { for (const [k, id] of Object.entries(ids)) e[k] = num($('#' + id, root).value) || ''; };
    const upd = () => {
      read(); const c = estimateCalc(e);
      $('#eOut', root).innerHTML = `
        <div class="kv"><span class="k">ไม้ท่อน</span><span class="v">${tons(c.t.log)} × ${fmt(num(e.priceLog))} = ${fmt(c.t.log * num(e.priceLog))}</span></div>
        <div class="kv"><span class="k">ไม้ฟืน</span><span class="v">${tons(c.t.fire)} × ${fmt(num(e.priceFire))} = ${fmt(c.t.fire * num(e.priceFire))}</span></div>
        <div class="kv"><span class="k">ค่าแรง + น้ำมัน</span><span class="v">−${fmt(c.cost)}</span></div>
        <div class="kv"><span class="k">กำไรที่อยากได้</span><span class="v">−${fmt(num(e.target))}</span></div>
        <div class="kv total"><span class="k">เสนอซื้อได้ไม่เกิน</span><span class="v" style="color:${c.maxOffer > 0 ? 'var(--brand)' : 'var(--out)'}">${money(c.maxOffer)}${c.maxOffer < 0 ? ' (ไม่คุ้ม)' : ''}</span></div>`;
    };
    upd();
    $$('input', root).forEach((i) => (i.oninput = upd));
    bindChips(root, '#mT button', (b) => { e.method = b.dataset.m; $$('.u', root).forEach((s) => (s.textContent = unit())); upd(); });
    $('#saveBtn', root).onclick = async () => {
      read(); if (!num(e.count)) { toast('ใส่จำนวนไร่หรือต้นก่อน'); return; }
      const saved = { ...e };
      if (plot) {
        plot.estimate = saved;
        if (e.method === 'rai' && !num(plot.rai)) plot.rai = e.count;
        if (e.method === 'tree' && !num(plot.trees)) plot.trees = e.count;
        await done('บันทึกการประเมินแล้ว');
      } else {
        swapSheet(() => plotSheet(null, { estimate: saved }));
        setTimeout(() => { const el = $(e.method === 'rai' ? '#fRai' : '#fTrees'); if (el) el.value = e.count; }, 150);
      }
    };
  });
}

// ---------- โรงงาน ----------
function viewMills() {
  setTitle('โรงงาน');
  view(`
    <p class="hint" style="margin-top:4px">ราคาล่าสุดจะอัปเดตเองทุกครั้งที่บันทึกขาย</p>
    <div class="list">${S.mills.map((m) => `<div class="row" data-mill="${m.id}"><span class="ic">🏭</span><div class="grow"><div class="t">${esc(m.name)}</div><div class="s">${Object.keys(KINDS).map((k) => `${KINDS[k].name} ${num(m.price?.[k]) ? fmt(m.price[k]) : '-'}`).join(' · ')} บาท/ตัน</div></div><span class="chev">›</span></div>`).join('') || '<div class="empty">ยังไม่มีโรงงาน</div>'}</div>
    <button class="btn secondary" id="addMill">＋ เพิ่มโรงงาน</button>
  `);
  const sheet = (m) => openSheet(`
    <h2>🏭 ${m ? 'แก้ไขโรงงาน' : 'เพิ่มโรงงาน'}<button class="x" data-close>×</button></h2>
    <div class="field"><label>ชื่อโรงงาน</label><input class="input" id="fName" value="${esc(m?.name)}"></div>
    <div class="field"><label>เบอร์โทร</label><input class="input" id="fPhone" inputmode="tel" value="${esc(m?.phone)}"></div>
    <div class="two"><div class="field"><label>ราคาไม้ท่อน บาท/ตัน</label><input class="input" id="fLog" inputmode="decimal" value="${m?.price?.log || ''}"></div>
    <div class="field"><label>ราคาไม้ฟืน บาท/ตัน</label><input class="input" id="fFire" inputmode="decimal" value="${m?.price?.fire || ''}"></div></div>
    <button class="btn" id="saveBtn">บันทึก</button>
    ${m && !S.sales.some((s) => s.millId === m.id) ? '<button class="btn danger" id="delBtn">ลบโรงงานนี้</button>' : ''}`, (root) => {
    $('#saveBtn', root).onclick = async () => {
      const n = $('#fName', root).value.trim(); if (!n) return toast('ใส่ชื่อก่อน');
      const r = m || { id: uid(), price: {} };
      Object.assign(r, { name: n, phone: $('#fPhone', root).value.trim(), price: { log: num($('#fLog', root).value), fire: num($('#fFire', root).value) } });
      if (!m) S.mills.push(r);
      await done('บันทึกแล้ว');
    };
    const d = $('#delBtn', root); if (d) d.onclick = async () => { if (!ask('ลบโรงงานนี้?')) return; S.mills = S.mills.filter((x) => x !== m); await done('ลบแล้ว'); };
  });
  $('#addMill').onclick = () => sheet(null);
  $$('[data-mill]').forEach((el) => (el.onclick = () => sheet(millById(el.dataset.mill))));
}

// ---------- ตั้งค่า / สำรองข้อมูล ----------
function viewSettings() {
  setTitle('ตั้งค่า');
  view(`
    <div class="card"><h3>💾 สำรองข้อมูล</h3>
      <p class="hint" style="margin:0 0 10px">ข้อมูลทั้งหมดอยู่ในมือถือเครื่องนี้เท่านั้น ถ้าเครื่องหายหรือลบแอพ ข้อมูลจะหาย ควรสำรองทุกสัปดาห์ แล้วส่งไฟล์เข้า LINE หรือ Google Drive</p>
      <p class="hint" style="margin:0 0 10px">สำรองล่าสุด: <b>${S.lastBackup ? thDate(S.lastBackup) : 'ยังไม่เคย'}</b></p>
      <button class="btn" id="bk">ส่งออกไฟล์สำรอง</button>
      <label class="btn secondary mt" style="display:flex;align-items:center;justify-content:center">นำเข้าไฟล์สำรอง<input type="file" accept=".json,application/json" id="imp" hidden></label>
    </div>
    <div class="list">
      <a class="row" href="#/workers"><span class="ic">👷</span><div class="grow"><div class="t">ลูกน้อง</div></div><span class="chev">›</span></a>
      <a class="row" href="#/mills"><span class="ic">🏭</span><div class="grow"><div class="t">โรงงานและราคารับซื้อ</div></div><span class="chev">›</span></a>
      <div class="row" id="csv"><span class="ic">📄</span><div class="grow"><div class="t">ส่งออกรายการเป็นไฟล์ Excel (CSV)</div><div class="s">ทุกรายการขาย ค่าใช้จ่าย ค่าแรง</div></div><span class="chev">›</span></div>
    </div>
    <p class="hint center">บัญชีไม้ยาง · ข้อมูลไม่ถูกส่งออกไปที่ไหน</p>
  `);
  $('#bk').onclick = exportBackup;
  $('#imp').onchange = (e) => { const f = e.target.files[0]; if (f) importBackup(f); };
  $('#csv').onclick = exportCSV;
}
function exportCSV() {
  const q = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [['วันที่', 'ประเภท', 'รายละเอียด', 'แปลง', 'ตัน', 'ราคา/ตัน', 'เงินเข้า', 'เงินออก', 'หมายเหตุ']];
  const all = [
    ...S.sales.map((s) => [s.date, 'ขายไม้', `${KINDS[s.kind].name} · ${millName(s.millId)}${s.paid ? '' : ' (ยังไม่ได้เงิน)'}`, plotName(s.plotId), s.tons, s.price, s.amount, '', s.note]),
    ...S.expenses.map((e) => [e.date, CATS[e.cat].name, '', plotName(e.plotId), '', '', '', e.amount, e.note]),
    ...S.wages.map((w) => [w.date, 'ค่าแรง', workerName(w.workerId), plotName(w.plotId), '', '', '', w.amount, '']),
    ...S.workerPays.map((p) => [p.date, 'ให้เงินลูกน้อง (หักค่าแรง)', workerName(p.workerId), '', '', '', '', '', `${p.amount} ${p.note || ''}`]),
  ].sort((a, b) => a[0].localeCompare(b[0]));
  const csv = '\ufeff' + [...rows, ...all].map((r) => r.map(q).join(',')).join('\r\n');
  shareFile(`bunchee-maiyang-${todayISO()}.csv`, csv, 'text/csv');
}
async function exportBackup() {
  try {
    const files = {};
    for (const k of await DB.keys('files')) files[k] = await DB.get('files', k);
    const data = JSON.stringify({ app: 'rubberwood', exported: new Date().toISOString(), state: S, files });
    const ok = await shareFile(`bunchee-maiyang-backup-${todayISO()}.json`, data, 'application/json');
    if (ok) { S.lastBackup = todayISO(); await save(); refresh(); }
  } catch (e) { console.error(e); toast('ส่งออกไม่สำเร็จ'); }
}
async function importBackup(file) {
  try {
    const obj = JSON.parse(await file.text());
    if (obj.app !== 'rubberwood' || !obj.state) throw new Error('bad file');
    if (!ask(`นำเข้าข้อมูลจากไฟล์วันที่ ${obj.exported?.slice(0, 10) || '?'}? ข้อมูลปัจจุบันในเครื่องนี้จะถูกแทนที่`)) return;
    await DB.clear('files');
    for (const [k, v] of Object.entries(obj.files || {})) await DB.put('files', k, v);
    S = Object.assign(freshState(), obj.state); S.settings = { ...freshState().settings, ...(obj.state.settings || {}) };
    await save(); toast('นำเข้าข้อมูลแล้ว'); location.hash = '#/'; render();
  } catch (e) { console.error(e); toast('ไฟล์ไม่ถูกต้อง'); }
}

// ---------- boot ----------
(async function boot() {
  try { await load(); } catch (e) { console.error(e); toast('เปิดฐานข้อมูลไม่ได้'); }
  render();
  // New day while the app stays open: jump to today when it comes back to the front.
  let lastDay = todayISO();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || sheetOpen) return;
    const t = todayISO(); if (t !== lastDay) { if (viewDate === lastDay) viewDate = t; lastDay = t; }
    refresh();
  });
  if (isNative) {
    try { const SB = plugin('StatusBar'); if (SB) { SB.setOverlaysWebView && SB.setOverlaysWebView({ overlay: false }); SB.setBackgroundColor && SB.setBackgroundColor({ color: '#2f6b3a' }); } } catch { /* ignore */ }
  }
})();
