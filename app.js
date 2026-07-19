/**
 * app.js — メインアプリケーションロジック
 *
 * 依存: api.js (fetchGroups, fetchSchedule, updateSlot, formatDate)
 */

/* ============================================================
   定数
   ============================================================ */
const SLOTS = [
  { id: 'slot_0',     label: '0限', time: '08:00-08:50' },
  { id: 'slot_1',     label: '1限', time: '08:50-10:20' },
  { id: 'slot_2',     label: '2限', time: '10:30-12:00' },
  { id: 'slot_lunch', label: '昼',  time: '12:00-12:50' },
  { id: 'slot_3',     label: '3限', time: '12:50-14:20' },
  { id: 'slot_4',     label: '4限', time: '14:30-16:00' },
  { id: 'slot_5',     label: '5限', time: '16:10-17:40' },
  { id: 'slot_6',     label: '6限', time: '17:50-19:20' },
];

const DAY_NAMES   = ['月', '火', '水', '木', '金'];
const DAY_CLASSES = ['mon', 'tue', 'wed', 'thu', 'fri'];

const STATUS_ICON = { free: '○', busy: '✕', maybe: '？', null: '—' };
const STATUS_CSS  = { free: 's-free', busy: 's-busy', maybe: 's-maybe' };
const STATUS_LABEL = { free: '空き', busy: '予定あり', maybe: '未定' };

/* ============================================================
   状態
   ============================================================ */
const state = {
  currentWeek:    null,        // 月曜の Date
  selectedGroupId: null,
  selectedTeamId: 'all',
  mode:           'view',      // 'view' | 'edit'
  paletteStatus:  'free',
  editingDayIdx:  0,           // 0=月〜4=金
  scheduleData:   null,        // fetchSchedule の結果
  groups:         [],
  teams:          [],
  allMembers:     [],
  currentUserId:  null,
  expandedDays:   new Set(),
  isLoading:      false,
  dragLastIdx:    -1,
};

/* ============================================================
   日付ユーティリティ
   ============================================================ */
function getMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  d.setHours(0, 0, 0, 0);
  return d;
}

function addWeeks(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + 7 * n);
  return d;
}

function getWeekDates(monday) {
  return Array.from({ length: 5 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

function formatWeekDisplay(monday) {
  const dates = getWeekDates(monday);
  const fmt = d => `${d.getMonth() + 1}/${d.getDate()}`;
  return `${fmt(dates[0])}（月）〜 ${fmt(dates[4])}（金）`;
}

function isToday(date) {
  const t = new Date();
  return date.getFullYear() === t.getFullYear() &&
         date.getMonth()    === t.getMonth()    &&
         date.getDate()     === t.getDate();
}

/* ============================================================
   DOM ヘルパー
   ============================================================ */
const $  = id => document.getElementById(id);
function el(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined) e.textContent = txt;
  return e;
}
function svgChevronDown() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', 'day-chevron');
  s.setAttribute('width', '16'); s.setAttribute('height', '16');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2.5');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  p.setAttribute('points', '6 9 12 15 18 9');
  s.appendChild(p);
  return s;
}

/* ============================================================
   Toast
   ============================================================ */
let _toastTimer = null;
function showToast(msg, duration = 2800) {
  const t = $('toast');
  t.textContent = msg;
  t.removeAttribute('hidden');
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.setAttribute('hidden', ''), 300);
  }, duration);
}

/* ============================================================
   スケルトン
   ============================================================ */
function showSkeleton() {
  $('skeleton-container').removeAttribute('hidden');
  $('view-accordion').setAttribute('hidden', '');
  $('empty-state').setAttribute('hidden', '');
}
function hideSkeleton() {
  $('skeleton-container').setAttribute('hidden', '');
}

/* ============================================================
   チップ描画
   ============================================================ */
function renderChips() {
  const container = $('filter-chips');
  container.innerHTML = '';

  // グループ名ラベル
  const grp = state.groups.find(g => g.group_id === state.selectedGroupId);
  if (grp) {
    container.appendChild(el('span', 'chip-group-label', grp.group_name));
  }

  // 全員 + 各班チップ
  const allTeam = { team_id: 'all', team_name: '全員' };
  const myTeams = state.teams.filter(t => t.group_id === state.selectedGroupId);
  [allTeam, ...myTeams].forEach(team => {
    const chip = el('button', 'chip');
    chip.textContent = team.team_name;
    chip.dataset.teamId = team.team_id;
    if (team.team_id === state.selectedTeamId) chip.classList.add('active');
    chip.setAttribute('aria-pressed', team.team_id === state.selectedTeamId ? 'true' : 'false');
    chip.addEventListener('click', () => onChipSelect(team.team_id));
    container.appendChild(chip);
  });
}

/* ============================================================
   週表示更新
   ============================================================ */
function updateWeekDisplay() {
  $('week-text').textContent = formatWeekDisplay(state.currentWeek);
}

/* ============================================================
   スケジュール読み込み
   ============================================================ */
async function loadSchedule() {
  if (!state.currentWeek || !state.selectedGroupId) return;
  showSkeleton();
  state.isLoading = true;

  try {
    const data = await fetchSchedule(
      formatDate(state.currentWeek),
      state.selectedGroupId,
      state.selectedTeamId,
    );
    state.scheduleData = data;
    renderViewAccordion();
  } catch (err) {
    console.error('loadSchedule:', err);
    showToast('⚠️ データの取得に失敗しました');
    hideSkeleton();
    $('empty-state').removeAttribute('hidden');
  } finally {
    hideSkeleton();
    state.isLoading = false;
  }
}

/* ============================================================
   閲覧モード：アコーディオン描画
   ============================================================ */
function renderViewAccordion() {
  const accordion = $('view-accordion');
  accordion.innerHTML = '';

  const members = state.scheduleData?.members || [];
  if (!members.length) {
    $('empty-state').removeAttribute('hidden');
    accordion.setAttribute('hidden', '');
    return;
  }

  accordion.removeAttribute('hidden');
  $('empty-state').setAttribute('hidden', '');

  const weekDates = getWeekDates(state.currentWeek);

  // 今日が今週なら自動展開
  weekDates.forEach(date => {
    if (isToday(date)) state.expandedDays.add(formatDate(date));
  });

  weekDates.forEach((date, dayIdx) => {
    accordion.appendChild(buildDayItem(date, dayIdx, members));
  });
}

/* ── 曜日アイテム ─────────────────────────────────── */
function buildDayItem(date, dayIdx, members) {
  const dateStr   = formatDate(date);
  const expanded  = state.expandedDays.has(dateStr);
  const todayItem = isToday(date);

  // 全員空きコマ数
  const freeCount = SLOTS.filter(sl =>
    members.length > 0 && members.every(m => (m.schedule[dateStr] || {})[sl.id] === 'free')
  ).length;

  const item = el('div', [
    'day-item',
    expanded  ? 'expanded'    : '',
    freeCount ? 'has-free-all': '',
    todayItem ? 'today-item'  : '',
  ].filter(Boolean).join(' '));
  item.id = `day-item-${dateStr}`;

  // ── ヘッダー ──
  const header = el('div', 'day-header');
  header.setAttribute('role', 'button');
  header.setAttribute('tabindex', '0');
  header.setAttribute('aria-expanded', String(expanded));
  header.setAttribute('aria-controls', `day-slots-${dateStr}`);

  const left = el('div', 'day-header-left');
  const badge = el('div', [
    'day-name-badge', DAY_CLASSES[dayIdx],
    todayItem ? 'today-badge' : '',
  ].filter(Boolean).join(' '), DAY_NAMES[dayIdx]);
  const dateLabel = el('span', 'day-date-label',
    `${date.getMonth() + 1}/${date.getDate()}${todayItem ? ' (今日)' : ''}`);
  left.append(badge, dateLabel);

  const right = el('div', 'day-header-right');
  if (freeCount > 0) {
    right.appendChild(el('span', 'day-free-badge', `★ ${freeCount}コマ空き`));
  }
  right.appendChild(svgChevronDown());

  header.append(left, right);

  // ── スロットコンテナ ──
  const slotsWrap = el('div', 'day-slots');
  slotsWrap.id = `day-slots-${dateStr}`;
  slotsWrap.setAttribute('role', 'region');
  slotsWrap.setAttribute('aria-label', `${DAY_NAMES[dayIdx]}曜日のスケジュール`);

  if (expanded) {
    slotsWrap.appendChild(buildDaySlotsInner(dateStr, members));
  }

  // ── トグルイベント ──
  const toggle = (e) => {
    e.preventDefault();
    const wasExpanded = state.expandedDays.has(dateStr);
    if (wasExpanded) {
      state.expandedDays.delete(dateStr);
      item.classList.remove('expanded');
    } else {
      state.expandedDays.add(dateStr);
      item.classList.add('expanded');
      if (!slotsWrap.hasChildNodes()) {
        slotsWrap.appendChild(buildDaySlotsInner(dateStr, members));
      }
    }
    header.setAttribute('aria-expanded', String(!wasExpanded));
  };
  header.addEventListener('click', toggle);
  header.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') toggle(e);
  });

  item.append(header, slotsWrap);
  return item;
}

/* ── スロット内部 ────────────────────────────────── */
function buildDaySlotsInner(dateStr, members) {
  const inner = el('div', 'day-slots-inner');
  SLOTS.forEach(slot => {
    inner.appendChild(buildSlotRow(slot, dateStr, members));
    const events = buildCalendarEvents(slot.id, dateStr, members);
    if (events) inner.appendChild(events);
  });
  return inner;
}

function buildSlotRow(slot, dateStr, members) {
  const allFree = members.length > 0 &&
    members.every(m => (m.schedule[dateStr] || {})[slot.id] === 'free');
  const isLunch = slot.id === 'slot_lunch';

  const row = el('div', [
    'slot-row',
    allFree ? 'all-free-row' : '',
    isLunch ? 'lunch-row' : '',
  ].filter(Boolean).join(' '));

  // 左: 時限ラベル
  const info = el('div', 'slot-info');
  info.append(el('span', 'slot-label', slot.label), el('span', 'slot-time', slot.time));

  // 中: メンバーバッジ
  const mems = el('div', 'slot-members');
  members.forEach(m => {
    const status = (m.schedule[dateStr] || {})[slot.id] || null;
    mems.appendChild(buildMemberBadge(m, status));
  });

  // 右: 全員空きバッジ
  const right = el('div', 'slot-right');
  if (allFree) right.appendChild(el('span', 'all-free-badge', '全員◯'));

  row.append(info, mems, right);
  return row;
}

function buildMemberBadge(member, status) {
  const css = STATUS_CSS[status] || 's-empty';
  const badge = el('div', `member-badge ${css}`);
  badge.setAttribute('title', `${member.displayName}: ${STATUS_LABEL[status] || '未入力'}`);
  badge.setAttribute('aria-label', `${member.displayName} ${STATUS_LABEL[status] || '未入力'}`);

  const initial = el('span', 'member-initial', member.displayName.charAt(0));
  const icon    = el('span', 'member-status-icon', STATUS_ICON[status] || '—');
  badge.append(initial, icon);
  return badge;
}

function buildCalendarEvents(slotId, dateStr, members) {
  const seen = new Set();
  const events = [];

  members.forEach(m => {
    const daySchedule = m.schedule[dateStr] || {};
    const evList = (daySchedule['_events'] || {})[slotId] || [];
    evList.forEach(ev => {
      const key = `${m.displayName.charAt(0)}:${ev.title}`;
      if (!seen.has(key)) {
        seen.add(key);
        events.push({ title: ev.title, ownerInitial: m.displayName.charAt(0) });
      }
    });
  });

  if (!events.length) return null;

  const container = el('div', 'calendar-events');
  events.forEach(ev => {
    const chip = el('div', 'cal-chip');
    chip.innerHTML = `<span aria-hidden="true">🗓</span><span>${ev.ownerInitial}: ${ev.title}</span>`;
    container.appendChild(chip);
  });
  return container;
}

/* 閲覧ビューの特定日を再描画 */
function refreshDayView(dateStr) {
  const item = $(`day-item-${dateStr}`);
  if (!item || !state.expandedDays.has(dateStr)) return;
  const inner = item.querySelector('.day-slots-inner');
  if (!inner) return;
  inner.replaceWith(buildDaySlotsInner(dateStr, state.scheduleData.members));
}

/* ============================================================
   入力モード：ボトムシート
   ============================================================ */
function openEditSheet() {
  if (!state.currentUserId) {
    showUserModal(() => openEditSheet());
    return;
  }
  renderEditSheet();

  const sheet   = $('edit-sheet');
  const overlay = $('sheet-overlay');
  overlay.removeAttribute('hidden');
  requestAnimationFrame(() => {
    overlay.classList.add('visible');
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
  });
}

function closeEditSheet() {
  const sheet   = $('edit-sheet');
  const overlay = $('sheet-overlay');
  sheet.classList.remove('open');
  overlay.classList.remove('visible');
  sheet.setAttribute('aria-hidden', 'true');
  setTimeout(() => overlay.setAttribute('hidden', ''), 320);
  setNavMode('view');
}

/* ── シート全体の描画 ───────────────────────────── */
function renderEditSheet() {
  renderEditDayTabs();
  renderEditSlotGrid();

  // ユーザーセレクト
  const sel = $('edit-user-select');
  sel.innerHTML = '';
  state.allMembers.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m.user_id;
    opt.textContent = m.display_name;
    if (m.user_id === state.currentUserId) opt.selected = true;
    sel.appendChild(opt);
  });
}

function renderEditDayTabs() {
  const tabs = $('sheet-day-tabs');
  tabs.innerHTML = '';
  const weekDates = getWeekDates(state.currentWeek);

  weekDates.forEach((date, idx) => {
    const tab = el('button', `day-tab${idx === state.editingDayIdx ? ' active' : ''}`);
    tab.id = `edit-tab-${idx}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', String(idx === state.editingDayIdx));
    tab.append(
      el('span', 'day-tab-name', DAY_NAMES[idx]),
      el('span', 'day-tab-date', `${date.getMonth() + 1}/${date.getDate()}`),
    );
    tab.addEventListener('click', () => {
      state.editingDayIdx = idx;
      renderEditDayTabs();
      renderEditSlotGrid();
    });
    tabs.appendChild(tab);
  });
}

function renderEditSlotGrid() {
  const grid = $('sheet-slot-grid');
  grid.innerHTML = '';

  if (!state.currentUserId || !state.scheduleData) {
    grid.appendChild(el('p', 'edit-hint', 'ユーザーを選択してください'));
    return;
  }

  const weekDates = getWeekDates(state.currentWeek);
  const date    = weekDates[state.editingDayIdx];
  const dateStr = formatDate(date);

  const member      = state.scheduleData.members.find(m => m.userId === state.currentUserId);
  const daySchedule = member ? (member.schedule[dateStr] || {}) : {};

  SLOTS.forEach((slot, idx) => {
    const status = daySchedule[slot.id] || null;
    grid.appendChild(buildEditSlotRow(slot, idx, status, dateStr));
  });

  setupSwipePaint(grid, dateStr);
}

function buildEditSlotRow(slot, idx, status, dateStr) {
  const css = STATUS_CSS[status] || 's-empty';
  const row = el('div', `edit-slot-row ${css}`);
  row.id = `edit-row-${slot.id}`;
  row.dataset.slotId    = slot.id;
  row.dataset.slotIndex = String(idx);

  const info = el('div', 'edit-slot-info');
  info.append(el('span', 'edit-slot-label', slot.label), el('span', 'edit-slot-time', slot.time));

  const statusEl = el('div', 'edit-slot-status', STATUS_ICON[status] || '—');
  statusEl.setAttribute('aria-label', STATUS_LABEL[status] || '未入力');

  row.append(info, statusEl);
  row.addEventListener('click', () => onSlotTap(slot.id, dateStr, row, statusEl));
  return row;
}

/* ── スロットタップ ─────────────────────────────── */
async function onSlotTap(slotId, dateStr, rowEl, statusEl) {
  if (!state.currentUserId) return;

  // 現在のステータスを className から取得
  const currentCss = [...rowEl.classList].find(c => c.startsWith('s-'));
  const currentStatus = Object.entries(STATUS_CSS).find(([, v]) => v === currentCss)?.[0] || null;

  // 同じステータスをタップ→未入力に戻す
  const newStatus = (currentStatus === state.paletteStatus) ? null : state.paletteStatus;

  applyEditRow(rowEl, statusEl, newStatus);

  try {
    await updateSlot(state.currentUserId, dateStr, slotId, newStatus);

    // state に反映
    const member = state.scheduleData.members.find(m => m.userId === state.currentUserId);
    if (member?.schedule[dateStr]) member.schedule[dateStr][slotId] = newStatus;

    refreshDayView(dateStr);
  } catch (err) {
    console.error('updateSlot error:', err);
    showToast('⚠️ 保存に失敗しました');
    // ロールバック
    applyEditRow(rowEl, statusEl, currentStatus);
  }
}

function applyEditRow(rowEl, statusEl, status) {
  // クラスをリセット
  rowEl.className = `edit-slot-row ${STATUS_CSS[status] || 's-empty'}`;
  statusEl.textContent = STATUS_ICON[status] || '—';
  statusEl.setAttribute('aria-label', STATUS_LABEL[status] || '未入力');

  // 視覚的フラッシュ
  statusEl.classList.remove('flashing');
  void statusEl.offsetWidth; // reflow
  statusEl.classList.add('flashing');
}

/* ── スワイプ塗りつぶし ─────────────────────────── */
function setupSwipePaint(grid, dateStr) {
  let painting = false;

  const rowFromPoint = (x, y) => {
    const target = document.elementFromPoint(x, y);
    return target?.closest('.edit-slot-row[data-slot-id]') || null;
  };

  grid.addEventListener('touchstart', e => {
    painting = true;
    state.dragLastIdx = -1;
    const t = e.touches[0];
    const row = rowFromPoint(t.clientX, t.clientY);
    if (row) {
      const statusEl = row.querySelector('.edit-slot-status');
      onSlotTap(row.dataset.slotId, dateStr, row, statusEl);
      state.dragLastIdx = parseInt(row.dataset.slotIndex);
    }
  }, { passive: true });

  grid.addEventListener('touchmove', e => {
    if (!painting) return;
    const t = e.touches[0];
    const row = rowFromPoint(t.clientX, t.clientY);
    if (!row) return;

    const rowIdx = parseInt(row.dataset.slotIndex);
    if (rowIdx === state.dragLastIdx) return;
    state.dragLastIdx = rowIdx;

    const currentCss = [...row.classList].find(c => c.startsWith('s-'));
    const currentSt  = Object.entries(STATUS_CSS).find(([, v]) => v === currentCss)?.[0] || null;
    if (currentSt === state.paletteStatus) return;

    const statusEl = row.querySelector('.edit-slot-status');
    applyEditRow(row, statusEl, state.paletteStatus);

    updateSlot(state.currentUserId, dateStr, row.dataset.slotId, state.paletteStatus)
      .then(() => {
        const member = state.scheduleData.members.find(m => m.userId === state.currentUserId);
        if (member?.schedule[dateStr]) {
          member.schedule[dateStr][row.dataset.slotId] = state.paletteStatus;
        }
      })
      .catch(err => console.error(err));
  }, { passive: true });

  grid.addEventListener('touchend', () => {
    if (painting) {
      painting = false;
      refreshDayView(dateStr);
    }
  }, { passive: true });
}

/* ── シートドラッグで閉じる ─────────────────────── */
function setupSheetDragDismiss() {
  const sheet  = $('edit-sheet');
  const handle = $('sheet-handle-area');
  let startY = 0, isDrag = false;

  handle.addEventListener('touchstart', e => {
    isDrag = true;
    startY = e.touches[0].clientY;
    sheet.style.transition = 'none';
  }, { passive: true });

  document.addEventListener('touchmove', e => {
    if (!isDrag) return;
    const dy = Math.max(0, e.touches[0].clientY - startY);
    sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });

  document.addEventListener('touchend', e => {
    if (!isDrag) return;
    isDrag = false;
    sheet.style.transition = '';
    sheet.style.transform  = '';
    const dy = e.changedTouches[0].clientY - startY;
    if (dy > 90) closeEditSheet();
  }, { passive: true });
}

/* ============================================================
   ユーザーモーダル
   ============================================================ */
function showUserModal(onSelect) {
  const modal = $('user-modal');
  const list  = $('modal-user-list');
  list.innerHTML = '';

  state.allMembers.forEach(member => {
    const btn = el('button', 'modal-user-btn');
    btn.setAttribute('role', 'option');

    const avatar = el('div', 'modal-user-avatar', member.display_name.charAt(0));
    const name   = el('span', '', member.display_name);
    btn.append(avatar, name);

    btn.addEventListener('click', () => {
      state.currentUserId = member.user_id;
      localStorage.setItem('_currentUserId', member.user_id);
      modal.setAttribute('hidden', '');
      if (typeof onSelect === 'function') onSelect();
    });

    list.appendChild(btn);
  });

  modal.removeAttribute('hidden');
}

/* ============================================================
   パレット切替
   ============================================================ */
function onPaletteSelect(status) {
  state.paletteStatus = status;
  ['free', 'busy', 'maybe'].forEach(s => {
    const btn = $(`palette-btn-${s}`);
    btn.classList.toggle('active', s === status);
    btn.setAttribute('aria-pressed', String(s === status));
  });
}

/* ============================================================
   モード切替
   ============================================================ */
function setNavMode(mode) {
  state.mode = mode;
  $('nav-btn-view').classList.toggle('active', mode === 'view');
  $('nav-btn-edit').classList.toggle('active', mode === 'edit');
  $('nav-btn-view').setAttribute('aria-pressed', String(mode === 'view'));
  $('nav-btn-edit').setAttribute('aria-pressed', String(mode === 'edit'));
}

/* ============================================================
   イベントハンドラ
   ============================================================ */
function onChipSelect(teamId) {
  if (teamId === state.selectedTeamId) return;
  state.selectedTeamId = teamId;
  state.expandedDays.clear();
  renderChips();
  loadSchedule();
}

function onPrevWeek() {
  state.currentWeek = addWeeks(state.currentWeek, -1);
  state.expandedDays.clear();
  updateWeekDisplay();
  loadSchedule();
}

function onNextWeek() {
  state.currentWeek = addWeeks(state.currentWeek, +1);
  state.expandedDays.clear();
  updateWeekDisplay();
  loadSchedule();
}

/* ============================================================
   イベントリスナー登録
   ============================================================ */
function setupEventListeners() {
  $('btn-prev-week').addEventListener('click', onPrevWeek);
  $('btn-next-week').addEventListener('click', onNextWeek);

  $('nav-btn-view').addEventListener('click', () => {
    setNavMode('view');
    closeEditSheet();
  });
  $('nav-btn-edit').addEventListener('click', () => {
    setNavMode('edit');
    openEditSheet();
  });

  $('sheet-overlay').addEventListener('click',    closeEditSheet);
  $('sheet-close-btn').addEventListener('click',  closeEditSheet);
  $('sheet-handle').addEventListener('click',     closeEditSheet);

  ['free', 'busy', 'maybe'].forEach(s => {
    $(`palette-btn-${s}`).addEventListener('click', () => onPaletteSelect(s));
  });

  $('edit-user-select').addEventListener('change', e => {
    state.currentUserId = e.target.value;
    localStorage.setItem('_currentUserId', e.target.value);
    renderEditSlotGrid();
  });

  setupSheetDragDismiss();
}

/* ============================================================
   初期化
   ============================================================ */
async function init() {
  // 今週の月曜を設定
  state.currentWeek = getMonday(new Date());
  updateWeekDisplay();
  showSkeleton();

  try {
    const groupData = await fetchGroups();
    state.groups    = groupData.groups  || [];
    state.teams     = groupData.teams   || [];
    state.allMembers = groupData.members || [];

    if (state.groups.length > 0) {
      state.selectedGroupId = state.groups[0].group_id;
    }

    // 保存済みユーザーIDを復元
    const savedId = localStorage.getItem('_currentUserId');
    if (savedId && state.allMembers.find(m => m.user_id === savedId)) {
      state.currentUserId = savedId;
    }

    renderChips();
    await loadSchedule();
    setupEventListeners();

  } catch (err) {
    console.error('init error:', err);
    hideSkeleton();
    showToast('⚠️ 初期化に失敗しました');
  }
}

document.addEventListener('DOMContentLoaded', init);
