// v1.1 진단(4분류) · 기억 노트 · 관계 단계 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectIssues, similarity, summarize, memoryPrompt, fixPrompt, toReport } from '../src/shared/diagnosis.js';
import { updateRelation, stageLabel } from '../src/shared/relations.js';
import { emptyRoom, addMemory, removeMemory, toggleFlag } from '../src/shared/store.js';

let n = 0;
const char = (speaker, text) => ({ id: `e${n++}`, kind: 'char', speaker, text });
const user = (text) => ({ id: `e${n++}`, kind: 'user', speaker: '나', text });

test('🧠 기억 문제: 서사를 쌓은 뒤 "처음 보는 사람" 대사를 하면 감지 (인터뷰: 신입생 사례)', () => {
  const entries = [
    char('학생회장', '어서 와, 오늘도 학생회실에 들렀구나.'),
    user('응, 회의 자료 가져왔어'),
    char('학생회장', '역시 너밖에 없네. 고마워.'),
    char('학생회장', '다음 주 축제 준비도 같이 하자.'),
    char('학생회장', '*팔짱을 낀다* 너 방금 온 신입생이지? 지금부터 너한테 집착하겠어.'),
  ];
  const issues = detectIssues(entries).filter((i) => i.type === 'memory');
  assert.equal(issues.length, 1);
  assert.match(issues[0].reason, /학생회장과 이미 3번/);
});

test('🧠 대화 초반의 "처음 뵙겠습니다"는 정상이므로 감지하지 않음', () => {
  const issues = detectIssues([char('유란', '처음 뵙겠습니다, 아가씨.')]);
  assert.equal(issues.length, 0);
});

test('🔁 결과 연결 문제: 같은 인물이 같은 말을 반복하면 도돌이표로 감지 (인터뷰: 에로스 사례)', () => {
  const entries = [
    char('에로스', '어, 제가 다시 와버렸네요? 하하, 보고 싶어서요.'),
    user('저리 가, 싫어'),
    char('에로스', '어, 제가 또 다시 와버렸네요? 하하, 보고 싶어서요!'),
  ];
  const issues = detectIssues(entries).filter((i) => i.type === 'link');
  assert.equal(issues.length, 1);
  assert.ok(similarity('어, 제가 다시 와버렸네요?', '어, 제가 또 다시 와버렸네요?') > 0.5);
  assert.ok(similarity('오늘 날씨가 좋네', '검은 장갑을 벗었다') < 0.2);
});

test('🗺️ 정보 공개 문제: 유저가 관계/상황을 되물으면 감지', () => {
  const issues = detectIssues([user('잠깐, 우리가 무슨 사이였지?')]);
  assert.equal(issues[0].type, 'info');
});

test('🧭 선택지 문제: 짧은 답이 3번 이어지면 감지', () => {
  const issues = detectIssues([user('응'), user('ㅇㅇ'), user('...그래')]);
  assert.equal(issues.filter((i) => i.type === 'choice').length, 1);
});

test('⚑ 유저 태그 토글 + 자동 감지와 합쳐서 유형별 집계', () => {
  let room = { ...emptyRoom('r'), entries: [user('여기가 어디야?')] };
  const target = char('유란', '모르겠어요.');
  room = toggleFlag(room, 'memory', target);
  assert.equal(room.flags.length, 1);
  const byType = summarize(room);
  assert.equal(byType.memory.length, 1);
  assert.equal(byType.info.length, 1);
  room = toggleFlag(room, 'memory', target);
  assert.equal(room.flags.length, 0);
  assert.match(toReport(room), /\| 🧠 기억 문제 \|/);
});

test('🧷 기억 되살리기 지시문: 기억 노트 + 관계 단계 포함', () => {
  let room = emptyRoom('r');
  room = addMemory(room, '나와 유란은 초등학교 동창이다');
  room = addMemory(room, '나와 유란은 초등학교 동창이다'); // 중복 무시
  assert.equal(room.memories.length, 1);
  room.relations = { 유란: updateRelation(undefined, { route: 'friend', stage: 2 }, null) };
  const p = memoryPrompt(room, '유란');
  assert.match(p, /초등학교 동창/);
  assert.match(p, /유란과 나는 '친한 사이' 단계/);
  assert.match(p, /유란은 처음 만난 사람처럼/);
  assert.match(fixPrompt('link', room, { speaker: '에로스' }), /에로스가 같은 반응을/);
  room = removeMemory(room, room.memories[0].id);
  assert.equal(room.memories.length, 0);
});

test('💞 관계 단계: 우정 루트(친구 모드)와 계기 대사 기록', () => {
  let rel = updateRelation(undefined, { route: 'friend' }, null);
  rel = updateRelation(rel, { stage: 4 }, { id: 'x', text: '넌 내 베프야' });
  assert.equal(stageLabel(rel), '베스트 프렌드');
  assert.equal(rel.log.at(-1).text, '넌 내 베프야');
  rel = updateRelation(rel, { stage: 99 }, null); // 범위 밖은 마지막 단계로
  assert.equal(rel.stage, 4);
});
