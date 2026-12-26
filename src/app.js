import {
  MODES, billFor, catchFee, dayKey, daySummary, fishBalance, minutesBetween,
  openSessions, seatFee, seatLayout, sessionAt, shiftDay, initialState,
} from './logic.js';
import { load, newId, onExternalChange, save } from './store.js';
import { sampleState } from './sample.js';

const view = document.getElementById('view');
const sheet = document.getElementById('sheet');
const toastBox = document.getElementById('toast');

let state = load();
let pondId = state.ponds[0]?.id;
let day = dayKey(Date.now());
let submitSheet = null;
let toastTimer;

// ---------- ตัวช่วย ----------
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const baht = (n) => `฿${n.toLocaleString('th-TH')}`;
const kilo = (n) => `${n.toLocaleString('th-TH', { maximumFractionDigits: 2 })} กก.`;
const clock = (t) => new Date(t).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
const shortDay = (t) => new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
const elapsed = (from, to = Date.now()) => {
  const m = minutesBetween(from, to);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};
const elapsedWithSeconds = (from) => {
  const s = Math.max(0, Math.floor((Date.now() - from) / 1000));
  return `${elapsed(from)}:${String(s % 60).padStart(2, '0')}`;
};
const pondOf = (id) => state.ponds.find((p) => p.id === id);
const speciesOf = (id) => state.species.find((s) => s.id === id);
const sessionOf = (id) => state.sessions.find((s) => s.id === id);
const nameOf = (s) => s.name || 'ลูกค้าทั่วไป';
const placeOf = (s) => `${pondOf(s.pondId)?.name ?? 'บ่อที่ลบแล้ว'} ที่นั่ง ${s.seat}`;

function toast(text) {
  toastBox.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastBox.textContent = ''; }, 3500);
}

function commit(message) {
  const saved = save(state);
  render();
  toast(saved ? message : 'บันทึกลงเครื่องไม่ได้ ข้อมูลจะหายเมื่อปิดหน้านี้');
}

// ---------- หน้าจอ ----------
function pondView() {
  const pond = pondOf(pondId) ?? state.ponds[0];
  pondId = pond.id;
  const guests = openSessions(state).filter((s) => s.pondId === pond.id).sort((a, b) => a.startedAt - b.startedAt);
  const sides = seatLayout(pond.seats);
  const seat = (n) => {
    const s = sessionAt(state, pond.id, n);
    return s
      ? `<button class="seat busy" data-act="guest" data-id="${esc(s.id)}" aria-label="ที่นั่ง ${n} ${esc(nameOf(s))} กำลังตก"><b>${n}</b><small data-elapsed="${s.startedAt}">${elapsed(s.startedAt)}</small></button>`
      : `<button class="seat" data-act="checkin" data-seat="${n}" aria-label="ที่นั่ง ${n} ว่าง กดเพื่อเช็กอิน">${n}</button>`;
  };
  const side = (name) => `<div class="${name}">${sides[name].map(seat).join('')}</div>`;
  return `
    <div class="bank"><div class="wrap">
      <div class="tabs" role="group" aria-label="เลือกบ่อ">${state.ponds.map((p) => `<button data-act="pond" data-id="${esc(p.id)}" aria-pressed="${p.id === pond.id}">${esc(p.name)}</button>`).join('')}</div>
      <div class="map">
        ${side('top')}${side('left')}
        <div class="water">
          <svg viewBox="0 0 240 220" preserveAspectRatio="none" aria-hidden="true"><path d="M36 62c14 0 14-7 28-7s14 7 28 7M150 40c12 0 12-6 24-6s12 6 24 6M28 150c12 0 12-6 24-6s12 6 24 6M136 178c16 0 16-8 32-8s16 8 32 8M96 200c10 0 10-5 20-5"/></svg>
          <h1>${esc(pond.name)}</h1><p>ว่าง ${pond.seats - guests.length} จาก ${pond.seats} ที่</p>
        </div>
        ${side('right')}${side('bottom')}
      </div>
    </div></div>
    <section class="wrap">
      <div class="head"><h2>กำลังตกอยู่ ${guests.length} คน</h2></div>
      ${guests.length ? `<ul class="rows">${guests.map((s) => `<li><button class="row" data-act="guest" data-id="${esc(s.id)}">
        <span class="badge">${s.seat}</span>
        <span><strong>${esc(nameOf(s))}</strong><span class="soft small">เริ่ม ${clock(s.startedAt)} · ${MODES[s.pricing.mode]}</span></span>
        <span class="end"><strong data-total="${esc(s.id)}">${baht(billFor(state, s, Date.now()).total)}</strong><span class="soft small"><span data-elapsed="${s.startedAt}">${elapsed(s.startedAt)}</span> ชม.</span></span>
      </button></li>`).join('')}</ul>` : '<p class="empty">ยังไม่มีลูกค้าในบ่อนี้ แตะที่นั่งว่างเพื่อเช็กอิน</p>'}
    </section>`;
}

function fishView() {
  const log = [
    ...state.stock.map((x) => ({ ...x, kind: 'stock' })),
    ...state.catches.map((x) => ({ ...x, kind: 'catch' })),
  ].sort((a, b) => b.at - a.at);
  const shown = log.slice(0, 50);
  const describe = (x) => {
    if (x.kind === 'stock') return ['ปล่อยลงบ่อ', ''];
    const s = x.sessionId && sessionOf(x.sessionId);
    return [`${s ? nameOf(s) : 'ไม่ระบุลูกค้า'} ${x.kept ? 'นำกลับ' : 'จับแล้วปล่อยคืน'}`, catchFee(x) ? baht(catchFee(x)) : ''];
  };
  return `
    <div class="wrap top-space">
      <h1>ปลาในบ่อ</h1>
      <div class="pair" style="margin-top:14px"><button class="btn main" data-act="catch">บันทึกจับปลา</button><button class="btn" data-act="stock">บันทึกปล่อยปลา</button></div>
    </div>
    ${state.ponds.map((p) => {
      const rows = fishBalance(state, p.id);
      return `<section class="wrap"><h2>${esc(p.name)}</h2>${rows.length ? `<ul class="rows">${rows.map((r) => `<li class="row two"><span><strong>${esc(r.species.name)}</strong><span class="soft small">ปล่อย ${r.stocked} · นำกลับ ${r.taken}</span></span><span class="end">${r.left >= 0 ? `<strong>เหลือราว ${r.left} ตัว</strong>` : '<strong class="error">ยอดปล่อยไม่ครบ</strong>'}</span></li>`).join('')}</ul>` : '<p class="empty">ยังไม่มีบันทึกปลาในบ่อนี้</p>'}</section>`;
    }).join('')}
    <section class="wrap"><h2>บันทึกล่าสุด</h2>
      ${shown.length ? `<ul class="rows">${shown.map((x) => {
        const [what, money] = describe(x);
        return `<li><button class="row two" data-act="record" data-kind="${x.kind}" data-id="${esc(x.id)}"><span><strong>${esc(speciesOf(x.speciesId)?.name ?? 'ปลา')} ${x.count} ตัว${x.kg ? ` · ${kilo(x.kg)}` : ''}</strong><span class="soft small">${esc(what)} · ${esc(pondOf(x.pondId)?.name ?? '')}</span></span><span class="end"><strong>${money}</strong><span class="soft small">${shortDay(x.at)} ${clock(x.at)}</span></span></button></li>`;
      }).join('')}</ul>${log.length > shown.length ? `<p class="soft small">แสดง 50 รายการล่าสุดจาก ${log.length}</p>` : ''}` : '<p class="empty">เริ่มจากบันทึกจำนวนปลาที่ปล่อยลงบ่อ</p>'}
    </section>`;
}

function moneyView() {
  const d = daySummary(state, day);
  const today = dayKey(Date.now());
  const label = new Date(`${day}T12:00`).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const waiting = openSessions(state);
  const due = waiting.reduce((n, s) => n + billFor(state, s, Date.now()).total, 0);
  return `
    <div class="takings"><div class="wrap">
      <div class="day"><button class="btn icon" data-act="day" data-by="-1" aria-label="วันก่อนหน้า">‹</button>
        <label>${day === today ? 'วันนี้ ' : ''}${label}<input id="day" type="date" value="${day}" max="${today}" aria-label="เลือกวันที่"></label>
        <button class="btn icon" data-act="day" data-by="1" aria-label="วันถัดไป"${day >= today ? ' disabled' : ''}>›</button></div>
      <p>รายได้ที่เก็บแล้ว</p><h1>${baht(d.total)}</h1><p>${d.bills.length} บิล</p>
      ${d.total ? `<div class="split" aria-hidden="true">${d.seat ? `<i class="a" style="flex:${d.seat}"></i>` : ''}${d.fish ? `<i class="b" style="flex:${d.fish}"></i>` : ''}</div>` : '<br>'}
      <div class="keys"><p><span>ค่าที่นั่ง</span><strong>${baht(d.seat)}</strong></p><p><span>ค่าปลา</span><strong>${baht(d.fish)}</strong></p></div>
    </div></div>
    <section class="wrap"><dl class="facts">
      <div><dt>เงินสด</dt><dd>${baht(d.cash)}</dd></div><div><dt>เงินโอน</dt><dd>${baht(d.transfer)}</dd></div>
      ${d.ponds.map((p) => `<div><dt>${esc(p.name)}</dt><dd>${baht(p.total)}</dd></div>`).join('')}
      <div><dt>ปลาที่จับได้</dt><dd>${d.caught} ตัว</dd></div><div><dt>ลูกค้านำกลับ</dt><dd>${kilo(d.keptKg)}</dd></div>
      ${d.stocked ? `<div><dt>ปล่อยลงบ่อ</dt><dd>${d.stocked} ตัว</dd></div>` : ''}
      ${day === today && waiting.length ? `<div><dt>ยังไม่เก็บ ${waiting.length} คน</dt><dd>${baht(due)}</dd></div>` : ''}
    </dl></section>
    <section class="wrap"><h2>บิลของวัน</h2>
      ${d.bills.length ? `<ul class="rows">${d.bills.map((s) => `<li><button class="row two" data-act="bill" data-id="${esc(s.id)}"><span><strong>${esc(nameOf(s))}</strong><span class="soft small">${esc(placeOf(s))} · ${elapsed(s.startedAt, s.endedAt)} ชม.</span></span><span class="end"><strong>${baht(s.bill.total)}</strong><span class="soft small">${s.method === 'cash' ? 'เงินสด' : 'โอน'} ${clock(s.endedAt)}</span></span></button></li>`).join('')}</ul>` : '<p class="empty">ยังไม่มีบิลในวันนี้ บิลจะขึ้นที่นี่เมื่อเก็บเงินลูกค้า</p>'}
    </section>`;
}

function setupView() {
  const p = state.pricing;
  return `
    <div class="wrap top-space"><h1>ตั้งค่า</h1></div>
    <section class="wrap"><div class="head"><h2>ราคา</h2><button class="btn quiet" data-act="pricing">แก้ราคา</button></div>
      <dl class="facts"><div><dt>แบบหลัก</dt><dd>${MODES[p.mode]}</dd></div><div><dt>รายชั่วโมง</dt><dd>${baht(p.hourlyRate)} / คัน</dd></div>
      <div><dt>เหมา ${p.flatHours} ชม.</dt><dd>${baht(p.flatRate)} / คัน</dd></div><div><dt>เวลาผ่อนผัน</dt><dd>${p.graceMinutes} นาที</dd></div></dl>
      <p class="hint" style="margin-top:12px">รายชั่วโมงคิดขั้นต่ำ 1 ชั่วโมง เศษปัดขึ้นทีละ 30 นาที แบบเหมาถ้าเกินเวลาคิดเพิ่มตามราคารายชั่วโมง</p>
    </section>
    <section class="wrap"><div class="head"><h2>ปลาและราคาต่อกิโล</h2><button class="btn quiet" data-act="species">เพิ่มปลา</button></div>
      <ul class="rows">${state.species.map((s) => `<li><button class="row two" data-act="species" data-id="${esc(s.id)}"><strong>${esc(s.name)}</strong><span class="num">${baht(s.price)} / กก.</span></button></li>`).join('')}</ul></section>
    <section class="wrap"><div class="head"><h2>บ่อ</h2><button class="btn quiet" data-act="edit-pond">เพิ่มบ่อ</button></div>
      <ul class="rows">${state.ponds.map((x) => `<li><button class="row two" data-act="edit-pond" data-id="${esc(x.id)}"><strong>${esc(x.name)}</strong><span class="num">${x.seats} ที่นั่ง</span></button></li>`).join('')}</ul></section>
    <section class="wrap"><h2>ข้อมูลในเครื่องนี้</h2><p class="soft" style="margin:6px 0 14px">ข้อมูลเก็บอยู่ในเบราว์เซอร์ของเครื่องนี้เท่านั้น ยังไม่ซิงก์กับเครื่องอื่น</p>
      <div class="pair"><button class="btn" data-act="sample">ใส่ข้อมูลตัวอย่าง</button><button class="btn" data-act="reset">ล้างข้อมูลทั้งหมด</button></div></section>`;
}

const views = { pond: pondView, fish: fishView, money: moneyView, setup: setupView };
const currentTab = () => (Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'pond');

function render() {
  const tab = currentTab();
  view.innerHTML = views[tab]();
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === `#${tab}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

function tick() {
  for (const el of document.querySelectorAll('[data-elapsed]')) el.textContent = elapsed(Number(el.dataset.elapsed));
  for (const el of document.querySelectorAll('[data-clock]')) el.textContent = elapsedWithSeconds(Number(el.dataset.clock));
  for (const el of document.querySelectorAll('[data-total],[data-seatfee]')) {
    const s = sessionOf(el.dataset.total ?? el.dataset.seatfee);
    if (s) el.textContent = baht(el.dataset.total ? billFor(state, s, Date.now()).total : seatFee(s, Date.now()));
  }
}

// ---------- แผ่นกรอกข้อมูล ----------
function openSheet(title, body, onSubmit) {
  submitSheet = onSubmit ?? null;
  sheet.innerHTML = `<div class="sheet-head"><h2 id="sheet-title">${esc(title)}</h2><button type="button" class="btn quiet" data-act="close">ปิด</button></div>${body}`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}

const errorLine = '<p class="error" role="alert"></p>';
const options = (list, selected) => list.map((x) => `<option value="${esc(x.id)}"${x.id === selected ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
const radios = (name, list, selected) => `<div class="choice">${Object.entries(list).map(([v, label]) => `<label><input type="radio" name="${name}" value="${v}"${v === selected ? ' checked' : ''}>${label}</label>`).join('')}</div>`;
const countField = (value = '') => `<label>จำนวน (ตัว)<input name="count" type="number" inputmode="numeric" min="1" max="100000" step="1" value="${value}" required></label>`;

function confirmSheet(title, text, button, action) {
  openSheet(title, `<form><p>${esc(text)}</p><div class="pair"><button type="button" class="btn" data-act="close">ไม่ใช่</button><button class="btn pay">${esc(button)}</button></div>${errorLine}</form>`, action);
}

function checkinSheet(seat) {
  const pond = pondOf(pondId);
  openSheet(`เช็กอิน ${pond.name} ที่นั่ง ${seat}`, `<form>
    <label>ชื่อลูกค้า <input name="name" maxlength="60" autocomplete="off" placeholder="ไม่ใส่ก็ได้"></label>
    <fieldset><legend>คิดเงินแบบ</legend>${radios('mode', { hourly: 'รายชั่วโมง', flat: `เหมา ${state.pricing.flatHours} ชม.`, weight: 'ตามน้ำหนัก' }, state.pricing.mode)}</fieldset>
    <div class="pair"><label>จำนวนคัน<input name="rods" type="number" inputmode="numeric" min="1" max="10" step="1" value="1" required></label>
    <label>เวลาเริ่ม<input name="start" type="time"></label></div>
    <p class="hint">เว้นเวลาเริ่มไว้ถ้าเริ่มจับเวลาตอนนี้</p>
    ${errorLine}<button class="btn main">เริ่มจับเวลา</button></form>`, (f) => {
    if (sessionAt(state, pond.id, seat)) return 'ที่นั่งนี้มีลูกค้าแล้ว';
    const now = Date.now();
    let startedAt = now;
    if (f.get('start')) {
      const [h, m] = f.get('start').split(':').map(Number);
      startedAt = new Date(now).setHours(h, m, 0, 0);
      if (startedAt > now) return 'เวลาเริ่มต้องไม่เกินเวลาตอนนี้';
    }
    state.sessions.push({
      id: newId(), pondId: pond.id, seat, name: f.get('name').trim(), rods: Number(f.get('rods')),
      startedAt, pricing: { ...state.pricing, mode: f.get('mode') },
    });
    commit(`เช็กอินที่นั่ง ${seat} แล้ว`);
  });
}

function catchList(sessionId) {
  const list = state.catches.filter((c) => c.sessionId === sessionId);
  return list.map((c) => `<div><dt>${esc(speciesOf(c.speciesId)?.name ?? 'ปลา')} ${c.count} ตัว${c.kept ? ` · ${kilo(c.kg)}` : ' ปล่อยคืน'}</dt><dd class="num">${baht(catchFee(c))}</dd></div>`).join('');
}

function guestSheet(id) {
  const s = sessionOf(id);
  if (!s || s.endedAt) return;
  openSheet(`${nameOf(s)} · ${placeOf(s)}`, `<div class="stack">
    <div><p class="clock" data-clock="${s.startedAt}">${elapsedWithSeconds(s.startedAt)}</p><p class="soft">เริ่ม ${clock(s.startedAt)} · ${MODES[s.pricing.mode]} · ${s.rods} คัน</p></div>
    <dl class="bill"><div><dt>ค่าที่นั่ง</dt><dd class="num" data-seatfee="${esc(id)}">${baht(seatFee(s, Date.now()))}</dd></div>${catchList(id)}
    <div class="sum"><dt>ยอดตอนนี้</dt><dd data-total="${esc(id)}">${baht(billFor(state, s, Date.now()).total)}</dd></div></dl>
    <div class="pair"><button class="btn" data-act="catch" data-id="${esc(id)}">บันทึกจับปลา</button><button class="btn pay" data-act="checkout" data-id="${esc(id)}">เก็บเงิน</button></div>
    <button class="btn quiet" data-act="cancel-checkin" data-id="${esc(id)}">ยกเลิกการเช็กอินนี้</button></div>`);
}

function checkoutSheet(id) {
  const s = sessionOf(id);
  if (!s || s.endedAt) return;
  const at = Date.now(); // หยุดเวลาตอนเปิดหน้านี้ ยอดจึงไม่ขยับระหว่างลูกค้าจ่าย
  const bill = billFor(state, s, at);
  openSheet(`เก็บเงิน ${nameOf(s)}`, `<form>
    <p class="soft">${esc(placeOf(s))} · ${clock(s.startedAt)} ถึง ${clock(at)} รวม ${elapsed(s.startedAt, at)} ชม.</p>
    <dl class="bill"><div><dt>ค่าที่นั่ง ${MODES[s.pricing.mode]} × ${s.rods} คัน</dt><dd class="num">${baht(bill.seat)}</dd></div>${catchList(id)}
    <div class="sum"><dt>รวม</dt><dd>${baht(bill.total)}</dd></div></dl>
    ${errorLine}<div class="pair"><button class="btn pay" name="method" value="cash">รับเงินสดแล้ว</button><button class="btn pay" name="method" value="transfer">รับโอนแล้ว</button></div></form>`, (f) => {
    const open = sessionOf(id);
    if (!open || open.endedAt) return 'บิลนี้ปิดไปแล้ว';
    if (billFor(state, open, at).total !== bill.total) return 'รายการเปลี่ยนไปแล้ว ปิดแล้วเปิดหน้านี้ใหม่';
    Object.assign(open, { endedAt: at, bill, method: f.get('method') });
    commit(`เก็บเงิน ${baht(bill.total)} แล้ว`);
  });
}

function billSheet(id) {
  const s = sessionOf(id);
  if (!s?.bill) return;
  openSheet(`บิล ${nameOf(s)}`, `<form>
    <p class="soft">${esc(placeOf(s))} · ${clock(s.startedAt)} ถึง ${clock(s.endedAt)} · ${s.method === 'cash' ? 'เงินสด' : 'โอน'}</p>
    <dl class="bill"><div><dt>ค่าที่นั่ง ${MODES[s.pricing.mode]} × ${s.rods} คัน</dt><dd class="num">${baht(s.bill.seat)}</dd></div>${catchList(id)}
    <div class="sum"><dt>รวม</dt><dd>${baht(s.bill.total)}</dd></div></dl>
    <p class="hint">ถ้าเก็บเงินผิด เปิดบิลใหม่ได้ ลูกค้าจะกลับไปที่นั่งเดิมและเวลานับต่อจากตอนเริ่ม</p>
    ${errorLine}<button class="btn">เปิดบิลใหม่</button></form>`, () => {
    const bill = sessionOf(id);
    const pond = pondOf(bill.pondId);
    if (!pond || bill.seat > pond.seats) return 'ที่นั่งนี้ไม่มีแล้ว';
    if (sessionAt(state, bill.pondId, bill.seat)) return 'มีลูกค้าอื่นนั่งที่นี่อยู่ จึงเปิดบิลใหม่ไม่ได้';
    delete bill.endedAt;
    delete bill.bill;
    delete bill.method;
    commit('เปิดบิลใหม่แล้ว ดูได้ในผังบ่อ');
  });
}

function catchSheet(sessionId) {
  const guests = openSessions(state).map((s) => ({ id: s.id, name: `${nameOf(s)} (${placeOf(s)})` }));
  const chosen = sessionId ?? guests[0]?.id;
  openSheet('บันทึกจับปลา', `<form>
    <label>คนจับ<select name="who">${options(guests, chosen)}${state.ponds.map((p) => `<option value="pond:${esc(p.id)}">ไม่ระบุลูกค้า (${esc(p.name)})</option>`).join('')}</select></label>
    <label>ปลา<select name="species">${state.species.map((s) => `<option value="${esc(s.id)}">${esc(s.name)} ${baht(s.price)}/กก.</option>`).join('')}</select></label>
    <fieldset><legend>จับแล้ว</legend>${radios('kept', { yes: 'นำกลับ', no: 'ปล่อยคืนบ่อ' }, 'yes')}</fieldset>
    <div class="pair">${countField(1)}<label>น้ำหนักรวม (กก.)<input name="kg" type="number" inputmode="decimal" min="0" max="10000" step="0.01"></label></div>
    <p class="hint">คิดเงินเฉพาะปลาที่ลูกค้านำกลับ</p>
    ${errorLine}<button class="btn main">บันทึก</button></form>`, (f) => {
    const kept = f.get('kept') === 'yes';
    const kg = Number(f.get('kg')) || 0;
    if (kept && kg <= 0) return 'ใส่น้ำหนักปลาที่นำกลับ เพื่อคิดเงิน';
    const who = f.get('who');
    const s = who.startsWith('pond:') ? null : sessionOf(who);
    if (s?.endedAt) return 'ลูกค้าคนนี้เก็บเงินไปแล้ว';
    const sp = speciesOf(f.get('species'));
    state.catches.push({
      id: newId(), sessionId: s?.id ?? null, pondId: s?.pondId ?? who.slice(5), speciesId: sp.id,
      count: Number(f.get('count')), kg, kept, pricePerKg: sp.price, at: Date.now(),
    });
    commit(`บันทึก${sp.name}แล้ว`);
  });
}

function stockSheet() {
  openSheet('บันทึกปล่อยปลา', `<form>
    <div class="pair"><label>บ่อ<select name="pond">${options(state.ponds, pondId)}</select></label><label>ปลา<select name="species">${options(state.species)}</select></label>
    ${countField()}<label>น้ำหนักรวม (กก.)<input name="kg" type="number" inputmode="decimal" min="0" max="100000" step="0.01" placeholder="ไม่ใส่ก็ได้"></label></div>
    ${errorLine}<button class="btn main">บันทึก</button></form>`, (f) => {
    state.stock.push({
      id: newId(), pondId: f.get('pond'), speciesId: f.get('species'),
      count: Number(f.get('count')), kg: Number(f.get('kg')) || 0, at: Date.now(),
    });
    commit(`บันทึกปล่อยปลา ${f.get('count')} ตัวแล้ว`);
  });
}

function recordSheet(kind, id) {
  const list = kind === 'stock' ? 'stock' : 'catches';
  const x = state[list].find((r) => r.id === id);
  if (!x) return;
  confirmSheet('ลบบันทึกนี้?', `${speciesOf(x.speciesId)?.name ?? 'ปลา'} ${x.count} ตัว ${kilo(x.kg)} เมื่อ ${shortDay(x.at)} ${clock(x.at)}`, 'ลบบันทึก', () => {
    if (x.sessionId && sessionOf(x.sessionId)?.endedAt) return 'ปลานี้อยู่ในบิลที่เก็บเงินแล้ว ให้เปิดบิลใหม่ในหน้าสรุปรายได้ก่อน';
    state[list] = state[list].filter((r) => r.id !== id);
    commit('ลบบันทึกแล้ว');
  });
}

function cancelCheckinSheet(id) {
  const s = sessionOf(id);
  confirmSheet('ยกเลิกการเช็กอิน?', `${nameOf(s)} ${placeOf(s)} จะถูกลบพร้อมปลาที่บันทึกไว้ และไม่คิดเงิน`, 'ยกเลิกเช็กอิน', () => {
    if (sessionOf(id)?.endedAt) return 'บิลนี้เก็บเงินไปแล้ว';
    state.sessions = state.sessions.filter((x) => x.id !== id);
    state.catches = state.catches.filter((c) => c.sessionId !== id);
    commit('ยกเลิกการเช็กอินแล้ว');
  });
}

function pricingSheet() {
  const p = state.pricing;
  const field = (name, label, value, min, max) => `<label>${label}<input name="${name}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${value}" required></label>`;
  openSheet('แก้ราคา', `<form>
    <fieldset><legend>แบบหลักตอนเช็กอิน</legend>${radios('mode', { hourly: 'รายชั่วโมง', flat: 'เหมาต่อรอบ', weight: 'ตามน้ำหนัก' }, p.mode)}</fieldset>
    <div class="pair">${field('hourlyRate', 'รายชั่วโมง (บาท)', p.hourlyRate, 0, 100000)}${field('flatRate', 'ราคาเหมา (บาท)', p.flatRate, 0, 100000)}
    ${field('flatHours', 'เหมากี่ชั่วโมง', p.flatHours, 1, 24)}${field('graceMinutes', 'ผ่อนผัน (นาที)', p.graceMinutes, 0, 29)}</div>
    <p class="hint">ราคาใหม่ใช้กับลูกค้าที่เช็กอินหลังจากนี้</p>
    ${errorLine}<button class="btn main">บันทึกราคา</button></form>`, (f) => {
    state.pricing = {
      mode: f.get('mode'), hourlyRate: Number(f.get('hourlyRate')), flatRate: Number(f.get('flatRate')),
      flatHours: Number(f.get('flatHours')), graceMinutes: Number(f.get('graceMinutes')),
    };
    commit('บันทึกราคาแล้ว');
  });
}

function speciesSheet(id) {
  const s = id ? speciesOf(id) : null;
  openSheet(s ? `แก้${s.name}` : 'เพิ่มปลา', `<form><div class="pair">
    <label>ชื่อปลา<input name="name" maxlength="40" autocomplete="off" value="${esc(s?.name ?? '')}" required></label>
    <label>บาทต่อกิโล<input name="price" type="number" inputmode="numeric" min="0" max="100000" step="1" value="${s?.price ?? ''}" required></label></div>
    ${errorLine}<button class="btn main">บันทึก</button></form>`, (f) => {
    const name = f.get('name').trim();
    if (!name) return 'ใส่ชื่อปลา';
    if (state.species.some((x) => x.name === name && x.id !== id)) return 'มีปลาชื่อนี้แล้ว';
    const data = { name, price: Number(f.get('price')) };
    if (id) Object.assign(speciesOf(id), data);
    else state.species.push({ id: newId(), ...data });
    commit(`บันทึก${name}แล้ว`);
  });
}

function pondSheet(id) {
  const p = id ? pondOf(id) : null;
  openSheet(p ? `แก้ ${p.name}` : 'เพิ่มบ่อ', `<form><div class="pair">
    <label>ชื่อบ่อ<input name="name" maxlength="30" autocomplete="off" value="${esc(p?.name ?? '')}" required></label>
    <label>จำนวนที่นั่ง<input name="seats" type="number" inputmode="numeric" min="1" max="60" step="1" value="${p?.seats ?? 10}" required></label></div>
    ${errorLine}<button class="btn main">บันทึก</button>
    ${p ? `<button type="button" class="btn quiet" data-act="delete-pond" data-id="${esc(id)}">ลบบ่อนี้</button>` : ''}</form>`, (f) => {
    const name = f.get('name').trim();
    const seats = Number(f.get('seats'));
    if (!name) return 'ใส่ชื่อบ่อ';
    if (id && openSessions(state).some((s) => s.pondId === id && s.seat > seats)) return 'มีลูกค้านั่งอยู่ในที่นั่งที่จะลดออก';
    if (id) Object.assign(pondOf(id), { name, seats });
    else state.ponds.push({ id: newId(), name, seats });
    commit(`บันทึก ${name} แล้ว`);
  });
}

function deletePondSheet(id) {
  confirmSheet('ลบบ่อนี้?', `${pondOf(id).name} จะหายจากผังบ่อ`, 'ลบบ่อ', () => {
    if (state.ponds.length === 1) return 'ต้องมีอย่างน้อยหนึ่งบ่อ';
    if (['sessions', 'stock', 'catches'].some((k) => state[k].some((x) => x.pondId === id))) return 'บ่อนี้มีประวัติอยู่ จึงลบไม่ได้';
    state.ponds = state.ponds.filter((p) => p.id !== id);
    commit('ลบบ่อแล้ว');
  });
}

function replaceAll(next, message) {
  state = next;
  pondId = state.ponds[0].id;
  day = dayKey(Date.now());
  commit(message);
}

const actions = {
  close: () => sheet.close(),
  pond: (d) => { pondId = d.id; render(); view.querySelector('.tabs [aria-pressed=true]').focus(); },
  checkin: (d) => checkinSheet(Number(d.seat)),
  guest: (d) => guestSheet(d.id),
  catch: (d) => catchSheet(d.id),
  checkout: (d) => checkoutSheet(d.id),
  'cancel-checkin': (d) => cancelCheckinSheet(d.id),
  stock: stockSheet,
  record: (d) => recordSheet(d.kind, d.id),
  bill: (d) => billSheet(d.id),
  day: (d) => { day = shiftDay(day, Number(d.by)); render(); view.querySelector(`[data-by="${d.by}"]`).focus(); },
  pricing: pricingSheet,
  species: (d) => speciesSheet(d.id),
  'edit-pond': (d) => pondSheet(d.id),
  'delete-pond': (d) => deletePondSheet(d.id),
  sample: () => confirmSheet('ใส่ข้อมูลตัวอย่าง?', 'ข้อมูลในเครื่องนี้ทั้งหมดจะถูกแทนที่ด้วยข้อมูลตัวอย่าง', 'ใส่ตัวอย่าง', () => replaceAll(sampleState(Date.now()), 'ใส่ข้อมูลตัวอย่างแล้ว')),
  reset: () => confirmSheet('ล้างข้อมูลทั้งหมด?', 'ลูกค้า บิล บันทึกปลา และการตั้งค่าในเครื่องนี้จะหายและกู้คืนไม่ได้', 'ล้างข้อมูล', () => replaceAll(initialState(), 'ล้างข้อมูลแล้ว')),
};

document.addEventListener('click', (e) => {
  if (e.target === sheet) return sheet.close();
  const button = e.target.closest('[data-act]');
  if (button) actions[button.dataset.act](button.dataset);
});

sheet.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!submitSheet) return;
  const error = submitSheet(new FormData(e.target, e.submitter));
  if (error) e.target.querySelector('.error').textContent = error;
  else sheet.close();
});

view.addEventListener('change', (e) => {
  if (e.target.id !== 'day' || !e.target.value) return;
  const today = dayKey(Date.now());
  day = e.target.value > today ? today : e.target.value;
  render();
});

addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
onExternalChange(() => { state = load(); render(); });
setInterval(tick, 1000);
render();

if ('serviceWorker' in navigator && isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* บางที่เปิดแอปได้แต่ห้าม service worker */ });
}
