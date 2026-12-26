// ข้อมูลตัวอย่างสำหรับลองแอป เวลาอิงจากตอนที่กดปุ่ม
import { billFor, initialState } from './logic.js';

export function sampleState(now) {
  const state = initialState();
  const ago = (minutes) => now - minutes * 60000;
  const pricing = state.pricing;
  const session = (id, pondId, seat, name, rods, start, mode = 'hourly') => {
    const s = { id, pondId, seat, name, rods, startedAt: ago(start), pricing: { ...pricing, mode } };
    state.sessions.push(s);
    return s;
  };
  const fish = (id, sessionId, pondId, speciesId, count, kg, kept, at) => {
    const pricePerKg = state.species.find((s) => s.id === speciesId).price;
    state.catches.push({ id, sessionId, pondId, speciesId, count, kg, kept, pricePerKg, at: ago(at) });
  };

  state.stock.push(
    { id: 'st1', pondId: 'p1', speciesId: 'nil', count: 300, kg: 150, at: ago(4320) },
    { id: 'st2', pondId: 'p1', speciesId: 'duk', count: 200, kg: 60, at: ago(4320) },
    { id: 'st3', pondId: 'p2', speciesId: 'sawai', count: 80, kg: 240, at: ago(2880) },
  );

  session('s1', 'p1', 2, 'พี่หนุ่ม', 1, 102);
  session('s2', 'p1', 5, 'ลุงชัย', 2, 47);
  session('s3', 'p1', 9, 'คุณแอน', 1, 214, 'flat');
  session('s4', 'p2', 3, 'ช่างเอก', 1, 66);
  fish('c1', 's1', 'p1', 'nil', 3, 1.6, true, 40);
  fish('c2', 's3', 'p1', 'duk', 2, 0.9, true, 95);
  fish('c3', 's4', 'p2', 'sawai', 1, 3.2, false, 20);

  // บิลที่ปิดแล้ว จบก่อนตอนนี้ไม่กี่นาที เพื่อให้อยู่ในวันเดียวกันเกือบทุกกรณี
  const closed = [
    [session('s5', 'p1', 7, 'น้าต้อย', 1, 190), 6, 'cash'],
    [session('s6', 'p2', 6, 'คุณบอย', 1, 128), 4, 'transfer'],
  ];
  fish('c4', 's5', 'p1', 'nil', 5, 2.8, true, 8);
  for (const [s, end, method] of closed) {
    const endedAt = ago(end);
    s.bill = billFor(state, s, endedAt);
    s.endedAt = endedAt;
    s.method = method;
  }
  return state;
}
