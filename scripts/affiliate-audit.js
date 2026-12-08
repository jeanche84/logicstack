import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function classify(value) {
  if (typeof value !== 'string' || /TODO|PLACEHOLDER|YOUR[_-]|example\.com/i.test(value)) return 'placeholder';
  let u; try { u = new URL(value); } catch { return 'invalid URL'; }
  if (!['https:', 'http:'].includes(u.protocol)) return 'invalid URL';
  if ([...u.searchParams.keys()].some(k => /^(ref|referral|affiliate|aff|aff_id|partner|partner_id|via|fpr|irclickid|clickid|r)$/i.test(k)) || /(^|\.)(partnerstack\.com|grsm\.io|sjv\.io|pxf\.io|getrewardful\.com|impact\.com)$/.test(u.hostname)) return null;
  return 'no recognized affiliate tracking (review manually)';
}
export function audit(base = root) {
  const config = JSON.parse(fs.readFileSync(path.join(base, 'config/site.json'), 'utf8'));
  const counts = Object.fromEntries(Object.keys(config.affiliateLinks).map(k => [k, 0]));
  for (const file of fs.readdirSync(path.join(base, 'content/articles')).filter(f => f.endsWith('.md'))) {
    const text = fs.readFileSync(path.join(base, 'content/articles', file), 'utf8');
    const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const meta = fm ? YAML.parse(fm[1]) : {};
    const used = new Set([meta.primary_affiliate, meta.secondary_affiliate]);
    for (const m of text.matchAll(/data-affiliate\s*=\s*["']([^"']+)["']/g)) used.add(m[1]);
    for (const key of used) if (Object.hasOwn(counts, key)) counts[key]++;
  }
  return Object.entries(config.affiliateLinks).map(([slug, url]) => ({slug, url, articles: counts[slug], reason: classify(url), name: config.affiliateNames?.[slug] || slug})).filter(x => x.reason).sort((a,b) => b.articles-a.articles || a.slug.localeCompare(b.slug));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log('Affiliate opportunities — unique article counts; tracking detection is heuristic, not proof of commission eligibility.');
  for (const row of audit()) {
    console.log(`\n${row.slug}: ${row.articles} articles — ${row.reason}\n  Current: ${row.url}`);
    try { const u = new URL(row.url); if (classify(row.url) !== 'placeholder') console.log(`  Suggested program route (unverified): ${u.origin}/affiliates`); } catch {}
    console.log(`  Program discovery: https://marketplace.partnerstack.com/?search=${encodeURIComponent(row.name)}`);
  }
}
