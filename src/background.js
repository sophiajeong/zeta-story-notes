// 서비스 워커: 콘텐츠 스크립트가 보낸 데이터를 받아 저장하는 "유일한 쓰기 주체".
// 여러 프레임/탭에서 동시에 메시지가 와도 꼬이지 않도록 작업을 큐로 직렬화한다.
import {
  loadRoom, saveRoom, mergeTurns, toggleBookmark, addChapter, removeChapter,
  addMemory, removeMemory, toggleFlag,
} from './shared/store.js';
import { updateRelation } from './shared/relations.js';
import { detectIssues, fixPrompt, ISSUE_TYPES } from './shared/diagnosis.js';

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

/**
 * 🩺 실시간 알림: 방금 화면에 들어온 대사에서 '기억 문제'나 '도돌이표'가 감지되면
 * 채팅 화면에 바로 알려주고, 고치는 지시문을 같이 내려보낸다.
 * 스트리밍 중인 턴은 건너뛰고, 같은 대사로는 한 번만 알린다.
 */
function pickAlert(room, turns) {
  const visible = new Set(turns.filter((t) => !t.streaming).flatMap((t) => t.entries.map((e) => e.id)));
  const alerted = new Set(room.alerted || []);
  const issue = detectIssues(room.entries)
    .filter((i) => (i.type === 'memory' || i.type === 'link') && visible.has(i.entryId) && !alerted.has(i.entryId))
    .pop();
  if (!issue) return null;
  // 처음 화면에 들어온 옛 대사까지 알리지 않도록: 최근 대사 5줄 안의 것만
  const recentIds = new Set(room.entries.slice(-5).map((e) => e.id));
  room.alerted = [...alerted, issue.entryId].slice(-200);
  if (!recentIds.has(issue.entryId)) return null;
  return {
    type: issue.type,
    title: `${ISSUE_TYPES[issue.type].icon} ${ISSUE_TYPES[issue.type].label} 감지`,
    reason: issue.reason,
    fixLabel: ISSUE_TYPES[issue.type].fixLabel,
    fixText: fixPrompt(issue.type, room, issue),
  };
}

// 탭 URL(https://zeta-ai.io/ko/rooms/<id>)에서 방 ID 추출
function roomIdFromTab(tab) {
  const m = tab && tab.url && tab.url.match(/zeta-ai\.io\/(?:[a-z]{2}\/)?rooms\/([\w-]+)/);
  return m ? m[1] : null;
}

let queue = Promise.resolve();
function serial(task) {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}

const handlers = {
  async ZSN_META(msg) {
    const room = await loadRoom(msg.roomId);
    if (room.title === msg.title && room.url === msg.url) return { ok: true };
    room.title = msg.title;
    room.url = msg.url;
    await saveRoom(room);
    return { ok: true };
  },

  async ZSN_SYNC(msg, sender) {
    const roomId = roomIdFromTab(sender.tab);
    if (!roomId) return { ok: false };
    const room = await loadRoom(roomId);
    const { entries, changed } = mergeTurns(room.entries, msg.turns);
    let alert = null;
    if (changed) {
      room.entries = entries;
      alert = pickAlert(room, msg.turns);
      await saveRoom(room);
    }
    return { ok: true, bookmarkIds: room.bookmarks.map((b) => b.id), alert };
  },

  // 채팅 화면(콘텐츠 스크립트)과 사이드 패널 양쪽에서 호출된다. 사이드 패널은 탭이 없으므로 roomId를 직접 보낸다.
  async ZSN_TOGGLE_BOOKMARK(msg, sender) {
    const roomId = sender.tab ? roomIdFromTab(sender.tab) : msg.roomId;
    if (!roomId || !msg.entry) return { ok: false };
    const room = toggleBookmark(await loadRoom(roomId), msg.entry);
    await saveRoom(room);
    return { ok: true, bookmarkIds: room.bookmarks.map((b) => b.id) };
  },

  // 사이드 패널 전용: 챕터(막) 마무리 / 삭제
  async ZSN_ADD_CHAPTER(msg) {
    const room = addChapter(await loadRoom(msg.roomId), msg.title);
    await saveRoom(room);
    return { ok: true };
  },

  // ⚑ 말풍선 문제 표시 (채팅 화면 / 사이드 패널 공용)
  async ZSN_TOGGLE_FLAG(msg, sender) {
    const roomId = sender.tab ? roomIdFromTab(sender.tab) : msg.roomId;
    if (!roomId || !msg.entry || !ISSUE_TYPES[msg.issueType]) return { ok: false };
    const room = toggleFlag(await loadRoom(roomId), msg.issueType, msg.entry);
    await saveRoom(room);
    const on = room.flags.some((f) => f.id === `${msg.entry.id}:${msg.issueType}`);
    return { ok: true, on, fixText: on ? fixPrompt(msg.issueType, room, msg.entry) : null };
  },

  // 🧷 기억 노트
  async ZSN_ADD_MEMORY(msg, sender) {
    const roomId = sender.tab ? roomIdFromTab(sender.tab) : msg.roomId;
    if (!roomId) return { ok: false };
    await saveRoom(addMemory(await loadRoom(roomId), msg.text, msg.entryId));
    return { ok: true };
  },

  async ZSN_REMOVE_MEMORY(msg) {
    await saveRoom(removeMemory(await loadRoom(msg.roomId), msg.memoryId));
    return { ok: true };
  },

  // 💞 관계 단계: 바뀐 계기로 그 인물의 가장 최근 대사를 남긴다
  async ZSN_SET_RELATION(msg) {
    const room = await loadRoom(msg.roomId);
    const evidence = [...room.entries].reverse().find((e) => e.kind === 'char' && e.speaker === msg.name) || null;
    room.relations = { ...(room.relations || {}), [msg.name]: updateRelation(room.relations?.[msg.name], msg.patch, evidence) };
    await saveRoom(room);
    return { ok: true };
  },

  async ZSN_REMOVE_CHAPTER(msg) {
    const room = removeChapter(await loadRoom(msg.roomId), msg.chapterId);
    await saveRoom(room);
    return { ok: true };
  },
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handler = msg && handlers[msg.type];
  if (!handler) return false;
  serial(() => handler(msg, sender))
    .then(sendResponse)
    .catch((err) => {
      console.error('[스토리 노트]', err);
      sendResponse({ ok: false, error: String(err) });
    });
  return true; // 비동기 응답
});
