// 🎲 전개 카드: "재미를 감이 아니라 설계로"
//
// 플로팅(Ploting)에서 작법론을 분석해 만든 '재미 패턴' 구조를 제타 채팅용으로 옮긴 라이브러리.
// 패턴 하나 = [공식(조합)] + [독자 언어(유저가 느끼는 말)] + [장면 지시문 템플릿] + [점검 질문]
// 템플릿의 {char}는 지금 이야기에 나온 캐릭터, {me}는 유저 캐릭터로 치환된다.
//
// tone: 'classic'(전형) | 'twist'(변형) | 'wild'(예상 밖)
//  → 플로팅 선택지 설계처럼 한 번에 "전형 · 변형 · 예상 밖" 3장을 뽑아 비교하고 고르게 한다.
//
// 새 패턴을 추가하려면 아래 배열에 객체 하나만 추가하면 된다.

export const CATEGORIES = {
  relation: '관계',
  character: '캐릭터',
  plot: '플롯',
  twist: '반전 · 회수',
  scene: '장면 · 대사',
  catharsis: '카타르시스',
  laugh: '웃음',
};

export const TONES = { classic: '전형', twist: '변형', wild: '예상 밖' };

export const PATTERNS = [
  {
    id: 'only-you-rule',
    category: 'relation',
    tone: 'classic',
    name: '너에게만 다른 규칙',
    formula: '모두에게 적용하는 규칙 × 한 사람에게만 예외 × 본인은 예외인 줄 모르거나 부정',
    voice: '“다른 사람한텐 안 그러면서 왜 나한테만 그러는 건데?”',
    prompt:
      '{char}이(가) 다른 사람들에게는 늘 지키던 원칙을 {me}에게만 슬쩍 어기는 장면을 보여줘. 누군가 그걸 지적하면 {char}은(는) 아무 일 아니라는 듯 부정해.',
    check: '예외가 말이 아니라 행동으로 보이는가?',
  },
  {
    id: 'public-reversal',
    category: 'catharsis',
    tone: 'classic',
    name: '모두가 보는 앞에서 뒤집히는 한마디',
    formula: '참아 온 서러움 × 모두가 보는 앞 × 판을 뒤집는 한마디',
    voice: '“모두가 날 비웃던 그 자리에서…”',
    prompt:
      '사람들이 모인 자리에서 {me}이(가) 무시당하거나 오해받는 상황을 만들고, 그 순간 {char}이(가) 모두 앞에서 판을 뒤집는 한마디를 하게 해줘.',
    check: '뒤집기 전에 “참아 온 시간”이 충분히 쌓였는가?',
  },
  {
    id: 'other-side',
    category: 'character',
    tone: 'twist',
    name: '인물의 다른 면',
    formula: '익숙한 성격 × 예상 못 한 상황 × 처음 보는 반응',
    voice: '“저 사람한테 저런 면이 있었어?”',
    prompt:
      '{char}이(가) 평소 성격과 정반대의 모습을 드러내는 작은 사건을 일으켜줘. {char}은(는) 그 모습을 {me}에게 들킨 걸 당황스러워해.',
    check: '반전된 모습에 그럴 만한 이유가 보이는가?',
  },
  {
    id: 'knowing-gap',
    category: 'scene',
    tone: 'twist',
    name: '아는 차이와 기다림',
    formula: '한쪽만 아는 비밀 × 들킬 듯 말 듯한 대화 × 터지기 직전에 멈춤',
    voice: '“말해, 빨리 말해… 아 왜 안 말해!”',
    prompt:
      '{char}이(가) {me}에게 숨기고 있는 비밀이 하나 있다는 걸 넌지시 드러내줘. 대화가 비밀 근처까지 갔다가 아슬아슬하게 비켜가게 해줘.',
    check: '유저가 “다음 턴”을 보내고 싶어지는 여지가 남았는가?',
  },
  {
    id: 'reinterpret',
    category: 'twist',
    tone: 'wild',
    name: '앞 장면의 재해석',
    formula: '이미 지나간 장면 × 새로 드러난 사실 × 같은 장면이 다르게 읽힘',
    voice: '“아, 그때 그 말이 그런 뜻이었어?”',
    prompt:
      '앞에서 {char}이(가) 했던 말이나 행동 중 하나가 사실은 전혀 다른 의미였다는 게 드러나는 장면을 만들어줘. {me}은(는) 그때를 떠올리며 놀라.',
    check: '새 사실이 기존 설정과 충돌하지 않는가?',
  },
  {
    id: 'initiative-shift',
    category: 'scene',
    tone: 'classic',
    name: '대화가 바꾸는 주도권',
    formula: '밀리던 쪽 × 정곡을 찌르는 한마디 × 대화의 주도권 역전',
    voice: '“어? 지금 내가 이긴 거야?”',
    prompt:
      '{char}이(가) 대화를 주도하며 {me}을(를) 몰아붙이다가, {me}의 한마디에 말문이 막혀 주도권이 넘어오는 장면으로 이어줘.',
    check: '역전의 한마디가 앞의 대화에서 준비되었는가?',
  },
  {
    id: 'specific-praise',
    category: 'relation',
    tone: 'twist',
    name: '구체적인 인정',
    formula: '내가 몰래 한 노력 × 아무도 몰랐을 거라 생각 × 상대는 정확히 알고 있었음',
    voice: '“그걸… 보고 있었어?”',
    prompt:
      '{me}이(가) 아무도 모르게 했던 작은 노력이나 배려를 {char}이(가) 정확히 기억하고 구체적으로 언급하는 장면을 보여줘.',
    check: '인정이 “막연한 칭찬”이 아니라 구체적인 디테일인가?',
  },
  {
    id: 'rule-incident',
    category: 'plot',
    tone: 'classic',
    name: '판단 규칙이 만드는 사건',
    formula: '인물의 확고한 신념 × 그 신념과 부딪히는 상황 × 선택을 강요받음',
    voice: '“너라면 어떻게 할 건데?”',
    prompt:
      '{char}의 가장 확고한 신념이나 원칙과 정면으로 부딪히는 사건을 일으켜줘. {char}은(는) {me} 때문에 그 원칙을 지킬지 깰지 고민하게 돼.',
    check: '선택지가 둘 다 “그럴 만한” 무게를 갖는가?',
  },
  {
    id: 'rival-enter',
    category: 'plot',
    tone: 'wild',
    name: '목표의 충돌',
    formula: '같은 것을 원하는 두 사람 × 하나뿐인 자리 × 내가 끼어 있음',
    voice: '“둘 중 하나는 포기해야 하잖아.”',
    prompt:
      '{char}과(와) 같은 것을 원하는 새로운 인물이 등장하는 장면을 만들어줘. 둘의 목표가 부딪히고, {me}이(가) 그 사이에 끼게 돼.',
    check: '새 인물이 원작 세계관의 규칙 안에 있는가?',
  },
  {
    id: 'callback',
    category: 'twist',
    tone: 'twist',
    name: '반복과 회수',
    formula: '앞에서 스쳐간 소품·대사 × 중요한 순간에 다시 등장 × 의미가 완성됨',
    voice: '“그게 여기서 나온다고?!”',
    prompt:
      '앞에서 가볍게 지나간 물건이나 대사 하나를 중요한 순간에 다시 등장시켜줘. {char}이(가) 그것을 꺼내며 의미가 완성되게 해줘.',
    check: '회수 대상이 실제로 앞에 등장했었는가? (대사록에서 확인!)',
  },
  {
    id: 'emotion-contrast',
    category: 'scene',
    tone: 'wild',
    name: '감정 대비와 호흡',
    formula: '긴장이 최고조 × 갑자기 툭 터지는 일상적인 순간 × 다시 긴장',
    voice: '“이 상황에 그 얘기를 한다고?”',
    prompt:
      '지금 분위기와 정반대의 감정이 잠깐 끼어드는 순간을 만들어줘. 예를 들어 {char}이(가) 진지한 순간에 엉뚱한 말을 하거나, 웃긴 순간에 진심이 새어 나오게.',
    check: '대비 후에 원래 흐름으로 자연스럽게 돌아오는가?',
  },
  {
    id: 'misunderstanding',
    category: 'laugh',
    tone: 'classic',
    name: '엇갈린 오해',
    formula: '같은 말 × 서로 다른 의미로 이해 × 둘 다 진지함',
    voice: '“아니 그 뜻이 아니라…!”',
    prompt:
      '{me}의 말을 {char}이(가) 완전히 다른 의미로 오해하는 장면을 만들어줘. 둘 다 진지해서 더 웃기게.',
    check: '오해가 인물의 성격에서 자연스럽게 나왔는가?',
  },
  {
    id: 'intervene-room',
    category: 'character',
    tone: 'wild',
    name: '개입하고 싶은 여지',
    formula: '인물이 혼자 감당하려는 문제 × 나만 눈치챔 × 도울지 말지의 선택',
    voice: '“내가 뭐라도 해야 할 것 같은데…”',
    prompt:
      '{char}이(가) 아무에게도 말하지 않고 혼자 힘든 일을 감당하고 있다는 단서를 {me}만 눈치채게 해줘. 아직 해결하지 말고, {me}이(가) 개입할 여지를 남겨줘.',
    check: '유저가 직접 움직이고 싶어지는가?',
  },
  {
    id: 'reverse-catharsis',
    category: 'catharsis',
    tone: 'twist',
    name: '끝에서부터 설계한 보상',
    formula: '끝에서 얻을 경험(인정) ← 체감할 행동과 여파 ← 보고 싶게 만드는 선행 경험',
    voice: '“드디어… 이 순간을 기다렸어.”',
    prompt:
      '앞으로 {me}이(가) 인정받는 순간을 향해 가는 첫 단계를 깔아줘. 지금은 {me}이(가) 묵묵히 노력하거나 기여하는 모습만 보여주고, {char}이(가) 그걸 슬쩍 지켜보게 해줘.',
    check: '지금 장면이 나중의 보상을 “바라게” 만드는가?',
  },
];

/** 한 tone에서 랜덤 1장. category가 주어지면 그 안에서만. */
function pick(list, rng) {
  return list.length ? list[Math.floor(rng() * list.length)] : null;
}

/**
 * 전형 · 변형 · 예상 밖 3장 뽑기.
 * 해당 tone에 카드가 없으면(카테고리 필터 때문에) 남은 카드에서 채운다.
 */
export function drawThree(category = 'all', rng = Math.random) {
  const pool = PATTERNS.filter((p) => category === 'all' || p.category === category);
  const hand = [];
  for (const tone of Object.keys(TONES)) {
    const c = pick(pool.filter((p) => p.tone === tone && !hand.includes(p)), rng);
    if (c) hand.push(c);
  }
  while (hand.length < 3 && hand.length < pool.length) {
    const c = pick(pool.filter((p) => !hand.includes(p)), rng);
    if (!c) break;
    hand.push(c);
  }
  return hand;
}

/** 받침 여부 (판단 불가면 null) */
function hasFinalConsonant(word) {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  // 영문 이름은 마지막 글자로 어림짐작: 모음으로 끝나면 받침 없음 (Kai→Kai가, Yu-ran→Yu-ran이)
  if (/[a-z]/i.test(last)) return !/[aeiouy]/i.test(last);
  return null; // 숫자·기호 등은 판단 불가
}

/** "이(가)" 같은 조사 표기를 이름에 맞게 바꾼다. 예) 윤사혁 + 이(가) → 윤사혁이 */
export function attachJosa(name, josa) {
  if (name === '나') {
    return { '이(가)': '내가', '을(를)': '나를', '은(는)': '나는', '과(와)': '나와', '의': '나의', '에게': '나에게' }[josa] ?? name + josa;
  }
  const m = josa.match(/^(.+)\((.+)\)$/);
  if (!m) return name + josa;
  const fc = hasFinalConsonant(name);
  if (fc === null) return name + josa; // 판단 불가하면 "이(가)" 표기 그대로
  return name + (fc ? m[1] : m[2]);
}

/** 템플릿 치환: {char}, {me} + 뒤에 붙은 조사 */
export function fillPrompt(pattern, { char = '그', me = '나' } = {}) {
  const names = { char, me };
  return pattern.prompt.replace(
    /\{(char|me)\}(이\(가\)|을\(를\)|은\(는\)|과\(와\)|의|에게)?/g,
    (_, who, josa) => (josa ? attachJosa(names[who], josa) : names[who])
  );
}

/** 제타 입력창에 넣을 최종 문장. 괄호로 감싸 OOC(장면 지시)임을 표시한다. */
export function toChatInput(pattern, names) {
  return `(전개 요청 · ${pattern.name}: ${fillPrompt(pattern, names)})`;
}
