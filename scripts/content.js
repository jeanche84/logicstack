import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parse } from 'yaml';
export const root = fileURLToPath(new URL('../', import.meta.url));
export const config = JSON.parse(await readFile(join(root,'config/site.json'),'utf8'));
export const escapeHTML = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export const jsonForHTML = value => JSON.stringify(value).replaceAll('<', '\\u003c');
export function validHttpURL(value) {
  const url = new URL(value);
  if (!['http:','https:'].includes(url.protocol) || url.username || url.password) throw new Error('Expected an HTTP(S) URL without credentials.');
  return url;
}
export function validateConfig(c = config) {
  for (const key of ['siteName','siteUrl','tagline']) if (typeof c[key] !== 'string' || !c[key].trim()) throw new Error(`site.json: ${key} is required.`);
  const base=validHttpURL(c.siteUrl);
  if (base.search || base.hash) throw new Error('siteUrl cannot have a query string or fragment.');
  if (typeof c.googleVerificationCode !== 'string') throw new Error('googleVerificationCode must be a string.');
  if (typeof c.pinterestVerificationCode !== 'string') throw new Error('pinterestVerificationCode must be a string.');
  if (!c.affiliateLinks || Array.isArray(c.affiliateLinks) || typeof c.affiliateLinks !== 'object') throw new Error('affiliateLinks must be a slug -> URL map.');
  for (const [slug,value] of Object.entries(c.affiliateLinks)) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || typeof value !== 'string') throw new Error(`Invalid affiliate entry: ${slug}`);
    validHttpURL(value);
  }
  if (!c.pinterestBoards || typeof c.pinterestBoards !== 'object') throw new Error('pinterestBoards must map category names to board names.');
  for (const [cat,board] of Object.entries(c.pinterestBoards)) if (!cat.trim() || typeof board !== 'string' || !board.trim()) throw new Error('Empty category or board.');
}
validateConfig();
export function publicURL(path, origin = config.siteUrl) {
  const base = validHttpURL(origin);
  if (base.search || base.hash) throw new Error('Invalid site URL.');
  return new URL(path, base.href.replace(/\/$/, '') + '/').href;
}
export function truncate(text, limit) {
  const chars=Array.from(text);
  return chars.length > limit ? chars.slice(0,limit-1).join('').trimEnd()+'…' : text;
}
export function isoDate(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value) throw new Error(`${label}: use a real YYYY-MM-DD date.`);
  return value;
}
const required=['title','slug','date','category','excerpt','pin_hook','primary_affiliate','secondary_affiliate','verified_date'];
const optional=['updated','pin_takeaway','pin_comparison','keywords'];
export function parseArticle(source, filenameSlug) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(filenameSlug)) throw new Error(`Invalid filename slug: ${filenameSlug}`);
  const match=source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/);
  if (!match) throw new Error(`${filenameSlug}: YAML frontmatter is required.`);
  const meta=parse(match[1]);
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) throw new Error(`${filenameSlug}: frontmatter must be a mapping.`);
  for (const key of required) if (!Object.hasOwn(meta,key)) throw new Error(`${filenameSlug}: missing ${key}.`);
  for (const key of Object.keys(meta)) if (![...required,...optional].includes(key)) throw new Error(`${filenameSlug}: unknown frontmatter key ${key}.`);
  for (const key of ['title','slug','category','excerpt']) if (typeof meta[key] !== 'string' || !meta[key].trim()) throw new Error(`${filenameSlug}: ${key} must be a nonempty string.`);
  if (meta.slug !== filenameSlug) throw new Error(`${filenameSlug}: slug must exactly match the Markdown filename.`);
  for (const key of ['pin_hook','pin_takeaway','pin_comparison']) if (meta[key] !== undefined && typeof meta[key] !== 'string') throw new Error(`${filenameSlug}: ${key} must be a string.`);
  for (const key of ['date','verified_date']) isoDate(meta[key],`${filenameSlug}: ${key}`);
  if (meta.updated) isoDate(meta.updated,`${filenameSlug}: updated`);
  const updated=meta.updated || meta.verified_date;
  if (updated < meta.date) throw new Error(`${filenameSlug}: updated date precedes publication date.`);
  for (const key of ['primary_affiliate','secondary_affiliate']) if (meta[key] !== null && (typeof meta[key] !== 'string' || !Object.hasOwn(config.affiliateLinks,meta[key]))) throw new Error(`${filenameSlug}: unknown ${key} slug ${meta[key]}.`);
  if (meta.keywords !== undefined && (!Array.isArray(meta.keywords) || meta.keywords.some(k => typeof k !== 'string'))) throw new Error(`${filenameSlug}: keywords must be a string array.`);
  if (!Object.hasOwn(config.pinterestBoards,meta.category)) throw new Error(`${filenameSlug}: map category "${meta.category}" in config/site.json pinterestBoards.`);
  if (!match[2].trim()) throw new Error(`${filenameSlug}: article body is empty.`);
  return {...meta,body:match[2].trim(),updated};
}
export async function readArticles(directory=join(root,'content/articles')) {
  const files=(await readdir(directory)).filter(f=>f.endsWith('.md')).sort();
  if (!files.length) throw new Error('No Markdown articles found.');
  const articles=await Promise.all(files.map(async file=>parseArticle(await readFile(join(directory,file),'utf8'),file.slice(0,-3))));
  return articles.sort((a,b)=>b.date.localeCompare(a.date)||a.slug.localeCompare(b.slug));
}
export function verificationTag(c = config) {
  return c.pinterestVerificationCode.trim() ? `<meta name="p:domain_verify" content="${escapeHTML(c.pinterestVerificationCode.trim())}" />` : '';
}

export function googleVerificationTag(c = config) {
  return c.googleVerificationCode.trim() ? `<meta name="google-site-verification" content="${escapeHTML(c.googleVerificationCode.trim())}" />` : '';
}
