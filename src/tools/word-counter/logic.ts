import { checkTextInputSize, MAX_WORD_COUNTER_BYTES } from '@/lib/input-caps';

export { MAX_WORD_COUNTER_BYTES };

export type WordCounterValidation = { ok: true } | { ok: false; error: string };

export function validateWordCounterInput(text: string): WordCounterValidation {
  const check = checkTextInputSize(text, MAX_WORD_COUNTER_BYTES, 'This text');
  return check.ok ? { ok: true } : { ok: false, error: check.error };
}

export type TextStats = {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  readingSeconds: number;
  speakingSeconds: number;
  longestWordLength: number;
};

const WORDS_PER_MINUTE = 200;
const SPEAKING_WORDS_PER_MINUTE = 130;

function segmentCount(text: string, granularity: 'grapheme' | 'word' | 'sentence', filterWord = false): number {
  if (!text) return 0;
  try {
    const segmenter = new Intl.Segmenter('en', { granularity });
    let count = 0;
    for (const segment of segmenter.segment(text)) {
      if (filterWord && !(segment as Intl.SegmentData & { isWordLike?: boolean }).isWordLike) continue;
      // Sentence segmentation emits whitespace-only segments between paragraphs.
      if (granularity === 'sentence' && segment.segment.trim() === '') continue;
      count += 1;
    }
    return count;
  } catch {
    // Very old engines: conservative fallbacks.
    if (granularity === 'grapheme') return Array.from(text).length;
    if (granularity === 'word') return text.trim() ? text.trim().split(/\s+/).length : 0;
    return text.split(/[.!?]+(?:\s|$)/).filter((part) => part.trim()).length;
  }
}

export function analyzeText(text: string): TextStats {
  const normalized = text.replace(/\r\n?/g, '\n');
  const words = segmentCount(normalized, 'word', true);
  const characters = segmentCount(normalized, 'grapheme');
  const charactersNoSpaces = segmentCount(normalized.replace(/\s/g, ''), 'grapheme');
  const sentences = normalized.trim() ? segmentCount(normalized.trim(), 'sentence') : 0;
  const paragraphs = normalized.trim() ? normalized.trim().split(/\n\s*\n+/).filter((part) => part.trim()).length : 0;
  const lines = normalized === '' ? 0 : normalized.split('\n').length;
  const longestWordLength = (normalized.match(/[\p{L}\p{N}'’-]+/gu) ?? []).reduce(
    (max, word) => Math.max(max, Array.from(word).length),
    0,
  );

  return {
    words,
    characters,
    charactersNoSpaces,
    sentences,
    paragraphs,
    lines,
    readingSeconds: words === 0 ? 0 : Math.ceil((words / WORDS_PER_MINUTE) * 60),
    speakingSeconds: words === 0 ? 0 : Math.ceil((words / SPEAKING_WORDS_PER_MINUTE) * 60),
    longestWordLength,
  };
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) return '0 sec';
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} sec`;
}

export function formatStats(stats: TextStats): string {
  return [
    `Words: ${stats.words}`,
    `Characters: ${stats.characters}`,
    `Characters without spaces: ${stats.charactersNoSpaces}`,
    `Sentences: ${stats.sentences}`,
    `Paragraphs: ${stats.paragraphs}`,
    `Lines: ${stats.lines}`,
    `Reading time: ${formatDuration(stats.readingSeconds)}`,
    `Speaking time: ${formatDuration(stats.speakingSeconds)}`,
  ].join('\n');
}
