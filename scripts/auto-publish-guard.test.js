import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {autoPublish,command} from './auto-publish-guard.js';
const article='---\ntitle: "Example comparison"\npin_hook: "Choose a useful tool"\n---\n<aside class="verdict">Quick Verdict</aside>\n\n| A | B |\n| --- | --- |\n| Fit | Cost |\n\n## One\nText\n\n## Two\nText\n\n## Three\n<a data-affiliate="tool">Explore</a>\n';
function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'logicstack-guard-'));const root=join(dir,'repo'),remote=join(dir,'origin.git');mkdirSync(root);mkdirSync(join(root,'content/articles'),{recursive:true});mkdirSync(join(root,'config'));
 const git=args=>command(root,'git',args,{capture:true});
 git(['init','-b','main']);git(['config','user.name','Guard Test']);git(['config','user.email','guard@example.invalid']);
 writeFileSync(join(root,'config/site.json'),JSON.stringify({siteName:'LogicStack',affiliateLinks:{tool:'https://example.com'},affiliateNames:{tool:'Tool'}}));
 writeFileSync(join(root,'README.md'),'Keep this work safe.\n');git(['add','.']);git(['commit','-m','Base']);
 command(dir,'git',['init','--bare',remote],{capture:true});git(['remote','add','origin',remote]);git(['push','-u','origin','main']);
 return {root,git,head:git(['rev-parse','HEAD']),cleanup:()=>rmSync(dir,{recursive:true,force:true})};
}
const runner=(fail=false)=>{let failures=fail?1:0;return(root,bin,args,opts)=>{
 if(bin==='git')return command(root,bin,args,{capture:true});
 if(failures&&args.join(' ')==='run publish'){failures--;throw new Error('Malformed YAML');}
 return '';
};};
test('failed draft is removed and config restored without moving HEAD',async()=>{
 const f=fixture();try{
  const original=readFileSync(join(f.root,'config/site.json'),'utf8');const c=JSON.parse(original);c.affiliateLinks.new='https://new.example.com';writeFileSync(join(f.root,'config/site.json'),JSON.stringify(c));writeFileSync(join(f.root,'content/articles/new-guide.md'),article);
  await assert.rejects(autoPublish({root:f.root,run:runner(true)}),/Malformed YAML/);
  assert.equal(existsSync(join(f.root,'content/articles/new-guide.md')),false);assert.equal(readFileSync(join(f.root,'config/site.json'),'utf8'),original);assert.equal(f.git(['rev-parse','HEAD']),f.head);assert.equal(f.git(['status','--porcelain']),'');
 }finally{f.cleanup();}
});
test('unrelated changes are never reset or committed',async()=>{
 const f=fixture();try{writeFileSync(join(f.root,'README.md'),'Human edits\n');writeFileSync(join(f.root,'content/articles/new-guide.md'),article);await assert.rejects(autoPublish({root:f.root,run:runner()}),/Unrelated/);assert.equal(readFileSync(join(f.root,'README.md'),'utf8'),'Human edits\n');assert.ok(existsSync(join(f.root,'content/articles/new-guide.md')));}finally{f.cleanup();}
});
test('dry run validates a draft without committing or pushing it',async()=>{
 const f=fixture();try{writeFileSync(join(f.root,'content/articles/new-guide.md'),article);await autoPublish({root:f.root,dryRun:true,run:runner()});assert.equal(f.git(['rev-parse','HEAD']),f.head);assert.ok(existsSync(join(f.root,'content/articles/new-guide.md')));const receipt=JSON.parse(readFileSync(join(f.root,'.git/logicstack-auto-publish-last-run.json')));assert.equal(receipt.dryRun,true);assert.equal(receipt.status,'validated');}finally{f.cleanup();}
});
test('valid draft commits and pushes exactly once to a local test remote',async()=>{
 const f=fixture();try{writeFileSync(join(f.root,'content/articles/new-guide.md'),article);await autoPublish({root:f.root,run:runner()});assert.equal(f.git(['log','-1','--format=%s']).trim(),'chore(auto): publish new comparison article');assert.equal(f.git(['rev-parse','HEAD']),f.git(['rev-parse','origin/main']));assert.equal(f.git(['status','--porcelain']),'');}finally{f.cleanup();}
});
test('scheduled hook length is enforced after compilation',async()=>{
 const f=fixture();try{writeFileSync(join(f.root,'content/articles/new-guide.md'),article.replace('Choose a useful tool','One two three four five six seven eight nine ten eleven twelve'));await assert.rejects(autoPublish({root:f.root,run:runner()}),/1–11 words/);assert.ok(!existsSync(join(f.root,'content/articles/new-guide.md')));}finally{f.cleanup();}
});
