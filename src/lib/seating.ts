export type State = { version: 4; title: string; rows: 6; cols: 6; start: number; end: number; numbers: number[]; seats: (number | null)[]; blocked: number[] };

export function numberRange(start: number, end: number): number[] {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > 999 || end < start || end - start >= 200) throw new Error('請輸入 1～999 之間的座號，最多 200 人，結束座號不可小於起始座號');
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

export function initialState(): State {
  return { version: 4, title: '座位系統', rows: 6, cols: 6, start: 1, end: 30, numbers: numberRange(1, 30), seats: Array.from({ length: 36 }, (_, i) => i < 30 ? i + 1 : null), blocked: [] };
}

export function validateState(value: unknown): State {
  if (typeof value !== 'object' || value === null) throw new Error('配置格式不正確');
  const data = value as Record<string, unknown>;
  if ((data.version !== 3 && data.version !== 4) || typeof data.title !== 'string' || !data.title.trim() || data.title.length > 40 || data.rows !== 6 || data.cols !== 6 || typeof data.start !== 'number' || typeof data.end !== 'number' || !Array.isArray(data.seats) || data.seats.length !== 36 || !Array.isArray(data.blocked)) throw new Error('請使用固定6×6的有效座位配置');
  const range = numberRange(data.start, data.end);
  const list: unknown = data.version === 3 ? range : data.numbers;
  if (!Array.isArray(list) || list.length > 200 || list.some(n => typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 999) || new Set(list).size !== list.length) throw new Error('座號列表不正確，座號必須介於 1～999 且不可重複');
  const numbers = new Set<number>(list);
  const blocked: unknown[] = data.blocked;
  if (blocked.some(i => typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= 36) || new Set(blocked).size !== blocked.length) throw new Error('禁位資料不正確');
  const seats: unknown[] = data.seats;
  if (seats.some(n => n !== null && (typeof n !== 'number' || !numbers.has(n))) || blocked.some(i => seats[i as number] !== null)) throw new Error('座位資料不正確');
  const assigned = seats.filter(n => n !== null);
  if (new Set(assigned).size !== assigned.length) throw new Error('座號不可重複安排');
  return { version: 4, title: data.title.trim(), rows: 6, cols: 6, start: data.start, end: data.end, numbers: [...numbers].sort((a, b) => a - b), seats: [...seats] as (number | null)[], blocked: [...blocked] as number[] };
}

export function assignSeat(state: State, number: number, target: number): State {
  if (!state.numbers.includes(number) || !Number.isInteger(target) || target < 0 || target >= 36 || state.blocked.includes(target)) throw new Error('座號不存在或目標座位不可使用');
  const seats = [...state.seats];
  const source = seats.indexOf(number);
  if (source >= 0) seats[source] = seats[target];
  seats[target] = number;
  return { ...state, seats };
}

export function swapSeats(state: State, source: number, target: number): State {
  for (const index of [source, target]) {
    if (!Number.isInteger(index) || index < 0 || index >= 36 || state.blocked.includes(index)) throw new Error('無法交換禁用或無效的座位');
  }
  const seats = [...state.seats];
  [seats[source], seats[target]] = [seats[target], seats[source]];
  return { ...state, seats };
}

export function applyRange(state: State, start: number, end: number): State {
  const numbers = numberRange(start, end);
  const seats = state.seats.map(n => n !== null && numbers.includes(n) ? n : null);
  const waiting = numbers.filter(n => !seats.includes(n));
  for (let i = 0; i < seats.length && waiting.length; i++) {
    if (seats[i] === null && !state.blocked.includes(i)) seats[i] = waiting.shift()!;
  }
  return { ...state, start, end, numbers, seats };
}

export function addNumber(state: State, number: number): State {
  if (!Number.isInteger(number) || number < 1 || number > 999) throw new Error('請輸入 1～999 的整數座號');
  if (state.numbers.includes(number)) throw new Error(`${number} 號已存在，不可重複新增`);
  if (state.numbers.length >= 200) throw new Error('最多可設定 200 個座號');
  return { ...state, numbers: [...state.numbers, number].sort((a, b) => a - b) };
}

export function removeNumber(state: State, number: number): State {
  if (!state.numbers.includes(number)) throw new Error('此座號不存在');
  return { ...state, numbers: state.numbers.filter(n => n !== number), seats: state.seats.map(n => n === number ? null : n) };
}

export function toggleBlocked(state: State, index: number): State {
  if (!Number.isInteger(index) || index < 0 || index >= 36) throw new Error('無效的座位');
  const blocked = state.blocked.includes(index) ? state.blocked.filter(i => i !== index) : [...state.blocked, index];
  const seats = [...state.seats];
  if (blocked.includes(index)) seats[index] = null;
  return { ...state, seats, blocked };
}

export function shuffleSeats(state: State): State {
  const numbers = [...state.numbers];
  for (let i = numbers.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
  }
  const seats = Array.from({ length: 36 }, (_, i) => state.blocked.includes(i) ? null : numbers.shift() ?? null);
  return { ...state, seats };
}