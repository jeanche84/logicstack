import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'csv-parse/sync';
import { config,parseArticle,verificationTag,googleVerificationTag,validateConfig,publicURL,jsonForHTML } from './content.js';
import { renderContent,injectAffiliates } from './html.js';
import { csvCell,manifestRows,pinTree } from './generate-pins.js';
import { load } from 'cheerio';
const metadata={title:'A helpful comparison',slug:'example-guide',date:'2026-12-07',category:'Calendar & Focus',excerpt:'Compare tools with evidence.',pin_hook:'',primary_affiliate:'reclaim',secondary_affiliate:null,verified_date:'2026-12-07'};
const source=m=>'---\n'+Object.entries(m).map(([k,v])=>k+': '+JSON.stringify(v)).join('\n')+'\n---\n\n## Decision\n\nChoose around your workflow.\n';
test('strict frontmatter catches mistakes before publication',()=>{
 assert.equal(parseArticle(source(metadata),'example-guide').updated,'2026-12-07');
 for(const patch of [{slug:'../escape'},{primary_affiliate:'missing'},{date:'2026-02-30'},{category:'Unknown'},{surprise:true},{pin_hook:42}])assert.throws(()=>parseArticle(source({...metadata,...patch}),'example-guide'));
 const missing={...metadata};delete missing.verified_date;assert.throws(()=>parseArticle(source(missing),'example-guide'));
});
test('all affiliate references are injected serverlessly at build time',()=>{
 const $=load(injectAffiliates('<a data-affiliate="reclaim">Try</a>'));
 assert.equal($('a').attr('href'),new URL(config.affiliateLinks.reclaim).href);
 assert.equal($('a').attr('rel'),'nofollow sponsored noopener noreferrer');assert.equal($('a').attr('target'),'_blank');
 assert.throws(()=>injectAffiliates('<a data-affiliate="missing">Broken</a>'));
 assert.throws(()=>injectAffiliates('<div data-affiliate="reclaim"></div>'));
});
test('rendered Markdown gets unique TOC headings and scrollable tables',()=>{
 const {body,toc}=renderContent('## Focus\n\nText.\n\n## Focus\n\n| Tool | Fit |\n| --- | --- |\n| A | Focus |');
 assert.match(body,/id="focus-2"/);assert.match(toc,/#focus-2/);assert.match(body,/class="table-scroll"/);
 for(const s of ['<script>alert(1)</script>','<p onclick="alert(1)">bad</p>','<a href="javascript:alert(1)">bad</a>','# Extra H1'])assert.throws(()=>renderContent(s));
});
test('verification is conditional and HTML-safe; schema resists closing scripts',()=>{
 assert.equal(verificationTag({...config,pinterestVerificationCode:''}),'');
 assert.match(verificationTag({...config,pinterestVerificationCode:'a"<b'}),/a&quot;&lt;b/);
 assert.ok(!jsonForHTML({title:'</script><script>'}).includes('<'));
 assert.equal(publicURL('pins/test.png','https://example.com/repo'),'https://example.com/repo/pins/test.png');
});
test('CSV preserves commas, quotes, newlines, and blocks formula prefixes',()=>{
 const values=['a,"b"\nc','=SUM(1,2)','https://example.com/x'];
 const result=parse(values.map(csvCell).join(','))[0];
 assert.deepEqual(result,[values[0],"'"+values[1],values[2]]);
});
test('manifest produces two rows, hook fallback, valid public URLs and bounded text',()=>{
 const a={...metadata,title:'Long '.repeat(80),excerpt:'Useful '.repeat(160),keywords:['AI calendar']};
 const rows=manifestRows([a]);assert.equal(rows.length,2);assert.equal(rows[1][0],a.excerpt.slice(0,99).trimEnd()+'…');
 for(const row of rows){assert.ok(Array.from(row[0]).length<=100);assert.ok(Array.from(row[4]).length<=500);assert.equal(row[3],'');assert.equal(row[5],publicURL('articles/example-guide.html'));assert.ok(row[1].includes('/pins/example-guide-pin-'));}
 assert.notDeepEqual(pinTree(a,1),pinTree(a,2));
});

test('Google verification is optional, trimmed, escaped, and validated',()=>{
 assert.equal(googleVerificationTag({...config,googleVerificationCode:''}),'');
 assert.equal(googleVerificationTag({...config,googleVerificationCode:'  code  '}),'<meta name="google-site-verification" content="code" />');
 assert.match(googleVerificationTag({...config,googleVerificationCode:'a"<b'}),/a&quot;&lt;b/);
 assert.throws(()=>validateConfig({...config,googleVerificationCode:42}),/googleVerificationCode/);
});
