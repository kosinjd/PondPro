import test from 'node:test';
import assert from 'node:assert/strict';
import { billFor, catchFee, dayKey, daySummary, fishBalance, initialState, seatFee, seatLayout, shiftDay } from '../src/logic.js';
import { sampleState } from '../src/sample.js';

const start = new Date(2026, 0, 10, 9, 0).getTime();
const after = (minutes) => start + minutes * 60000;
const guest = (mode, extra = {}) => ({
  id: 'a', pondId: 'p1', seat: 1, rods: 1, startedAt: start,
  pricing: { ...initialState().pricing, mode }, ...extra,
});

test('รายชั่วโมง: ขั้นต่ำ 1 ชม. ผ่อนผัน 5 นาที แล้วปัดขึ้นทีละ 30 นาที', () => {
  for (const [minutes, fee] of [[0, 60], [60, 60], [65, 60], [66, 90], [95, 90], [96, 120], [120, 120]]) {
    assert.equal(seatFee(guest('hourly'), after(minutes)), fee, `${minutes} นาที`);
  }
});

test('เหมา: ราคาเดียวจนครบรอบ แล้วคิดส่วนเกินรายชั่วโมง', () => {
  for (const [minutes, fee] of [[10, 200], [245, 200], [246, 230], [300, 260]]) {
    assert.equal(seatFee(guest('flat'), after(minutes)), fee, `${minutes} นาที`);
  }
});

test('ตามน้ำหนักไม่คิดค่าที่นั่ง และหลายคันคูณราคา', () => {
  assert.equal(seatFee(guest('weight'), after(500)), 0);
  assert.equal(seatFee(guest('hourly', { rods: 2 }), after(30)), 120);
});

test('คิดเงินเฉพาะปลาที่ลูกค้านำกลับ', () => {
  const c = { sessionId: 'a', kept: true, kg: 1.55, pricePerKg: 80 };
  assert.equal(catchFee(c), 124);
  assert.equal(catchFee({ ...c, kept: false }), 0);
  assert.equal(catchFee({ ...c, sessionId: null }), 0);
});

test('รายได้นับในวันที่เก็บเงิน ไม่รวมคนที่ยังไม่จ่าย', () => {
  const state = initialState();
  const late = new Date(2026, 0, 10, 23, 0).getTime();
  const endedAt = new Date(2026, 0, 11, 1, 0).getTime();
  const s = guest('hourly', { startedAt: late });
  state.sessions.push(s, guest('hourly', { id: 'b', seat: 2 }));
  state.catches.push({ sessionId: 'a', pondId: 'p1', speciesId: 'nil', kept: true, count: 2, kg: 1, pricePerKg: 80, at: endedAt });
  s.bill = billFor(state, s, endedAt);
  Object.assign(s, { endedAt, method: 'cash' });
  assert.equal(daySummary(state, '2026-01-10').total, 0);
  const d = daySummary(state, '2026-01-11');
  assert.deepEqual([d.seat, d.fish, d.total, d.cash, d.transfer], [120, 80, 200, 200, 0]);
});

test('ปลาคงเหลือหักเฉพาะปลาที่นำกลับ', () => {
  const state = initialState();
  const x = { pondId: 'p1', speciesId: 'nil' };
  state.stock.push({ ...x, count: 100 });
  state.catches.push({ ...x, count: 7, kept: true }, { ...x, count: 5, kept: false });
  assert.equal(fishBalance(state, 'p1')[0].left, 93);
  assert.deepEqual(fishBalance(state, 'p2'), []);
});

test('ผังวางที่นั่งครบทุกเลขไม่ซ้ำ', () => {
  for (let n = 1; n <= 60; n++) {
    const all = Object.values(seatLayout(n)).flat().sort((a, b) => a - b);
    assert.deepEqual(all, Array.from({ length: n }, (_, i) => i + 1));
  }
});

test('เลื่อนวันข้ามเดือน และข้อมูลตัวอย่างรวมยอดตรงกัน', () => {
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
  const state = sampleState(after(300));
  const d = daySummary(state, dayKey(after(300)));
  assert.equal(d.bills.length, 2);
  assert.equal(d.total, d.cash + d.transfer);
  assert.equal(d.total, d.seat + d.fish);
});
