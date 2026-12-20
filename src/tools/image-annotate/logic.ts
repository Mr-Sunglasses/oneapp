export type Point = { x: number; y: number };
export type ShapeKind = 'pen' | 'highlight' | 'arrow' | 'rect' | 'ellipse' | 'step' | 'text';
export type SizeId = 's' | 'm' | 'l';

type Base = { color: string; size: SizeId };
export type Shape =
  | (Base & { kind: 'pen' | 'highlight'; points: Point[] })
  | (Base & { kind: 'arrow' | 'rect' | 'ellipse'; from: Point; to: Point })
  | (Base & { kind: 'step'; at: Point; number: number })
  | (Base & { kind: 'text'; at: Point; text: string });

export const COLORS = [
  { id: '#e11d48', label: 'Red' },
  { id: '#f97316', label: 'Orange' },
  { id: '#facc15', label: 'Yellow' },
  { id: '#16a34a', label: 'Green' },
  { id: '#2563eb', label: 'Blue' },
  { id: '#111827', label: 'Black' },
  { id: '#ffffff', label: 'White' },
] as const;

export const SIZES: Array<{ id: SizeId; label: string; factor: number }> = [
  { id: 's', label: 'Thin', factor: 1 },
  { id: 'm', label: 'Medium', factor: 2 },
  { id: 'l', label: 'Thick', factor: 4 },
];

/** iOS Safari refuses canvases larger than about 16.7 megapixels. */
export const MAX_CANVAS_PIXELS = 16_777_216;
export const MAX_PREVIEW_DIMENSION = 1600;
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const MAX_TEXT_LENGTH = 200;
const MIN_POINT_DISTANCE = 1.5;

export function validateImageFile(file: { name: string; type: string; size: number }): { ok: true } | { ok: false; error: string } {
  if (!file.type.startsWith('image/')) return { ok: false, error: 'Choose an image file (PNG, JPEG, WebP, AVIF or GIF).' };
  if (file.size === 0) return { ok: false, error: 'That file is empty.' };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: 'That image is larger than 25 MB. Resize it first: phones can run out of memory.' };
  return { ok: true };
}

/** Scale (w, h) down, keeping the aspect ratio, so it fits in maxPixels and maxDimension. */
export function fitWithin(width: number, height: number, maxPixels: number, maxDimension = Infinity): { width: number; height: number; scale: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0, scale: 0 };
  const byArea = Math.sqrt(maxPixels / (width * height));
  const byDimension = maxDimension / Math.max(width, height);
  const scale = Math.min(1, byArea, byDimension);
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)), scale };
}

/**
 * The base line width in image pixels. Tying it to image size keeps marks
 * looking the same on a 600 px screenshot and a 4000 px photo.
 */
export function unitFor(width: number, height: number): number {
  return Math.max(1, Math.max(width, height) / 500);
}

export function sizeFactor(size: SizeId): number {
  return SIZES.find((s) => s.id === size)?.factor ?? 2;
}

export function strokeWidth(shape: Pick<Shape, 'kind' | 'size'>, unit: number): number {
  const base = unit * sizeFactor(shape.size);
  return shape.kind === 'highlight' ? base * 5 : base;
}

export function fontSize(size: SizeId, unit: number): number {
  return unit * (size === 's' ? 7 : size === 'm' ? 11 : 17);
}

export function stepRadius(size: SizeId, unit: number): number {
  return unit * (size === 's' ? 6 : size === 'm' ? 9 : 13);
}

/** Append a freehand point unless it is too close to the last one (keeps paths small). */
export function addPoint(points: Point[], next: Point, unit = 1): Point[] {
  const last = points[points.length - 1];
  if (last && Math.hypot(next.x - last.x, next.y - last.y) < MIN_POINT_DISTANCE * unit) return points;
  return [...points, next];
}

/** The two back corners of an arrow head at `to`, pointing away from `from`. */
export function arrowHead(from: Point, to: Point, length: number): [Point, Point] {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const spread = Math.PI / 7;
  return [
    { x: to.x - length * Math.cos(angle - spread), y: to.y - length * Math.sin(angle - spread) },
    { x: to.x - length * Math.cos(angle + spread), y: to.y - length * Math.sin(angle + spread) },
  ];
}

/** A shape is worth keeping once it is bigger than a stray tap. */
export function isMeaningful(shape: Shape, unit: number): boolean {
  if (shape.kind === 'pen' || shape.kind === 'highlight') return shape.points.length >= 2;
  if (shape.kind === 'arrow' || shape.kind === 'rect' || shape.kind === 'ellipse') return Math.hypot(shape.to.x - shape.from.x, shape.to.y - shape.from.y) >= unit * 3;
  if (shape.kind === 'text') return shape.text.trim().length > 0;
  return true;
}

export function nextStepNumber(shapes: Shape[]): number {
  return shapes.reduce((max, shape) => (shape.kind === 'step' ? Math.max(max, shape.number) : max), 0) + 1;
}

/** Black or white text, whichever reads better on `hex`. */
export function contrastText(hex: string): string {
  const value = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
  const luminance = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return luminance > 0.6 ? '#111827' : '#ffffff';
}

export type DrawContext = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke' | 'fill' | 'arc' | 'ellipse' | 'closePath' | 'strokeRect'
  | 'fillText' | 'strokeText' | 'scale'
  | 'strokeStyle' | 'fillStyle' | 'lineWidth' | 'lineCap' | 'lineJoin' | 'globalAlpha' | 'globalCompositeOperation' | 'font' | 'textAlign' | 'textBaseline'
>;

const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Draw shapes in image coordinates. Call ctx.scale() first to draw on a preview. */
export function drawShapes(ctx: DrawContext, shapes: Shape[], unit: number): void {
  for (const shape of shapes) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = shape.color;
    ctx.fillStyle = shape.color;
    ctx.lineWidth = strokeWidth(shape, unit);
    switch (shape.kind) {
      case 'pen':
      case 'highlight': {
        if (shape.kind === 'highlight') {
          ctx.globalAlpha = 0.35;
          ctx.globalCompositeOperation = 'multiply';
          ctx.lineCap = 'square';
        }
        const [first, ...rest] = shape.points;
        if (!first) break;
        ctx.beginPath();
        ctx.moveTo(first.x, first.y);
        for (const point of rest) ctx.lineTo(point.x, point.y);
        ctx.stroke();
        break;
      }
      case 'arrow': {
        const width = strokeWidth(shape, unit);
        const [left, right] = arrowHead(shape.from, shape.to, Math.max(width * 4, unit * 8));
        ctx.beginPath();
        ctx.moveTo(shape.from.x, shape.from.y);
        ctx.lineTo(shape.to.x, shape.to.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(shape.to.x, shape.to.y);
        ctx.lineTo(left.x, left.y);
        ctx.lineTo(right.x, right.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'rect': {
        const x = Math.min(shape.from.x, shape.to.x);
        const y = Math.min(shape.from.y, shape.to.y);
        ctx.strokeRect(x, y, Math.abs(shape.to.x - shape.from.x), Math.abs(shape.to.y - shape.from.y));
        break;
      }
      case 'ellipse': {
        ctx.beginPath();
        ctx.ellipse((shape.from.x + shape.to.x) / 2, (shape.from.y + shape.to.y) / 2, Math.abs(shape.to.x - shape.from.x) / 2, Math.abs(shape.to.y - shape.from.y) / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'step': {
        const radius = stepRadius(shape.size, unit);
        ctx.beginPath();
        ctx.arc(shape.at.x, shape.at.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = Math.max(1, radius / 6);
        ctx.strokeStyle = contrastText(shape.color);
        ctx.stroke();
        ctx.fillStyle = contrastText(shape.color);
        ctx.font = `700 ${Math.round(radius * 1.15)}px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(shape.number), shape.at.x, shape.at.y + radius * 0.05);
        break;
      }
      case 'text': {
        const size = fontSize(shape.size, unit);
        ctx.font = `700 ${Math.round(size)}px ${FONT_STACK}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        // A contrasting outline keeps text readable on busy photos.
        ctx.lineWidth = Math.max(2, size / 6);
        ctx.strokeStyle = contrastText(shape.color);
        ctx.strokeText(shape.text, shape.at.x, shape.at.y);
        ctx.fillText(shape.text, shape.at.x, shape.at.y);
        break;
      }
    }
    ctx.restore();
  }
}

export function outputName(sourceName: string, format: 'png' | 'jpeg'): string {
  const base = (sourceName.split(/[\\/]/).pop() ?? sourceName).replace(/\.[^.]+$/, '').replace(/[^\w .-]+/g, '-').trim().slice(0, 60) || 'image';
  return `${base}-marked-up.${format === 'png' ? 'png' : 'jpg'}`;
}
