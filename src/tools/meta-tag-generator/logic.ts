export type MetaInput = {
  title: string;
  description: string;
  url: string;
  image: string;
  siteName: string;
  type: 'website' | 'article' | 'product';
  twitterHandle: string;
  noIndex: boolean;
};

export const DEFAULT_META: MetaInput = {
  title: 'OneApp — essentials toolbox',
  description: 'A self-hosted, mobile-first toolbox of everyday tools.',
  url: 'https://tools.example.com',
  image: 'https://tools.example.com/social-card.png',
  siteName: 'OneApp',
  type: 'website',
  twitterHandle: '',
  noIndex: false,
};

export function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function generateMetaTags(input: MetaInput): string {
  const tags: string[] = [];
  const add = (tag: string) => tags.push(tag);
  if (input.title.trim()) add(`<title>${escapeAttribute(input.title.trim())}</title>`);
  if (input.description.trim()) add(`<meta name="description" content="${escapeAttribute(input.description.trim())}">`);
  if (input.noIndex) add('<meta name="robots" content="noindex, nofollow">');
  else add('<meta name="robots" content="index, follow">');
  if (input.url.trim()) add(`<link rel="canonical" href="${escapeAttribute(input.url.trim())}">`);

  add('');
  if (input.title.trim()) add(`<meta property="og:title" content="${escapeAttribute(input.title.trim())}">`);
  if (input.description.trim()) add(`<meta property="og:description" content="${escapeAttribute(input.description.trim())}">`);
  if (input.url.trim()) add(`<meta property="og:url" content="${escapeAttribute(input.url.trim())}">`);
  if (input.image.trim()) add(`<meta property="og:image" content="${escapeAttribute(input.image.trim())}">`);
  if (input.siteName.trim()) add(`<meta property="og:site_name" content="${escapeAttribute(input.siteName.trim())}">`);
  add(`<meta property="og:type" content="${input.type}">`);

  add('');
  add(`<meta name="twitter:card" content="${input.image.trim() ? 'summary_large_image' : 'summary'}">`);
  if (input.title.trim()) add(`<meta name="twitter:title" content="${escapeAttribute(input.title.trim())}">`);
  if (input.description.trim()) add(`<meta name="twitter:description" content="${escapeAttribute(input.description.trim())}">`);
  if (input.image.trim()) add(`<meta name="twitter:image" content="${escapeAttribute(input.image.trim())}">`);
  if (input.twitterHandle.trim()) add(`<meta name="twitter:site" content="${escapeAttribute(input.twitterHandle.trim().startsWith('@') ? input.twitterHandle.trim() : `@${input.twitterHandle.trim()}`)}">`);
  return tags.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
