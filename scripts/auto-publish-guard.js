import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, openSync, closeSync, unlinkSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { parse } from 'yaml';
const defaultRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const npm=existsSync(join(dirname(process.execPath),'npm'))?join(dirname(process.execPath),'npm'):'npm';
const childEnv={...process.env,PATH:dirname(process.execPath)+':'+(process.env.PATH||''),GIT_TERMINAL_PROMPT:'0'};
export function command(root,bin,args,{capture=false}={}) {
 const result=spawnSync(bin,args,{cwd:root,env:childEnv,encoding:'utf8',stdio:capture?'pipe':'inherit',timeout:30*60*1000});
 if(result.error||result.status!==0)throw new Error(`${bin} ${args.join(' ')} failed: ${result.error?.message||result.stderr||'exit '+result.status}`);
 return capture?result.stdout:'';
}
function acquireLock(path) {
 try{const fd=openSync(path,'wx',0o600);writeFileSync(fd,JSON.stringify({pid:process.pid}));return()=>{closeSync(fd);unlinkSync(path);};}
 catch(error){
  if(error.code!=='EEXIST')throw error;
  const {pid}=JSON.parse(readFileSync(path,'utf8'));
  try{process.kill(pid,0);}catch(e){if(e.code==='ESRCH'){unlinkSync(path);return acquireLock(path);}throw e;}
  throw new Error('Another publishing guard is running.');
 }
}
export async function autoPublish({root=defaultRoot,dryRun=false,run=command}={}) {
 root=realpathSync(root);
 const git=(args,capture=true)=>run(root,'git',args,{capture});
 if(realpathSync(git(['rev-parse','--show-toplevel']).trim())!==root)throw new Error('Run only from the LogicStack repository root.');
 if(git(['branch','--show-current']).trim()!=='main')throw new Error('Auto-publishing requires main.');
 const gitPath=name=>resolve(root,git(['rev-parse','--git-path',name]).trim());
 dryRun=dryRun||existsSync(gitPath('logicstack-auto-publish-dry-run'));
 const release=acquireLock(gitPath('logicstack-auto-publish.lock'));
 const receipt=data=>writeFileSync(gitPath('logicstack-auto-publish-last-run.json'),JSON.stringify({time:new Date().toISOString(),dryRun,...data},null,2)+'\n',{mode:0o600});
 let phase='preflight';
 let fingerprint;
 const status=()=>git(['status','--porcelain=v1','-z','--untracked-files=all']).split('\0').filter(Boolean).map(line=>({code:line.slice(0,2),path:line.slice(3)}));
 const snapshot=()=>{
  const entries=status();
  return createHash('sha256').update(JSON.stringify(entries)).update(entries.map(e=>existsSync(join(root,e.path))?readFileSync(join(root,e.path)):'deleted').join('\0')).digest('hex');
 };
 try{
  const changes=status();
  for(const e of changes){
   const newArticle=e.code==='??'&&/^content\/articles\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(e.path);
   const configEdit=e.code===' M'&&e.path==='config/site.json';
   if(!newArticle&&!configEdit)throw new Error(`Unrelated, staged, or existing-article edits found: ${e.path}. Preserving them without reset.`);
  }
  const drafts=changes.filter(e=>e.path.startsWith('content/articles/'));
  if(drafts.length!==1&&!(dryRun&&changes.length===0))throw new Error('Expected exactly ONE new article plus optional affiliate configuration edits.');
  if(changes.some(e=>e.path==='config/site.json')){
   const before=JSON.parse(git(['show','HEAD:config/site.json']));
   let after;try{after=JSON.parse(readFileSync(join(root,'config/site.json'),'utf8'));}catch(error){fingerprint=snapshot();phase='validation';throw error;}
   for(const key of new Set([...Object.keys(before),...Object.keys(after)])){
    if(['affiliateLinks','affiliateNames'].includes(key)){
     for(const [slug,value] of Object.entries(before[key]||{}))if(after[key]?.[slug]!==value)throw new Error(`Existing ${key}.${slug} changed; only new tool registrations are allowed.`);
    }else if(JSON.stringify(before[key])!==JSON.stringify(after[key]))throw new Error(`Unexpected config change: ${key}`);
   }
  }
  fingerprint=snapshot();
  phase='validation';
  // Validate the actual project, not just the candidate Markdown.
  run(root,npm,['run','publish']);
  run(root,npm,['test']);
  if(drafts.length){
   const body=readFileSync(join(root,drafts[0].path),'utf8');
   const match=body.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
   if(!match)throw new Error('Missing YAML frontmatter.');
   const meta=parse(match[1]);
   if(typeof meta.pin_hook!=='string'||!meta.pin_hook.trim()||meta.pin_hook.trim().split(/\s+/).length>=12)throw new Error('pin_hook must have 1–11 words.');
   if((match[2].match(/^## /gm)||[]).length!==3)throw new Error('Exactly three Markdown H2 deep-dive sections are required.');
   if(!/<aside\b[^>]*class=["'][^"']*verdict/i.test(match[2])||!/quick verdict/i.test(match[2]))throw new Error('Quick Verdict box missing.');
   if(!/^\s*\|[ :|-]+\|\s*$/m.test(match[2]))throw new Error('Markdown comparison table missing.');
   if(!/<a\b[^>]*data-affiliate=["'][a-z0-9-]+["']/i.test(match[2]))throw new Error('Affiliate CTA missing.');
  }
  if(snapshot()!==fingerprint)throw new Error('Working tree changed during validation; no publishing or rollback performed.');
  git(['diff','--check']);
  if(dryRun){receipt({status:'validated',article:drafts[0]?.path||null,commit:git(['rev-parse','HEAD']).trim()});console.log('DRY RUN PASSED: build, tests, Pins, and article contract validated. No commit, push, rollback, or deployment performed.');return;}
  // Never overwrite remote changes. A rejected push retains the local commit.
  phase='git';
  git(['fetch','origin','main'],false);
  git(['merge-base','--is-ancestor','origin/main','HEAD']);
  git(['add','.'],false);
  git(['commit','-m','chore(auto): publish new comparison article'],false);
  const commit=git(['rev-parse','HEAD']).trim();
  git(['push','origin','main'],false);
  receipt({status:'pushed',commit,article:drafts[0].path});
  // GitHub Pages deploys on push. Keep the linked canonical Vercel site current too.
  if(existsSync(join(root,'.vercel/project.json'))){
   phase='deployment';
   run(root,npm,['exec','--yes','--package=vercel@68.7.0','--','vercel','deploy','--prod','--yes']);
  }
  receipt({status:'published',commit,article:drafts[0].path});
  console.log('PUBLISHED '+drafts[0].path+' at '+commit);
 }catch(error){
  let rolledBack=false;
  if(phase==='validation'&&!dryRun&&fingerprint===snapshot()){
   // The preflight proved these commands can touch only the one draft and new tool registrations.
   git(['checkout','--','.'],false);
   git(['clean','-fd','content/articles/'],false);
   rolledBack=true;
   // Restore the local static preview to the last valid committed sources as well.
   try{run(root,npm,['run','publish']);}catch(rebuild){console.error('Committed-source rebuild also failed: '+rebuild.message);}
  }
  receipt({status:'failed',phase,rolledBack,error:error.message});
  throw error;
 }finally{release();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2);if(args.some(a=>a!=='--dry-run'))throw new Error('Usage: node scripts/auto-publish-guard.js [--dry-run]');
 try{await autoPublish({dryRun:args.includes('--dry-run')});}catch(error){console.error('AUTO-PUBLISH BLOCKED: '+error.message);process.exitCode=1;}
}
