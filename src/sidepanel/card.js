// 명장면 카드 렌더러: 저장한 대사를 SNS에 공유하기 좋은 1080x1350(4:5) 이미지로 그린다.
// 새 테마를 추가하려면 THEMES에 항목 하나만 추가하면 된다.

export const THEMES = {
  night: {
    label: '밤하늘',
    bg: ['#1b1433', '#3b1f6e'],
    text: '#ffffff',
    em: 'rgba(255,255,255,0.6)',
    accent: '#a88bff',
    sub: 'rgba(255,255,255,0.55)',
  },
  paper: {
    label: '크림 페이퍼',
    bg: ['#fbf6ec', '#f1e6d2'],
    text: '#2b2420',
    em: 'rgba(43,36,32,0.55)',
    accent: '#b0753f',
    sub: 'rgba(43,36,32,0.5)',
  },
  noir: {
    label: '누아르',
    bg: ['#0d0d0d', '#262626'],
    text: '#f2f2f2',
    em: 'rgba(242,242,242,0.5)',
    accent: '#ff4d6d',
    sub: 'rgba(242,242,242,0.45)',
  },
  sakura: {
    label: '벚꽃',
    bg: ['#ffe4ec', '#ffc2d4'],
    text: '#4a1f2e',
    em: 'rgba(74,31,46,0.55)',
    accent: '#e05780',
    sub: 'rgba(74,31,46,0.5)',
  },
};

const W = 1080;
const H = 1350;
const PAD = 96;
const FONT = '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';

/** "*행동* 대사" → [{text, em}] 조각 */
export function parseSegments(text) {
  const segs = [];
  const re = /\*([^*]+)\*/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) segs.push({ text: text.slice(last, m.index), em: false });
    segs.push({ text: m[1], em: true });
    last = re.lastIndex;
  }
  if (last < text.length) segs.push({ text: text.slice(last), em: false });
  return segs;
}

function fontFor(size, em) {
  return `${em ? 'italic 400' : '600'} ${size}px ${FONT}`;
}

/** 조각들을 maxWidth에 맞춰 줄바꿈. 한 줄 = [{text, em}] */
function layout(ctx, segments, size, maxWidth) {
  const lines = [[]];
  let width = 0;
  const newLine = () => { lines.push([]); width = 0; };

  for (const seg of segments) {
    ctx.font = fontFor(size, seg.em);
    const parts = seg.text.split(/(\n)/);
    for (const part of parts) {
      if (part === '\n') { newLine(); continue; }
      const tokens = part.match(/\s+|[^\s]+/g) || [];
      for (let tok of tokens) {
        let w = ctx.measureText(tok).width;
        if (/^\s+$/.test(tok)) {
          if (width === 0) continue; // 줄 맨 앞 공백 제거
          tok = ' ';
          w = ctx.measureText(' ').width;
        }
        // 너무 긴 단어는 글자 단위로 쪼갠다
        if (w > maxWidth) {
          for (const ch of tok) {
            const cw = ctx.measureText(ch).width;
            if (width + cw > maxWidth) newLine();
            lines[lines.length - 1].push({ text: ch, em: seg.em });
            width += cw;
          }
          continue;
        }
        if (width + w > maxWidth && width > 0) {
          newLine();
          if (tok === ' ') continue;
        }
        lines[lines.length - 1].push({ text: tok, em: seg.em });
        width += w;
      }
    }
  }
  return lines.filter((l, i) => l.length || i < lines.length - 1);
}

async function loadAvatar(url) {
  if (!url) return null;
  try {
    // 확장 프로그램 권한(host_permissions)으로 fetch하면 CORS 오염 없이 캔버스에 그릴 수 있다
    const res = await fetch(url);
    if (!res.ok) return null;
    return await createImageBitmap(await res.blob());
  } catch {
    return null;
  }
}

function drawAvatar(ctx, img, x, y, r, theme, name) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (img) {
    const s = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, x, y, r * 2, r * 2);
  } else {
    ctx.fillStyle = theme.accent;
    ctx.fillRect(x, y, r * 2, r * 2);
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${r}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((name || '?').slice(0, 1), x + r, y + r + 2);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x + r, y + r, r + 3, 0, Math.PI * 2);
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 4;
  ctx.stroke();
}

export async function renderCard(canvas, bookmark, themeKey = 'night', options = {}) {
  const theme = THEMES[themeKey] || THEMES.night;
  const hideActions = !!options.hideActions; // 지문(*행동*) 숨기고 대사만
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 배경
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, theme.bg[0]);
  g.addColorStop(1, theme.bg[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 상단: 플롯 제목
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = theme.sub;
  ctx.font = `500 32px ${FONT}`;
  ctx.fillText(`zeta · ${bookmark.title || '나의 이야기'}`.slice(0, 40), PAD, PAD + 20);

  // 큰 따옴표
  ctx.fillStyle = theme.accent;
  ctx.font = `800 220px Georgia, serif`;
  ctx.fillText('“', PAD - 12, PAD + 230);

  // 본문 (자동 글자 크기)
  let segments = parseSegments(bookmark.text);
  if (hideActions) segments = segments.filter((s) => !s.em);
  if (!segments.length) segments = [{ text: bookmark.text.replace(/\*/g, ''), em: false }];

  const boxTop = PAD + 215;
  const boxBottom = H - PAD - 200;
  const maxWidth = W - PAD * 2;
  let size = 60;
  let lines;
  while (true) {
    lines = layout(ctx, segments, size, maxWidth);
    if (lines.length * size * 1.55 <= boxBottom - boxTop || size <= 26) break;
    size -= 2;
  }
  const lineH = size * 1.55;
  const maxLines = Math.floor((boxBottom - boxTop) / lineH);
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1].push({ text: ' …', em: false });
  }
  let y = boxTop + size;
  for (const line of lines) {
    let x = PAD;
    for (const piece of line) {
      ctx.font = fontFor(size, piece.em);
      ctx.fillStyle = piece.em ? theme.em : theme.text;
      ctx.fillText(piece.text, x, y);
      x += ctx.measureText(piece.text).width;
    }
    y += lineH;
  }

  // 하단: 화자
  const avatar = await loadAvatar(bookmark.avatar);
  const r = 56;
  const ay = H - PAD - r * 2;
  // 나레이션은 프로필이 없으니 기호로, 유저는 '나'로 표시
  const initial = bookmark.kind === 'narration' ? '✦' : bookmark.speaker;
  drawAvatar(ctx, avatar, PAD, ay, r, theme, initial);
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.text;
  ctx.font = `700 44px ${FONT}`;
  ctx.fillText(bookmark.speaker, PAD + r * 2 + 32, ay + 58);
  ctx.fillStyle = theme.sub;
  ctx.font = `400 28px ${FONT}`;
  ctx.fillText(new Date(bookmark.savedAt || Date.now()).toLocaleDateString('ko-KR'), PAD + r * 2 + 32, ay + 102);

  ctx.textAlign = 'right';
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText('Zeta Story Notes', W - PAD, H - PAD + 4);
  return canvas;
}

export function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
