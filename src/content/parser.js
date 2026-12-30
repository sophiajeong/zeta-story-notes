// 제타 채팅 iframe(frame.pingpong.ai)의 DOM을 읽어 "턴(turn)" 목록으로 바꾸는 순수 파서.
// DOM을 수정하지 않고 읽기만 한다. 셀렉터는 이 파일 맨 위에만 모아 둬서
// 제타 UI가 바뀌어도 여기만 고치면 되게 했다.
(function (global) {
  const SEL = {
    log: '[role="log"]',
    turn: '[data-key^="message-"], [data-key^="reply-turn-"]',
    activeSlide: '.swiper-slide-active', // 답변 재생성 시 여러 슬라이드 중 현재 보이는 것
    text: '.chat', // 실제 말풍선 텍스트
    avatar: ':scope > button img[alt]', // 캐릭터 말풍선 행의 왼쪽 프로필 (행 직계 자식만)
    userRow: '.ml-auto', // 오른쪽 정렬 = 유저 메시지
  };

  /** <p><em>행동</em> 대사</p> 구조를 "*행동* 대사" 마크다운풍 문자열로 변환 */
  function toRichText(chatEl) {
    const paragraphs = chatEl.querySelectorAll('p');
    const blocks = paragraphs.length ? [...paragraphs] : [chatEl];
    return blocks
      .map((p) =>
        [...p.childNodes]
          .map((n) => {
            const t = (n.textContent || '').trim();
            if (!t) return '';
            return n.nodeName === 'EM' ? `*${t}*` : t;
          })
          .filter(Boolean)
          .join(' ')
      )
      .filter(Boolean)
      .join('\n');
  }

  /** 말풍선 하나가 누구의 것인지 판별: 캐릭터 / 유저 / 나레이션 */
  function detectSpeaker(chatEl, scope) {
    // 말풍선에서 위로 올라가며 "행(row)"을 찾는다.
    // 캐릭터 행은 직계 자식으로 프로필 버튼을 갖고, 유저 행은 오른쪽 정렬(.ml-auto)이다.
    let node = chatEl.parentElement;
    while (node && node !== scope) {
      const img = node.querySelector(SEL.avatar);
      if (img) {
        return { kind: 'char', speaker: img.alt.trim() || '???', avatar: img.src };
      }
      if (node.matches(SEL.userRow)) {
        return { kind: 'user', speaker: '나', avatar: '' };
      }
      node = node.parentElement;
    }
    return { kind: 'narration', speaker: '나레이션', avatar: '' };
  }

  function parseTurn(turnEl) {
    const turnKey = turnEl.dataset.key;
    const scope = turnEl.querySelector(SEL.activeSlide) || turnEl;
    const entries = [];
    scope.querySelectorAll(SEL.text).forEach((chatEl) => {
      const text = toRichText(chatEl);
      if (!text) return;
      const who = detectSpeaker(chatEl, scope);
      entries.push({
        id: global.ZSN.entryId(who.kind, who.speaker, text),
        turn: turnKey,
        kind: who.kind,
        speaker: who.speaker,
        avatar: who.avatar,
        text,
      });
    });
    const streaming = !!scope.querySelector('[data-testid="message-loading"]:not([data-paused="true"])');
    return { turnKey, index: Number(turnEl.dataset.index || 0), streaming, entries };
  }

  /** 현재 화면에 렌더링된 턴들을 data-index 순으로 반환 */
  function parseLog(doc) {
    const log = (doc || document).querySelector(SEL.log);
    if (!log) return [];
    return [...log.querySelectorAll(SEL.turn)]
      .map(parseTurn)
      .filter((t) => t.entries.length)
      .sort((a, b) => a.index - b.index);
  }

  /** 마우스가 올라간 .chat 요소 하나만 파싱 (북마크 버튼용) */
  function parseChatElement(chatEl) {
    const turnEl = chatEl.closest('[data-key]');
    if (!turnEl) return null;
    const scope = turnEl.querySelector(SEL.activeSlide) || turnEl;
    const text = toRichText(chatEl);
    const who = detectSpeaker(chatEl, scope);
    return {
      id: global.ZSN.entryId(who.kind, who.speaker, text),
      turn: turnEl.dataset.key,
      ...who,
      text,
    };
  }

  global.ZSN = global.ZSN || {};
  Object.assign(global.ZSN, { SEL, parseLog, parseTurn, parseChatElement, toRichText });
})(typeof self !== 'undefined' ? self : globalThis);
