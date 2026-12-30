// 💞 관계 단계: 수치(호감도 87%) 대신 "단계 + 그 단계로 바뀐 계기 대사"로 관계를 기록한다.
//
// 인터뷰 근거: "멜팅처럼 '서먹 → 설렘 → 썸' 같은 단계가 좋았는데, 연애 말고
//              '서먹 → 친한 → 완전 친한 → 베스트 프렌드' 같은 친구 루트도 있었으면 좋겠어요."
// 새 루트를 추가하려면 ROUTES에 항목 하나만 추가하면 된다.

export const ROUTES = {
  romance: { label: '💗 로맨스', stages: ['낯선 사이', '서먹한 사이', '설렘', '썸', '연인'] },
  friend: { label: '🤝 우정', stages: ['낯선 사이', '서먹한 사이', '친한 사이', '완전 친한 사이', '베스트 프렌드'] },
  rival: { label: '⚔️ 라이벌', stages: ['경계', '견제', '인정', '동료', '전우'] },
  family: { label: '🏠 가족·보호', stages: ['낯섦', '책임감', '신뢰', '의지', '가족'] },
};

export const DEFAULT_ROUTE = 'friend';

export function stageLabel(rel) {
  const route = ROUTES[rel?.route] || ROUTES[DEFAULT_ROUTE];
  return route.stages[Math.max(0, Math.min(route.stages.length - 1, rel?.stage ?? 0))];
}

/**
 * 관계 단계를 바꾸고, 바뀐 계기(그 인물의 최근 대사)를 일지에 남긴다.
 * @param rel     기존 관계 { route, stage, log[] } 또는 undefined
 * @param patch   { route?, stage? }
 * @param evidence 계기가 된 대사 entry (없으면 null)
 */
export function updateRelation(rel, patch, evidence, now = Date.now()) {
  const prev = rel || { route: DEFAULT_ROUTE, stage: 0, log: [] };
  const route = patch.route ?? prev.route;
  const max = ROUTES[route].stages.length - 1;
  // 루트를 바꾸면 단계는 유지하되 범위 안으로
  const stage = Math.max(0, Math.min(max, patch.stage ?? prev.stage));
  const next = { route, stage, log: prev.log.slice() };
  if (stage !== prev.stage || route !== prev.route) {
    next.log.push({
      at: now,
      route,
      stage,
      from: prev.route === route ? prev.stage : null,
      entryId: evidence?.id || null,
      text: evidence?.text || '',
    });
  }
  return next;
}
