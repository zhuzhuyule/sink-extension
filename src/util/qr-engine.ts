import QRCode from 'qrcode';
import jsQR from 'jsqr';

export type QrDotStyle = 'square' | 'rounded' | 'dots' | 'diamond';
export type QrEyeStyle = 'square' | 'rounded' | 'circle';
export type QrLogoMode = 'none' | 'sink' | 'text' | 'custom';
export type QrCardStyle = 'minimal' | 'badge';
export type QrTemplateType = 'url' | 'text' | 'wifi' | 'vcard' | 'email' | 'sms';

export interface QrStyleOptions {
  fg: string;
  useGradient: boolean;
  fgEnd: string;
  bg: string;
  dotStyle: QrDotStyle;
  eyeStyle: QrEyeStyle;
  logoMode: QrLogoMode;
  logoText?: string;
  logoDataUrl?: string;
  cardStyle: QrCardStyle;
  captionTitle?: string;
  captionSub?: string;
  margin: number;
  size?: number;
}

export const DEFAULT_QR_OPTIONS: QrStyleOptions = {
  fg: '#18181b',
  useGradient: false,
  fgEnd: '#059669',
  bg: '#ffffff',
  dotStyle: 'rounded',
  eyeStyle: 'rounded',
  logoMode: 'sink',
  logoText: 'S',
  cardStyle: 'minimal',
  captionTitle: '',
  captionSub: '',
  margin: 2,
  size: 560,
};

export interface QrColorPreset {
  id: string;
  name: string;
  fg: string;
  fgEnd: string;
  bg: string;
  useGradient?: boolean;
}

export const QR_COLOR_PRESETS: QrColorPreset[] = [
  { id: 'ink', name: 'Ink', fg: '#18181b', fgEnd: '#3f3f46', bg: '#ffffff' },
  {
    id: 'emerald',
    name: 'Emerald',
    fg: '#065f46',
    fgEnd: '#10b981',
    bg: '#ecfdf5',
    useGradient: true,
  },
  {
    id: 'ocean',
    name: 'Ocean',
    fg: '#0c4a6e',
    fgEnd: '#0284c7',
    bg: '#f0f9ff',
    useGradient: true,
  },
  {
    id: 'amber',
    name: 'Amber',
    fg: '#78350f',
    fgEnd: '#d97706',
    bg: '#fffbeb',
    useGradient: true,
  },
  {
    id: 'slate',
    name: 'Slate',
    fg: '#f4f4f5',
    fgEnd: '#34d399',
    bg: '#18181b',
    useGradient: true,
  },
];

export interface QrDiagnostics {
  version: number;
  moduleCount: number;
  charLength: number;
  density: 'crisp' | 'balanced' | 'dense';
  contrastRatio: number;
  inverted: boolean;
  scanReliability: 'excellent' | 'good' | 'low_contrast';
}

export function escapeXml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeWifiValue(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

export function buildWifiPayload(params: {
  ssid: string;
  encryption: 'WPA' | 'WEP' | 'nopass';
  password?: string;
  hidden?: boolean;
}): string {
  const ssid = escapeWifiValue(params.ssid.trim());
  const enc = params.encryption;
  const pwd = enc === 'nopass' ? '' : escapeWifiValue(params.password || '');
  const hidden = params.hidden ? 'true' : 'false';
  return `WIFI:T:${enc};S:${ssid};P:${pwd};H:${hidden};;`;
}

export function buildVCardPayload(params: {
  name: string;
  org?: string;
  title?: string;
  phone?: string;
  email?: string;
  url?: string;
}): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  const name = params.name.trim();
  if (name) {
    lines.push(`FN:${name}`);
    lines.push(`N:${name};;;;`);
  }
  if (params.org?.trim()) lines.push(`ORG:${params.org.trim()}`);
  if (params.title?.trim()) lines.push(`TITLE:${params.title.trim()}`);
  if (params.phone?.trim()) lines.push(`TEL:${params.phone.trim()}`);
  if (params.email?.trim()) lines.push(`EMAIL:${params.email.trim()}`);
  if (params.url?.trim()) lines.push(`URL:${params.url.trim()}`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

export function buildEmailPayload(params: {
  to: string;
  subject?: string;
  body?: string;
}): string {
  const query = new URLSearchParams();
  if (params.subject?.trim()) query.set('subject', params.subject.trim());
  if (params.body?.trim()) query.set('body', params.body.trim());
  const qs = query.toString();
  return `mailto:${params.to.trim()}${qs ? `?${qs}` : ''}`;
}

export function buildSmsPayload(params: {
  phone: string;
  body?: string;
}): string {
  const body = params.body?.trim();
  return `sms:${params.phone.trim()}${body ? `?body=${encodeURIComponent(body)}` : ''}`;
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = (hex || '#000000').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map(c => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexColor(hex).map(c => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function computeContrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 10) / 10;
}

function isFinderEye(row: number, col: number, count: number): boolean {
  return (
    (row < 7 && col < 7) ||
    (row < 7 && col >= count - 7) ||
    (row >= count - 7 && col < 7)
  );
}

function isCenterLogoZone(
  row: number,
  col: number,
  count: number,
  hasLogo: boolean
): boolean {
  if (!hasLogo) return false;
  const center = (count - 1) / 2;
  const half = Math.max(2.2, count * 0.115);
  return Math.abs(row - center) <= half && Math.abs(col - center) <= half;
}

export function analyzeAndCreateQr(
  content: string,
  hasLogo = false,
  colors?: { fg?: string; fgEnd?: string; useGradient?: boolean; bg?: string }
): {
  qr: ReturnType<typeof QRCode.create>;
  diagnostics: QrDiagnostics;
} {
  const safeContent = (content || '').trim() || 'https://sink.cool';
  const qr = QRCode.create(safeContent, {
    errorCorrectionLevel: hasLogo ? 'H' : 'M',
  });
  const moduleCount = qr.modules.size;
  const density: QrDiagnostics['density'] =
    moduleCount <= 29 ? 'crisp' : moduleCount <= 41 ? 'balanced' : 'dense';

  const fg = colors?.fg || '#18181b';
  const bg = colors?.bg || '#ffffff';
  const fgRatio = computeContrastRatio(fg, bg);
  const contrastRatio = colors?.useGradient && colors?.fgEnd
    ? Math.min(fgRatio, computeContrastRatio(colors.fgEnd, bg))
    : fgRatio;
  const inverted = relativeLuminance(fg) > relativeLuminance(bg);

  let scanReliability: QrDiagnostics['scanReliability'] = 'excellent';
  if (contrastRatio < 3.0) {
    scanReliability = 'low_contrast';
  } else if (contrastRatio < 4.5 || density === 'dense') {
    scanReliability = 'good';
  }

  return {
    qr,
    diagnostics: {
      version: qr.version,
      moduleCount,
      charLength: safeContent.length,
      density,
      contrastRatio,
      inverted,
      scanReliability,
    },
  };
}

function eyeRadii(eyeStyle: QrEyeStyle): { outer: number; inner: number; dot: number } {
  switch (eyeStyle) {
    case 'circle':
      return { outer: 3.5, inner: 2.5, dot: 1.5 };
    case 'rounded':
      return { outer: 1.7, inner: 1.2, dot: 0.75 };
    case 'square':
    default:
      return { outer: 0, inner: 0, dot: 0 };
  }
}

export function renderQrSvg(content: string, opts: QrStyleOptions): string {
  const hasLogo =
    opts.logoMode === 'sink' ||
    (opts.logoMode === 'text' && Boolean(opts.logoText?.trim())) ||
    (opts.logoMode === 'custom' && Boolean(opts.logoDataUrl));

  const { qr } = analyzeAndCreateQr(content, hasLogo, opts);
  const count = qr.modules.size;
  const margin = Math.max(0, Math.min(6, opts.margin ?? 2));
  const totalModules = count + margin * 2;
  const unit = 10;
  const qrBoxSize = totalModules * unit;
  const isBadge = opts.cardStyle === 'badge';
  const captionPad = isBadge ? 74 : 0;
  const cardPad = isBadge ? 22 : 0;
  const svgW = qrBoxSize + cardPad * 2;
  const svgH = qrBoxSize + cardPad * 2 + captionPad;

  const paintRef = opts.useGradient ? 'url(#sinkQrGrad)' : escapeXml(opts.fg);
  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}">`
  );

  if (opts.useGradient) {
    parts.push(
      `<defs><linearGradient id="sinkQrGrad" x1="0%" y1="0%" x2="100%" y2="100%">` +
        `<stop offset="0%" stop-color="${escapeXml(opts.fg)}" />` +
        `<stop offset="100%" stop-color="${escapeXml(opts.fgEnd)}" />` +
        `</linearGradient></defs>`
    );
  }

  // Background
  if (isBadge) {
    parts.push(
      `<rect x="0" y="0" width="${svgW}" height="${svgH}" rx="22" fill="${escapeXml(opts.bg)}" />`
    );
  } else {
    parts.push(
      `<rect x="0" y="0" width="${svgW}" height="${svgH}" fill="${escapeXml(opts.bg)}" />`
    );
  }

  const ox = cardPad + margin * unit;
  const oy = cardPad + margin * unit;

  // Data modules
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (!qr.modules.get(r, c)) continue;
      if (isFinderEye(r, c, count)) continue;
      if (isCenterLogoZone(r, c, count, hasLogo)) continue;

      const x = ox + c * unit;
      const y = oy + r * unit;

      switch (opts.dotStyle) {
        case 'dots':
          parts.push(
            `<circle cx="${x + unit / 2}" cy="${y + unit / 2}" r="${(unit * 0.42).toFixed(2)}" fill="${paintRef}" />`
          );
          break;
        case 'rounded':
          parts.push(
            `<rect x="${(x + 0.5).toFixed(2)}" y="${(y + 0.5).toFixed(2)}" width="${unit - 1}" height="${unit - 1}" rx="3" fill="${paintRef}" />`
          );
          break;
        case 'diamond': {
          const cx = x + unit / 2;
          const cy = y + unit / 2;
          const d = unit * 0.47;
          parts.push(
            `<polygon points="${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}" fill="${paintRef}" />`
          );
          break;
        }
        case 'square':
        default:
          parts.push(
            `<rect x="${x}" y="${y}" width="${unit + 0.2}" height="${unit + 0.2}" fill="${paintRef}" />`
          );
          break;
      }
    }
  }

  // Unified 7x7 finder eyes
  const radii = eyeRadii(opts.eyeStyle);
  const eyePositions: [number, number][] = [
    [0, 0],
    [0, count - 7],
    [count - 7, 0],
  ];
  for (const [er, ec] of eyePositions) {
    const ex = ox + ec * unit;
    const ey = oy + er * unit;
    parts.push(
      `<rect x="${ex}" y="${ey}" width="${7 * unit}" height="${7 * unit}" rx="${radii.outer * unit}" fill="${paintRef}" />`
    );
    parts.push(
      `<rect x="${ex + unit}" y="${ey + unit}" width="${5 * unit}" height="${5 * unit}" rx="${radii.inner * unit}" fill="${escapeXml(opts.bg)}" />`
    );
    parts.push(
      `<rect x="${ex + 2 * unit}" y="${ey + 2 * unit}" width="${3 * unit}" height="${3 * unit}" rx="${radii.dot * unit}" fill="${paintRef}" />`
    );
  }

  // Center logo badge
  if (hasLogo) {
    const boxSize = Math.round(count * unit * 0.22);
    const lx = ox + (count * unit - boxSize) / 2;
    const ly = oy + (count * unit - boxSize) / 2;
    const pad = Math.round(unit * 0.6);
    const rOuter = Math.round(boxSize * 0.28);
    const rInner = Math.round(boxSize * 0.22);

    parts.push(
      `<rect x="${lx - pad}" y="${ly - pad}" width="${boxSize + pad * 2}" height="${boxSize + pad * 2}" rx="${rOuter}" fill="${escapeXml(opts.bg)}" />`
    );

    if (opts.logoMode === 'custom' && opts.logoDataUrl) {
      parts.push(
        `<image href="${escapeXml(opts.logoDataUrl)}" x="${lx}" y="${ly}" width="${boxSize}" height="${boxSize}" preserveAspectRatio="xMidYMid slice" />`
      );
    } else if (opts.logoMode === 'text') {
      const text = (opts.logoText || 'S').trim().slice(0, 3).toUpperCase();
      parts.push(
        `<rect x="${lx}" y="${ly}" width="${boxSize}" height="${boxSize}" rx="${rInner}" fill="${paintRef}" />`
      );
      const fontSize = Math.round(boxSize * (text.length === 1 ? 0.54 : text.length === 2 ? 0.42 : 0.32));
      parts.push(
        `<text x="${lx + boxSize / 2}" y="${ly + boxSize / 2 + fontSize * 0.34}" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-weight="700" font-size="${fontSize}" fill="${escapeXml(opts.bg)}">${escapeXml(text)}</text>`
      );
    } else {
      // Sink faceted lightning brand mark
      parts.push(
        `<rect x="${lx}" y="${ly}" width="${boxSize}" height="${boxSize}" rx="${rInner}" fill="#18181b" />`
      );
      const scale = boxSize / 32;
      parts.push(
        `<g transform="translate(${lx.toFixed(1)}, ${ly.toFixed(1)}) scale(${scale.toFixed(3)})">` +
          `<path d="M15.3 16.5L22.9 14.9L13.2 26.8L15.1 17.1Z" fill="#10b981" />` +
          `<path d="M18.8 5.2L16.7 15.5L9.1 17.1Z" fill="#ffffff" />` +
          `<path d="M9.1 17.1L16.7 14.9L22.9 14.9L15.3 17.1Z" fill="#ffffff" fill-opacity="0.94" />` +
          `</g>`
      );
    }
  }

  // Share Card caption footer
  if (isBadge) {
    const title = (opts.captionTitle || 'Scan to open').trim().slice(0, 38);
    const sub = (opts.captionSub || content).trim().replace(/^https?:\/\//i, '').slice(0, 44);
    const textColor = relativeLuminance(opts.bg) < 0.35 ? '#f4f4f5' : '#18181b';
    const subColor = relativeLuminance(opts.bg) < 0.35 ? '#a1a1aa' : '#71717a';
    const dividerColor = relativeLuminance(opts.bg) < 0.35 ? '#27272a' : '#e4e4e7';
    const fy = cardPad + qrBoxSize + 10;

    parts.push(
      `<line x1="${cardPad}" y1="${fy}" x2="${svgW - cardPad}" y2="${fy}" stroke="${dividerColor}" stroke-width="1.5" />`
    );
    parts.push(
      `<text x="${svgW / 2}" y="${fy + 28}" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-weight="600" font-size="18" fill="${textColor}">${escapeXml(title)}</text>`
    );
    parts.push(
      `<text x="${svgW / 2}" y="${fy + 50}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, monospace" font-size="13" fill="${subColor}">${escapeXml(sub)}</text>`
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const safeR = Math.max(0, Math.min(r, w / 2, h / 2));
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, safeR);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + safeR, y);
  ctx.arcTo(x + w, y, x + w, y + h, safeR);
  ctx.arcTo(x + w, y + h, x, y + h, safeR);
  ctx.arcTo(x, y + h, x, y, safeR);
  ctx.arcTo(x, y, x + w, y, safeR);
  ctx.closePath();
  ctx.fill();
}

export async function renderQrCanvas(
  canvas: HTMLCanvasElement,
  content: string,
  opts: QrStyleOptions
): Promise<void> {
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const hasLogo =
    opts.logoMode === 'sink' ||
    (opts.logoMode === 'text' && Boolean(opts.logoText?.trim())) ||
    (opts.logoMode === 'custom' && Boolean(opts.logoDataUrl));

  const { qr } = analyzeAndCreateQr(content, hasLogo, opts);
  const count = qr.modules.size;
  const margin = Math.max(0, Math.min(6, opts.margin ?? 2));
  const totalModules = count + margin * 2;
  const size = opts.size ?? 560;
  const isBadge = opts.cardStyle === 'badge';
  const cardPad = isBadge ? 32 : 0;
  const captionPad = isBadge ? 92 : 0;
  const qrArea = size - cardPad * 2;
  const unit = qrArea / totalModules;

  canvas.width = size;
  canvas.height = size + captionPad;

  // Background
  ctx.fillStyle = opts.bg;
  if (isBadge) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawRoundedRect(ctx, 0, 0, canvas.width, canvas.height, 28);
  } else {
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  let fillPaint: string | CanvasGradient = opts.fg;
  if (opts.useGradient) {
    const grad = ctx.createLinearGradient(cardPad, cardPad, size - cardPad, size - cardPad);
    grad.addColorStop(0, opts.fg);
    grad.addColorStop(1, opts.fgEnd);
    fillPaint = grad;
  }

  const ox = cardPad + margin * unit;
  const oy = cardPad + margin * unit;

  ctx.fillStyle = fillPaint;
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (!qr.modules.get(r, c)) continue;
      if (isFinderEye(r, c, count)) continue;
      if (isCenterLogoZone(r, c, count, hasLogo)) continue;

      const x = ox + c * unit;
      const y = oy + r * unit;

      switch (opts.dotStyle) {
        case 'dots':
          ctx.beginPath();
          ctx.arc(x + unit / 2, y + unit / 2, unit * 0.42, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'rounded':
          drawRoundedRect(ctx, x + unit * 0.05, y + unit * 0.05, unit * 0.9, unit * 0.9, unit * 0.3);
          break;
        case 'diamond': {
          const cx = x + unit / 2;
          const cy = y + unit / 2;
          const d = unit * 0.47;
          ctx.beginPath();
          ctx.moveTo(cx, cy - d);
          ctx.lineTo(cx + d, cy);
          ctx.lineTo(cx, cy + d);
          ctx.lineTo(cx - d, cy);
          ctx.closePath();
          ctx.fill();
          break;
        }
        case 'square':
        default:
          ctx.fillRect(x, y, unit + 0.4, unit + 0.4);
          break;
      }
    }
  }

  // Finder eyes
  const radii = eyeRadii(opts.eyeStyle);
  const eyePositions: [number, number][] = [
    [0, 0],
    [0, count - 7],
    [count - 7, 0],
  ];
  for (const [er, ec] of eyePositions) {
    const ex = ox + ec * unit;
    const ey = oy + er * unit;
    ctx.fillStyle = fillPaint;
    drawRoundedRect(ctx, ex, ey, 7 * unit, 7 * unit, radii.outer * unit);
    ctx.fillStyle = opts.bg;
    drawRoundedRect(ctx, ex + unit, ey + unit, 5 * unit, 5 * unit, radii.inner * unit);
    ctx.fillStyle = fillPaint;
    drawRoundedRect(ctx, ex + 2 * unit, ey + 2 * unit, 3 * unit, 3 * unit, radii.dot * unit);
  }

  const drawLogoFinish = () => {
    if (!isBadge) return;
    const title = (opts.captionTitle || 'Scan to open').trim().slice(0, 38);
    const sub = (opts.captionSub || content).trim().replace(/^https?:\/\//i, '').slice(0, 44);
    const darkBg = relativeLuminance(opts.bg) < 0.35;
    const fy = size - cardPad + 16;

    ctx.strokeStyle = darkBg ? '#27272a' : '#e4e4e7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cardPad, fy);
    ctx.lineTo(size - cardPad, fy);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = darkBg ? '#f4f4f5' : '#18181b';
    ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(title, size / 2, fy + 32);

    ctx.fillStyle = darkBg ? '#a1a1aa' : '#71717a';
    ctx.font = '500 17px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(sub, size / 2, fy + 62);
  };

  if (hasLogo) {
    const boxSize = count * unit * 0.22;
    const lx = ox + (count * unit - boxSize) / 2;
    const ly = oy + (count * unit - boxSize) / 2;
    const pad = unit * 0.6;
    ctx.fillStyle = opts.bg;
    drawRoundedRect(ctx, lx - pad, ly - pad, boxSize + pad * 2, boxSize + pad * 2, boxSize * 0.28);

    if (opts.logoMode === 'custom' && opts.logoDataUrl && typeof Image !== 'undefined') {
      await new Promise<void>(resolve => {
        const img = new Image();
        img.onload = () => {
          ctx.save();
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(lx, ly, boxSize, boxSize, boxSize * 0.22);
            ctx.clip();
          }
          ctx.drawImage(img, lx, ly, boxSize, boxSize);
          ctx.restore();
          resolve();
        };
        img.onerror = () => resolve();
        img.src = opts.logoDataUrl!;
      });
    } else if (opts.logoMode === 'text') {
      const text = (opts.logoText || 'S').trim().slice(0, 3).toUpperCase();
      ctx.fillStyle = fillPaint;
      drawRoundedRect(ctx, lx, ly, boxSize, boxSize, boxSize * 0.22);
      ctx.fillStyle = opts.bg;
      const fontSize = Math.round(boxSize * (text.length === 1 ? 0.54 : text.length === 2 ? 0.42 : 0.32));
      ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, lx + boxSize / 2, ly + boxSize / 2 + 1);
    } else {
      ctx.fillStyle = '#18181b';
      drawRoundedRect(ctx, lx, ly, boxSize, boxSize, boxSize * 0.22);
      const sc = boxSize / 32;
      const drawPoly = (pts: [number, number][], fill: string) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        pts.forEach(([px, py], idx) => {
          const rx = lx + px * sc;
          const ry = ly + py * sc;
          if (idx === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        });
        ctx.closePath();
        ctx.fill();
      };
      drawPoly(
        [
          [15.3, 16.5],
          [22.9, 14.9],
          [13.2, 26.8],
          [15.1, 17.1],
        ],
        '#10b981'
      );
      drawPoly(
        [
          [18.8, 5.2],
          [16.7, 15.5],
          [9.1, 17.1],
        ],
        '#ffffff'
      );
      drawPoly(
        [
          [9.1, 17.1],
          [16.7, 14.9],
          [22.9, 14.9],
          [15.3, 17.1],
        ],
        'rgba(255,255,255,0.94)'
      );
    }
  }

  drawLogoFinish();
}

export function decodeQrFromImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number
): string | null {
  try {
    const result = jsQR(data, width, height, {
      inversionAttempts: 'attemptBoth',
    });
    return result?.data ? result.data : null;
  } catch {
    return null;
  }
}

export async function decodeQrFromBlobOrUrl(
  source: Blob | string
): Promise<string | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }

  let objectUrl: string | null = null;
  const imgSrc =
    typeof source === 'string'
      ? source
      : ((objectUrl = URL.createObjectURL(source)), objectUrl);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (typeof source === 'string') {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image'));
      el.src = imgSrc;
    });

    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    return decodeQrFromImageData(imgData.data, w, h);
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
