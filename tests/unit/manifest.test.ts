import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';
import { SHARE_FILE_ACCEPT } from '@/lib/share-in';

type ShareTarget = {
  action: string;
  method: string;
  enctype: string;
  params: {
    title?: string;
    text?: string;
    url?: string;
    files?: Array<{ name: string; accept: string[] }>;
  };
};

describe('web app manifest share target', () => {
  it('registers a POST multipart share target with image and PDF files', () => {
    const result = manifest() as unknown as { share_target?: ShareTarget };
    expect(result.share_target).toBeDefined();
    expect(result.share_target?.action).toBe('/share');
    expect(result.share_target?.method).toBe('POST');
    expect(result.share_target?.enctype).toBe('multipart/form-data');
    expect(result.share_target?.params).toMatchObject({ title: 'title', text: 'text', url: 'url' });
    expect(result.share_target?.params.files).toEqual([{ name: 'files', accept: SHARE_FILE_ACCEPT }]);
  });

  it('prefixes the share action with BASE_PATH when configured', () => {
    const previous = process.env.BASE_PATH;
    process.env.BASE_PATH = '/oneapp';
    try {
      const result = manifest() as unknown as { share_target?: ShareTarget; start_url: string };
      expect(result.start_url).toBe('/oneapp/');
      expect(result.share_target?.action).toBe('/oneapp/share');
    } finally {
      if (previous === undefined) delete process.env.BASE_PATH;
      else process.env.BASE_PATH = previous;
    }
  });
});
