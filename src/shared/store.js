// 스토리 노트 데이터 모델과 병합 로직 (순수 함수 + chrome.storage 래퍼).
// background(쓰기)와 sidepanel(읽기)가 함께 사용한다.
//
// Room = {
//   roomId, title, url, createdAt, updatedAt,
//   entries:   [{ id, turn, kind: 'char'|'user'|'narration', speaker, avatar, text, firstSeen }],
//   bookmarks: [{ id, speaker, kind, avatar, text, savedAt, title }],
//   chapters:  [{ id, title, endEntryId, createdAt }]   // 끝없는 채팅에 '막'을 나눔
// }

export const roomKey = (roomId) => `room:${roomId}`;

export function emptyRoom(roomId) {
  const now = Date.now();
  return { roomId, title: '', url: '', createdAt: now, updatedAt: now, entries: [], bookmarks: [], chapters: [] };
}

/**
 * 현재까지의 대화를 한 챕터로 마무리한다.
 * 챕터는 "어느 대사까지가 이 챕터인가(endEntryId)"만 기억한다.
 */
export function addChapter(room, title, now = Date.now()) {
  const chapters = room.chapters || [];
  const last = room.entries[room.entries.length - 1];
  if (!last) return room;
  if (chapters.some((c) => c.endEntryId === last.id)) return room; // 새 대사 없이 중복 마무리 방지
  const n = chapters.length + 1;
  return {
    ...room,
    chapters: [...chapters, { id: `ch${now}`, title: title?.trim() || `${n}막`, endEntryId: last.id, createdAt: now }],
  };
}

export function removeChapter(room, chapterId) {
  return { ...room, chapters: (room.chapters || []).filter((c) => c.id !== chapterId) };
}

/** entries를 챕터별로 나눈다. 마지막 마무리 이후는 '진행 중' 챕터. */
export function splitByChapter(room) {
  const chapters = room.chapters || [];
  const ends = new Map(chapters.map((c) => [c.endEntryId, c]));
  const result = [];
  let current = [];
  for (const e of room.entries) {
    current.push(e);
    if (ends.has(e.id)) {
      result.push({ chapter: ends.get(e.id), entries: current });
      current = [];
    }
  }
  result.push({ chapter: null, entries: current }); // 진행 중
  return result;
}

/**
 * 화면에서 읽어온 턴 목록(turns)을 저장된 entries에 합친다.
 *
 * - 같은 turnKey가 이미 있으면 그 그룹을 통째로 교체한다.
 *   → 답변이 스트리밍으로 길어지거나, 재생성(스와이프)으로 내용이 바뀌어도 중복되지 않음
 * - 새 턴이면 "화면상 바로 앞 턴" 뒤에 끼워 넣는다.
 *   → 위로 스크롤해서 옛날 메시지를 불러와도 순서가 맞게 들어감
 * - 다른 turnKey로 이미 저장된 동일 대사(id)는 건너뛴다.
 *   → 새로고침 후 data-key가 바뀌어도 중복 저장되지 않음
 */
export function mergeTurns(entries, turns, now = Date.now()) {
  const out = entries.slice();
  let changed = false;

  for (let t = 0; t < turns.length; t++) {
    const turn = turns[t];
    const prevById = new Map(out.map((e) => [e.id, e]));
    const ownIds = new Set(out.filter((e) => e.turn === turn.turnKey).map((e) => e.id));

    const fresh = turn.entries
      .filter((e) => !prevById.has(e.id) || ownIds.has(e.id))
      .map((e) => ({ ...e, turn: turn.turnKey, firstSeen: prevById.get(e.id)?.firstSeen ?? now }));

    const groupStart = out.findIndex((e) => e.turn === turn.turnKey);
    if (groupStart !== -1) {
      const oldGroup = out.filter((e) => e.turn === turn.turnKey);
      const same =
        oldGroup.length === fresh.length && oldGroup.every((e, i) => e.id === fresh[i].id);
      if (same) continue;
      const rest = out.filter((e) => e.turn !== turn.turnKey);
      rest.splice(Math.min(groupStart, rest.length), 0, ...fresh);
      out.length = 0;
      out.push(...rest);
      changed = true;
      continue;
    }

    if (!fresh.length) continue;

    // 끼워 넣을 위치 찾기: 앞 턴들 중 이미 저장된 대사의 마지막 위치 뒤
    let insertAt = -1;
    for (let p = t - 1; p >= 0 && insertAt === -1; p--) {
      const ids = new Set(turns[p].entries.map((e) => e.id));
      for (let i = out.length - 1; i >= 0; i--) {
        if (ids.has(out[i].id)) { insertAt = i + 1; break; }
      }
    }
    // 앞에서 못 찾으면: 뒤 턴들 중 이미 저장된 대사의 첫 위치 앞
    if (insertAt === -1) {
      for (let n = t + 1; n < turns.length && insertAt === -1; n++) {
        const ids = new Set(turns[n].entries.map((e) => e.id));
        const idx = out.findIndex((e) => ids.has(e.id));
        if (idx !== -1) insertAt = idx;
      }
    }
    if (insertAt === -1) insertAt = out.length;
    out.splice(insertAt, 0, ...fresh);
    changed = true;
  }
  return { entries: out, changed };
}

/** 북마크 토글. 저장할 때 대사 원문을 복사해 두어서 기록이 지워져도 카드는 남는다. */
export function toggleBookmark(room, entry, now = Date.now()) {
  const exists = room.bookmarks.some((b) => b.id === entry.id);
  const bookmarks = exists
    ? room.bookmarks.filter((b) => b.id !== entry.id)
    : [
        ...room.bookmarks,
        {
          id: entry.id,
          kind: entry.kind,
          speaker: entry.speaker,
          avatar: entry.avatar || '',
          text: entry.text,
          title: room.title,
          savedAt: now,
        },
      ];
  return { ...room, bookmarks };
}

// ---------- chrome.storage 래퍼 ----------
export async function loadRoom(roomId) {
  const key = roomKey(roomId);
  const data = await chrome.storage.local.get(key);
  return data[key] || emptyRoom(roomId);
}

export async function saveRoom(room) {
  room.updatedAt = Date.now();
  await chrome.storage.local.set({ [roomKey(room.roomId)]: room });
}

export async function listRooms() {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([k]) => k.startsWith('room:'))
    .map(([, v]) => v)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteRoom(roomId) {
  await chrome.storage.local.remove(roomKey(roomId));
}

// ---------- v1.1: 기억 노트 · 진단 태그 · 관계 단계 ----------
//   memories:  [{ id, text, createdAt, entryId? }]          // 🧷 AI가 잊으면 안 되는 설정
//   flags:     [{ id, type, entryId, speaker, text, at }]   // ⚑ 유저가 직접 표시한 문제 (4분류)
//   relations: { [인물]: { route, stage, log[] } }           // 💞 관계 단계 + 계기 대사
//   alerted:   [entryId]                                    // 실시간 알림을 이미 띄운 대사

export function addMemory(room, text, entryId = null, now = Date.now()) {
  const t = (text || '').trim();
  if (!t) return room;
  const memories = room.memories || [];
  if (memories.some((m) => m.text === t)) return room;
  return { ...room, memories: [...memories, { id: `m${now}`, text: t, entryId, createdAt: now }] };
}

export function removeMemory(room, memoryId) {
  return { ...room, memories: (room.memories || []).filter((m) => m.id !== memoryId) };
}

/** 같은 대사에 같은 유형을 다시 표시하면 해제(토글) */
export function toggleFlag(room, type, entry, now = Date.now()) {
  const flags = room.flags || [];
  const id = `${entry.id}:${type}`;
  if (flags.some((f) => f.id === id)) return { ...room, flags: flags.filter((f) => f.id !== id) };
  return {
    ...room,
    flags: [...flags, { id, type, entryId: entry.id, speaker: entry.speaker, text: entry.text, at: now }],
  };
}
