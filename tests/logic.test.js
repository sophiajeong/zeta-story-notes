// 실행: npm test  (Node 18+ 내장 테스트 러너, 의존성 없음)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeTurns, toggleBookmark, addChapter, splitByChapter, emptyRoom } from '../src/shared/store.js';
import { characterStats, buildBriefing, toMarkdown, dialogueOnly } from '../src/shared/analysis.js';
import { drawThree, fillPrompt, attachJosa, PATTERNS } from '../src/shared/patterns.js';

const e = (id, speaker = '윤사혁', kind = 'char', text = id) => ({ id, speaker, kind, text, avatar: '' });
const turn = (turnKey, ...entries) => ({ turnKey, entries });

test('새 턴은 뒤에 붙는다', () => {
  const { entries } = mergeTurns([], [turn('t1', e('a')), turn('t2', e('b'))]);
  assert.deepEqual(entries.map((x) => x.id), ['a', 'b']);
});

test('스트리밍으로 같은 턴 내용이 바뀌면 교체된다 (중복 X)', () => {
  let { entries } = mergeTurns([], [turn('t1', e('a')), turn('reply-turn-1', e('b-partial'))]);
  ({ entries } = mergeTurns(entries, [turn('t1', e('a')), turn('reply-turn-1', e('b-full'), e('c'))]));
  assert.deepEqual(entries.map((x) => x.id), ['a', 'b-full', 'c']);
});

test('새로고침으로 data-key가 바뀌어도 같은 대사는 중복 저장되지 않는다', () => {
  let { entries } = mergeTurns([], [turn('reply-turn-1', e('a'))]);
  const r = mergeTurns(entries, [turn('message-123', e('a'))]);
  assert.equal(r.entries.length, 1);
  assert.equal(r.changed, false);
});

test('위로 스크롤해 불러온 옛날 메시지는 앞쪽에 들어간다', () => {
  let { entries } = mergeTurns([], [turn('t5', e('e5')), turn('t6', e('e6'))]);
  ({ entries } = mergeTurns(entries, [turn('t3', e('e3')), turn('t4', e('e4')), turn('t5', e('e5'))]));
  assert.deepEqual(entries.map((x) => x.id), ['e3', 'e4', 'e5', 'e6']);
});

test('북마크 토글', () => {
  let room = { ...emptyRoom('r'), title: 'T' };
  room = toggleBookmark(room, e('a'));
  assert.equal(room.bookmarks.length, 1);
  assert.equal(room.bookmarks[0].title, 'T');
  room = toggleBookmark(room, e('a'));
  assert.equal(room.bookmarks.length, 0);
});

test('챕터 마무리와 분할', () => {
  let room = { ...emptyRoom('r'), entries: [e('a'), e('b')] };
  room = addChapter(room, '첫날 밤');
  room = addChapter(room, '중복'); // 새 대사 없으면 무시
  assert.equal(room.chapters.length, 1);
  room.entries.push(e('c'));
  const parts = splitByChapter(room);
  assert.equal(parts.length, 2);
  assert.equal(parts[0].chapter.title, '첫날 밤');
  assert.deepEqual(parts[1].entries.map((x) => x.id), ['c']);
  assert.match(toMarkdown(room), /## 1막 · 첫날 밤/);
});

test('등장인물 통계와 브리핑', () => {
  const entries = [e('n1', '나레이션', 'narration', '*밤이었다*'), e('a', '유란'), e('b', '윤사혁'), e('c', '유란'), e('u', '나', 'user', '안녕')];
  const cast = characterStats(entries);
  assert.equal(cast[0].name, '유란'); // 최근 등장 순
  assert.equal(cast[0].lines, 2);
  const b = buildBriefing(entries);
  assert.equal(b.turns, 1);
  assert.equal(b.lastScene, '*밤이었다*');
  assert.equal(dialogueOnly('*웃는다* 안녕'), '안녕');
});

test('조사 자동 처리', () => {
  assert.equal(attachJosa('윤사혁', '이(가)'), '윤사혁이');
  assert.equal(attachJosa('유란', '을(를)'), '유란을');
  assert.equal(attachJosa('소하', '은(는)'), '소하는');
  assert.equal(attachJosa('나', '이(가)'), '내가');
  assert.equal(attachJosa('Kai', '이(가)'), 'Kai가');
  assert.equal(attachJosa('Yu-ran', '은(는)'), 'Yu-ran은');
  assert.equal(attachJosa('7호', '이(가)'), '7호가');
  const p = PATTERNS.find((x) => x.id === 'only-you-rule');
  assert.match(fillPrompt(p, { char: '윤사혁', me: '나' }), /^윤사혁이 .*나에게만/);
});

test('전개 카드는 전형·변형·예상 밖 3장', () => {
  const hand = drawThree('all');
  assert.equal(hand.length, 3);
  assert.deepEqual(hand.map((p) => p.tone), ['classic', 'twist', 'wild']);
  assert.ok(drawThree('laugh').length >= 1);
});
