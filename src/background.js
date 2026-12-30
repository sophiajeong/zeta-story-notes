// 서비스 워커: 콘텐츠 스크립트가 보낸 데이터를 받아 저장하는 "유일한 쓰기 주체".
// 여러 프레임/탭에서 동시에 메시지가 와도 꼬이지 않도록 작업을 큐로 직렬화한다.
import { loadRoom, saveRoom, mergeTurns, toggleBookmark, addChapter, removeChapter } from './shared/store.js';

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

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
    if (changed) {
      room.entries = entries;
      await saveRoom(room);
    }
    return { ok: true, bookmarkIds: room.bookmarks.map((b) => b.id) };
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
