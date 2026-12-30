// 🩺 이야기 진단: AI 롤플이 "왜 재미없어졌는지"를 4가지 유형으로 나눠 잡아낸다.
//
// 플레이 테스트 인터뷰 분석에 쓰던 분류 틀을 그대로 제품 안으로 옮겼다.
//   | 선택지 문제     | 고르고 싶은 행동이 없음, 다음 행동이 막힘          |
//   | 결과 연결 문제  | 내 행동 → 결과가 납득 안 됨, 같은 반응 반복(도돌이표) |
//   | 기억 문제       | 이전 행동·설정이 반영 안 됨, 처음 보는 사람 취급     |
//   | 정보 공개 문제  | 지금 상황·관계·목표를 이해할 정보가 부족함           |
//
// 감지는 두 갈래다.
//   1) 자동 감지(detectIssues): 규칙 기반 신호. 빠르고 무료이고 대화가 밖으로 안 나간다.
//   2) 유저 태그(room.flags): 말풍선의 ⚑ 버튼으로 유저가 직접 분류한다.
// 유형마다 "바로 고치는 한 줄(fix)"을 붙여서, 진단이 곧 행동으로 이어지게 했다.

import { dialogueOnly } from './analysis.js';
import { stageLabel } from './relations.js';
import { attachJosa } from './patterns.js';

export const ISSUE_TYPES = {
  choice: {
    label: '선택지 문제',
    icon: '🧭',
    desc: '다음에 뭘 해야 할지 막혀요',
    fixLabel: '🎲 전개 카드 뽑기',
  },
  link: {
    label: '결과 연결 문제',
    icon: '🔁',
    desc: '같은 반응이 반복되거나, 내 행동이 결과에 반영되지 않아요',
    fixLabel: '상황 바꾸기 요청 넣기',
  },
  memory: {
    label: '기억 문제',
    icon: '🧠',
    desc: '설정·관계를 잊고 처음 보는 사람처럼 대해요',
    fixLabel: '🧷 기억 되살리기 넣기',
  },
  info: {
    label: '정보 공개 문제',
    icon: '🗺️',
    desc: '지금 상황·관계·목표를 잘 모르겠어요',
    fixLabel: '상황 정리 요청 넣기',
  },
};

// ---------- 신호(패턴) ----------
// 캐릭터가 "처음 만난 사람" 모드로 돌아갔다는 신호
const RESET_SIGNALS = [
  /처음\s*(뵙|보는|봐|만나|만난|보네)/,
  /누구(세요|시죠|십니까|신데|냐|야\s*\?|지\s*\?)/,
  /(방금|새로|처음)\s*온\s*(신입|전학|사람)/,
  /(신입생|전학생|새내기)\s*(이지|이냐|인가|이구나|이네)/,
  /(낯선|모르는)\s*(얼굴|사람)\s*(이네|인데|이군)/,
  /이름이\s*(뭐|어떻게)/,
  /\bwho\s+are\s+you\b/i,
  /\bnice\s+to\s+meet\s+you\b/i,
  /\bhave\s+we\s+met\b/i,
  /\bnever\s+(seen|met)\s+you\b/i,
  /\byou\s+must\s+be\s+(the\s+)?new\b/i,
  /\bwhat'?s\s+your\s+name\b/i,
];

// 유저가 상황을 이해하지 못하고 있다는 신호
const CONFUSION_SIGNALS = [
  /(우리|너랑\s*나|너와\s*나)\s*(가|는)?\s*무슨\s*사이/,
  /여기가?\s*어디/,
  /무슨\s*(상황|일이야|일이에요|소리)/,
  /갑자기\s*(왜|무슨)/,
  /(이해가|이해를)\s*(안|못)/,
  /\bwhat'?s\s+going\s+on\b/i,
  /\bwhere\s+am\s+i\b/i,
  /\bwho\s+is\s+(that|this|she|he)\b/i,
];

const HISTORY_MIN = 3; // 이만큼 대사를 쌓은 뒤의 "처음 뵙겠습니다"만 기억 문제로 본다
const LOOP_LOOKBACK = 4; // 같은 인물의 최근 몇 대사와 비교할지
const LOOP_THRESHOLD = 0.5; // 유사도(0~1) 이상이면 도돌이표
const SHORT_REPLY = 6; // 유저 메시지가 이 글자 수 이하이면 '짧은 답'
const SHORT_STREAK = 3; // 짧은 답이 연속 몇 번이면 막힘으로 본다

/** 글자 3-gram 집합 (한국어·영어 모두 띄어쓰기에 덜 민감하게 비교) */
function trigrams(text) {
  const t = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const set = new Set();
  for (let i = 0; i < t.length - 2; i++) set.add(t.slice(i, i + 3));
  return set;
}

/** 두 문장의 유사도 (Jaccard, 0~1) */
export function similarity(a, b) {
  const A = trigrams(a);
  const B = trigrams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter);
}

/**
 * 대사 기록 전체를 훑어 4가지 유형의 신호를 찾는다.
 * @returns [{ type, entryId, speaker, text, reason }]
 */
export function detectIssues(entries) {
  const issues = [];
  const history = new Map(); // 인물별 이전 대사(대사만)
  let shortStreak = 0;

  entries.forEach((e) => {
    if (e.kind === 'char') {
      const said = dialogueOnly(e.text) || e.text;
      const prev = history.get(e.speaker) || [];

      // 🧠 기억: 이미 서사를 쌓은 인물이 "처음 보는 사람" 대사를 함
      if (prev.length >= HISTORY_MIN) {
        const hit = RESET_SIGNALS.find((re) => re.test(e.text));
        if (hit) {
          issues.push({
            type: 'memory',
            entryId: e.id,
            speaker: e.speaker,
            text: e.text,
            reason: `${attachJosa(e.speaker, "과(와)")} 이미 ${prev.length}번 대화했는데 처음 만난 것처럼 말해요`,
          });
        }
      }

      // 🔁 결과 연결: 같은 인물이 최근에 한 말과 거의 같은 말을 반복
      if (said.length >= 8) {
        const recent = prev.slice(-LOOP_LOOKBACK);
        const best = Math.max(0, ...recent.map((p) => similarity(said, p)));
        if (best >= LOOP_THRESHOLD) {
          issues.push({
            type: 'link',
            entryId: e.id,
            speaker: e.speaker,
            text: e.text,
            reason: `${e.speaker}의 최근 대사와 ${Math.round(best * 100)}% 비슷해요 (도돌이표)`,
          });
        }
      }

      prev.push(said);
      history.set(e.speaker, prev);
    }

    if (e.kind === 'user') {
      // 🗺️ 정보 공개: 유저가 상황/관계를 묻고 있음
      if (CONFUSION_SIGNALS.some((re) => re.test(e.text))) {
        issues.push({
          type: 'info',
          entryId: e.id,
          speaker: '나',
          text: e.text,
          reason: '내가 지금 상황이나 관계를 되묻고 있어요',
        });
      }

      // 🧭 선택지: 짧은 답("응", "ㅇㅇ", "...")이 이어짐 = 다음 행동이 막힘
      const len = e.text.replace(/[\s*.…]/g, '').length;
      shortStreak = len <= SHORT_REPLY ? shortStreak + 1 : 0;
      if (shortStreak === SHORT_STREAK) {
        issues.push({
          type: 'choice',
          entryId: e.id,
          speaker: '나',
          text: e.text,
          reason: `짧은 답이 ${SHORT_STREAK}번 이어졌어요. 다음 행동이 떠오르지 않는 상태일 수 있어요`,
        });
      }
    }
  });
  return issues;
}

/** 자동 감지 + 유저 태그를 유형별로 묶는다 */
export function summarize(room) {
  const auto = detectIssues(room.entries).map((i) => ({ ...i, source: 'auto' }));
  const flagged = (room.flags || []).map((f) => ({ ...f, source: 'user' }));
  const byType = Object.fromEntries(Object.keys(ISSUE_TYPES).map((k) => [k, []]));
  [...auto, ...flagged].forEach((i) => byType[i.type] && byType[i.type].push(i));
  return byType;
}

// ---------- 고치는 한 줄 (제타 입력창에 들어갈 지시문) ----------

/** 🧷 기억 되살리기: 기억 노트 + 관계 단계 + 최근 장면을 한 번에 상기시킨다 */
export function memoryPrompt(room, focusChar) {
  const facts = (room.memories || []).map((m) => m.text.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const rels = Object.entries(room.relations || {})
    .filter(([name]) => !focusChar || name === focusChar)
    .map(([name, rel]) => `${attachJosa(name, "과(와)")} 나는 '${stageLabel(rel)}' 단계`);
  const parts = [];
  if (facts.length) parts.push(`설정: ${facts.map((f, i) => `${i + 1}) ${f}`).join(' ')}`);
  if (rels.length) parts.push(`관계: ${rels.join(', ')}`);
  if (!parts.length) {
    const lastScene = [...room.entries].reverse().find((e) => e.kind === 'narration');
    if (lastScene) parts.push(`직전 장면: ${dialogueOnly(lastScene.text).slice(0, 120) || lastScene.text.replace(/\*/g, '').slice(0, 120)}`);
  }
  const who = focusChar ? `${attachJosa(focusChar, "은(는)")} ` : '';
  return `(기억해줘 · ${parts.join(' / ').replace(/[.。!?…\s]+$/, '')}. ${who}처음 만난 사람처럼 대하지 말고, 지금까지의 서사를 이어서 진행해줘.)`;
}

export function fixPrompt(type, room, issue) {
  const char = issue?.speaker && issue.speaker !== '나' ? issue.speaker : '상대';
  switch (type) {
    case 'memory':
      return memoryPrompt(room, issue?.speaker !== '나' ? issue?.speaker : undefined);
    case 'link':
      return `(전개 요청: ${attachJosa(char, "이(가)")} 같은 반응을 반복하지 말고, 내가 방금 한 말과 행동의 결과로 상황이 실제로 달라지게 해줘. 거절했다면 물러나거나 다른 방법을 쓰는 식으로.)`;
    case 'info':
      return `(상황 정리 요청: 지금 있는 장소와 시간, 나와 ${char}의 관계, 내가 이루려는 목표를 장면 속에서 자연스럽게 짚어줘.)`;
    default:
      return null; // choice → 전개 카드 탭으로 안내
  }
}

/** 진단 리포트(마크다운): 플레이 테스트 분석표와 같은 형식 */
export function toReport(room) {
  const byType = summarize(room);
  const lines = [
    `# 🩺 이야기 진단 리포트 · ${room.title || '제타 이야기'}`,
    '',
    `> 대사 ${room.entries.length}줄 · ${new Date().toLocaleString('ko-KR')} · 제타 스토리 노트`,
    '',
    '| 문제 유형 | 의미 | 자동 감지 | 내가 표시 |',
    '| --- | --- | ---: | ---: |',
    ...Object.entries(ISSUE_TYPES).map(([k, t]) => {
      const list = byType[k];
      return `| ${t.icon} ${t.label} | ${t.desc} | ${list.filter((i) => i.source === 'auto').length} | ${list.filter((i) => i.source === 'user').length} |`;
    }),
    '',
  ];
  Object.entries(ISSUE_TYPES).forEach(([k, t]) => {
    if (!byType[k].length) return;
    lines.push(`## ${t.icon} ${t.label}`, '');
    byType[k].forEach((i) => {
      const quote = i.text.replace(/\s+/g, ' ').slice(0, 160);
      lines.push(`- **${i.speaker}**: "${quote}"`, `  - ${i.source === 'auto' ? `자동: ${i.reason}` : '내가 표시함'}`);
    });
    lines.push('');
  });
  return lines.join('\n');
}
