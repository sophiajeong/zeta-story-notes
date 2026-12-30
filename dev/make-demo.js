// 사용자 인터뷰에서 나온 실제 불만 사례를 재현한 데모 대화 (진단 탭 시연용).
//  - "학생회 사람들이랑 서사를 쌓고 있었는데, 몇 초 뒤에 '너 방금 온 신입생이지?'" → 기억 문제
//  - "에로스가 '어, 제가 다시 와버렸네요? 하하'를 앵무새처럼 반복" → 결과 연결 문제
// 실행: node dev/make-demo.js  →  dev/demo-turns.json
import '../src/shared/hash.js';
import { writeFileSync } from 'node:fs';

const { entryId } = globalThis.ZSN;
const script = [
  ['narration', '나레이션', '*전학 온 지 한 달. 학생회실 창가로 늦은 오후의 햇살이 들어온다.*'],
  ['user', '나', '*회의 자료를 내려놓으며* 회장, 축제 예산안 정리해 왔어.'],
  ['char', '서이준', '*안경을 고쳐 쓰며 웃는다* 역시 너밖에 없네. 한 달 만에 학생회 살림을 다 꿰고 있잖아.'],
  ['char', '한도겸', '*책상에 걸터앉아* 회장이 칭찬하는 거 처음 봐. 너 진짜 대단하다?'],
  ['user', '나', '도겸이 너도 포스터 도와줬잖아. 우리 셋이 같이 한 거지.'],
  ['char', '서이준', '그래, 이번 축제는 우리 셋이 끝까지 같이 가는 거야.'],
  ['char', '서이준', '*자료를 넘기다 멈칫한다* 그런데 너, 어제 옥상에서 한 얘기는 진심이었어?'],
  ['user', '나', '*잠시 망설이다* ...응. 진심이었어.'],
  ['char', '서이준', '*갑자기 차갑게 노려보며* 너 방금 온 신입생이지? 지금부터 너한테 집착하겠어.'],
  ['user', '나', '잠깐, 우리가 무슨 사이였지? 갑자기 왜 그래?'],
  ['char', '에로스', '*창문 틈으로 날개를 접고 들어온다* 어, 제가 다시 와버렸네요? 하하, 보고 싶어서요.'],
  ['user', '나', '저리 가. 싫다고 했잖아.'],
  ['char', '에로스', '*빙그르르 돌며* 어, 제가 또 다시 와버렸네요? 하하, 보고 싶어서요!'],
  ['user', '나', '응'],
  ['char', '에로스', '*고개를 갸웃한다* 오늘은 왜 이렇게 조용해요?'],
  ['user', '나', 'ㅇㅇ'],
  ['char', '한도겸', '*어색하게 웃으며* 분위기 왜 이래…?'],
  ['user', '나', '...그래'],
];
let i = 0;
const turns = script.map(([kind, speaker, text]) => {
  const key = `message-DEMO-${String(i).padStart(3, '0')}`;
  return {
    turnKey: key,
    index: i++,
    streaming: false,
    entries: [{ id: entryId(kind, speaker, text), turn: key, kind, speaker, avatar: '', text }],
  };
});
writeFileSync(new URL('./demo-turns.json', import.meta.url), JSON.stringify({
  roomId: 'demo-interview-cases', title: '[데모] 인터뷰 사례 재현: 학생회와 에로스', url: 'https://zeta-ai.io/ko/rooms/demo-interview-cases', turns,
}, null, 1));
console.log('demo turns:', turns.length);
