// 저장된 대사(entries)로부터 화면에 보여줄 정보를 계산하는 순수 함수 모음.
// AI 호출 없이 규칙 기반으로 동작해서 빠르고, 오프라인/무료이며, 대화 내용이 밖으로 나가지 않는다.

/** "*행동* 대사" 에서 대사(따옴표/일반 텍스트)만 뽑기 */
export function dialogueOnly(text) {
  return text
    .replace(/\*[^*]*\*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 스토리 노트가 넣어준 지시문인지 (전개 카드 · 기억 되살리기 · 상황 정리, 괄호로 감싼 OOC) */
export const isDirective = (text) => /^\((전개 요청|기억해줘|상황 정리 요청)/.test(text.trim());

export function truncate(text, max = 120) {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** 등장인물별 통계: 대사 수, 비중, 첫/마지막 대사 */
export function characterStats(entries) {
  const map = new Map();
  entries.forEach((e, order) => {
    if (e.kind !== 'char') return;
    const c = map.get(e.speaker) || {
      name: e.speaker,
      avatar: e.avatar,
      lines: 0,
      chars: 0,
      first: e,
      last: e,
      firstOrder: order,
      lastOrder: order,
    };
    c.lines += 1;
    c.chars += dialogueOnly(e.text).length;
    c.last = e;
    c.lastOrder = order;
    if (!c.avatar && e.avatar) c.avatar = e.avatar;
    map.set(e.speaker, c);
  });
  const list = [...map.values()];
  const total = list.reduce((s, c) => s + c.lines, 0) || 1;
  list.forEach((c) => (c.share = c.lines / total));
  // 최근에 말한 인물이 위로
  return list.sort((a, b) => b.lastOrder - a.lastOrder);
}

/** 유저 메시지 기준 턴 수 */
export function turnCount(entries) {
  return entries.filter((e) => e.kind === 'user').length;
}

export function relativeTime(ts, now = Date.now()) {
  if (!ts) return '';
  const diff = Math.max(0, now - ts);
  const m = Math.floor(diff / 60000);
  if (m < 1) return '방금 전';
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}일 전`;
  return new Date(ts).toLocaleDateString('ko-KR');
}

/**
 * 이어하기 브리핑: 오랜만에 돌아온 유저가 "어디까지 했더라?"를 10초 안에 파악하도록.
 * - 마지막 장면(마지막 나레이션)
 * - 인물별 마지막 한마디 (최근 등장 순)
 * - 내가 마지막으로 한 말/행동
 */
export function buildBriefing(entries) {
  if (!entries.length) return null;
  const lastSeen = Math.max(...entries.map((e) => e.firstSeen || 0));
  const lastNarration = [...entries].reverse().find((e) => e.kind === 'narration');
  const lastUser = [...entries].reverse().find((e) => e.kind === 'user' && !isDirective(e.text));
  const cast = characterStats(entries);
  return {
    lastSeen,
    turns: turnCount(entries),
    totalLines: entries.length,
    castCount: cast.length,
    lastScene: lastNarration ? lastNarration.text : '',
    lastUser: lastUser ? lastUser.text : '',
    lastLines: cast.slice(0, 4).map((c) => ({ name: c.name, avatar: c.avatar, text: c.last.text })),
  };
}

/** 대사록 전체를 마크다운으로 내보내기 */
export function toMarkdown(room) {
  const lines = [`# ${room.title || '제타 이야기'}`, '', `> 제타 스토리 노트로 기록 · ${new Date().toLocaleString('ko-KR')}`, ''];
  const chapterEnds = new Map((room.chapters || []).map((c) => [c.endEntryId, c]));
  let no = 1;
  if (chapterEnds.size) lines.push(`## ${no}막`, '');
  room.entries.forEach((e, i) => {
    if (e.kind === 'narration') lines.push(`_${e.text.replace(/\*/g, '')}_`, '');
    else lines.push(`**${e.speaker}**: ${e.text}`, '');
    const ch = chapterEnds.get(e.id);
    if (ch) {
      // 방금 끝난 막의 제목을 늦게 알게 되므로, 앞에서 넣은 임시 제목을 실제 제목으로 교체
      const idx = lines.lastIndexOf(`## ${no}막`);
      if (idx !== -1 && ch.title !== `${no}막`) lines[idx] = `## ${no}막 · ${ch.title}`;
      no += 1;
      if (i < room.entries.length - 1) lines.push('---', '', `## ${no}막`, '');
    }
  });
  if (room.bookmarks.length) {
    lines.push('---', '', '## ⭐ 명장면', '');
    room.bookmarks.forEach((b) => lines.push(`- **${b.speaker}**: ${b.text.replace(/\n/g, ' ')}`));
  }
  return lines.join('\n');
}
