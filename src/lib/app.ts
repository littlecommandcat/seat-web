import { initialState, validateState, shuffleSeats, assignSeat, toggleBlocked, swapSeats, applyRange, addNumber, removeNumber, type State } from './seating';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const key = 'seat-number-layout-v3';
let state: State = initialState();
let storageAvailable = true;
try {
  const saved = localStorage.getItem(key);
  if (saved) state = validateState(JSON.parse(saved));
} catch { storageAvailable = false; }
let history: State[] = [];
let selectedIndex: number | null = null;
let filter = 'all';
let blocking = false;
let drag: { number?: number; index?: number } | null = null;
let toastTimer: ReturnType<typeof setTimeout>;
function toast(message: string) {
  el('toast').textContent = message;
  el('toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el('toast').classList.remove('visible'), 3000);
}
function commit(next: State, message?: string) {
  const valid = validateState(next);
  clearDrag();
  selectedIndex = null;
  if (JSON.stringify(valid) === JSON.stringify(state)) { render(); return; }
  history.push(structuredClone(state));
  if (history.length > 50) history.shift();
  state = valid;
  selectedIndex = null;
  save();
  render();
  if (message) toast(message);
}
function save() {
  try { localStorage.setItem(key, JSON.stringify(state)); storageAvailable = true; }
  catch { storageAvailable = false; }
}
function position(i: number) { return `${Math.floor(i / state.cols) + 1} 排 ${i % state.cols + 1} 列`; }
function clearDrag() {
  drag = null;
  document.querySelectorAll('.dragging, .drop-target').forEach(node => node.classList.remove('dragging', 'drop-target'));
}
function choose(index: number) {
  if (blocking) { commit(toggleBlocked(state, index), state.blocked.includes(index) ? '已開放座位' : '已設為禁位'); return; }
  if (state.blocked.includes(index)) { toast('此座位已禁用'); return; }
  selectedIndex = selectedIndex === index ? null : index;
  render();
}
function render() {
  const numbers = state.numbers;
  const assigned = state.seats.filter(n => n !== null).length;
  el('layout-dimensions').textContent = `${state.rows} × ${state.cols} · 共 ${state.seats.length} 個座位`;
  for (const [id, value, unit] of [['stat-total', state.seats.length, '席'], ['stat-assigned', assigned, '人'], ['stat-empty', state.seats.length - state.blocked.length - assigned, '席']] as const) {
    el(id).replaceChildren(document.createTextNode(String(value).padStart(2, '0') + ' '));
    const small = document.createElement('small'); small.textContent = unit; el(id).append(small);
  }
  for (const id of ['roster-count', 'all-count']) el(id).textContent = String(numbers.length);
  el('waiting-count').textContent = String(numbers.length - assigned);
  el('blocked-count').textContent = `${state.blocked.length} 席禁用`;
  el('block-button').classList.toggle('blocking-active', blocking);
  el('block-button').setAttribute('aria-pressed', String(blocking));
  el('canvas-hint').textContent = blocking ? '禁位模式：點選座位以禁用或開放' : '拖曳座位即可交換位置';
  el<HTMLButtonElement>('undo-button').disabled = history.length === 0;
  el('save-status').textContent = storageAvailable ? '所有變更已自動儲存' : '無法自動儲存請匯出備份';
  const grid = el('seat-grid');
  grid.replaceChildren();
  state.seats.forEach((number, i) => {
    const button = document.createElement('button');
    const blocked = state.blocked.includes(i);
    button.className = `seat${number === null ? ' empty' : ''}${blocked ? ' blocked' : ''}${selectedIndex === i ? ' is-selected' : ''}`;
    button.dataset.index = String(i);
    button.draggable = !blocked && !blocking;
    button.setAttribute('aria-label', `${position(i)}，${blocked ? '禁位' : number === null ? '空位' : number + ' 號'}${blocking ? '，點選切換禁位' : '，拖曳移動或交換；點選僅選取'}`);
    button.setAttribute('aria-pressed', String(selectedIndex === i));
    const coord = document.createElement('span'); coord.className = 'seat-coordinate'; coord.textContent = `${String.fromCharCode(65 + Math.floor(i / state.cols))}${i % state.cols + 1}`;
    const value = document.createElement('strong'); value.textContent = blocked ? '×' : number === null ? '+' : String(number).padStart(2, '0');
    const caption = document.createElement('span'); caption.className = 'seat-caption'; caption.textContent = blocked ? '禁位' : number === null ? '空位' : '座號';
    button.append(coord, value, caption);
    button.onclick = () => choose(i);
    button.oncontextmenu = event => { event.preventDefault(); if (!blocking) remove(i); };
    button.ondragstart = event => { drag = { index: i }; event.dataTransfer?.setData('text/plain', String(i)); if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'; button.classList.add('dragging'); };
    button.ondragend = clearDrag;
    button.ondragover = event => { if (drag && !blocked && !blocking) { event.preventDefault(); button.classList.add('drop-target'); } };
    button.ondragleave = () => button.classList.remove('drop-target');
    button.ondrop = event => {
      event.preventDefault();
      const source = drag;
      clearDrag();
      if (!source || blocked || blocking) return;
      if (source.index !== undefined) commit(swapSeats(state, source.index, i), '座位已交換');
      else if (source.number !== undefined) commit(assignSeat(state, source.number, i), '座位已安排');
    };
    grid.append(button);
  });
  const list = el('roster-list'); list.replaceChildren();
  const query = el<HTMLInputElement>('search').value.trim();
  numbers.forEach(number => {
    const index = state.seats.indexOf(number);
    if ((filter === 'waiting' && index !== -1) || (query && !String(number).includes(query))) return;
    const button = document.createElement('button'); button.className = 'roster-person'; button.draggable = !blocking;
    const badge = document.createElement('span'); badge.className = 'number-badge'; badge.textContent = String(number).padStart(2, '0');
    const name = document.createElement('span'); name.className = 'number-label'; name.textContent = `${number} 號`;
    const location = document.createElement('span'); location.className = `person-position${index === -1 ? ' waiting' : ''}`; location.textContent = index === -1 ? '未安排' : position(index);
    button.append(badge, name, location);
    button.setAttribute('aria-label', `${number} 號，${index === -1 ? '未安排' : position(index)}，請拖曳至目標座位`);
    button.ondragstart = event => { drag = { number }; event.dataTransfer?.setData('text/plain', String(number)); if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'; };
    button.ondragend = clearDrag;
    const row = document.createElement('div'); row.className = 'roster-row';
    const removeButton = document.createElement('button'); removeButton.type = 'button'; removeButton.className = 'remove-number'; removeButton.textContent = '×';
    removeButton.setAttribute('aria-label', `移除 ${number} 號`); removeButton.title = `移除 ${number} 號`;
    removeButton.onclick = () => {
      if (index !== -1 && !confirm(`確定移除 ${number} 號？(目前的座位也會一併清空)`)) return;
      commit(removeNumber(state, number), `已移除 ${number} 號`);
    };
    row.append(button, removeButton);
    list.append(row);
  });
  if (!list.children.length) { const empty = document.createElement('p'); empty.className = 'empty-list'; empty.textContent = query ? '找不到這個座號' : numbers.length === 0 ? '尚無座號，請新增或套用範圍' : '所有座號都已安排妥當'; list.append(empty); }
}
function remove(index: number) {
  if (blocking || state.blocked.includes(index) || !Number.isInteger(index) || index < 0 || index >= 36 || state.seats[index] === null) return;
  const seats = [...state.seats]; seats[index] = null; commit({ ...state, seats }, '已移回未安排名單');
}
el('range-form').onsubmit = event => {
  event.preventDefault();
  try {
    const start = Number(el<HTMLInputElement>('range-start').value), end = Number(el<HTMLInputElement>('range-end').value);
    commit(applyRange(state, start, end), '座號範圍已更新');
    syncRangeInputs();
  } catch (error) { toast((error as Error).message); }
};
el('number-form').onsubmit = event => {
  event.preventDefault();
  const input = el<HTMLInputElement>('number-input');
  try {
    const number = Number(input.value);
    commit(addNumber(state, number), `已新增 ${number} 號`);
    input.value = '';
  } catch (error) { toast((error as Error).message); }
};
el('shuffle-button').onclick = () => commit(shuffleSeats(state), '已隨機重新排位並避開禁位');
el('block-button').onclick = () => { clearDrag(); blocking = !blocking; selectedIndex = null; render(); toast(blocking ? '點選座位可切換禁用狀態' : '已結束禁位設定'); };
el('undo-button').onclick = () => { const previous = history.pop(); if (previous) { clearDrag(); state = previous; selectedIndex = null; save(); syncRangeInputs(); render(); toast('已復原上一步'); } };
el('search').oninput = () => render();
document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach(button => button.onclick = () => { filter = button.dataset.filter!; document.querySelectorAll('[data-filter]').forEach(n => n.classList.toggle('selected', n === button)); render(); });
el('help-button').onclick = () => el<HTMLDialogElement>('help-dialog').showModal();
el('settings-button').onclick = () => {
  const form = el<HTMLFormElement>('settings-form');
  (form.elements.namedItem('title') as HTMLInputElement).value = state.title;
  el<HTMLDialogElement>('settings-dialog').showModal();
};
el('settings-form').onsubmit = event => {
  event.preventDefault(); const data = new FormData(el<HTMLFormElement>('settings-form'));
  try { commit({ ...state, title: String(data.get('title')) }, '教室設定已更新'); el<HTMLDialogElement>('settings-dialog').close(); } catch (error) { toast((error as Error).message); }
};
document.querySelectorAll<HTMLButtonElement>('.close-dialog').forEach(button => button.onclick = () => button.closest('dialog')?.close());
document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => { if (event.target === dialog) { const rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close(); } }));
el('export-button').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = `${state.title.replace(/[<>:"/\\|?*]/g, '_')}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast('配置已匯出');
};
el('import-button').onclick = () => el<HTMLInputElement>('import-file').click();
el<HTMLInputElement>('import-file').onchange = async event => {
  const input = event.target as HTMLInputElement, file = input.files?.[0]; if (!file) return;
  try {
    if (file.size > 5_000_000) throw new Error('檔案過大(請選擇 5MB 以下的 JSON 配置檔)');
    const next = validateState(JSON.parse(await file.text()));
    if (confirm('匯入將取代目前配置\n若尚未備份建議先匯出保存\n\n確定要繼續嗎？')) {
      commit(next, '配置已匯入');
      syncRangeInputs();
    }
  }
  catch (error) { toast(error instanceof SyntaxError ? '無法讀取請選擇有效的 JSON 配置' : (error as Error).message); }
  finally { input.value = ''; }
};
document.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]')) return;
  if (event.key === 'Escape') { clearDrag(); selectedIndex = null; blocking = false; render(); return; }
  if ((event.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]') || event.ctrlKey || event.metaKey || event.altKey) return;
  if ((event.key === 'Delete' || event.key === 'Backspace') && selectedIndex !== null) { event.preventDefault(); remove(selectedIndex); }
  if (event.key === '/') { event.preventDefault(); el('search').focus(); }
});
function syncRangeInputs() {
  el<HTMLInputElement>('range-start').value = String(state.start);
  el<HTMLInputElement>('range-end').value = String(state.end);
}
syncRangeInputs();
render();