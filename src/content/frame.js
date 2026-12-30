// 채팅 iframe 안에서 실행되는 콘텐츠 스크립트.
// 1) 화면의 메시지를 주기적으로 읽어 background로 보낸다 (가상 스크롤로 사라지기 전에 기록)
// 2) 말풍선에 마우스를 올리면 ⭐ 버튼을 띄워 명장면으로 저장할 수 있게 한다
// 제타의 React DOM은 직접 건드리지 않는다. 버튼은 body에 붙인 오버레이 하나를 재사용한다.
(function () {
  const ZSN = self.ZSN;
  if (!ZSN || window.__zsnLoaded) return;
  window.__zsnLoaded = true;

  const SYNC_DEBOUNCE_MS = 800;
  let bookmarkIds = new Set();
  let syncTimer = null;

  // ---------- 1. 대사 수집 ----------
  function send(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          void chrome.runtime.lastError; // 확장 재로드 직후 등은 조용히 무시
          resolve(res);
        });
      } catch (e) {
        resolve(null); // extension context invalidated
      }
    });
  }

  async function sync() {
    const turns = ZSN.parseLog(document);
    if (!turns.length) return;
    const res = await send({ type: 'ZSN_SYNC', turns });
    if (res && res.bookmarkIds) bookmarkIds = new Set(res.bookmarkIds);
  }

  function scheduleSync() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(sync, SYNC_DEBOUNCE_MS);
  }

  const observer = new MutationObserver(scheduleSync);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  scheduleSync();

  // ---------- 2. ⭐ 명장면 저장 버튼 ----------
  const btn = document.createElement('button');
  btn.className = 'zsn-star';
  btn.type = 'button';
  btn.title = '명장면으로 저장 (스토리 노트)';
  btn.textContent = '☆';
  document.body.appendChild(btn);

  const toast = document.createElement('div');
  toast.className = 'zsn-toast';
  document.body.appendChild(toast);

  let hoveredChat = null;

  function showToast(text) {
    toast.textContent = text;
    toast.classList.add('zsn-show');
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => toast.classList.remove('zsn-show'), 1800);
  }

  function placeButton(chatEl) {
    const r = chatEl.getBoundingClientRect();
    btn.style.top = `${Math.max(4, r.top - 6)}px`;
    btn.style.left = `${Math.min(window.innerWidth - 36, r.right - 10)}px`;
    const parsed = ZSN.parseChatElement(chatEl);
    const saved = parsed && bookmarkIds.has(parsed.id);
    btn.textContent = saved ? '★' : '☆';
    btn.classList.toggle('zsn-saved', !!saved);
    btn.classList.add('zsn-visible');
  }

  document.addEventListener(
    'mouseover',
    (e) => {
      if (e.target === btn) return;
      const chat = e.target.closest && e.target.closest(`${ZSN.SEL.log} ${ZSN.SEL.text}`);
      if (chat) {
        hoveredChat = chat;
        placeButton(chat);
      } else if (!e.target.closest('[data-key]')) {
        btn.classList.remove('zsn-visible');
        hoveredChat = null;
      }
    },
    true
  );

  // 스크롤하면 버튼 위치가 어긋나므로 숨긴다
  document.addEventListener('scroll', () => btn.classList.remove('zsn-visible'), true);

  btn.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hoveredChat) return;
    const entry = ZSN.parseChatElement(hoveredChat);
    if (!entry) return;
    const res = await send({ type: 'ZSN_TOGGLE_BOOKMARK', entry });
    if (!res) {
      showToast('스토리 노트와 연결이 끊겼어요. 페이지를 새로고침해 주세요.');
      return;
    }
    bookmarkIds = new Set(res.bookmarkIds || []);
    const saved = bookmarkIds.has(entry.id);
    btn.textContent = saved ? '★' : '☆';
    btn.classList.toggle('zsn-saved', saved);
    showToast(saved ? '⭐ 명장면에 저장했어요' : '명장면에서 뺐어요');
  });

  // ---------- 3. 🎲 전개 카드 → 입력창에 넣기 ----------
  // 사이드 패널에서 고른 장면 지시문을 제타 입력창에 채워 넣는다. 전송은 유저가 직접 한다.
  function insertIntoComposer(text) {
    const ta = document.querySelector('[data-chat-bottom] textarea') || document.querySelector('textarea');
    if (!ta) return false;
    const next = ta.value ? `${ta.value.trimEnd()}\n${text}` : text;
    // React 제어 컴포넌트라서 value를 직접 넣으면 무시된다 → 네이티브 setter + input 이벤트
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, next);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.focus();
    ta.setSelectionRange(next.length, next.length);
    return true;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'ZSN_INSERT_TEXT') {
      const ok = insertIntoComposer(msg.text);
      if (ok) showToast('🎲 전개 카드를 입력창에 넣었어요. 다듬고 보내보세요!');
      sendResponse({ ok });
    }
  });
})();
