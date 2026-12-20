'use client';

import { ArrowUpRight, Circle, Hash, Highlighter, ImagePlus, LoaderCircle, Pencil, Redo2, Square, Trash2, Type, Undo2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import meta from './meta';
import {
  COLORS,
  MAX_CANVAS_PIXELS,
  MAX_PREVIEW_DIMENSION,
  MAX_TEXT_LENGTH,
  SIZES,
  addPoint,
  drawShapes,
  fitWithin,
  isMeaningful,
  nextStepNumber,
  outputName,
  unitFor,
  validateImageFile,
  type Point,
  type Shape,
  type ShapeKind,
  type SizeId,
} from './logic';
import { assertBlobWithinPixelLimit, assertWithinPixelLimit } from '@/lib/image-dimensions';
import { readSharedInput } from '@/lib/client/share-in';
import { SHARE_QUERY_KEY, isValidShareId, shareFileKind } from '@/lib/share-in';
import { cn, formatBytes } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';

type Format = 'png' | 'jpeg';
type Result = { blob: Blob; name: string; width: number; height: number; downscaled: boolean };

const TOOLS: Array<{ id: ShapeKind; label: string; icon: typeof Pencil }> = [
  { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
  { id: 'rect', label: 'Box', icon: Square },
  { id: 'ellipse', label: 'Circle', icon: Circle },
  { id: 'pen', label: 'Pen', icon: Pencil },
  { id: 'highlight', label: 'Highlight', icon: Highlighter },
  { id: 'step', label: 'Step', icon: Hash },
  { id: 'text', label: 'Text', icon: Type },
];

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Export failed'))), type, quality));
}

export default function ImageAnnotateTool() {
  const { config } = useShell();
  const [file, setFile] = useState<File | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [tool, setTool] = useState<ShapeKind>('arrow');
  const [color, setColor] = useState<string>(COLORS[0].id);
  const [size, setSize] = useState<SizeId>('m');
  const [text, setText] = useState('');
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [redo, setRedo] = useState<Shape[]>([]);
  const [draft, setDraft] = useState<Shape | null>(null);
  const [format, setFormat] = useState<Format>('png');
  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const drawingRef = useRef(false);
  const sharedLoadedRef = useRef(false);

  const unit = bitmap ? unitFor(bitmap.width, bitmap.height) : 1;
  const preview = useMemo(() => (bitmap ? fitWithin(bitmap.width, bitmap.height, Infinity, MAX_PREVIEW_DIMENSION) : null), [bitmap]);

  const loadFile = useCallback((next: File) => {
    const check = validateImageFile(next);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setError(null);
    setFile(next);
  }, []);

  // Decode the image; close the previous bitmap when the file changes.
  useEffect(() => {
    let cancelled = false;
    let current: ImageBitmap | null = null;
    setBitmap(null);
    setShapes([]);
    setRedo([]);
    setDraft(null);
    setResult(null);
    if (!file) return;
    setLoading(true);
    (async () => {
      try {
        await assertBlobWithinPixelLimit(file, 'mark up');
        const image = await createImageBitmap(file);
        if (cancelled) {
          image.close();
          return;
        }
        try {
          assertWithinPixelLimit(image.width, image.height, 'mark up');
        } catch (caught) {
          image.close();
          throw caught;
        }
        current = image;
        setBitmap(image);
      } catch (caught) {
        if (cancelled) return;
        const reason = caught instanceof Error ? caught.message : '';
        setError(reason.includes('too large') ? reason : 'This image could not be decoded in the browser. Try a PNG, JPEG or WebP version (convert HEIC photos first).');
        setFile(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      current?.close();
    };
  }, [file]);

  useEffect(() => {
    if (sharedLoadedRef.current) return;
    sharedLoadedRef.current = true;
    const id = new URLSearchParams(window.location.search).get(SHARE_QUERY_KEY);
    if (!id) return;
    if (!isValidShareId(id)) {
      setNote('The shared image link is not valid. Choose an image instead.');
      return;
    }
    readSharedInput(id, config.basePath)
      .then((shared) => {
        const image = shared?.files.find((item) => shareFileKind(item) === 'image');
        if (!image) {
          setNote(shared ? 'The shared files did not include an image.' : 'The shared image is no longer available.');
          return;
        }
        setNote(`Loaded ${image.name} from the share sheet.`);
        loadFile(image);
      })
      .catch(() => setNote('The shared image is no longer available.'));
  }, [config.basePath, loadFile]);

  // Redraw the preview whenever the marks change.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !bitmap || !preview) return;
    canvas.width = preview.width;
    canvas.height = preview.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(bitmap, 0, 0, preview.width, preview.height);
    ctx.save();
    ctx.scale(preview.scale, preview.scale);
    drawShapes(ctx, draft ? [...shapes, draft] : shapes, unit);
    ctx.restore();
  }, [bitmap, preview, shapes, draft, unit]);

  const commit = (shape: Shape) => {
    setShapes((list) => [...list, shape]);
    setRedo([]);
    setResult(null);
  };

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const w = bitmap?.width ?? 0;
    const h = bitmap?.height ?? 0;
    if (bounds.width <= 0 || bounds.height <= 0) return { x: 0, y: 0 };
    return {
      x: Math.min(w, Math.max(0, ((event.clientX - bounds.left) / bounds.width) * w)),
      y: Math.min(h, Math.max(0, ((event.clientY - bounds.top) / bounds.height) * h)),
    };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!bitmap || exporting) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    const point = pointFromEvent(event);
    if (tool === 'step') {
      commit({ kind: 'step', color, size, at: point, number: nextStepNumber(shapes) });
      return;
    }
    if (tool === 'text') {
      const value = text.trim().slice(0, MAX_TEXT_LENGTH);
      if (!value) {
        setNote('Type your text first, then tap the image where it should go.');
        textInputRef.current?.focus();
        return;
      }
      commit({ kind: 'text', color, size, at: point, text: value });
      setNote(null);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    if (tool === 'pen' || tool === 'highlight') setDraft({ kind: tool, color, size, points: [point] });
    else setDraft({ kind: tool as 'arrow' | 'rect' | 'ellipse', color, size, from: point, to: point });
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    event.preventDefault();
    const point = pointFromEvent(event);
    setDraft((current) => {
      if (!current) return current;
      if (current.kind === 'pen' || current.kind === 'highlight') {
        const points = addPoint(current.points, point, unit);
        return points === current.points ? current : { ...current, points };
      }
      if (current.kind === 'arrow' || current.kind === 'rect' || current.kind === 'ellipse') return { ...current, to: point };
      return current;
    });
  };

  const finish = (event: ReactPointerEvent<HTMLCanvasElement>, keep: boolean) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const shape = draft;
    setDraft(null);
    if (keep && shape && isMeaningful(shape, unit)) commit(shape);
  };

  const undo = () => {
    const last = shapes[shapes.length - 1];
    if (!last) return;
    setShapes(shapes.slice(0, -1));
    setRedo([...redo, last]);
    setResult(null);
  };

  const redoLast = () => {
    const last = redo[redo.length - 1];
    if (!last) return;
    setRedo(redo.slice(0, -1));
    setShapes([...shapes, last]);
    setResult(null);
  };

  const exportImage = async () => {
    if (!bitmap || !file) return;
    setExporting(true);
    setError(null);
    try {
      const target = fitWithin(bitmap.width, bitmap.height, MAX_CANVAS_PIXELS);
      const canvas = document.createElement('canvas');
      canvas.width = target.width;
      canvas.height = target.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No canvas');
      if (format === 'jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, target.width, target.height);
      }
      ctx.drawImage(bitmap, 0, 0, target.width, target.height);
      ctx.scale(target.scale, target.scale);
      drawShapes(ctx, shapes, unit);
      const blob = await canvasToBlob(canvas, format === 'png' ? 'image/png' : 'image/jpeg', format === 'jpeg' ? 0.92 : undefined);
      canvas.width = 0;
      canvas.height = 0;
      setResult({ blob, name: outputName(file.name, format), width: target.width, height: target.height, downscaled: target.scale < 1 });
    } catch {
      setError('Could not export the image. The browser may have run out of memory; try a smaller image.');
    } finally {
      setExporting(false);
    }
  };

  const outputFile = useMemo(() => (result ? new File([result.blob], result.name, { type: result.blob.type }) : null), [result]);

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'image.png'} label="Download" />
          <ShareButton title="Marked-up image" file={outputFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={() => void exportImage()} disabled={!bitmap || exporting}>
            {exporting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="size-4" aria-hidden="true" />}
            {exporting ? 'Saving…' : 'Save image'}
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        {!bitmap ? (
          <section className="rounded-xl border border-border bg-card p-4">
            <FileDropzone accept="image/*" onFiles={(files) => { if (files[0]) loadFile(files[0]); }} title="Choose a screenshot or photo" hint="PNG, JPEG, WebP, AVIF or GIF up to 25 MB. Nothing is uploaded." icon={<ImagePlus className="size-5" />} />
            {loading ? (
              <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Opening image…</p>
            ) : null}
          </section>
        ) : (
          <section aria-label="Canvas" className="rounded-xl border border-border bg-card p-2 sm:p-3">
            <canvas
              ref={canvasRef}
              aria-label="Image to mark up. Drag to draw; tap to place steps and text."
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={(event) => finish(event, true)}
              onPointerCancel={(event) => finish(event, false)}
              className="block h-auto w-full max-w-full cursor-crosshair touch-none rounded-lg select-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button variant="outline" size="icon" onClick={undo} disabled={shapes.length === 0} aria-label="Undo"><Undo2 className="size-4" aria-hidden="true" /></Button>
              <Button variant="outline" size="icon" onClick={redoLast} disabled={redo.length === 0} aria-label="Redo"><Redo2 className="size-4" aria-hidden="true" /></Button>
              <Button variant="outline" onClick={() => { setShapes([]); setRedo([]); setResult(null); }} disabled={shapes.length === 0}>
                <Trash2 className="size-4" aria-hidden="true" />
                Clear
              </Button>
              <span className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">{file?.name} · {bitmap.width} × {bitmap.height}</span>
              <Button variant="ghost" size="icon" onClick={() => setFile(null)} aria-label="Remove image"><X className="size-4" aria-hidden="true" /></Button>
            </div>
          </section>
        )}
        {error ? <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-3 text-sm text-destructive">{error}</div> : null}
        {note ? <p role="status" className="text-xs text-muted-foreground">{note}</p> : null}
      </div>

      <div className="min-w-0 space-y-4">
        <OutputPanel title="Tools">
          <div className="space-y-4">
            <div role="radiogroup" aria-label="Drawing tool" className="grid grid-cols-4 gap-1.5 sm:grid-cols-7 lg:grid-cols-4">
              {TOOLS.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" role="radio" aria-checked={tool === id} onClick={() => setTool(id)} className={cn('flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl border text-xs font-semibold', tool === id ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:bg-muted')}>
                  <Icon className="size-5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
            {tool === 'text' ? (
              <Field label="Text" htmlFor="ia-text" hint="Type, then tap the image to place it.">
                <Input id="ia-text" ref={textInputRef} value={text} maxLength={MAX_TEXT_LENGTH} onChange={(event) => setText(event.target.value)} placeholder="e.g. Tap here" />
              </Field>
            ) : null}
            <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">
              {COLORS.map((item) => (
                <button key={item.id} type="button" role="radio" aria-checked={color === item.id} aria-label={item.label} onClick={() => setColor(item.id)} className={cn('size-11 rounded-full border-2', color === item.id ? 'border-foreground ring-2 ring-ring ring-offset-2 ring-offset-background' : 'border-border')} style={{ backgroundColor: item.id }} />
              ))}
            </div>
            <Segmented<SizeId> ariaLabel="Size" value={size} onChange={setSize} options={SIZES.map((s) => ({ value: s.id, label: s.label }))} />
          </div>
        </OutputPanel>

        <OutputPanel title="Save">
          {!bitmap ? (
            <EmptyState>Open an image, draw on it, then save a copy as PNG or JPEG.</EmptyState>
          ) : (
            <div className="space-y-3">
              <Segmented<Format> ariaLabel="Format" value={format} onChange={(value) => { setFormat(value); setResult(null); }} options={[{ value: 'png', label: 'PNG (sharp)' }, { value: 'jpeg', label: 'JPEG (smaller)' }]} />
              <Button className="w-full" onClick={() => void exportImage()} disabled={exporting}>
                {exporting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="size-4" aria-hidden="true" />}
                {exporting ? 'Saving…' : 'Save image'}
              </Button>
              {result ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-4 text-center">
                  <p className="font-bold">Image ready</p>
                  <p className="max-w-full truncate text-sm text-muted-foreground">{result.name} · {result.width} × {result.height} · {formatBytes(result.blob.size)}</p>
                  {result.downscaled ? <p className="text-xs text-muted-foreground">Scaled down to fit the browser&apos;s canvas limit.</p> : null}
                  <DownloadButton data={result.blob} filename={result.name} variant="default" label="Download image" />
                </div>
              ) : null}
              <p className="text-xs leading-relaxed text-muted-foreground">Saving re-draws the image, so camera and location metadata are not carried over.</p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
