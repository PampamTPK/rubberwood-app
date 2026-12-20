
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
