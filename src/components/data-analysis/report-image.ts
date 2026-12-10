// データ分析⑭：A4（縦）1枚のレポートを画像（PNG）に描く。
// 中身は utils/data-analysis/research.ts の reportBlocks をそのまま上から並べる。
// 修了証と同じく画像にする（ロイロノートで一覧にしたときにそのまま見え、スマホでも同じ手順で保存できるため）。
import { credits, reportBlocks, resultNumbers, resultTitle, type ResearchResult, type ResearchState } from '../../utils/data-analysis/research.ts';

/** A4縦・150dpi（210mm×297mm） */
export const REPORT_W = 1240;
export const REPORT_H = 1754;
const M = 70;              // 余白
const INK = '#1b2430', SUB = '#5b6675', LINE = '#dde2e8', BLUE = '#2b7de9', SOFT = '#f2f4f7';
const FONT = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", Meiryo, sans-serif';

export interface ReportMeta {
  theme: string;
  /** 組・番号・名前（そのまま印字する） */
  name: string;
  /** 作成日時 */
  date: Date;
}

/** 日本語は1文字ずつ、英数字は単語で折り返す */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const tokens = para.match(/[A-Za-z0-9.,%+\-=<>()（）]+|\s+|./gu) ?? [''];
    let line = '';
    for (const t of tokens) {
      const next = line + t;
      if (ctx.measureText(next).width <= width || !line) { line = next; continue; }
      // 行頭に句読点・閉じかっこが来ないようにする（ぶら下げ）
      if (/^[、。，．）」』！？]/.test(t)) { line = next; continue; }
      // 行末に開きかっこを残さない（次の行へ送る）
      const open = /[（「『(]$/.exec(line);
      if (open && line.length > 1) { out.push(line.slice(0, -1)); line = open[0] + t.trimStart(); continue; }
      out.push(line);
      line = t.trimStart();
    }
    out.push(line);
  }
  return out;
}

/** SVG（文字の色を埋め込み済み）を画像として読み込む */
function svgImage(svg: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

/** レポートを描いたキャンバスを返す */
export async function drawReport(r: ResearchState, meta: ReportMeta): Promise<HTMLCanvasElement> {
  const cv = document.createElement('canvas');
  cv.width = REPORT_W; cv.height = REPORT_H;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, REPORT_W, REPORT_H);
  ctx.textBaseline = 'top';
  const W = REPORT_W - M * 2;
  const font = (px: number, bold = false) => { ctx.font = `${bold ? '700 ' : ''}${px}px ${FONT}`; };

  // 見出し
  ctx.fillStyle = BLUE;
  ctx.fillRect(0, 0, REPORT_W, 12);
  font(22, true); ctx.fillStyle = BLUE;
  ctx.fillText('データ分析レポート', M, 44);
  const pad = (n: number) => String(n).padStart(2, '0');
  const d = meta.date, dateText = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  font(20); ctx.fillStyle = SUB; ctx.textAlign = 'right';
  ctx.fillText(`作成：${dateText}`, REPORT_W - M, 46);
  ctx.textAlign = 'left';
  font(40, true); ctx.fillStyle = INK;
  let y = 82;
  for (const line of wrapText(ctx, meta.theme.trim() || '（テーマ）', W).slice(0, 2)) { ctx.fillText(line, M, y); y += 52; }
  font(24); ctx.fillStyle = INK;
  ctx.fillText(meta.name.trim() || '（組・番号・名前）', M, y + 4);
  y += 46;
  ctx.fillStyle = LINE; ctx.fillRect(M, y, W, 2);
  y += 20;

  const blocks = reportBlocks(r);
  const results = r.results;
  const HEAD = 26, footer = 110, cw = results.length > 1 ? (W - 30) / 2 : W;
  // 文字の大きさは、全部が1枚に収まるいちばん大きいものにする。グラフは残りの高さに合わせる
  const measure = (body: number, lh: number, small: number) => {
    font(body);
    const textHeight = (s: string) => wrapText(ctx, s, W).length * lh;
    const resultTextH = results.reduce((h, x) => {
      font(body, true); const t = wrapText(ctx, resultTitle(x), cw).length;
      font(small); const n = wrapText(ctx, resultNumbers(x), cw).length;
      return Math.max(h, t * lh + 4 + 10 + n * (small + 10));
    }, 0);
    font(body);
    return blocks.reduce((h, b) => h + HEAD + 26 + (b.results ? resultTextH + 16 : textHeight(b.body || '―') + 22), 0);
  };
  const SIZES = [[23, 35, 20], [21, 32, 19], [19, 29, 18], [17, 26, 16]];
  let [BODY, LH, SMALL] = SIZES[SIZES.length - 1];
  for (const [b, l, sm] of SIZES) {
    if (REPORT_H - y - measure(b, l, sm) - footer >= (results.length ? 300 : 0)) { [BODY, LH, SMALL] = [b, l, sm]; break; }
  }
  const room = REPORT_H - y - measure(BODY, LH, SMALL) - footer;
  const chartH = Math.max(200, Math.min(results.length > 1 ? 430 : 520, room));

  for (const b of blocks) {
    // 見出し
    ctx.fillStyle = SOFT; ctx.fillRect(M, y, W, HEAD + 12);
    ctx.fillStyle = BLUE; ctx.fillRect(M, y, 6, HEAD + 12);
    font(HEAD, true); ctx.fillStyle = INK;
    ctx.fillText(b.heading, M + 18, y + 6);
    y += HEAD + 26;
    if (b.results) {
      let bottom = y;
      for (let i = 0; i < results.length; i++) {
        const x0 = M + i * (cw + 30);
        bottom = Math.max(bottom, await drawResult(ctx, results[i], x0, y, cw, chartH, BODY, LH, SMALL));
      }
      if (!results.length) { font(BODY); ctx.fillStyle = SUB; ctx.fillText('（分析の結果が入っていません）', M, y); bottom = y + LH; }
      y = bottom + 16;
    } else {
      font(BODY); ctx.fillStyle = INK;
      for (const line of wrapText(ctx, b.body || '―', W)) {
        // 【　】の見出しは太字にする
        const m = /^(【[^】]+】)(.*)$/.exec(line);
        if (m) {
          font(BODY, true); ctx.fillText(m[1], M, y);
          const w = ctx.measureText(m[1]).width;
          font(BODY); ctx.fillText(m[2], M + w, y);
        } else ctx.fillText(line, M, y);
        y += LH;
      }
      y += 22;
    }
  }

  // 出典とサイト名
  const fy = REPORT_H - 92;
  ctx.fillStyle = LINE; ctx.fillRect(M, fy - 14, W, 2);
  font(18); ctx.fillStyle = SUB;
  const cr = credits(r);
  let ly = fy;
  for (const line of wrapText(ctx, cr.length ? cr.join('／') + '（https://www.nstac.go.jp/use/literacy/ssdse/）をもとに作成' : '', W).slice(0, 2)) { ctx.fillText(line, M, ly); ly += 26; }
  font(20, true); ctx.fillStyle = BLUE; ctx.textAlign = 'right';
  ctx.fillText('じょうほうらいふ データ分析', REPORT_W - M, REPORT_H - 40);
  ctx.textAlign = 'left';
  return cv;
}

/** 結果1つ：見出し・グラフ・数値。描いた下の端の y を返す */
async function drawResult(ctx: CanvasRenderingContext2D, x: ResearchResult, left: number, top: number, w: number, chartH: number, body: number, LH: number, small: number): Promise<number> {
  let y = top;
  ctx.font = `700 ${body}px ${FONT}`; ctx.fillStyle = INK;
  for (const line of wrapText(ctx, resultTitle(x), w)) { ctx.fillText(line, left, y); y += LH; }
  y += 4;
  // グラフ：縦横の比を保って、枠に収める
  const img = await svgImage(x.svg);
  ctx.strokeStyle = LINE; ctx.lineWidth = 2;
  ctx.strokeRect(left, y, w, chartH);
  if (img) {
    const s = Math.min((w - 8) / x.w, (chartH - 8) / x.h), dw = x.w * s, dh = x.h * s;
    ctx.drawImage(img, left + (w - dw) / 2, y + (chartH - dh) / 2, dw, dh);
  }
  y += chartH + 10;
  ctx.font = `${small}px ${FONT}`; ctx.fillStyle = INK;
  for (const line of wrapText(ctx, resultNumbers(x), w)) { ctx.fillText(line, left, y); y += small + 10; }
  return y;
}
