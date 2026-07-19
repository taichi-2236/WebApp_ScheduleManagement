/**
 * api.js — GAS API通信レイヤー + モックデータフォールバック
 *
 * ── セットアップ手順 ──────────────────────────────────
 * 1. GAS の Code.gs をデプロイし、ウェブアプリURLを取得する
 * 2. 下記 GAS_API_URL にそのURLを貼り付ける
 * 3. GAS_API_URL が空の場合、モックデータで動作する
 * ─────────────────────────────────────────────────────
 */
const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbxKO1QnrB2oAWqfPe_ZowtQloVN_ywBpZlw_yXV9VdoEdRLJGyRcntwX5JA-lcWiXLm/exec'; // 例: 'https://script.google.com/macros/s/XXXXXX/exec'

/* ============================================================
   スロット定義
   ============================================================ */
const SLOT_IDS = [
  'slot_0', 'slot_1', 'slot_2', 'slot_lunch',
  'slot_3', 'slot_4', 'slot_5', 'slot_6',
];

/* ============================================================
   モックデータ
   ============================================================ */
const MOCK = {
  groups: [
    { group_id: 'g1', group_name: '情報科学ゼミ', calendar_id: 'primary' },
  ],

  teams: [
    { team_id: 'all', group_id: 'g1', team_name: '全員' },
    { team_id: 't1',  group_id: 'g1', team_name: 'A班' },
    { team_id: 't2',  group_id: 'g1', team_name: 'B班' },
    { team_id: 't3',  group_id: 'g1', team_name: 'C班' },
  ],

  members: [
    { user_id: 'u1', display_name: '田中 葵', team_id: 't1', email: 'tanaka@example.com' },
    { user_id: 'u2', display_name: '山田 颯', team_id: 't1', email: 'yamada@example.com' },
    { user_id: 'u3', display_name: '佐藤 凛', team_id: 't2', email: 'sato@example.com' },
    { user_id: 'u4', display_name: '鈴木 蒼', team_id: 't2', email: 'suzuki@example.com' },
    { user_id: 'u5', display_name: '高橋 陽', team_id: 't3', email: 'takahashi@example.com' },
    { user_id: 'u6', display_name: '伊藤 楓', team_id: 't3', email: 'ito@example.com' },
  ],

  /**
   * 各ユーザーの曜日別ベーススケジュール
   * key: user_id → 0(月)〜4(金) → [slot_0〜slot_6, slot_lunch] のステータス配列
   * 配列順: slot_0, slot_1, slot_2, slot_lunch, slot_3, slot_4, slot_5, slot_6
   */
  baseSchedules: {
    u1: {
      0: ['free',  'busy',  'free',  'free', 'busy', 'free',  'free',  'maybe'],
      1: ['free',  'free',  'busy',  'free', 'free', 'busy',  'free',  'free' ],
      2: ['free',  'busy',  'busy',  'free', 'free', 'free',  'maybe', 'free' ],
      3: ['free',  'free',  'free',  'free', 'busy', 'busy',  'free',  'free' ],
      4: ['free',  'free',  'free',  'free', 'free', 'free',  'free',  'free' ],
    },
    u2: {
      0: ['free',  'free',  'busy',  'free', 'free', 'busy',  'free',  'free' ],
      1: ['free',  'busy',  'free',  'free', 'busy', 'free',  'free',  'free' ],
      2: ['free',  'free',  'free',  'free', 'free', 'free',  'busy',  'busy' ],
      3: ['free',  'busy',  'busy',  'free', 'free', 'free',  'free',  'free' ],
      4: ['free',  'free',  'free',  'free', 'busy', 'free',  'free',  'free' ],
    },
    u3: {
      0: ['free',  'free',  'free',  'free', 'free', 'free',  'free',  'free' ],
      1: ['free',  'busy',  'busy',  'free', 'free', 'free',  'free',  'maybe'],
      2: ['free',  'free',  'busy',  'free', 'busy', 'busy',  'free',  'free' ],
      3: ['free',  'free',  'free',  'free', 'free', 'free',  'free',  'free' ],
      4: ['free',  'busy',  'free',  'free', 'free', 'busy',  'free',  'free' ],
    },
    u4: {
      0: ['free',  'busy',  'busy',  'free', 'busy', 'free',  'free',  'free' ],
      1: ['free',  'free',  'free',  'free', 'free', 'free',  'maybe', 'free' ],
      2: ['free',  'busy',  'free',  'free', 'free', 'busy',  'free',  'free' ],
      3: ['free',  'free',  'busy',  'free', 'busy', 'free',  'free',  'free' ],
      4: ['free',  'free',  'free',  'free', 'free', 'free',  'free',  'free' ],
    },
    u5: {
      0: ['free',  'free',  'free',  'free', 'free', 'free',  'free',  'free' ],
      1: ['free',  'free',  'busy',  'free', 'busy', 'busy',  'free',  'free' ],
      2: ['free',  'busy',  'free',  'free', 'free', 'free',  'free',  'free' ],
      3: ['free',  'free',  'free',  'free', 'free', 'free',  'busy',  'busy' ],
      4: ['free',  'busy',  'busy',  'free', 'free', 'free',  'free',  'free' ],
    },
    u6: {
      0: ['free',  'busy',  'free',  'free', 'free', 'free',  'free',  'free' ],
      1: ['free',  'free',  'free',  'free', 'free', 'busy',  'free',  'free' ],
      2: ['free',  'free',  'busy',  'free', 'busy', 'free',  'free',  'maybe'],
      3: ['free',  'busy',  'free',  'free', 'free', 'free',  'free',  'free' ],
      4: ['free',  'free',  'free',  'free', 'free', 'free',  'free',  'free' ],
    },
  },

  /**
   * モックのカレンダーイベント
   * 曜日インデックス(0=月〜4=金) → slotId → タイトル配列
   */
  calendarEventsByDaySlot: {
    0: { slot_2:     ['ゼミ定例会議'] },
    1: { slot_1:     ['数学基礎演習'] },
    2: { slot_3:     ['プログラミング演習'], slot_5: ['輪講'] },
    3: { slot_lunch: ['学科ランチミーティング'] },
    4: {},
  },
};

/* ============================================================
   例外スケジュール (localStorage に永続化)
   ============================================================ */
function _loadExceptions() {
  try {
    return JSON.parse(localStorage.getItem('_sched_ex') || '{}');
  } catch { return {}; }
}

function _saveExceptions(data) {
  try { localStorage.setItem('_sched_ex', JSON.stringify(data)); } catch {}
}

/* ============================================================
   モックデータビルダー
   ============================================================ */
function _buildMockSchedule({ weekStart, groupId, teamId }) {
  const monday = new Date(weekStart + 'T00:00:00');
  const exceptions = _loadExceptions();

  const members = MOCK.members.filter(m => {
    if (!teamId || teamId === 'all') return true;
    return m.team_id === teamId;
  });

  const result = members.map(member => {
    const schedule = {};

    for (let dayIdx = 0; dayIdx < 5; dayIdx++) {
      const date = new Date(monday);
      date.setDate(monday.getDate() + dayIdx);
      const dateStr = formatDate(date);

      const basePattern = (MOCK.baseSchedules[member.user_id] || {})[dayIdx] || [];
      const slotData = {};

      SLOT_IDS.forEach((slotId, i) => {
        const exKey = `${member.user_id}_${dateStr}_${slotId}`;
        if (exKey in exceptions) {
          slotData[slotId] = exceptions[exKey];
        } else {
          slotData[slotId] = basePattern[i] || null;
        }
      });

      // カレンダーイベント
      const dayEvents = MOCK.calendarEventsByDaySlot[dayIdx] || {};
      const eventsMap = {};
      Object.entries(dayEvents).forEach(([slotId, titles]) => {
        eventsMap[slotId] = titles.map(t => ({ title: t }));
      });
      slotData['_events'] = eventsMap;

      schedule[dateStr] = slotData;
    }

    return {
      userId: member.user_id,
      displayName: member.display_name,
      teamId: member.team_id,
      schedule,
    };
  });

  return { weekStart, members: result };
}

function _applyMockUpdate({ userId, date, slotId, status }) {
  const exceptions = _loadExceptions();
  const key = `${userId}_${date}_${slotId}`;
  if (!status || status === 'null') {
    delete exceptions[key];
  } else {
    exceptions[key] = status;
  }
  _saveExceptions(exceptions);
  return { success: true };
}

/* ============================================================
   モック dispatcher
   ============================================================ */
function _mockGet(params) {
  // ネットワーク遅延をシミュレート (300ms)
  return new Promise(resolve => {
    setTimeout(() => {
      const { action } = params;
      switch (action) {
        case 'getGroups':
          resolve({
            groups: MOCK.groups,
            teams:  MOCK.teams,
            members: MOCK.members,
          });
          break;
        case 'getSchedule':
          resolve(_buildMockSchedule(params));
          break;
        case 'updateSlot':
          resolve(_applyMockUpdate(params));
          break;
        default:
          resolve({ error: `Unknown action: ${action}` });
      }
    }, 300);
  });
}

/* ============================================================
   GAS GET リクエスト
   ============================================================ */
async function _gasGet(params) {
  if (!GAS_API_URL) return _mockGet(params);

  const url = new URL(GAS_API_URL);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  });

  const resp = await fetch(url.toString(), {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
  const json = await resp.json();
  if (json.error) throw new Error(`GAS Error: ${json.error}`);
  return json;
}

/* ============================================================
   Public API
   ============================================================ */

/**
 * グループ・班・メンバー一覧を取得
 * @returns {{ groups, teams, members }}
 */
async function fetchGroups() {
  return _gasGet({ action: 'getGroups' });
}

/**
 * 指定週のスケジュールを取得（合成済み）
 * @param {string} weekStart  - 'YYYY-MM-DD' 月曜日
 * @param {string} groupId
 * @param {string} teamId     - 'all' または具体的な team_id
 * @returns {{ weekStart, members: MemberSchedule[] }}
 */
async function fetchSchedule(weekStart, groupId, teamId) {
  return _gasGet({
    action: 'getSchedule',
    weekStart,
    groupId: groupId || '',
    teamId:  teamId  || 'all',
  });
}

/**
 * スロットのステータスを更新（例外スケジュールへ書き込み）
 * @param {string}      userId
 * @param {string}      date   - 'YYYY-MM-DD'
 * @param {string}      slotId - 'slot_0'〜'slot_6' | 'slot_lunch'
 * @param {string|null} status - 'free' | 'busy' | 'maybe' | null(未入力に戻す)
 * @returns {{ success: boolean }}
 */
async function updateSlot(userId, date, slotId, status) {
  return _gasGet({
    action: 'updateSlot',
    userId,
    date,
    slotId,
    status: status ?? 'null',
  });
}

/* ============================================================
   日付ユーティリティ (app.js でも使用)
   ============================================================ */

/**
 * Date を 'YYYY-MM-DD' 形式に変換
 */
function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
