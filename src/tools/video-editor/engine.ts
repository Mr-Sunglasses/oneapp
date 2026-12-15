import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSink,
  Conversion,
  ConversionCanceledError,
  Input,
  Mp4OutputFormat,
  Output,
  UnsupportedInputFormatError,
  WavOutputFormat,
  WebMOutputFormat,
  type DiscardedTrack,
  type OutputFormat,
} from 'mediabunny';
import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import {
  GIF_MIME,
  MAX_GIF_WIDTH,
  gifDimensions,
  gifFramePlan,
  gifFrameTimestamps,
  type GifFps,
  type VideoAction,
  type VideoOutputFormat,
} from './logic';

export class ExportCanceledError extends Error {
  constructor() {
    super('Export canceled.');
    this.name = 'ExportCanceledError';
  }
}

export class ExportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExportError';
  }
}

export type VideoMetadata = {
  duration: number;
  formatName: string;
  width: number;
  height: number;
  videoCodec: string | null;
  audioCodec: string | null;
  audioChannels: number | null;
  audioSampleRate: number | null;
  hasVideo: boolean;
  hasAudio: boolean;
};

export type ExportRequest = {
  file: File;
  action: VideoAction;
  start: number;
  end: number;
  format: VideoOutputFormat;
  mute: boolean;
  reencode: boolean;
  fps: GifFps;
};

export type ExportOutcome = {
  blob: Blob;
  mime: string;
  width: number | null;
  height: number | null;
  frames: number | null;
};

export type ExportOptions = {
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
};

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new ExportCanceledError();
}

function isCanceled(error: unknown, signal?: AbortSignal): boolean {
  return (
    Boolean(signal?.aborted) ||
    error instanceof ExportCanceledError ||
    error instanceof ConversionCanceledError ||
    (error instanceof Error && error.name === 'ConversionCanceledError')
  );
}

function describeDiscardReason(reason: DiscardedTrack['reason']): string {
  switch (reason) {
    case 'undecodable_source_codec':
      return 'this browser cannot decode the track';
    case 'no_encodable_target_codec':
      return 'this browser cannot encode the requested format';
    case 'unknown_source_codec':
      return 'the track uses an unsupported codec';
    case 'unknown_maximum_packet_count':
      return 'the file duration could not be determined';
    case 'cannot_copy':
      return 'the track could not be copied';
    default:
      return 'a track could not be included';
  }
}

function conversionFailureMessage(
  action: VideoAction,
  discardedTracks: DiscardedTrack[],
  isValid: boolean,
): string {
  const unwanted = discardedTracks.find((item) => item.reason !== 'discarded_by_user');
  const reason = unwanted ? describeDiscardReason(unwanted.reason) : !isValid ? 'the requested output is not supported' : '';
  if (action === 'audio') {
    return `Could not extract the audio track: ${reason}. Try another file or browser.`;
  }
  if (action === 'gif') {
    return `Could not create the GIF: ${reason}. Try another video or browser.`;
  }
  return `Could not export the video: ${reason}. Try MP4 in copy mode, or use a Chromium-based browser.`;
}

function conversionError(error: unknown, action: VideoAction, signal?: AbortSignal): ExportCanceledError | ExportError {
  if (isCanceled(error, signal)) return new ExportCanceledError();
  if (error instanceof ExportCanceledError || error instanceof ExportError) return error;
  if (error instanceof UnsupportedInputFormatError) {
    return new ExportError('This file format is not supported. Try MP4, WebM, MOV or MKV.');
  }
  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message : '';
  if (name === 'NotSupportedError' || /webcodecs|encoder|decoder/i.test(message)) {
    return new ExportError(
      action === 'audio'
        ? 'This browser cannot decode or encode the audio track. Try another browser or keep the original file.'
        : 'This browser cannot decode or encode the required codec. Try MP4 in copy mode, or use a Chromium-based browser.',
    );
  }
  return new ExportError(
    action === 'gif'
      ? 'The browser could not decode the video frames for GIF export. Try another video or a shorter clip.'
      : action === 'audio'
        ? 'The browser could not extract the audio track. Try another file or browser.'
        : 'The browser could not process this file with the selected options. Try MP4 in copy mode or a smaller clip.',
  );
}

export async function inspectVideo(file: File): Promise<VideoMetadata> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const format = await input.getFormat();
    const duration = await input.computeDuration();
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new ExportError('This file has no playable duration.');
    }
    if (duration < 0.05) {
      throw new ExportError('This video is too short to edit.');
    }
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack) {
      throw new ExportError('This file has no video track. Choose a video file with a picture.');
    }
    const audioTrack = await input.getPrimaryAudioTrack();
    const width = await videoTrack.getDisplayWidth();
    const height = await videoTrack.getDisplayHeight();
    if (!(width > 0) || !(height > 0)) {
      throw new ExportError('Could not read the video dimensions.');
    }
    const videoCodec = await videoTrack.getCodec();
    const audioCodec = audioTrack ? await audioTrack.getCodec() : null;
    const audioChannels = audioTrack ? await audioTrack.getNumberOfChannels() : null;
    const audioSampleRate = audioTrack ? await audioTrack.getSampleRate() : null;
    return {
      duration,
      formatName: format.name,
      width,
      height,
      videoCodec,
      audioCodec,
      audioChannels,
      audioSampleRate,
      hasVideo: true,
      hasAudio: Boolean(audioTrack),
    };
  } catch (error) {
    if (error instanceof ExportError) throw error;
    if (error instanceof UnsupportedInputFormatError) {
      throw new ExportError('This file format is not supported. Try an MP4, WebM, MOV or MKV video.');
    }
    throw new ExportError('Could not read this video. Try an MP4, WebM, MOV or MKV file.');
  } finally {
    input.dispose();
  }
}

function createOutputFormat(action: VideoAction, format: VideoOutputFormat): OutputFormat {
  if (action === 'audio') return new WavOutputFormat();
  return format === 'webm' ? new WebMOutputFormat() : new Mp4OutputFormat();
}

export async function exportVideo(request: ExportRequest, options: ExportOptions = {}): Promise<ExportOutcome> {
  throwIfAborted(options.signal);
  if (request.action === 'gif') {
    return exportGif(request, options);
  }

  const input = new Input({ source: new BlobSource(request.file), formats: ALL_FORMATS });
  try {
    if (request.action === 'audio') {
      const audioTrack = await input.getPrimaryAudioTrack();
      if (!audioTrack) throw new ExportError('This video has no audio track to extract.');
    } else {
      const videoTrack = await input.getPrimaryVideoTrack();
      if (!videoTrack) throw new ExportError('This file has no video track. Choose a video file with a picture.');
    }
    throwIfAborted(options.signal);

    const format = createOutputFormat(request.action, request.format);
    const target = new BufferTarget();
    const output = new Output({ format, target });

    const conversion = await Conversion.init({
      input,
      output,
      trim: { start: request.start, end: request.end },
      video: request.action === 'audio' ? { discard: true } : undefined,
      audio:
        request.action === 'audio'
          ? { codec: 'pcm-s16' }
          : request.mute
            ? { discard: true }
            : undefined,
      copy: request.action === 'video' && request.reencode ? false : undefined,
      showWarnings: false,
    });
    throwIfAborted(options.signal);

    const unwanted = conversion.discardedTracks.filter((item) => item.reason !== 'discarded_by_user');
    if (!conversion.isValid || unwanted.length > 0) {
      throw new ExportError(conversionFailureMessage(request.action, conversion.discardedTracks, conversion.isValid));
    }

    if (options.onProgress) {
      conversion.onProgress = (progress) => {
        options.onProgress?.(Math.max(0, Math.min(1, progress)));
      };
    }

    const onAbort = () => {
      void conversion.cancel().catch(() => {});
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });
    if (options.signal?.aborted) {
      void conversion.cancel().catch(() => {});
      throw new ExportCanceledError();
    }
    try {
      await conversion.execute();
    } finally {
      options.signal?.removeEventListener('abort', onAbort);
    }
    throwIfAborted(options.signal);

    const buffer = target.buffer;
    if (!buffer) throw new ExportError('The conversion finished without producing a file.');
    options.onProgress?.(1);
    return {
      blob: new Blob([buffer], { type: format.mimeType }),
      mime: format.mimeType,
      width: null,
      height: null,
      frames: null,
    };
  } catch (error) {
    throw conversionError(error, request.action, options.signal);
  } finally {
    input.dispose();
  }
}

async function exportGif(request: ExportRequest, options: ExportOptions): Promise<ExportOutcome> {
  const input = new Input({ source: new BlobSource(request.file), formats: ALL_FORMATS });
  try {
    const plan = gifFramePlan(request.start, request.end, request.fps);
    if (!plan.ok) throw new ExportError(plan.error);
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack) throw new ExportError('This video has no video track to turn into a GIF.');
    const sourceWidth = await videoTrack.getDisplayWidth();
    const sourceHeight = await videoTrack.getDisplayHeight();
    if (!(sourceWidth > 0) || !(sourceHeight > 0)) {
      throw new ExportError('Could not read the video dimensions.');
    }
    const dims = gifDimensions(sourceWidth, sourceHeight, MAX_GIF_WIDTH);
    throwIfAborted(options.signal);

    options.onProgress?.(0);
    const sink = new CanvasSink(videoTrack, {
      width: dims.width,
      height: dims.height,
      fit: 'fill',
      poolSize: 1,
    });
    const timestamps = gifFrameTimestamps(request.start, plan.frameCount, request.fps);
    const gif = GIFEncoder();
    let lastFrame: Uint8ClampedArray | null = null;
    let pending = 0;
    let written = 0;

    const writeFrame = (rgba: Uint8ClampedArray) => {
      const palette = quantize(rgba, 256);
      const indexed = applyPalette(rgba, palette);
      gif.writeFrame(indexed, dims.width, dims.height, { palette, delay: plan.delayMs });
      written += 1;
      options.onProgress?.(Math.min(1, written / plan.frameCount));
    };

    for await (const wrapped of sink.canvasesAtTimestamps(timestamps)) {
      throwIfAborted(options.signal);
      pending += 1;
      if (!wrapped) {
        if (lastFrame) {
          while (pending > 0) {
            writeFrame(lastFrame);
            pending -= 1;
          }
        }
        continue;
      }
      const canvas = wrapped.canvas as HTMLCanvasElement;
      const context = canvas.getContext('2d');
      if (!context) throw new ExportError('The browser could not read video frames.');
      const data = context.getImageData(0, 0, dims.width, dims.height).data;
      lastFrame = data;
      while (pending > 0) {
        writeFrame(data);
        pending -= 1;
      }
    }

    if (lastFrame) {
      while (pending > 0) {
        writeFrame(lastFrame);
        pending -= 1;
      }
      while (written < plan.frameCount) {
        writeFrame(lastFrame);
      }
    }
    if (written === 0) {
      throw new ExportError('No video frames could be decoded for the GIF. Try another video.');
    }
    throwIfAborted(options.signal);

    gif.finish();
    const bytes = gif.bytes();
    options.onProgress?.(1);
    return {
      blob: new Blob([new Uint8Array(bytes)], { type: GIF_MIME }),
      mime: GIF_MIME,
      width: dims.width,
      height: dims.height,
      frames: written,
    };
  } catch (error) {
    throw conversionError(error, 'gif', options.signal);
  } finally {
    input.dispose();
  }
}
