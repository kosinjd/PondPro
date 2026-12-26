// เก็บข้อมูลไว้ในเบราว์เซอร์ของเครื่องนี้ (localStorage)
import { initialState } from './logic.js';

const KEY = 'pondpro:v1';
const LISTS = ['species', 'ponds', 'sessions', 'stock', 'catches'];

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return initialState();
    const data = JSON.parse(raw);
    if (data.version === 1 && data.pricing && LISTS.every((k) => Array.isArray(data[k]))) return data;
  } catch {
    // อ่านไม่ได้: เริ่มใหม่ด้านล่าง โดยเก็บของเดิมไว้ก่อน
  }
  try {
    if (raw) localStorage.setItem(`${KEY}:unreadable`, raw);
  } catch {
    // ที่เก็บข้อมูลใช้ไม่ได้ แอปยังทำงานได้จนกว่าจะปิดหน้า
  }
  return initialState();
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** แจ้งเมื่อแท็บอื่นในเครื่องเดียวกันแก้ข้อมูล */
export function onExternalChange(callback) {
  addEventListener('storage', (e) => {
    if (e.key === KEY) callback();
  });
}
