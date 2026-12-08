import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import readline from 'node:readline/promises';
import { root } from './affiliate-audit.js';
const run = (cmd,args,capture=false) => {
  const r = spawnSync(cmd,args,{cwd:root,encoding:'utf8',stdio:capture?'pipe':'inherit'});
  if (r.error || r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed${r.stderr ? ': '+r.stderr.trim() : ''}`);
  return (r.stdout || '').trim();
};
try {
  let [slug,url,...extra] = process.argv.slice(2);
  if (extra.length) throw new Error('Usage: npm run set-link -- <slug> <https-url>');
  if ((!slug || !url) && process.stdin.isTTY) {
    const rl = readline.createInterface({input:process.stdin,output:process.stdout});
    try { slug ||= (await rl.question('Tool slug: ')).trim(); url ||= (await rl.question('Approved affiliate URL: ')).trim(); } finally { rl.close(); }
  }
  const file = path.join(root,'config/site.json');
  const config = JSON.parse(fs.readFileSync(file,'utf8'));
  if (!slug || !Object.hasOwn(config.affiliateLinks,slug)) throw new Error('Unknown tool slug; register it in config/site.json first.');
  let parsed; try { parsed = new URL(url); } catch { throw new Error('Supply a valid approved HTTPS affiliate URL.'); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || /TODO|PLACEHOLDER|example\.com/i.test(url)) throw new Error('Use an approved HTTPS affiliate URL without credentials or placeholders.');
  if (run('git',['branch','--show-current'],true) !== 'main') throw new Error('Switch to main first.');
  if (run('git',['status','--porcelain'],true)) throw new Error('Working tree must be clean; commit or stash unrelated work first.');
  run('git',['fetch','origin','main']);
  if (run('git',['rev-parse','HEAD'],true) !== run('git',['rev-parse','origin/main'],true)) throw new Error('Local main must match origin/main; synchronize first.');
  if (config.affiliateLinks[slug] === url) { console.log('Link already configured; no changes.'); process.exit(0); }
  config.affiliateLinks[slug] = url;
  fs.writeFileSync(file,JSON.stringify(config,null,2)+'\n');
  run('npm',['run','publish']);
  run('npm',['test']);
  run('git',['diff','--check']);
  const changed = run('git',['diff','--name-only'],true).split('\n').filter(Boolean);
  if (changed.some(f => f !== 'config/site.json')) throw new Error('Build modified other tracked files; review before committing.');
  run('git',['add','--','config/site.json']);
  run('git',['commit','-m',`chore: update ${slug} affiliate link`]);
  run('git',['push','origin','HEAD:main']);
  console.log('Affiliate link built, tested, committed and pushed to main.');
} catch (e) { console.error(e.message); console.error('Stopped. Any local changes are retained for review; no force push or automatic rollback.'); process.exitCode=1; }
