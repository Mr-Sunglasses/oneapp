import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  ConversionCanceledError,
  FlacOutputFormat,
  Input,
  Mp3OutputFormat,
  OggOutputFormat,
  Output,
  UnsupportedInputFormatError,
  canEncodeAudio,
  type AudioCodec,
  type DiscardedTrack,
  type OutputFormat,
} from 'mediabunny';
import { AUDIO_FORMATS, type AudioFormat } from './logic';

export class ExportCanceledError extends Error {
  constructor() {
    super('Conversion canceled.');
    this.name = 'ExportCanceledError';
  }
}

export class ExportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExportError';
  }
}

export type AudioFormatCapabilities = {
  mp3: boolean;
  ogg: boolean;
  flac: boolean;
};

async function canEncode(codec: AudioCodec): Promise<boolean> {
  try {
    return await canEncodeAudio(codec, { numberOfChannels: 2, sampleRate: 48000 });
  } catch {
    return false;
  }
}

/** Runtime capability probe for the compressed formats. WAV never needs this. */
export async function probeAudioFormats(): Promise<AudioFormatCapabilities> {
  const [mp3, ogg, flac] = await Promise.all([canEncode('mp3'), canEncode('opus'), canEncode('flac')]);
  return { mp3, ogg, flac };
}

/**
 * Reads the container-reported duration from metadata without decoding audio
 * samples, so over-long files can be rejected before decodeAudioData runs.
 * Returns null when the format or metadata does not expose a duration.
 */
export async function readAudioDurationFromMetadata(file: Blob): Promise<number | null> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const audioTrack = await input.getPrimaryAudioTrack();
    if (!audioTrack) return null;
    let duration = await input.getDurationFromMetadata([audioTrack], { skipLiveWait: true });
    if (duration === null || !Number.isFinite(duration) || duration <= 0) {
      duration = await audioTrack.getDurationFromMetadata({ skipLiveWait: true });
    }
    if (duration === null || !Number.isFinite(duration) || duration <= 0) return null;
    return duration;
  } catch {
    return null;
  } finally {
    input.dispose();
  }
}

export type CompressedAudioRequest = {
  file: File;
  format: Exclude<AudioFormat, 'wav'>;
  start: number;
  end: number;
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

function createOutputFormat(format: Exclude<AudioFormat, 'wav'>): OutputFormat {
  if (format === 'mp3') return new Mp3OutputFormat();
  if (format === 'ogg') return new OggOutputFormat();
  return new FlacOutputFormat();
}

function failureMessage(
  format: Exclude<AudioFormat, 'wav'>,
  discardedTracks: DiscardedTrack[],
  isValid: boolean,
): string {
  const label = AUDIO_FORMATS[format].label;
  const unwanted = discardedTracks.find((item) => item.reason !== 'discarded_by_user');
  if (unwanted?.reason === 'undecodable_source_codec') {
    return 'This browser could not decode the audio track for conversion. Choose WAV instead.';
  }
  if (unwanted?.reason === 'no_encodable_target_codec' || !isValid) {
    return `This browser cannot encode ${label} audio. Choose WAV instead.`;
  }
  if (unwanted) {
    return `This browser could not convert the audio to ${label}. Choose WAV instead.`;
  }
  return `This browser cannot encode ${label} audio. Choose WAV instead.`;
}

/**
 * Converts the original file's audio to MP3, OGG (Opus) or FLAC using mediabunny
 * and the browser's WebCodecs encoders. WAV is handled separately in pure logic.
 */
export async function exportCompressedAudio(request: CompressedAudioRequest): Promise<{ blob: Blob; mime: string }> {
  throwIfAborted(request.signal);
  const info = AUDIO_FORMATS[request.format];
  const codec = info.codec;
  if (!codec) throw new ExportError('Choose WAV for this export.');
  const input = new Input({ source: new BlobSource(request.file), formats: ALL_FORMATS });
  try {
    const audioTrack = await input.getPrimaryAudioTrack();
    if (!audioTrack) throw new ExportError('This file has no audio track.');
    throwIfAborted(request.signal);

    const format = createOutputFormat(request.format);
    const target = new BufferTarget();
    const output = new Output({ format, target });
    const conversion = await Conversion.init({
      input,
      output,
      trim: { start: request.start, end: request.end },
      video: { discard: true },
      audio: { codec },
      showWarnings: false,
    });
    throwIfAborted(request.signal);

    const unwanted = conversion.discardedTracks.filter((item) => item.reason !== 'discarded_by_user');
    if (!conversion.isValid || unwanted.length > 0) {
      throw new ExportError(failureMessage(request.format, conversion.discardedTracks, conversion.isValid));
    }

    if (request.onProgress) {
      conversion.onProgress = (progress) => {
        request.onProgress?.(Math.max(0, Math.min(1, progress)));
      };
    }

    const onAbort = () => {
      void conversion.cancel().catch(() => {});
    };
    request.signal?.addEventListener('abort', onAbort, { once: true });
    if (request.signal?.aborted) {
      void conversion.cancel().catch(() => {});
      throw new ExportCanceledError();
    }
    try {
      await conversion.execute();
    } finally {
      request.signal?.removeEventListener('abort', onAbort);
    }
    throwIfAborted(request.signal);

    const buffer = target.buffer;
    if (!buffer) throw new ExportError('The conversion finished without producing a file.');
    request.onProgress?.(1);
    return { blob: new Blob([buffer], { type: info.mime }), mime: info.mime };
  } catch (error) {
    if (isCanceled(error, request.signal)) throw new ExportCanceledError();
    if (error instanceof ExportError || error instanceof ExportCanceledError) throw error;
    if (error instanceof UnsupportedInputFormatError) {
      throw new ExportError('This file format is not supported. Choose WAV, MP3, OGG, M4A or FLAC.');
    }
    const name = error instanceof Error ? error.name : '';
    const message = error instanceof Error ? error.message : '';
    if (name === 'NotSupportedError' || /webcodecs|encoder|decoder/i.test(message)) {
      throw new ExportError(`This browser cannot encode ${info.label} audio. Choose WAV instead.`);
    }
    throw new ExportError(`Could not convert the audio to ${info.label} in this browser. Choose WAV instead.`);
  } finally {
    input.dispose();
  }
}
