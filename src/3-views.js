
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
      ${Object.keys(KINDS).map((kk) => { const v = k(kk); return `<div class="kv"><span class="k">${KINDS[kk].name} ${wtBig(v.t)}</span><span class="v">${fmt(v.a)}</span></div>`; }).join('')}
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
  const past = pastPlots();
  view(`
    <button class="btn" id="newPlot">＋ เพิ่มแปลง</button>
    ${past.length ? '<button class="btn secondary mt" id="pastBtn">📋 แปลงที่เคยตัด (ไว้เทียบตอนประเมินราคา)</button>' : ''}
    ${groups.map((g) => `<div class="sec">${STATUSES[g.st]}</div><div class="list">${g.list.map(plotRow).join('')}</div>`).join('') || '<div class="empty mt">ยังไม่มีแปลง<br>กด "เพิ่มแปลง" เมื่อไปดูแปลงใหม่</div>'}
    <div class="sec">อื่นๆ</div>
    <div class="list">
      <a class="row" href="#/workers"><span class="ic">👷</span><div class="grow"><div class="t">ลูกน้อง</div></div><span class="chev">›</span></a>
      <a class="row" href="#/mills"><span class="ic">🏭</span><div class="grow"><div class="t">โรงงานที่ขายไม้</div></div><span class="chev">›</span></a>
    </div>
  `);
  $('#newPlot').onclick = () => plotSheet();
  const pb = $('#pastBtn'); if (pb) pb.onclick = () => pastPlotsSheet();
  $$('[data-plot]').forEach((el) => (el.onclick = () => (location.hash = '#/plot/' + el.dataset.plot)));
}
const plotFacts = (p) => [num(p.age) ? `อายุ ${fmt(p.age)} ปี` : '', num(p.trees) ? `${fmt(p.trees)} ต้น` : '', num(p.rai) ? `${fmt(p.rai)} ไร่` : '', SIZES[p.size] || ''].filter(Boolean).join(' · ');
function plotRow(p) {
  const st = plotStats(p);
  const s = [p.owner, plotFacts(p)].filter(Boolean).join(' · ');
  let right = '';
  if (['cutting', 'done', 'closed'].includes(p.status) && (st.sold || st.runCost)) right = `<span class="am ${st.profit >= 0 ? 'in' : 'out'}">${st.profit >= 0 ? '+' : '−'}${fmt(Math.abs(st.profit))}</span>`;
  else if (num(p.price)) right = `<span class="am muted">${fmt(p.price)}</span>`;
  return `<div class="row" data-plot="${p.id}"><span class="ic">${p.id === S.settings.curPlotId && p.status === 'cutting' ? '🪓' : '🌳'}</span><div class="grow"><div class="t">${esc(p.name)}</div><div class="s">${esc(s)}</div></div>${right}</div>`;
}
// Plots already cut (sold wood), newest first: what was paid and what came out, to compare when judging a new plot.
function pastPlots() {
  return S.plots.filter((p) => ['done', 'closed'].includes(p.status) || (p.status === 'cutting' && plotStats(p).sold))
    .map((p) => {
      const dates = [...S.sales, ...S.wages].filter((x) => x.plotId === p.id).map((x) => x.date).sort();
      return { p, st: plotStats(p), last: dates.at(-1) || p.created || '' };
    })
    .sort((a, b) => b.last.localeCompare(a.last));
}
function pastPlotsSheet() {
  const list = pastPlots();
  openSheet(`
    <h2>📋 แปลงที่เคยตัด<button class="x" data-close>×</button></h2>
    <p class="hint">ไว้เทียบตอนไปดูแปลงใหม่: แปลงแบบไหน ซื้อเท่าไหร่ ได้ไม้จริงเท่าไหร่</p>
    ${list.map(({ p, st }) => {
      const t = st.t.log + st.t.fire;
      return `<div class="card" data-goplot="${p.id}" style="cursor:pointer"><h3>${esc(p.name)} ${p.status === 'cutting' ? '<span class="status-pill cutting">ยังตัดอยู่</span>' : ''}</h3>
        ${plotFacts(p) ? `<p class="hint" style="margin:-4px 0 6px">${esc(plotFacts(p))}</p>` : ''}
        <div class="kv"><span class="k">ซื้อมา</span><span class="v">${st.buyCost ? money(st.buyCost) : '-'}</span></div>
        <div class="kv"><span class="k">ได้ไม้</span><span class="v">${wtBig(t)}${t ? `<br><small style="font-weight:500;color:var(--muted)">ท่อน ${wt(st.t.log)} · ฟืน ${wt(st.t.fire)}</small>` : ''}</span></div>
        ${num(p.rai) && t ? `<div class="kv"><span class="k">เฉลี่ยต่อไร่</span><span class="v">${wtBig(t / num(p.rai))}</span></div>` : ''}
        ${st.days ? `<div class="kv"><span class="k">ตัด</span><span class="v">${st.days} วัน</span></div>` : ''}
        <div class="kv"><span class="k">${st.profit >= 0 ? 'กำไร' : 'ขาดทุน'}</span><span class="v" style="color:${st.profit >= 0 ? 'var(--in)' : 'var(--out)'}">${money(st.profit)}</span></div>
      </div>`;
    }).join('') || '<div class="empty">ยังไม่มีแปลงที่ตัดแล้ว</div>'}
  `, (root) => {
    $$('[data-goplot]', root).forEach((el) => (el.onclick = () => { closeSheet(); setTimeout(() => (location.hash = '#/plot/' + el.dataset.goplot), 90); }));
  });
}
function viewPlot(id) {
  const p = plotById(id); if (!p) { location.hash = '#/plots'; return; }
  setTitle(p.name);
  const st = plotStats(p);
  const totalAct = st.t.log + st.t.fire, guess = num(p.guessTons);
  // wages grouped per day, so labour shows as a cost line like fuel does
  const wageDays = {};
  for (const w of S.wages.filter((x) => x.plotId === id)) (wageDays[w.date] = wageDays[w.date] || []).push(w);
  const records = [...S.sales.filter((x) => x.plotId === id).map((x) => ({ d: x.date, t: x.t || '', html: saleRow(x, true) })),
    ...S.expenses.filter((x) => x.plotId === id).map((x) => ({ d: x.date, t: x.t || '', html: expRow(x, true) })),
    ...Object.entries(wageDays).map(([d, ws]) => ({ d, t: ws.reduce((a, w) => (w.t > a ? w.t : a), ''), html: `<div class="row" data-wage="${d}"><span class="ic">👷</span><div class="grow"><div class="t">ค่าแรงลูกน้อง ${ws.length} คน</div><div class="s">${thDate(d)} · ${esc(ws.map((w) => workerName(w.workerId)).join(', '))}</div></div><span class="am out">−${fmt(sum(ws, (w) => w.amount))}</span></div>` }))]
    .sort((a, b) => b.d.localeCompare(a.d) || b.t.localeCompare(a.t));
  view(`
    <div class="chips" id="stChips">${Object.entries(STATUSES).map(([k, v]) => `<button class="chip ${p.status === k ? 'on' : ''}" data-st="${k}">${v}</button>`).join('')}</div>
    ${p.status !== 'closed' && p.status !== 'nobuy' && p.id !== S.settings.curPlotId ? '<button class="btn secondary" id="makeCur" style="margin-bottom:12px">🪓 ตั้งเป็นแปลงที่กำลังตัด</button>' : ''}
    ${p.id === S.settings.curPlotId && p.status === 'cutting' ? '<div class="notice info"><span>🪓</span><span class="grow">แปลงนี้คือแปลงที่กำลังตัด</span></div>' : ''}
    <div class="card"><h3>ข้อมูลแปลง</h3>
      ${p.owner ? `<div class="kv"><span class="k">เจ้าของสวน</span><span class="v">${esc(p.owner)}</span></div>` : ''}
      ${p.phone ? `<div class="kv"><span class="k">เบอร์โทร</span><span class="v"><a href="tel:${esc(p.phone)}" style="color:var(--brand)">📞 ${esc(p.phone)}</a></span></div>` : ''}
      ${num(p.age) ? `<div class="kv"><span class="k">อายุต้นยาง</span><span class="v">${fmt(p.age)} ปี</span></div>` : ''}
      ${num(p.trees) ? `<div class="kv"><span class="k">จำนวนต้น</span><span class="v">${fmt(p.trees)} ต้น</span></div>` : ''}
      ${SIZES[p.size] ? `<div class="kv"><span class="k">ขนาดต้น</span><span class="v">${SIZES[p.size]}</span></div>` : ''}
      ${num(p.rai) ? `<div class="kv"><span class="k">เนื้อที่</span><span class="v">${fmt(p.rai)} ไร่</span></div>` : ''}
      ${guess ? `<div class="kv"><span class="k">ประเมินไว้ว่าได้ไม้</span><span class="v">ประมาณ ${tons(guess)}</span></div>` : ''}
      ${p.note ? `<div class="kv"><span class="k">หมายเหตุ</span><span class="v">${esc(p.note)}</span></div>` : ''}
      ${p.lat ? `<a class="btn secondary small mt" style="display:inline-flex;align-items:center" href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}" target="_blank">📍 เปิดแผนที่ไปแปลง</a>` : ''}
      ${p.photo ? '<button class="btn secondary small mt" id="seePhoto">🖼 ดูรูปแปลง</button>' : ''}
      <div class="btn-row mt"><button class="btn secondary small" id="editPlot">✏️ แก้ไขข้อมูลแปลง</button></div>
    </div>
    <div class="card"><h3>🤝 ค่าซื้อแปลง</h3>
      <div class="kv"><span class="k">ราคาตกลง</span><span class="v">${num(p.price) ? money(p.price) : 'ยังไม่ได้ใส่'}</span></div>
      <div class="kv"><span class="k">จ่ายเจ้าของสวนแล้ว</span><span class="v">${money(st.ownerPaid)}</span></div>
      ${num(p.price) ? `<div class="kv total"><span class="k">ยังค้างจ่าย</span><span class="v" style="color:${st.owed ? 'var(--owe)' : 'var(--in)'}">${money(st.owed)}</span></div>` : ''}
      <button class="btn secondary small mt" id="payOwner">🤝 บันทึกจ่ายเจ้าของสวน</button>
    </div>
    ${totalAct || guess ? `<div class="card"><h3>🪵 ไม้ที่ขายแล้ว</h3>
      <div class="kv"><span class="k">ไม้ท่อน</span><span class="v">${wtBig(st.t.log)}</span></div>
      <div class="kv"><span class="k">ไม้ฟืน</span><span class="v">${wtBig(st.t.fire)}</span></div>
      <div class="kv total"><span class="k">รวม</span><span class="v">${wtBig(totalAct)}</span></div>
      ${guess ? `<p class="hint mt" style="margin-bottom:2px">ประเมินไว้ประมาณ ${tons(guess)} · ได้แล้ว ${Math.round((totalAct / guess) * 100)}%</p><div class="bar"><i style="width:${Math.min(100, (totalAct / guess) * 100)}%"></i></div>` : ''}
      ${num(p.rai) && totalAct ? `<p class="hint mt" style="margin-bottom:0">เฉลี่ย ${wtBig(totalAct / num(p.rai))} ต่อไร่</p>` : ''}
    </div>` : ''}
    <div class="card"><h3>💰 กำไรของแปลงนี้${['done', 'closed'].includes(p.status) ? '' : ' (ถึงตอนนี้)'}</h3>
      <div class="kv"><span class="k">ขายได้</span><span class="v" style="color:var(--in)">+${fmt(st.sold)}</span></div>
      <div class="kv"><span class="k">ค่าซื้อแปลง${num(p.price) ? '' : ' (ที่จ่ายแล้ว)'}</span><span class="v">−${fmt(st.buyCost)}</span></div>
      <div class="kv"><span class="k">ค่าแรงลูกน้อง${st.days ? ` (${st.days} วัน)` : ''}</span><span class="v">−${fmt(st.wageSum)}</span></div>
      ${['fuel', 'repair', 'other'].filter((c) => st.byCat[c]).map((c) => `<div class="kv"><span class="k">${CATS[c].name}</span><span class="v">−${fmt(st.byCat[c])}</span></div>`).join('')}
      <div class="kv total"><span class="k">${st.profit >= 0 ? 'กำไร' : 'ขาดทุน'}</span><span class="v" style="color:${st.profit >= 0 ? 'var(--in)' : 'var(--out)'}">${money(st.profit)}</span></div>
      ${!['done', 'closed'].includes(p.status) && st.profit < 0 && st.buyCost ? '<p class="hint mt" style="margin-bottom:0">ยังตัดไม่หมด ขาดทุนเพราะจ่ายค่าแปลงไปก่อน จะกลับเป็นกำไรเมื่อขายไม้ได้มากพอ</p>' : ''}
    </div>
    ${records.length ? `<div class="sec">รายการของแปลงนี้</div><div class="list">${records.slice(0, 80).map((x) => x.html).join('')}</div>` : ''}
    ${!records.length ? '<button class="btn danger" id="delPlot">ลบแปลงนี้</button>' : ''}
  `);
  $$('[data-st]').forEach((b) => (b.onclick = async () => {
    const next = b.dataset.st;
    if (next === 'closed' && st.owed && !ask(`ยังค้างจ่ายเจ้าของสวน ${money(st.owed)} ปิดบัญชีเลยไหม?`)) return;
    p.status = next;
    if (p.status === 'cutting') S.settings.curPlotId = p.id;
    else if (S.settings.curPlotId === p.id && ['closed', 'nobuy', 'done'].includes(p.status)) S.settings.curPlotId = null;
    await save(); refresh(); toast(`สถานะ: ${STATUSES[p.status]}`);
  }));
  const mc = $('#makeCur'); if (mc) mc.onclick = async () => { S.settings.curPlotId = p.id; if (p.status !== 'cutting') p.status = 'cutting'; await save(); refresh(); toast('ตั้งเป็นแปลงที่กำลังตัดแล้ว'); };
  $('#editPlot').onclick = () => plotSheet(p);
  $('#payOwner').onclick = () => { viewDate = todayISO(); expenseSheet('owner', null, p.id); };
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
function plotSheet(rec, { makeCurrent = false } = {}) {
  const h = rec ? { ...rec } : { name: '', owner: '', phone: '', rai: '', trees: '', age: '', size: '', guessTons: '', price: '', note: '', lat: null, lng: null, photo: null, status: makeCurrent ? 'cutting' : 'look' };
  openSheet(`
    <h2>🌳 ${rec ? 'แก้ไขแปลง' : 'เพิ่มแปลงใหม่'}<button class="x" data-close>×</button></h2>
    <div class="field"><label>ชื่อแปลง (เรียกให้จำง่าย)</label><input class="input" id="fName" placeholder="เช่น สวนลุงชม หลังวัด" value="${esc(h.name)}"></div>
    <div class="two">
      <div class="field"><label>เจ้าของสวน</label><input class="input" id="fOwner" value="${esc(h.owner)}"></div>
      <div class="field"><label>เบอร์โทร</label><input class="input" id="fPhone" inputmode="tel" value="${esc(h.phone)}"></div>
    </div>
    <div class="two">
      <div class="field"><label>อายุยาง (ปี)</label><input class="input" id="fAge" inputmode="numeric" value="${h.age || ''}"></div>
      <div class="field"><label>จำนวนต้น</label><input class="input" id="fTrees" inputmode="numeric" value="${h.trees || ''}"></div>
      <div class="field"><label>ไร่</label><input class="input" id="fRai" inputmode="decimal" value="${h.rai || ''}"></div>
    </div>
    <div class="field"><label>ขนาดต้นคร่าวๆ</label><div class="chips" id="sizeChips">${Object.entries(SIZES).map(([k, v]) => `<button type="button" class="chip ${h.size === k ? 'on' : ''}" data-size="${k}">${v}</button>`).join('')}</div></div>
    <div class="field"><label>ประเมินด้วยตาว่าได้ไม้ประมาณกี่ตัน (ไม่บังคับ)</label><input class="input" id="fGuess" inputmode="decimal" value="${h.guessTons || ''}"></div>
    <p class="hint">ใส่ไว้แล้วแอพจะเทียบกับที่ขายได้จริงตอนตัดเสร็จ ช่วยให้ประเมินแปลงต่อไปแม่นขึ้น</p>
    <div class="field"><label>ราคาที่ตกลงซื้อเหมาแปลง (บาท) ถ้ายังไม่ตกลง เว้นไว้ก่อน</label><input class="input" id="fPrice" inputmode="decimal" value="${h.price || ''}"></div>
    <button type="button" class="btn secondary small" id="gpsBtn" style="margin-bottom:6px">📍 ${h.lat ? 'บันทึกพิกัดใหม่ (ยืนอยู่ที่แปลง)' : 'บันทึกพิกัดตรงนี้ (ยืนอยู่ที่แปลง)'}</button>
    <p class="hint" id="gpsTxt" style="margin-top:0">${h.lat ? `บันทึกพิกัดไว้แล้ว (${(+h.lat).toFixed(5)}, ${(+h.lng).toFixed(5)})` : ''}</p>
    ${photoBlock('ถ่ายรูปแปลง (ไม่บังคับ)')}
    <div class="field"><label>หมายเหตุ</label><textarea class="input" id="fNote">${esc(h.note)}</textarea></div>
    <button class="btn" id="saveBtn">บันทึก</button>
  `, (root) => {
    bindPhoto(root, h);
    $$('[data-size]', root).forEach((b) => (b.onclick = () => {
      const on = h.size !== b.dataset.size; h.size = on ? b.dataset.size : '';
      $$('[data-size]', root).forEach((x) => x.classList.toggle('on', on && x === b));
    }));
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
        age: num($('#fAge', root).value) || '', size: h.size || '', guessTons: num($('#fGuess', root).value) || '', price: num($('#fPrice', root).value) || '',
        note: $('#fNote', root).value.trim(), lat: h.lat, lng: h.lng,
      });
      await storePhoto(r, h);
      if (!rec) { S.plots.push(r); if (makeCurrent) S.settings.curPlotId = r.id; }
      if (r.price && r.status === 'look') r.status = 'nego';
      await save(); closeSheet();
      setTimeout(() => { if (!rec && !makeCurrent) location.hash = '#/plot/' + r.id; else refresh(); }, 90);
      toast(rec ? 'บันทึกแล้ว' : 'เพิ่มแปลงแล้ว');
    };
  });
}

// ---------- โรงงาน ----------
function viewMills() {
  setTitle('โรงงาน');
  const lastTxt = (m, k) => { const ls = lastSale(m.id, k); return ls ? `${KINDS[k].name} ${pf(ls.price)} บาท/กก. (${thDate(ls.date)})` : ''; };
  view(`
    <p class="hint" style="margin-top:4px">ราคาไม้เปลี่ยนทุกวัน แอพจึงแสดงแค่ราคาครั้งล่าสุดที่ขายจริง ไว้ดูเทียบ</p>
    <div class="list">${S.mills.map((m) => { const s = [lastTxt(m, 'log'), lastTxt(m, 'fire')].filter(Boolean).join(' · '); return `<div class="row" data-mill="${m.id}"><span class="ic">🏭</span><div class="grow"><div class="t">${esc(m.name)}</div><div class="s">${s ? 'ขายล่าสุด ' + esc(s) : 'ยังไม่เคยขาย'}</div></div><span class="chev">›</span></div>`; }).join('') || '<div class="empty">ยังไม่มีโรงงาน</div>'}</div>
    <button class="btn secondary" id="addMill">＋ เพิ่มโรงงาน</button>
  `);
  const sheet = (m) => openSheet(`
    <h2>🏭 ${m ? 'แก้ไขโรงงาน' : 'เพิ่มโรงงาน'}<button class="x" data-close>×</button></h2>
    <div class="field"><label>ชื่อโรงงาน</label><input class="input" id="fName" value="${esc(m?.name)}"></div>
    <div class="field"><label>เบอร์โทร</label><input class="input" id="fPhone" inputmode="tel" value="${esc(m?.phone)}"></div>
    ${m?.phone ? `<a class="btn secondary" style="display:flex;align-items:center;justify-content:center;margin-bottom:12px" href="tel:${esc(m.phone)}">📞 โทรถามราคาวันนี้</a>` : ''}
    <button class="btn" id="saveBtn">บันทึก</button>
    ${m && !S.sales.some((s) => s.millId === m.id) ? '<button class="btn danger" id="delBtn">ลบโรงงานนี้</button>' : ''}`, (root) => {
    $('#saveBtn', root).onclick = async () => {
      const n = $('#fName', root).value.trim(); if (!n) return toast('ใส่ชื่อก่อน');
      const r = m || { id: uid() };
      Object.assign(r, { name: n, phone: $('#fPhone', root).value.trim() });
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
      <p class="hint" style="margin:0 0 6px"><b>สำรองอัตโนมัติในเครื่อง:</b> ${!isNative ? 'ใช้ได้เฉพาะในแอพ Android' : !S.autoBackup ? 'จะเริ่มหลังบันทึกรายการแรก' : S.autoBackup.ok ? (() => { const d = new Date(S.autoBackup.at); return `ล่าสุด ${thDate(isoOf(d))} ${pad(d.getHours())}:${pad(d.getMinutes())} น.`; })() : 'บันทึกไม่สำเร็จ ลองอนุญาตให้แอพเข้าถึงไฟล์'}</p>
      <p class="hint" style="margin:0 0 10px">ไฟล์อยู่ในโฟลเดอร์ <b>Documents › BuncheeMaiyang</b> ของมือถือ อยู่รอดแม้ลบแอพ แต่ถ้ามือถือหายหรือเสีย ไฟล์ก็หายด้วย จึงควรกด "ส่งออกไฟล์สำรอง" แล้วเลือก <b>Drive</b> (Google Drive) ทุกสัปดาห์ด้วย ไม่แนะนำ LINE เพราะไฟล์ในแชทหมดอายุ</p>
      <p class="hint" style="margin:0 0 10px">ส่งออกไฟล์สำรองล่าสุด: <b>${S.lastBackup ? thDate(S.lastBackup) : 'ยังไม่เคย'}</b></p>
      <button class="btn" id="bk">ส่งออกไฟล์สำรอง</button>
      <label class="btn secondary mt" style="display:flex;align-items:center;justify-content:center">นำเข้าไฟล์สำรอง<input type="file" id="imp" hidden></label>
    </div>
    <div class="list">
      <a class="row" href="#/workers"><span class="ic">👷</span><div class="grow"><div class="t">ลูกน้อง</div></div><span class="chev">›</span></a>
      <a class="row" href="#/mills"><span class="ic">🏭</span><div class="grow"><div class="t">โรงงานที่ขายไม้</div></div><span class="chev">›</span></a>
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
  const rows = [['วันที่', 'ประเภท', 'รายละเอียด', 'แปลง', 'กก.', 'ราคา/กก.', 'เงินเข้า', 'เงินออก', 'หมายเหตุ']];
  const all = [
    ...S.sales.map((s) => [s.date, 'ขายไม้', `${KINDS[s.kind].name} · ${millName(s.millId)}${s.paid ? '' : ' (ยังไม่ได้เงิน)'}`, plotName(s.plotId), s.kg ?? kgOf(s.tons), s.price, s.amount, '', s.note]),
    ...S.expenses.map((e) => [e.date, CATS[e.cat].name, '', plotName(e.plotId), '', '', '', e.amount, e.note]),
    ...S.wages.map((w) => [w.date, 'ค่าแรง', workerName(w.workerId), plotName(w.plotId), '', '', '', w.amount, '']),
    ...S.workerPays.map((p) => [p.date, 'ให้เงินลูกน้อง (หักค่าแรง)', workerName(p.workerId), '', '', '', '', '', `${p.amount} ${p.note || ''}`]),
  ].sort((a, b) => a[0].localeCompare(b[0]));
  const csv = '\ufeff' + [...rows, ...all].map((r) => r.map(q).join(',')).join('\r\n');
  shareFile(`bunchee-maiyang-${todayISO()}.csv`, csv, 'text/csv');
}
async function exportBackup() {
  try {
    const data = await backupJSON();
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
  if (isNative && S.sales.length + S.expenses.length + S.wages.length) scheduleAutoBackup();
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
