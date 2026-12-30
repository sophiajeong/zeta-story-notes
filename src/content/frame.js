// 채팅 iframe(frame.pingpong.ai) 안에서 실행되는 콘텐츠 스크립트.
// 1) 화면의 메시지를 읽어 background로 보낸다 (가상 스크롤로 사라지기 전에 기록)
// 2) 말풍선에 마우스를 올리면 [☆ 명장면] [📌 기억] [⚑ 문제 표시] 버튼을 띄운다
// 3) 🩺 기억 문제·도돌이표가 감지되면 채팅 화면에 바로 알리고, 고치는 지시문을 한 번에 넣게 한다
// 4) 사이드 패널의 전개 카드/지시문을 입력창에 넣는다
// 제타의 React DOM은 직접 건드리지 않는다. 버튼은 body에 붙인 오버레이 하나를 재사용한다.
(function () {
  const ZSN = self.ZSN;
  if (!ZSN || window.__zsnLoaded) return;
  window.__zsnLoaded = true;

  const SYNC_DEBOUNCE_MS = 800;
  const ISSUE_MENU = [
    { type: 'memory', label: '🧠 기억 문제', hint: '설정·관계를 잊었어요' },
    { type: 'link', label: '🔁 결과 연결 문제', hint: '반복되거나 뜬금없어요' },
    { type: 'info', label: '🗺️ 정보 공개 문제', hint: '상황을 모르겠어요' },
    { type: 'choice', label: '🧭 선택지 문제', hint: '뭘 해야 할지 막혀요' },
  ];
  let bookmarkIds = new Set();
  let syncTimer = null;

  // ---------- 공통 ----------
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

  function el(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text != null) n.textContent = text;
    return n;
  }

  const toast = el('div', 'zsn-toast');
  document.body.appendChild(toast);
  function showToast(text) {
    toast.textContent = text;
    toast.classList.add('zsn-show');
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => toast.classList.remove('zsn-show'), 1800);
  }

  // ---------- 1. 대사 수집 ----------
  async function sync() {
    const turns = ZSN.parseLog(document);
    if (!turns.length) return;
    const res = await send({ type: 'ZSN_SYNC', turns });
    if (!res) return;
    if (res.bookmarkIds) bookmarkIds = new Set(res.bookmarkIds);
    if (res.alert) showAlert(res.alert);
  }

  function scheduleSync() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(sync, SYNC_DEBOUNCE_MS);
  }

  new MutationObserver(scheduleSync).observe(document.body, { childList: true, subtree: true, characterData: true });
  scheduleSync();

  // ---------- 2. 말풍선 툴바: ☆ 📌 ⚑ ----------
  const bar = el('div', 'zsn-bar');
  const starBtn = el('button', 'zsn-btn', '☆');
  starBtn.title = '명장면으로 저장';
  const pinBtn = el('button', 'zsn-btn', '📌');
  pinBtn.title = '기억 노트에 고정 (AI가 잊으면 안 되는 설정)';
  const flagBtn = el('button', 'zsn-btn', '⚑');
  flagBtn.title = '이 답변의 문제 표시하기';
  [starBtn, pinBtn, flagBtn].forEach((b) => { b.type = 'button'; bar.appendChild(b); });
  document.body.appendChild(bar);

  const menu = el('div', 'zsn-menu');
  ISSUE_MENU.forEach((m) => {
    const item = el('button', 'zsn-menu-item');
    item.type = 'button';
    item.dataset.type = m.type;
    item.append(el('b', null, m.label), el('span', null, m.hint));
    menu.appendChild(item);
  });
  document.body.appendChild(menu);

  let hoveredChat = null;
  let menuChat = null;

  function placeBar(chatEl) {
    const r = chatEl.getBoundingClientRect();
    bar.style.top = `${Math.max(4, r.top - 10)}px`;
    bar.style.left = `${Math.min(window.innerWidth - 100, r.right - 84)}px`;
    const parsed = ZSN.parseChatElement(chatEl);
    const saved = parsed && bookmarkIds.has(parsed.id);
    starBtn.textContent = saved ? '★' : '☆';
    starBtn.classList.toggle('zsn-saved', !!saved);
    bar.classList.add('zsn-visible');
  }

  function hideMenu() {
    menu.classList.remove('zsn-visible');
    menuChat = null;
  }

  document.addEventListener(
    'mouseover',
    (e) => {
      if (bar.contains(e.target) || menu.contains(e.target)) return;
      const chat = e.target.closest && e.target.closest(`${ZSN.SEL.log} ${ZSN.SEL.text}`);
      if (chat) {
        hoveredChat = chat;
        placeBar(chat);
      } else if (!e.target.closest('[data-key]')) {
        bar.classList.remove('zsn-visible');
        hoveredChat = null;
      }
    },
    true
  );

  // 스크롤하면 위치가 어긋나므로 숨긴다
  document.addEventListener('scroll', () => { bar.classList.remove('zsn-visible'); hideMenu(); }, true);
  document.addEventListener('mousedown', (e) => {
    if (!menu.contains(e.target) && e.target !== flagBtn) hideMenu();
  }, true);

  function stop(e) { e.preventDefault(); e.stopPropagation(); }

  starBtn.addEventListener('click', async (e) => {
    stop(e);
    const entry = hoveredChat && ZSN.parseChatElement(hoveredChat);
    if (!entry) return;
    const res = await send({ type: 'ZSN_TOGGLE_BOOKMARK', entry });
    if (!res) return showToast('스토리 노트와 연결이 끊겼어요. 페이지를 새로고침해 주세요.');
    bookmarkIds = new Set(res.bookmarkIds || []);
    const saved = bookmarkIds.has(entry.id);
    starBtn.textContent = saved ? '★' : '☆';
    starBtn.classList.toggle('zsn-saved', saved);
    showToast(saved ? '⭐ 명장면에 저장했어요' : '명장면에서 뺐어요');
  });

  pinBtn.addEventListener('click', async (e) => {
    stop(e);
    const entry = hoveredChat && ZSN.parseChatElement(hoveredChat);
    if (!entry) return;
    // 지문(*행동*)은 빼고, 너무 길면 앞부분만: 기억 노트는 "짧은 사실"이어야 AI에 다시 넣기 좋다
    const said = entry.text.replace(/\*[^*]*\*/g, ' ').replace(/\s+/g, ' ').trim() || entry.text.replace(/\*/g, '');
    const text = `${entry.kind === 'char' ? `${entry.speaker}: ` : ''}${said.slice(0, 140)}`;
    const res = await send({ type: 'ZSN_ADD_MEMORY', text, entryId: entry.id });
    showToast(res?.ok ? '📌 기억 노트에 고정했어요. 사이드 패널에서 다듬을 수 있어요' : '고정에 실패했어요');
  });

  flagBtn.addEventListener('click', (e) => {
    stop(e);
    if (!hoveredChat) return;
    menuChat = hoveredChat;
    const r = flagBtn.getBoundingClientRect();
    menu.style.top = `${Math.min(window.innerHeight - 220, r.bottom + 6)}px`;
    menu.style.left = `${Math.max(8, r.right - 220)}px`;
    menu.classList.add('zsn-visible');
  });

  menu.addEventListener('click', async (e) => {
    const item = e.target.closest('.zsn-menu-item');
    if (!item || !menuChat) return;
    stop(e);
    const entry = ZSN.parseChatElement(menuChat);
    hideMenu();
    const res = await send({ type: 'ZSN_TOGGLE_FLAG', issueType: item.dataset.type, entry });
    if (!res?.ok) return showToast('표시에 실패했어요');
    if (!res.on) return showToast('표시를 해제했어요');
    const meta = ISSUE_MENU.find((m) => m.type === item.dataset.type);
    // 표시하자마자 "고치는 한 줄"을 제안한다 → 진단이 곧 행동으로
    if (res.fixText) {
      showAlert({ title: `${meta.label} 표시함`, reason: '이 지시문을 넣으면 흐름을 바로잡는 데 도움이 돼요.', fixLabel: '지시문 넣기', fixText: res.fixText });
    } else {
      showToast(`${meta.label}로 표시했어요. 사이드 패널의 🎲 전개 카드를 써 보세요`);
    }
  });

  // ---------- 3. 🩺 실시간 알림 배너 ----------
  const alertBox = el('div', 'zsn-alert');
  const alertTitle = el('b');
  const alertReason = el('p');
  const alertActions = el('div', 'zsn-alert-actions');
  const alertFix = el('button', 'zsn-alert-fix');
  const alertClose = el('button', 'zsn-alert-close', '닫기');
  alertFix.type = alertClose.type = 'button';
  alertActions.append(alertClose, alertFix);
  alertBox.append(alertTitle, alertReason, alertActions);
  document.body.appendChild(alertBox);
  let pendingFix = '';

  function showAlert(alert) {
    alertTitle.textContent = alert.title;
    alertReason.textContent = alert.reason;
    alertFix.textContent = alert.fixLabel || '지시문 넣기';
    pendingFix = alert.fixText || '';
    alertFix.style.display = pendingFix ? '' : 'none';
    alertBox.classList.add('zsn-show');
    clearTimeout(showAlert.t);
    showAlert.t = setTimeout(() => alertBox.classList.remove('zsn-show'), 15000);
  }

  alertClose.addEventListener('click', () => alertBox.classList.remove('zsn-show'));
  alertFix.addEventListener('click', () => {
    if (pendingFix && insertIntoComposer(pendingFix)) showToast('입력창에 넣었어요. 다듬고 보내보세요!');
    alertBox.classList.remove('zsn-show');
  });

  // ---------- 4. 입력창에 넣기 (전개 카드 / 지시문) ----------
  // 전송은 유저가 직접 한다.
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
      if (ok) showToast('입력창에 넣었어요. 다듬고 보내보세요!');
      sendResponse({ ok });
    }
  });
})();
