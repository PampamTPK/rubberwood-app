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
// Weights are kept in tons internally (t) and shown in kilograms, the unit on the weigh ticket.
const kgOf = (t) => Math.round((t || 0) * 1000);
const wt = (t) => new Intl.NumberFormat('th-TH').format(kgOf(t)) + ' กก.';
const wtBig = (t) => wt(t) + (t >= 1 ? ` (${tons(t)})` : '');
// The wood yard prices per kilogram and always rounds the money down to whole baht: 2,270 กก. × 1.318 = 2,991.86 → 2,991
const saleAmount = (kg, pricePerKg) => Math.floor(Math.round(kg * pricePerKg * 100) / 100 + 1e-9);
const pf = (n) => new Intl.NumberFormat('th-TH', { maximumFractionDigits: 4 }).format(n || 0);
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
  for (const s of S.sales) {
    if (s.kg == null) s.kg = kgOf(s.tons);
    if (s.unit !== 'kg') { s.price = Math.round((s.price / 1000) * 1e4) / 1e4; s.unit = 'kg'; } // older versions stored บาท/ตัน
  }
}
async function save() { await DB.put('kv', 'state', S); scheduleAutoBackup(); }

// ---------- automatic backup to the phone's Documents folder ----------
// IndexedDB lives inside the app and is wiped if the app is uninstalled. A copy in Documents/BuncheeMaiyang survives that,
// and can be brought back with "นำเข้าไฟล์สำรอง".
const AB_DIR = 'BuncheeMaiyang';
async function backupJSON() {
  const files = {};
  for (const k of await DB.keys('files')) files[k] = await DB.get('files', k);
  return JSON.stringify({ app: 'rubberwood', exported: new Date().toISOString(), state: S, files });
}
let abTimer = null;
function scheduleAutoBackup() { if (!isNative) return; clearTimeout(abTimer); abTimer = setTimeout(autoBackup, 6000); }
async function autoBackup() {
  const FS = plugin('Filesystem'); if (!FS) return;
  const day = todayISO();
  try {
    try { const p = await FS.checkPermissions(); if (p.publicStorage !== 'granted') await FS.requestPermissions(); } catch { /* not needed on newer Android */ }
    const data = await backupJSON();
    const name = `backup-${day}.json`;
    try {
      await FS.writeFile({ path: `${AB_DIR}/${name}`, data, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
    } catch (e) {
      // A file left by an earlier install of the app may not be writable; use a fresh name.
      await FS.writeFile({ path: `${AB_DIR}/backup-${day}-${uid()}.json`, data, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
    }
    S.autoBackup = { at: new Date().toISOString(), ok: true };
    // keep two weeks of daily copies
    try {
      const r = await FS.readdir({ path: AB_DIR, directory: 'DOCUMENTS' });
      const cut = addDays(day, -14);
      for (const f of r.files || []) { const n = f.name || f; const m = /^backup-(\d{4}-\d{2}-\d{2})/.exec(n); if (m && m[1] < cut) { try { await FS.deleteFile({ path: `${AB_DIR}/${n}`, directory: 'DOCUMENTS' }); } catch { /* ignore */ } } }
    } catch { /* ignore */ }
  } catch (e) {
    console.error(e); S.autoBackup = { at: new Date().toISOString(), ok: false, err: String(e && e.message || e) };
  }
  await DB.put('kv', 'state', S);
}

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
// Prices change every day, so the app never fills one in: it only shows the last real sale as a hint.
function lastSale(millId, kind) {
  return [...S.sales].filter((x) => x.kind === kind && (!millId || x.millId === millId)).sort((a, b) => (b.date + (b.t || '')).localeCompare(a.date + (a.t || '')))[0] || null;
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
const SIZES = { s: 'ต้นเล็ก', m: 'ต้นกลาง', l: 'ต้นใหญ่' };

// ---------- photos ----------
function compressImage(file, maxSide = 1800, q = 0.8) {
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
  return `<div class="photo-btn" id="photoBtn"><span id="photoPrev" class="pv">📷</span><span id="photoLbl" class="grow">${esc(label)}</span>
    <label class="chip pick">📷 <span id="photoPick">ถ่ายรูป</span><input type="file" accept="image/*" capture="environment" id="photoIn" hidden></label></div>`;
}
async function bindPhoto(root, holder) {
  let src = null;
  const show = async () => {
    if (!holder.photo) return;
    src = holder.photo.startsWith('data:') ? holder.photo : await DB.get('files', holder.photo);
    if (src) {
      $('#photoPrev', root).innerHTML = `<img src="${src}" alt="">`;
      $('#photoLbl', root).textContent = 'แตะรูปเพื่อดูเต็มจอ';
      $('#photoPick', root).textContent = 'เปลี่ยนรูป';
    }
  };
  await show();
  const open = () => { if (src) showImage(src); };
  $('#photoPrev', root).onclick = open; $('#photoLbl', root).onclick = open;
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
  showImage(src);
}

// ---------- full-screen photo viewer: pinch or double-tap to zoom, back button closes ----------
let viewerOpen = false;
function showImage(src) {
  let v = $('#viewer');
  if (!v) {
    v = document.createElement('div'); v.id = 'viewer'; v.className = 'viewer';
    v.innerHTML = `<div class="vscroll"><img alt=""></div>
      <div class="vbar"><button type="button" data-vz="-">−</button><button type="button" data-vz="+">＋</button><button type="button" class="vclose" data-vclose>✕ ปิด</button></div>`;
    document.body.appendChild(v);
    const sc = $('.vscroll', v), img = $('img', v);
    let scale = 1;
    const setScale = (n, cx, cy) => {
      const old = scale; scale = Math.min(5, Math.max(1, n));
      const r = sc.getBoundingClientRect(); cx = cx ?? r.width / 2; cy = cy ?? r.height / 2;
      const fx = (sc.scrollLeft + cx) / old, fy = (sc.scrollTop + cy) / old;
      img.style.width = scale * 100 + '%';
      sc.classList.toggle('zoomed', scale > 1);
      sc.scrollLeft = fx * scale - cx; sc.scrollTop = fy * scale - cy;
    };
    v._reset = () => { scale = 1; img.style.width = '100%'; sc.classList.remove('zoomed'); sc.scrollTo(0, 0); };
    $$('[data-vz]', v).forEach((b) => (b.onclick = () => setScale(scale * (b.dataset.vz === '+' ? 1.6 : 1 / 1.6))));
    $('[data-vclose]', v).onclick = () => history.back();
    let lastTap = 0;
    img.addEventListener('click', (e) => {
      const now = Date.now();
      if (now - lastTap < 320) { const r = sc.getBoundingClientRect(); setScale(scale > 1 ? 1 : 2.5, e.clientX - r.left, e.clientY - r.top); lastTap = 0; } else lastTap = now;
    });
    let pinch = null;
    sc.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        const [a, b] = e.touches, r = sc.getBoundingClientRect();
        pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), s: scale, cx: (a.clientX + b.clientX) / 2 - r.left, cy: (a.clientY + b.clientY) / 2 - r.top };
      }
    }, { passive: true });
    sc.addEventListener('touchmove', (e) => {
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        const [a, b] = e.touches;
        setScale(pinch.s * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d, pinch.cx, pinch.cy);
      }
    }, { passive: false });
    sc.addEventListener('touchend', (e) => { if (e.touches.length < 2) pinch = null; });
  }
  $('img', v).src = src; v._reset(); v.hidden = false; viewerOpen = true;
  history.pushState({ viewer: true }, '');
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
  if (viewerOpen) { viewerOpen = false; $('#viewer').hidden = true; return; }
  if (sheetOpen) {
    sheetOpen = false; $('#sheetWrap').hidden = true; $('#sheetBody').innerHTML = ''; document.body.style.overflow = '';
  }
});
$('#sheetWrap').addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
// A quick double tap on "บันทึก" must not save the same entry twice.
$('#sheetBody').addEventListener('click', (e) => {
  const b = e.target.closest('#saveBtn'); if (!b) return;
  if (b.dataset.busy) { e.stopPropagation(); e.preventDefault(); return; }
  b.dataset.busy = '1'; setTimeout(() => { delete b.dataset.busy; }, 1500);
}, true);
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
  const sc = $('#view'), y = sc.scrollTop;  // only the middle area scrolls; the bars never move
  fn(arg && decodeURIComponent(arg));
  sc.scrollTop = keepScroll ? y : 0;
}
const refresh = () => render(true);
window.addEventListener('hashchange', () => render());
$('#backBtn').addEventListener('click', () => (history.length > 1 ? history.back() : (location.hash = '#/')));
$('#sellBtn').addEventListener('click', () => saleSheet());
$('#payBtn').addEventListener('click', () => payMenu());
// ---------- big numbers always fit ----------
// Money amounts and the big number boxes shrink their text until it fits on one line, so a large
// figure never runs off the screen or breaks in the middle of a number.
const FIT_SEL = '.money .am, .result .am, .kv.total .v, .datenav .d, .row .am';
function fitText(el, min = 13) {
  el.style.fontSize = '';
  let size = parseFloat(getComputedStyle(el).fontSize);
  while (el.scrollWidth > el.clientWidth + 1 && size > min) { size -= 1; el.style.fontSize = size + 'px'; }
}
function fitAll() { $$(FIT_SEL).forEach((el) => fitText(el)); $$('.input.big').forEach((el) => fitText(el, 16)); }
let fitQueued = false;
const queueFit = () => { if (fitQueued) return; fitQueued = true; requestAnimationFrame(() => { fitQueued = false; fitAll(); }); };
new MutationObserver(queueFit).observe(document.body, { childList: true, subtree: true, characterData: true });
document.addEventListener('input', (e) => { if (e.target.matches && e.target.matches('.input.big')) fitText(e.target, 16); queueFit(); });
window.addEventListener('resize', queueFit);
const setTitle = (t) => ($('#title').textContent = t);
const view = (html) => ($('#view').innerHTML = html);
