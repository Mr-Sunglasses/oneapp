import { ZxcvbnFactory, type ZxcvbnResult } from '@zxcvbn-ts/core';
import { adjacencyGraphs, dictionary } from '@zxcvbn-ts/language-common';
import { translations } from '@zxcvbn-ts/language-en';

const zxcvbn = new ZxcvbnFactory({ graphs: adjacencyGraphs, dictionary, translations });

export const MAX_PASSWORD_LENGTH = 1000;

export type StrengthEstimate = {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  crackTime: string;
  guessesLog10: number;
  warning: string | null;
  suggestions: string[];
  truncated: boolean;
};

const LABELS = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'] as const;

export function estimatePasswordStrength(password: string): StrengthEstimate | null {
  if (!password) return null;
  const truncated = password.length > MAX_PASSWORD_LENGTH;
  const analysed = truncated ? password.slice(0, MAX_PASSWORD_LENGTH) : password;
  const result: ZxcvbnResult = zxcvbn.check(analysed);
  return {
    score: result.score,
    label: LABELS[result.score] ?? 'Unknown',
    crackTime: result.crackTimes.offlineSlowHashingXPerSecond.display,
    guessesLog10: result.guessesLog10,
    warning: result.feedback.warning || null,
    suggestions: result.feedback.suggestions,
    truncated,
  };
}
