// Reads a web page (a news article, a blog post) and keeps only its readable text, so the writer can build
// a video from it. Plain code, no AI: the text is shown in the brief before anything is written.
import { HttpError } from './store.ts';

export interface Article { name: string; text: string }

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–',
  laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', iexcl: '¡', iquest: '¿', deg: '°', euro: '€',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', ccedil: 'ç',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü', Ccedil: 'Ç',
  agrave: 'à', egrave: 'è', ograve: 'ò', atilde: 'ã', otilde: 'õ', acirc: 'â', ecirc: 'ê', ocirc: 'ô',
};

export const decode = (s: string) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&([a-z]+);/gi, (m, n) => NAMED[n] ?? m);

const toText = (html: string) => decode(html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t\r\f\v]+/g, ' ').trim();

function articleBody(v: unknown): string | undefined {
  if (Array.isArray(v)) { for (const x of v) { const r = articleBody(x); if (r) return r; } return undefined; }
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.articleBody === 'string' && o.articleBody.trim()) return o.articleBody;
  for (const x of Object.values(o)) { const r = articleBody(x); if (r) return r; }
  return undefined;
}

export function extractArticle(html: string, url: string): Article {
  const meta = (key: string) => {
    const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, 'i'))?.[0];
    return tag?.match(/content=["']([^"']*)["']/i)?.[1];
  };
  const title = toText(meta('og:title') ?? html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  const name = toText(meta('og:site_name') ?? '') || new URL(url).hostname.replace(/^www\./, '');

  // 1. Most news sites publish the full text as structured data for search engines.
  let body = '';
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { const b = articleBody(JSON.parse(m[1])); if (b && b.length > body.length) body = toText(b); } catch { /* broken JSON-LD is common */ }
  }
  // 2. Otherwise the paragraphs inside the page's <article>, or every paragraph, dropping menus and captions.
  if (body.length < 400) {
    const clean = html.replace(/<(script|style|noscript|nav|header|footer|aside|form|figure)\b[\s\S]*?<\/\1>/gi, ' ');
    const scope = clean.match(/<article\b[\s\S]*?<\/article>/gi)?.sort((a, b) => b.length - a.length)[0] ?? clean;
    const paras = [...scope.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => toText(m[1]).replace(/\s+/g, ' ')).filter((p) => p.length >= 40);
    const joined = paras.join('\n\n');
    if (joined.length > body.length) body = joined;
  }
  const text = [title, body.replace(/\n{3,}/g, '\n\n')].filter(Boolean).join('\n\n');
  return { name, text: body ? text : '' };
}

export async function readArticle(link: string): Promise<Article> {
  let url: URL;
  try { url = new URL(link.trim()); } catch { throw new HttpError(400, 'That is not a web address. Paste a link that starts with https://'); }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new HttpError(400, 'Paste a link that starts with https://');
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(20_000),
    });
  } catch { throw new HttpError(502, `Could not reach ${url.hostname}. Check the link, or copy the article text and paste it below.`); }
  if (!res.ok) throw new HttpError(502, `${url.hostname} refused the request (${res.status}). Some sites block automatic reading: copy the article text and paste it below.`);
  if (!/html/i.test(res.headers.get('content-type') ?? '')) throw new HttpError(400, 'That link is not a web page. Copy the text and paste it below.');
  const bytes = new Uint8Array(await res.arrayBuffer()).slice(0, 4_000_000);
  // Pages declare their encoding in the header or a <meta charset>; older Spanish sites still use Latin-1.
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 4000));
  const charset = (res.headers.get('content-type') ?? '').match(/charset=([\w-]+)/i)?.[1] ?? head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8';
  let html: string;
  try { html = new TextDecoder(charset).decode(bytes); } catch { html = new TextDecoder('utf-8').decode(bytes); }
  const article = extractArticle(html, res.url || url.href);
  if (article.text.length < 200) throw new HttpError(422, 'Could not find the article text on that page. It may need a login or load with JavaScript: copy the text and paste it below.');
  return article;
}
