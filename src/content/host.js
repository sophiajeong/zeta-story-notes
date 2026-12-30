// zeta-ai.io 최상위 페이지에서 실행. 채팅방 제목(플롯 이름)만 background에 알려준다.
// 실제 대사는 iframe 쪽(frame.js)이 수집한다.
(function () {
  let lastSent = '';

  function readRoom() {
    const m = location.pathname.match(/\/rooms\/([\w-]+)/);
    if (!m) return null;
    const header = document.querySelector('[aria-label="Open plot profile"]') ||
      document.querySelector('header nav button:not([aria-label="Go back"])');
    const title = (header && header.innerText.trim()) || '제목 없는 이야기';
    return { roomId: m[1], title, url: location.href };
  }

  function tick() {
    const room = readRoom();
    if (!room) return;
    const key = room.roomId + room.title;
    if (key === lastSent) return;
    lastSent = key;
    try {
      chrome.runtime.sendMessage({ type: 'ZSN_META', ...room }, () => void chrome.runtime.lastError);
    } catch (e) {
      /* extension reloaded */
    }
  }

  // 제타는 SPA라서 URL 변화 감지를 위해 가볍게 폴링한다
  setInterval(tick, 1500);
  tick();
})();
