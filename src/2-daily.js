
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
  const owe = sum(S.workers.map((w) => workerBalance(w.id)).filter((b) => b > 0));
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
      ${T.sales.length ? `<div class="sub">${['log', 'fire'].filter((k) => tonsBy(k)).map((k) => `${KINDS[k].name} ${wt(tonsBy(k))}`).join(' · ')}</div>` : ''}</div>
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
    <div class="t">${KINDS[s.kind].name} ${wt(s.tons)} ${s.paid ? '' : '<span class="tag owe">ยังไม่ได้เงิน</span>'}</div>
    <div class="s">${showDate ? thDate(s.date) + ' · ' : ''}${esc([millName(s.millId), plotName(s.plotId)].filter(Boolean).join(' · '))}</div></div>
    ${s.photo ? `<button type="button" class="photo-tag" data-photo="${s.photo}" aria-label="ดูรูป">🖼</button>` : ''}<span class="am in">+${fmt(s.amount)}</span></div>`;
}
function expRow(e, showDate = false) {
  const c = CATS[e.cat];
  const owner = e.cat === 'owner';
  return `<div class="row" data-exp="${e.id}"><span class="ic">${c.e}</span><div class="grow">
    <div class="t">${c.name}${e.note ? ' · ' + esc(e.note) : ''}</div>
    <div class="s">${showDate ? thDate(e.date) + ' · ' : ''}${owner ? 'ค่าซื้อแปลง ' + esc(plotName(e.plotId)) + ' (คิดในกำไรของแปลง)' : esc(plotName(e.plotId))}</div></div>
    ${e.photo ? `<button type="button" class="photo-tag" data-photo="${e.photo}" aria-label="ดูรูป">🖼</button>` : ''}<span class="am ${owner ? 'muted' : 'out'}">${owner ? '' : '−'}${fmt(e.amount)}</span></div>`;
}
function bindRows(root) {
  $$('[data-photo]', root).forEach((el) => (el.onclick = (ev) => { ev.stopPropagation(); viewPhoto(el.dataset.photo); }));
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
    kind: 'log', kg: '', price: '', plotId: curPlot()?.id || null, millId: millById(S.settings.lastMillId) ? S.settings.lastMillId : (S.mills[0]?.id || null),
    paid: true, date: viewDate, note: '', photo: null,
  };
  const millsHtml = () => `${S.mills.map((m) => `<button type="button" class="chip ${m.id === h.millId ? 'on' : ''}" data-mid="${m.id}">${esc(m.name)}</button>`).join('')}<button type="button" class="chip" id="addMill">＋ เพิ่มโรงงาน</button>`;
  openSheet(`
    <h2>${rec ? 'แก้ไขรายการขาย' : '🪵 ขายไม้'}<button class="x" data-close>×</button></h2>
    <div class="choice-grid">
      ${Object.entries(KINDS).map(([k, v]) => `<button type="button" class="choice ${h.kind === k ? 'on' : ''}" data-kind="${k}"><span class="e">${v.e}</span>${v.name}</button>`).join('')}
    </div>
    <div class="field"><label>น้ำหนัก (กิโลกรัม) ตามใบชั่ง</label><input class="input big" id="fTons" inputmode="decimal" placeholder="0" value="${h.kg || (h.tons ? kgOf(h.tons) : '')}"></div>
    <div class="field"><label>ราคาต่อกิโลกรัม (บาท) ตามใบชั่งวันนี้</label><input class="input" id="fPrice" inputmode="decimal" placeholder="เช่น 1.318" value="${h.price || ''}"></div>
    <div class="chips" id="priceHint" style="margin-top:-6px"></div>
    <div class="result"><div class="lb">ได้เงิน (ปัดเศษสตางค์ทิ้งแบบลานไม้)</div><div class="am" id="fAmt">0 บาท</div></div>
    <div class="field"><label>ขายให้โรงงาน</label><div class="chips" id="millChips">${millsHtml()}</div></div>
    <div class="field"><label>ไม้จากแปลง</label>${plotChips(h.plotId)}</div>
    <div class="toggle" id="paidT"><button type="button" data-v="1" class="${h.paid ? 'on' : ''}">ได้เงินแล้ว</button><button type="button" data-v="0" class="${h.paid ? '' : 'on'}">ยังไม่ได้เงิน</button></div>
    ${photoBlock('ถ่ายรูปใบชั่ง (ไม่บังคับ)')}
    <div class="field"><label>หมายเหตุ (ไม่บังคับ)</label><input class="input" id="fNote" value="${esc(h.note)}"></div>
    ${dateField(h.date)}
    <button class="btn" id="saveBtn">บันทึก</button>
    ${rec ? '<button class="btn danger" id="delBtn">ลบรายการนี้</button>' : ''}
  `, (root) => {
    const amt = () => saleAmount(num($('#fTons', root).value), num($('#fPrice', root).value));
    const upd = () => { $('#fAmt', root).textContent = money(amt()); };
    // Show the last real price for this mill and wood as a hint only; prices change daily.
    const refillPrice = () => {
      const ls = lastSale(h.millId, h.kind), el = $('#priceHint', root);
      el.innerHTML = ls && (!rec || ls.id !== rec.id) ? `<button type="button" class="chip">ครั้งก่อน ${pf(ls.price)} บาท/กก. (${thDate(ls.date)}) แตะเพื่อใช้</button>` : '';
      const b = $('button', el); if (b) b.onclick = () => { $('#fPrice', root).value = ls.price; upd(); };
    };
    upd(); refillPrice();
    $('#fTons', root).oninput = upd;
    $('#fPrice', root).oninput = upd;
    bindChips(root, '[data-kind]', (b) => { h.kind = b.dataset.kind; refillPrice(); });
    const bindMills = () => {
      bindChips(root, '[data-mid]', (b) => { h.millId = b.dataset.mid; refillPrice(); });
      $('#addMill', root).onclick = () => {
        const name = (prompt('ชื่อโรงงาน') || '').trim(); if (!name) return;
        const m = { id: uid(), name, phone: '' }; S.mills.push(m); h.millId = m.id;
        $('#millChips', root).innerHTML = millsHtml(); bindMills(); refillPrice();
      };
    };
    bindMills();
    bindChips(root, '[data-pid]', (b) => { h.plotId = b.dataset.pid || null; });
    bindChips(root, '#paidT button', (b) => { h.paid = b.dataset.v === '1'; });
    bindPhoto(root, h);
    $('#saveBtn', root).onclick = async () => {
      const kg = num($('#fTons', root).value), t = kg / 1000, p = num($('#fPrice', root).value);
      if (!kg) { toast('กรอกน้ำหนักก่อน'); $('#fTons', root).focus(); return; }
      if (!p) { toast('กรอกราคาต่อกิโลกรัมก่อน'); $('#fPrice', root).focus(); return; }
      const r = rec || { id: uid(), t: new Date().toISOString() };
      Object.assign(r, { kind: h.kind, kg, tons: t, price: p, unit: 'kg', amount: saleAmount(kg, p), plotId: h.plotId, millId: h.millId, paid: h.paid, note: $('#fNote', root).value.trim(), date: $('#fDate', root).value || viewDate });
      await storePhoto(r, h);
      if (!rec) S.sales.push(r);
      if (millById(h.millId)) S.settings.lastMillId = h.millId;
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
function expenseSheet(cat, rec, presetPlotId) {
  const c = CATS[cat];
  const owner = cat === 'owner';
  const defPlot = presetPlotId || (owner ? (curPlot()?.id || openPlots().find((p) => ['deposit', 'nego'].includes(p.status))?.id || null) : (curPlot()?.id || null));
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
    ${owner && !openPlots().length ? '<p class="hint">ยังไม่มีแปลง เพิ่มแปลงก่อนที่แท็บ 🌳 แปลง แล้วค่อยบันทึกจ่ายเจ้าของสวน</p>' : ''}
    ${owner && openPlots().length ? `<p class="hint" id="ownerInfo">${ownerInfo()}</p>` : ''}
    <div class="field"><label>${owner ? 'หมายเหตุ เช่น มัดจำ, งวดที่ 2' : 'จ่ายค่าอะไร (ไม่บังคับ)'}</label><input class="input" id="fNote" value="${esc(h.note)}"></div>
    ${photoBlock('ถ่ายรูปใบเสร็จ (ไม่บังคับ)')}
    ${dateField(h.date)}
    <button class="btn" id="saveBtn">บันทึก</button>
    ${rec ? '<button class="btn danger" id="delBtn">ลบรายการนี้</button>' : ''}
  `, (root) => {
    bindChips(root, '[data-pid]', (b) => { h.plotId = b.dataset.pid || null; const oi = $('#ownerInfo', root); if (oi) oi.textContent = ownerInfo(); });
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
    <div class="list">${list.map((s) => `<div class="row"><div class="grow"><div class="t">${KINDS[s.kind].name} ${wt(s.tons)} · ${fmt(s.amount)} บาท</div><div class="s">${thDate(s.date)} · ${esc(millName(s.millId) || 'ไม่ระบุโรงงาน')}</div></div><button class="btn small" data-paid="${s.id}">ได้เงินแล้ว</button></div>`).join('') || '<div class="empty">ไม่มีค้าง</div>'}</div>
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
