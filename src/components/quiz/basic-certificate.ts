// いちばん基本の修了証（800×600、4:3。ロイロノートで集めるときに合う比率なので変えない）。
// ネットワーク構築課題・データベース正規化課題の修了証と同じ絵柄。
import { trackingInfo } from './device-fingerprint.ts';

export function drawBasicCertificate(canvas: HTMLCanvasElement, o: { userName: string; title: string; ip: string }): void {
  const ctx = canvas.getContext('2d')!;
  const width = canvas.width;
  const height = canvas.height;
  // Clear canvas
  ctx.clearRect(0, 0, width, height);
  // Background gradient
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#f8fafc');
  gradient.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  // Border
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 8;
  ctx.strokeRect(20, 20, width - 40, height - 40);
  // Inner border
  ctx.strokeStyle = '#047857';
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 40, width - 80, height - 80);
  // Title
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('修了証', width / 2, 120);
  // Subtitle
  ctx.font = '24px sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText('Certificate of Completion', width / 2, 160);
  // User name
  ctx.font = 'bold 36px sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.fillText(o.userName, width / 2, 240);
  // Course info
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#374151';
  ctx.fillText('上記の方は、以下の課題を', width / 2, 290);
  ctx.fillText('100%の正答率で修了されました', width / 2, 320);
  // Course title
  // 長い課題名は、枠に収まるまで文字を小さくする
  const title = `「${o.title}」`;
  let size = 28;
  ctx.font = `bold ${size}px sans-serif`;
  while (size > 14 && ctx.measureText(title).width > width - 140) ctx.font = `bold ${--size}px sans-serif`;
  ctx.fillStyle = '#047857';
  ctx.fillText(title, width / 2, 370);
  // Date
  const now = new Date();
  const dateStr = now.toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#6b7280';
  ctx.fillText(`発行日: ${dateStr}`, width / 2, 450);
  // Site name
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#059669';
  ctx.fillText('じょうほうらいふ', width / 2, 520);
  // --- なりすまし防止情報 ---
  const info = trackingInfo(o.ip);
  // 下端に追跡情報を小さく表示（黄色で見やすく）
  ctx.font = '10px monospace';
  ctx.fillStyle = '#f59e0b';
  ctx.textAlign = 'left';
  const bottomY = height - 40;
  ctx.fillText(`発行時刻: ${info.timestamp}`, 43, bottomY - 20);
  ctx.fillText(`アクセス元: ${info.ipAddress}`, 43, bottomY - 5);
  ctx.textAlign = 'right';
  ctx.fillText(`端末: ${info.userAgent}`, width - 43, bottomY - 20);
  ctx.fillText(`画面: ${info.screenInfo}`, width - 43, bottomY - 5);
  // 中央下部に端末識別コードを配置
  ctx.textAlign = 'center';
  ctx.fillText(`端末識別: ${info.deviceUserHash}`, width / 2, bottomY + 12);
  // Decorative elements
  ctx.fillStyle = '#10b981';
  ctx.beginPath();
  ctx.arc(150, 150, 20, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = '#059669';
  ctx.beginPath();
  ctx.arc(width - 150, 150, 20, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = '#047857';
  ctx.beginPath();
  ctx.arc(150, height - 150, 20, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = '#065f46';
  ctx.beginPath();
  ctx.arc(width - 150, height - 150, 20, 0, 2 * Math.PI);
  ctx.fill();
}
