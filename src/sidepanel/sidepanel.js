// 사이드 패널: chrome.storage에 쌓인 기록을 읽어 4개 탭으로 보여준다.
// 상태(state) → render() 단방향 구조. storage가 바뀌면 자동으로 다시 그린다.
import { listRooms, loadRoom, roomKey, splitByChapter } from '../shared/store.js';
import { CATEGORIES, TONES, drawThree, toChatInput, fillPrompt } from '../shared/patterns.js';
import { characterStats, buildBriefing, relativeTime, truncate, toMarkdown, isDirective } from '../shared/analysis.js';
import { THEMES, renderCard, canvasToBlob } from './card.js';

const state = {
  tab: 'briefing',
  roomId: null, // 현재 보고 있는 방
  activeTabRoomId: null, // 브라우저에서 열려 있는 방
  room: null,
  rooms: [],
  query: '',
  speakerFilter: 'all',
  card: { bookmark: null, theme: 'night' },
  deck: { category: 'all', hand: [], char: '', me: '나' },
};

const $ = (sel) => document.querySelector(sel);
const view = $('#view');

// ---------- 유틸 ----------
const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** "*행동*"은 기울임체로 */
const rich = (text) => escapeHtml(text).replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');

function avatarHtml(src, name, size = 32) {
  if (src) return `<img class="avatar" style="width:${size}px;height:${size}px" src="${escapeHtml(src)}" alt="">`;
  return `<span class="avatar ph" style="width:${size}px;height:${size}px">${escapeHtml((name || '?').slice(0, 1))}</span>`;
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 1800);
}

function download(filename, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const safeName = (s) => (s || 'zeta').replace(/[\\/:*?"<>|]/g, '').slice(0, 40);

// ---------- 데이터 ----------
async function detectActiveRoom() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const m = tab && tab.url && tab.url.match(/zeta-ai\.io\/(?:[a-z]{2}\/)?rooms\/([\w-]+)/);
  return m ? m[1] : null;
}

async function refresh() {
  state.rooms = await listRooms();
  state.activeTabRoomId = await detectActiveRoom();
  if (!state.roomId || !state.rooms.some((r) => r.roomId === state.roomId)) {
    state.roomId = state.activeTabRoomId || state.rooms[0]?.roomId || null;
  }
  state.room = state.roomId ? await loadRoom(state.roomId) : null;
  render();
}

// ---------- 렌더링 ----------
function renderRoomSelect() {
  const sel = $('#roomSelect');
  const opts = state.rooms.map(
    (r) =>
      `<option value="${r.roomId}" ${r.roomId === state.roomId ? 'selected' : ''}>${
        r.roomId === state.activeTabRoomId ? '● ' : ''
      }${escapeHtml(r.title || '제목 없는 이야기')}</option>`
  );
  sel.innerHTML = opts.join('') || '<option>기록 없음</option>';
  sel.disabled = !state.rooms.length;
}

function emptyState() {
  return `<div class="empty">
    <div class="big">📭</div>
    <p>아직 기록된 이야기가 없어요.</p>
    <p class="muted">제타에서 채팅방에 들어가면 대사가 자동으로 기록돼요.<br>
    말풍선에 마우스를 올리면 나오는 ☆ 버튼으로 명장면을 저장할 수 있어요.</p>
  </div>`;
}

function renderBriefing(room) {
  const b = buildBriefing(room.entries);
  if (!b) return emptyState();
  const lastLines = b.lastLines
    .map(
      (l) => `<li class="line">${avatarHtml(l.avatar, l.name)}
        <div><div class="who">${escapeHtml(l.name)}</div><div class="say">${rich(truncate(l.text, 140))}</div></div></li>`
    )
    .join('');
  return `
    <section class="card hero">
      <div class="eyebrow">지난 이야기</div>
      <h2>${escapeHtml(room.title || '제목 없는 이야기')}</h2>
      <div class="stats">
        <span><b>${b.turns}</b>턴</span>
        <span><b>${b.castCount}</b>명 등장</span>
        <span><b>${room.bookmarks.length}</b>개 명장면</span>
        <span class="muted">마지막 기록 ${relativeTime(b.lastSeen)}</span>
      </div>
    </section>
    ${b.lastScene ? `<section class="card"><div class="eyebrow">🎬 마지막 장면</div><p class="narr">${rich(truncate(b.lastScene, 320))}</p></section>` : ''}
    ${lastLines ? `<section class="card"><div class="eyebrow">💬 인물별 마지막 한마디</div><ul class="lines">${lastLines}</ul></section>` : ''}
    ${b.lastUser ? `<section class="card mine"><div class="eyebrow">🙋 내가 마지막으로 한 말</div><p>${rich(truncate(b.lastUser, 200))}</p></section>` : ''}
    ${renderChapters(room)}
    ${
      state.roomId === state.activeTabRoomId && room.url
        ? ''
        : room.url
        ? `<a class="btn block" href="${escapeHtml(room.url)}" target="_blank">이 이야기 이어하러 가기 →</a>`
        : ''
    }`;
}

/** 📚 챕터: 끝없는 채팅에 '막'을 나눠 이야기의 매듭을 만든다 */
function renderChapters(room) {
  const parts = splitByChapter(room);
  const done = parts.filter((p) => p.chapter);
  const ongoing = parts[parts.length - 1];
  const nextNo = done.length + 1;
  return `<section class="card">
    <div class="eyebrow">📚 챕터</div>
    <ol class="chapters">
      ${done
        .map(
          (p, i) => `<li><span class="no">${i + 1}</span><span class="grow">${escapeHtml(p.chapter.title)}</span>
            <span class="muted small">${p.entries.length}줄</span>
            <button class="icon small" data-action="remove-chapter" data-id="${p.chapter.id}" title="마무리 취소">✕</button></li>`
        )
        .join('')}
      <li class="ongoing"><span class="no">${nextNo}</span><span class="grow">진행 중</span><span class="muted small">${ongoing.entries.length}줄</span></li>
    </ol>
    <div class="toolbar">
      <input id="chapterTitle" placeholder="${nextNo}막 제목 (예: 첫날 밤의 비밀)">
      <button class="primary" data-action="add-chapter" ${ongoing.entries.length ? '' : 'disabled'}>여기서 막 내리기</button>
    </div>
    <p class="muted small">한 장면이 일단락되면 막을 내려 보세요. 대사록과 내보내기가 챕터별로 정리돼요.</p>
  </section>`;
}

/** 🎲 전개 카드: 재미 패턴 3장(전형·변형·예상 밖)을 뽑아 다음 장면을 설계한다 */
function renderDeck(room) {
  const cast = characterStats(room.entries);
  if (!state.deck.char || !cast.some((c) => c.name === state.deck.char)) state.deck.char = cast[0]?.name || '그';
  if (!state.deck.hand.length) state.deck.hand = drawThree(state.deck.category);
  const names = { char: state.deck.char, me: state.deck.me || '나' };
  const cats = { all: '전체', ...CATEGORIES };
  return `
    <p class="hint">대화가 제자리걸음일 때, 작법의 <b>재미 패턴</b>으로 다음 장면을 설계해 보세요.
      카드를 고르면 장면 지시문이 제타 입력창에 들어가요. (전송은 직접!)</p>
    <div class="deck-form">
      <label>주인공 캐릭터
        <select id="deckChar">${(cast.length ? cast : [{ name: '그' }])
          .map((c) => `<option ${c.name === state.deck.char ? 'selected' : ''}>${escapeHtml(c.name)}</option>`)
          .join('')}</select></label>
      <label>내 이름 <input id="deckMe" value="${escapeHtml(state.deck.me)}" placeholder="나"></label>
    </div>
    <div class="chips">${Object.entries(cats)
      .map(([k, v]) => `<button class="chip ${k === state.deck.category ? 'on' : ''}" data-deck-cat="${k}">${v}</button>`)
      .join('')}</div>
    <ul class="deck">${state.deck.hand
      .map(
        (p) => `<li class="card pattern tone-${p.tone}">
          <div class="cast-head"><span class="tone">${TONES[p.tone]}</span>
            <span class="muted small">${CATEGORIES[p.category]}</span></div>
          <div class="who big">${escapeHtml(p.name)}</div>
          <div class="formula">${escapeHtml(p.formula)}</div>
          <div class="voice">${escapeHtml(p.voice)}</div>
          <div class="prompt">${escapeHtml(fillPrompt(p, names))}</div>
          <div class="muted small">✔ 점검: ${escapeHtml(p.check)}</div>
          <div class="row-actions">
            <button data-action="copy-pattern" data-id="${p.id}">복사</button>
            <button class="primary" data-action="insert-pattern" data-id="${p.id}">입력창에 넣기</button>
          </div>
        </li>`
      )
      .join('')}</ul>
    <button class="btn-wide" data-action="redraw">🎲 다시 뽑기</button>`;
}

function renderCast(room) {
  const cast = characterStats(room.entries);
  if (!cast.length) return emptyState();
  return `<p class="hint">최근에 등장한 순서예요. 인물을 누르면 그 인물의 대사만 모아 볼 수 있어요.</p>
  <ul class="cast">${cast
    .map(
      (c) => `<li class="card cast-item" data-speaker="${escapeHtml(c.name)}">
        <div class="cast-head">${avatarHtml(c.avatar, c.name, 44)}
          <div class="grow"><div class="who big">${escapeHtml(c.name)}</div>
          <div class="bar"><i style="width:${Math.round(c.share * 100)}%"></i></div>
          <div class="muted small">대사 ${c.lines}회 · 비중 ${Math.round(c.share * 100)}%</div></div>
        </div>
        <div class="quote"><span class="tag">첫 대사</span>${rich(truncate(c.first.text, 90))}</div>
        ${c.lines > 1 ? `<div class="quote"><span class="tag">최근</span>${rich(truncate(c.last.text, 90))}</div>` : ''}
      </li>`
    )
    .join('')}</ul>`;
}

function renderLog(room) {
  if (!room.entries.length) return emptyState();
  const speakers = ['all', ...new Set(room.entries.map((e) => e.speaker))];
  const q = state.query.trim().toLowerCase();
  const bookmarked = new Set(room.bookmarks.map((b) => b.id));
  // 챕터 구분선: 각 챕터의 첫 대사 앞에 제목을 넣는다
  const chapterStartIds = new Map();
  splitByChapter(room).forEach((p, i) => {
    if (p.entries[0]) chapterStartIds.set(p.entries[0].id, `${i + 1}. ${p.chapter ? p.chapter.title : '진행 중'}`);
  });
  if ((room.chapters || []).length === 0) chapterStartIds.clear();
  const list = room.entries.filter(
    (e) =>
      (state.speakerFilter === 'all' || e.speaker === state.speakerFilter) &&
      (!q || e.text.toLowerCase().includes(q) || e.speaker.toLowerCase().includes(q))
  );
  return `
    <div class="toolbar">
      <input id="search" type="search" placeholder="대사 검색" value="${escapeHtml(state.query)}">
      <button data-action="export-md" title="마크다운으로 내보내기">⬇︎ 내보내기</button>
    </div>
    <div class="chips">${speakers
      .map(
        (s) => `<button class="chip ${s === state.speakerFilter ? 'on' : ''}" data-speaker-filter="${escapeHtml(s)}">${
          s === 'all' ? '전체' : escapeHtml(s)
        }</button>`
      )
      .join('')}</div>
    <p class="muted small">${list.length}개 / 전체 ${room.entries.length}개</p>
    <ol class="log">${list
      .map(
        (e) => `${chapterStartIds.has(e.id) ? `<li class="divider">${escapeHtml(chapterStartIds.get(e.id))}</li>` : ''}<li class="entry ${e.kind}">
          ${e.kind === 'char' ? avatarHtml(e.avatar, e.speaker, 28) : ''}
          <div class="grow">
            ${e.kind === 'char' ? `<div class="who">${escapeHtml(e.speaker)}</div>` : ''}
            <div class="say">${isDirective(e.text) ? "<span class=\"directive\">🎲 전개 카드</span>" : ""}${rich(e.text)}</div>
          </div>
          <button class="icon star ${bookmarked.has(e.id) ? 'on' : ''}" data-bookmark="${e.id}" title="명장면 저장">${
            bookmarked.has(e.id) ? '★' : '☆'
          }</button>
        </li>`
      )
      .join('')}</ol>`;
}

function renderScenes(room) {
  if (!room.bookmarks.length) {
    return `<div class="empty"><div class="big">⭐</div><p>저장한 명장면이 없어요.</p>
      <p class="muted">채팅 말풍선의 ☆ 버튼이나 대사록의 ☆를 눌러 저장해 보세요.</p></div>`;
  }
  return `<ul class="scenes">${[...room.bookmarks]
    .reverse()
    .map(
      (b) => `<li class="card scene">
        <div class="cast-head">${avatarHtml(b.avatar, b.speaker, 28)}<div class="who grow">${escapeHtml(b.speaker)}</div>
        <span class="muted small">${relativeTime(b.savedAt)}</span></div>
        <div class="say">${rich(truncate(b.text, 220))}</div>
        <div class="row-actions">
          <button data-action="unbookmark" data-id="${b.id}">삭제</button>
          <button class="primary" data-action="open-card" data-id="${b.id}">🎴 카드 만들기</button>
        </div>
      </li>`
    )
    .join('')}</ul>`;
}

function render() {
  renderRoomSelect();
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
  const room = state.room;
  if (!room) {
    view.innerHTML = emptyState();
    return;
  }
  const renderers = { briefing: renderBriefing, cast: renderCast, log: renderLog, deck: renderDeck, scenes: renderScenes };
  // 입력창 포커스/커서 유지 (새 대사가 들어와 다시 그려도 타이핑이 끊기지 않게)
  const keepIds = ['search', 'deckMe', 'chapterTitle'];
  const focusedId = keepIds.includes(document.activeElement?.id) ? document.activeElement.id : null;
  const draft = $('#chapterTitle')?.value;
  const focused = !!focusedId;
  const caret = focused ? document.activeElement.selectionStart : null;
  view.innerHTML = renderers[state.tab](room);
  if (draft && $('#chapterTitle')) $('#chapterTitle').value = draft;
  if (focused && $(`#${focusedId}`)) {
    const s = $(`#${focusedId}`);
    s.focus();
    s.setSelectionRange(caret, caret);
  }
}

// ---------- 명장면 카드 ----------
async function drawCard() {
  const { bookmark, theme } = state.card;
  if (!bookmark) return;
  await renderCard($('#cardCanvas'), bookmark, theme, { hideActions: $('#hideActions').checked });
}

function openCard(id) {
  const bookmark = state.room.bookmarks.find((b) => b.id === id);
  if (!bookmark) return;
  state.card.bookmark = { ...bookmark, title: bookmark.title || state.room.title };
  $('#themeRow').innerHTML = Object.entries(THEMES)
    .map(
      ([key, t]) =>
        `<button class="swatch ${key === state.card.theme ? 'on' : ''}" data-theme="${key}" title="${t.label}"
          style="background:linear-gradient(135deg, ${t.bg[0]}, ${t.bg[1]});color:${t.text}">${t.label}</button>`
    )
    .join('');
  $('#cardDialog').showModal();
  drawCard();
}

// ---------- 이벤트 ----------
document.querySelector('.tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('[data-tab]');
  if (!tab) return;
  state.tab = tab.dataset.tab;
  render();
});

$('#roomSelect').addEventListener('change', async (e) => {
  state.roomId = e.target.value;
  state.speakerFilter = 'all';
  state.query = '';
  state.room = await loadRoom(state.roomId);
  render();
});

view.addEventListener('input', (e) => {
  if (e.target.id === 'search') {
    state.query = e.target.value;
    render();
  }
  if (e.target.id === 'deckMe') {
    state.deck.me = e.target.value;
    chrome.storage.local.set({ 'settings:me': state.deck.me });
    render();
  }
});

view.addEventListener('change', (e) => {
  if (e.target.id === 'deckChar') {
    state.deck.char = e.target.value;
    render();
  }
});

/** 현재 열린 제타 채팅방 탭의 입력창에 텍스트를 넣는다 (frame.js가 처리) */
async function insertToChat(text) {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || !/zeta-ai\.io\/(?:[a-z]{2}\/)?rooms\//.test(tab.url || '')) {
    await navigator.clipboard.writeText(text).catch(() => {});
    toast('제타 채팅방이 열려 있지 않아서 클립보드에 복사했어요');
    return;
  }
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'ZSN_INSERT_TEXT', text });
    toast(res?.ok ? '입력창에 넣었어요! 다듬고 보내보세요' : '입력창을 찾지 못했어요');
  } catch {
    await navigator.clipboard.writeText(text).catch(() => {});
    toast('채팅방과 연결이 없어 클립보드에 복사했어요 (새로고침하면 연결돼요)');
  }
}

view.addEventListener('click', async (e) => {
  const castItem = e.target.closest('.cast-item');
  if (castItem) {
    state.speakerFilter = castItem.dataset.speaker;
    state.tab = 'log';
    render();
    return;
  }
  const deckCat = e.target.closest('[data-deck-cat]');
  if (deckCat) {
    state.deck.category = deckCat.dataset.deckCat;
    state.deck.hand = drawThree(state.deck.category);
    render();
    return;
  }
  const chip = e.target.closest('[data-speaker-filter]');
  if (chip) {
    state.speakerFilter = chip.dataset.speakerFilter;
    render();
    return;
  }
  const star = e.target.closest('[data-bookmark]');
  if (star) {
    const entry = state.room.entries.find((x) => x.id === star.dataset.bookmark);
    const res = await chrome.runtime.sendMessage({ type: 'ZSN_TOGGLE_BOOKMARK', roomId: state.roomId, entry });
    toast(res?.bookmarkIds?.includes(entry.id) ? '⭐ 명장면에 저장했어요' : '명장면에서 뺐어요');
    return;
  }
  const action = e.target.closest('[data-action]');
  if (!action) return;
  const id = action.dataset.id;
  if (action.dataset.action === 'open-card') openCard(id);
  if (action.dataset.action === 'redraw') {
    state.deck.hand = drawThree(state.deck.category);
    render();
  }
  if (action.dataset.action === 'insert-pattern' || action.dataset.action === 'copy-pattern') {
    const p = state.deck.hand.find((x) => x.id === id);
    const text = toChatInput(p, { char: state.deck.char, me: state.deck.me || '나' });
    if (action.dataset.action === 'insert-pattern') insertToChat(text);
    else navigator.clipboard.writeText(text).then(() => toast('복사했어요'));
  }
  if (action.dataset.action === 'add-chapter') {
    await chrome.runtime.sendMessage({ type: 'ZSN_ADD_CHAPTER', roomId: state.roomId, title: $('#chapterTitle').value });
    $('#chapterTitle').value = '';
    toast('🎬 막을 내렸어요');
  }
  if (action.dataset.action === 'remove-chapter') {
    await chrome.runtime.sendMessage({ type: 'ZSN_REMOVE_CHAPTER', roomId: state.roomId, chapterId: id });
  }
  if (action.dataset.action === 'unbookmark') {
    const entry = state.room.bookmarks.find((b) => b.id === id);
    await chrome.runtime.sendMessage({ type: 'ZSN_TOGGLE_BOOKMARK', roomId: state.roomId, entry });
    toast('명장면에서 뺐어요');
  }
  if (action.dataset.action === 'export-md') {
    download(`${safeName(state.room.title)}_대사록.md`, new Blob([toMarkdown(state.room)], { type: 'text/markdown' }));
  }
});

$('#cardDialog').addEventListener('click', async (e) => {
  const swatch = e.target.closest('[data-theme]');
  if (swatch) {
    state.card.theme = swatch.dataset.theme;
    document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('on', s === swatch));
    drawCard();
    return;
  }
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'close-card') $('#cardDialog').close();
  if (action === 'download-card') {
    const blob = await canvasToBlob($('#cardCanvas'));
    download(`${safeName(state.card.bookmark.speaker)}_명장면.png`, blob);
  }
  if (action === 'copy-card') {
    try {
      const blob = await canvasToBlob($('#cardCanvas'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast('이미지를 복사했어요. 원하는 곳에 붙여넣기 하세요!');
    } catch (err) {
      toast('복사에 실패했어요. PNG 저장을 이용해 주세요.');
    }
  }
});
$('#hideActions').addEventListener('change', drawCard);

// storage 변경(새 대사 기록, 북마크) → 자동 갱신
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (Object.keys(changes).some((k) => k.startsWith('room:'))) {
    if (state.roomId && changes[roomKey(state.roomId)]) {
      state.room = changes[roomKey(state.roomId)].newValue || null;
      listRooms().then((rooms) => { state.rooms = rooms; render(); });
    } else {
      refresh();
    }
  }
});

// 다른 채팅방 탭으로 이동하면 따라간다
async function followActiveTab() {
  const active = await detectActiveRoom();
  if (active && active !== state.activeTabRoomId) {
    state.roomId = active;
    state.speakerFilter = 'all';
    state.query = '';
  }
  refresh();
}
chrome.tabs.onActivated.addListener(followActiveTab);
chrome.tabs.onUpdated.addListener((_, info) => info.url && followActiveTab());

chrome.storage.local.get('settings:me').then((s) => {
  if (s['settings:me']) state.deck.me = s['settings:me'];
  refresh();
});
