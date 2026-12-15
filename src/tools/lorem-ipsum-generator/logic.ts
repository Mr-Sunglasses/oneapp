const WORDS = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');

export type LoremOptions = {
  paragraphs: number;
  sentencesPerParagraph: number;
  wordsPerSentence: number;
  startWithLorem: boolean;
  seed?: number;
};

export const DEFAULT_LOREM_OPTIONS: LoremOptions = {
  paragraphs: 3,
  sentencesPerParagraph: 4,
  wordsPerSentence: 12,
  startWithLorem: true,
  seed: 42,
};

function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateLorem(options: LoremOptions = DEFAULT_LOREM_OPTIONS): string {
  const random = mulberry32(options.seed ?? 42);
  const paragraphCount = Math.max(1, Math.min(20, Math.round(options.paragraphs)));
  const sentenceCount = Math.max(1, Math.min(20, Math.round(options.sentencesPerParagraph)));
  const wordCount = Math.max(3, Math.min(40, Math.round(options.wordsPerSentence)));
  const paragraphs: string[] = [];
  for (let p = 0; p < paragraphCount; p += 1) {
    const sentences: string[] = [];
    for (let s = 0; s < sentenceCount; s += 1) {
      const words = Array.from({ length: wordCount }, () => WORDS[Math.floor(random() * WORDS.length)]!);
      if (p === 0 && s === 0 && options.startWithLorem) words.splice(0, 2, 'Lorem', 'ipsum');
      const sentence = words.join(' ');
      sentences.push(sentence.charAt(0).toUpperCase() + sentence.slice(1) + '.');
    }
    paragraphs.push(sentences.join(' '));
  }
  return paragraphs.join('\n\n');
}

export function loremWordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}
