import { afterEach, describe, expect, it } from 'vitest';
import robots from '@/app/robots';

const KEYS = ['SEARCH_INDEXING', 'BASE_PATH'] as const;
let saved: Record<string, string | undefined> = {};

afterEach(() => {
  for (const key of KEYS) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  saved = {};
});

function resetEnv() {
  saved = {};
  for (const key of KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
}

describe('robots.txt metadata route', () => {
  it('disallows all crawling by default', () => {
    resetEnv();
    expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });

  it('allows crawling when SEARCH_INDEXING is enabled', () => {
    resetEnv();
    process.env.SEARCH_INDEXING = 'on';
    expect(robots()).toEqual({ rules: { userAgent: '*', allow: '/' } });
  });

  it('scopes the allow rule to BASE_PATH when configured', () => {
    resetEnv();
    process.env.SEARCH_INDEXING = 'on';
    process.env.BASE_PATH = '/oneapp/';
    expect(robots()).toEqual({ rules: { userAgent: '*', allow: '/oneapp/' } });
  });
});
