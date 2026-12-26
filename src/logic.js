// กติกาคิดเงินและการสรุปยอด ไม่ยุ่งกับหน้าจอหรือที่เก็บข้อมูล จึงทดสอบได้โดยตรง

export const MODES = { hourly: 'รายชั่วโมง', flat: 'เหมาต่อรอบ', weight: 'คิดตามน้ำหนักปลา' };
const HOUR = 60;
const BLOCK = 30; // นาที: เศษเวลาปัดขึ้นทีละครึ่งชั่วโมง

/** ค่าเริ่มต้นทั้งหมดเป็นตัวเลขที่เดาไว้ เจ้าของบ่อแก้ได้ในหน้าตั้งค่า */
export function initialState() {
  return {
    version: 1,
    pricing: { mode: 'hourly', hourlyRate: 60, flatRate: 200, flatHours: 4, graceMinutes: 5 },
    species: [
      { id: 'nil', name: 'ปลานิล', price: 80 },
      { id: 'duk', name: 'ปลาดุก', price: 80 },
      { id: 'sawai', name: 'ปลาสวาย', price: 60 },
      { id: 'chon', name: 'ปลาช่อน', price: 150 },
    ],
    ponds: [
      { id: 'p1', name: 'บ่อ 1', seats: 12 },
      { id: 'p2', name: 'บ่อ 2', seats: 8 },
    ],
    sessions: [],
    stock: [],
    catches: [],
  };
}

export const minutesBetween = (from, to) => Math.max(0, Math.floor((to - from) / 60000));

const extraHours = (minutes, grace) => (Math.ceil(Math.max(0, minutes - grace) / BLOCK) * BLOCK) / HOUR;

/** ค่าที่นั่ง ใช้ราคาที่บันทึกไว้ตอนเช็กอิน การแก้ราคาภายหลังจึงไม่กระทบคนที่กำลังตกอยู่ */
export function seatFee(session, now) {
  const p = session.pricing;
  const minutes = minutesBetween(session.startedAt, now);
  let perRod = 0;
  if (p.mode === 'hourly') {
    perRod = (1 + extraHours(minutes - HOUR, p.graceMinutes)) * p.hourlyRate;
  } else if (p.mode === 'flat') {
    perRod = p.flatRate + extraHours(minutes - p.flatHours * HOUR, p.graceMinutes) * p.hourlyRate;
  }
  return Math.round(perRod * session.rods);
}

/** คิดเงินเฉพาะปลาที่ลูกค้านำกลับ */
export const catchFee = (c) => (c.sessionId && c.kept ? Math.round(c.kg * c.pricePerKg) : 0);

export function billFor(state, session, now) {
  if (session.bill) return session.bill;
  const seat = seatFee(session, now);
  const fish = state.catches
    .filter((c) => c.sessionId === session.id)
    .reduce((sum, c) => sum + catchFee(c), 0);
  return { seat, fish, total: seat + fish };
}

export const openSessions = (state) => state.sessions.filter((s) => !s.endedAt);

export const sessionAt = (state, pondId, seat) =>
  openSessions(state).find((s) => s.pondId === pondId && s.seat === seat);

/** วันที่ตามเวลาของเครื่อง รูปแบบ YYYY-MM-DD */
export function dayKey(time) {
  const d = new Date(time);
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export function shiftDay(key, days) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + days, 12));
}

/** รายได้นับในวันที่เก็บเงิน แม้ลูกค้าเริ่มตกตั้งแต่คืนก่อน */
export function daySummary(state, key) {
  const bills = state.sessions
    .filter((s) => s.endedAt && dayKey(s.endedAt) === key)
    .sort((a, b) => b.endedAt - a.endedAt);
  const sum = (list, pick) => list.reduce((total, s) => total + pick(s), 0);
  const catches = state.catches.filter((c) => dayKey(c.at) === key);
  const stock = state.stock.filter((s) => dayKey(s.at) === key);
  return {
    bills,
    total: sum(bills, (s) => s.bill.total),
    seat: sum(bills, (s) => s.bill.seat),
    fish: sum(bills, (s) => s.bill.fish),
    cash: sum(bills.filter((s) => s.method === 'cash'), (s) => s.bill.total),
    transfer: sum(bills.filter((s) => s.method === 'transfer'), (s) => s.bill.total),
    ponds: state.ponds
      .map((p) => ({ name: p.name, total: sum(bills.filter((s) => s.pondId === p.id), (s) => s.bill.total) }))
      .filter((p) => p.total > 0),
    keptKg: sum(catches.filter((c) => c.kept), (c) => c.kg),
    caught: sum(catches, (c) => c.count),
    stocked: sum(stock, (s) => s.count),
  };
}

/** ปลาคงเหลือโดยประมาณ = ปล่อยลงบ่อ - ลูกค้านำกลับ (ไม่รวมปลาตายหรือปลาเกิดใหม่) */
export function fishBalance(state, pondId) {
  return state.species
    .map((sp) => {
      const mine = (x) => x.pondId === pondId && x.speciesId === sp.id;
      const stocked = state.stock.filter(mine).reduce((n, x) => n + x.count, 0);
      const taken = state.catches.filter((x) => mine(x) && x.kept).reduce((n, x) => n + x.count, 0);
      return { species: sp, stocked, taken, left: stocked - taken };
    })
    .filter((row) => row.stocked || row.taken);
}

/** แบ่งที่นั่งรอบขอบบ่อ เรียงเลขตามเข็มนาฬิกาจากมุมซ้ายบน */
export function seatLayout(count) {
  const seats = Array.from({ length: count }, (_, i) => i + 1);
  const across = Math.min(5, Math.max(1, Math.round(count / 3)));
  const top = seats.splice(0, across);
  const right = seats.splice(0, Math.ceil(Math.max(0, seats.length - across) / 2));
  const bottom = seats.splice(0, across).reverse();
  return { top, right, bottom, left: seats.reverse() };
}
