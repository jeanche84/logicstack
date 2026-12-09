import { readFile,readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { load } from 'cheerio';
import { parse } from 'csv-parse/sync';
import { root,config,readArticles,publicURL } from './content.js';
const dist=join(root,'dist'),articles=await readArticles();
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
const read=path=>readFile(join(dist,path),'utf8');
const pages=['index.html','disclosure.html',...articles.map(a=>`articles/${a.slug}.html`)];
const htmls=new Map(await Promise.all(pages.map(async p=>[p,load(await read(p))])));
for(const [path,$] of htmls){
  assert($('title').text().trim(),`${path}: missing title`);
  assert($('meta[name="description"]').attr('content'),`${path}: missing description`);
  assert($('link[rel="canonical"]').attr('href')===publicURL(path==='index.html'?'':path),`${path}: canonical mismatch`);
  const verify=$('meta[name="p:domain_verify"]');
  assert(config.pinterestVerificationCode.trim()?verify.length===1&&verify.attr('content')===config.pinterestVerificationCode.trim():verify.length===0,`${path}: verification metadata mismatch`);
  const googleVerify=$('head meta[name="google-site-verification"]');
  assert(config.googleVerificationCode.trim()?googleVerify.length===1&&googleVerify.attr('content')===config.googleVerificationCode.trim():googleVerify.length===0,`${path}: Google verification metadata mismatch`);
  const ids=new Set();$('[id]').each((_,el)=>{const id=$(el).attr('id');assert(!ids.has(id),`${path}: duplicate ID ${id}`);ids.add(id);});
  $('[data-affiliate]').each((_,el)=>{
    const a=$(el),slug=a.attr('data-affiliate');
    assert(Object.hasOwn(config.affiliateLinks,slug),`${path}: broken affiliate slug ${slug}`);
    assert(a.attr('href')===new URL(config.affiliateLinks[slug]).href,`${path}: affiliate URL mismatch`);
    assert(a.attr('target')==='_blank'&&['nofollow','sponsored','noopener'].every(r=>(a.attr('rel')||'').split(' ').includes(r)),`${path}: affiliate rel or target missing`);
  });
  for(const el of $('a[href],link[href],script[src],img[src]').toArray()){
    const raw=$(el).attr('href')||$(el).attr('src');
    if(!raw||/^(?:https?:|mailto:|tel:)/.test(raw))continue;
    const base=new URL('https://local.invalid/'+path),url=new URL(raw,base);
    assert(url.origin===base.origin,`${path}: unsupported local URL ${raw}`);
    const dest=decodeURIComponent(url.pathname.slice(1));
    if(url.hash){assert(htmls.has(dest),`${path}: unknown anchor page ${dest}`);assert(htmls.get(dest)(`[id]`).toArray().some(n=>htmls.get(dest)(n).attr('id')===decodeURIComponent(url.hash.slice(1))),`${path}: missing anchor ${raw}`);}
    await readFile(join(dist,dest));
  }
}
for(const a of articles){
  const $=htmls.get(`articles/${a.slug}.html`);
  for(const [key,value] of [['og:title',a.title],['og:description',a.excerpt],['og:type','article'],['og:url',publicURL(`articles/${a.slug}.html`)],['article:published_time',a.date+'T00:00:00Z']])assert($(`meta[property="${key}"]`).attr('content')===value,`${a.slug}: bad ${key}`);
  const schema=JSON.parse($('script[type="application/ld+json"]').text());
  assert(schema['@type']==='Article'&&schema.headline===a.title&&schema.publisher.name===config.siteName&&schema.datePublished===a.date+'T00:00:00Z',`${a.slug}: invalid Article schema`);
  assert($('.disclosure').length===1,`${a.slug}: FTC disclosure missing`);
  assert($('meta[property="og:image"]').attr('content')===publicURL(`pins/${a.slug}-pin-1.png`),`${a.slug}: missing Pin OG image`);
  for(const n of [1,2]){
    const png=await readFile(join(dist,`pins/${a.slug}-pin-${n}.png`));
    assert(png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),`${a.slug}: invalid PNG`);
    assert(png.readUInt32BE(16)===1000&&png.readUInt32BE(20)===1500,`${a.slug}: Pin dimensions must be 1000x1500`);
  }
}
const sitemap=load(await read('sitemap.xml'),{xml:true});
assert(sitemap('parsererror').length===0&&sitemap('url').length===pages.length,'Sitemap URL count mismatch');
for(const p of pages)assert(sitemap('loc').toArray().some(n=>sitemap(n).text()===publicURL(p==='index.html'?'':p)),'Missing sitemap URL '+p);
for(const file of (await readdir(join(root,'public'))).filter(f=>/^google[a-z0-9]+\.html$/.test(f))){
  const proof=await read(file);
  assert(proof.trim()===`google-site-verification: ${file}`,`${file}: incorrect verification file content`);
}
const robots=await read('robots.txt');
assert(robots.split(/\r?\n/).some(line=>line.trim()===`Sitemap: ${publicURL('sitemap.xml')}`),'robots.txt must reference the root sitemap');
const rss=load(await read('rss.xml'),{xml:true});assert(rss('rss').attr('version')==='2.0'&&rss('item').length===articles.length,'RSS item count mismatch');
for(const a of articles)assert(rss('item > link').toArray().some(n=>rss(n).text()===publicURL(`articles/${a.slug}.html`)),'Missing RSS article '+a.slug);
const rows=parse(await read('pins/pinterest-upload-manifest.csv'),{columns:true,skip_empty_lines:true,bom:true});
assert(rows.length===articles.length*2,'Pin manifest row count mismatch');
assert(Object.keys(rows[0]).join('|')==='Title|Media URL|Pinterest Board|Thumbnail|Description|Link','CSV header mismatch');
for(const a of articles)for(const n of [1,2]){
  const matches=rows.filter(r=>r['Media URL']===publicURL(`pins/${a.slug}-pin-${n}.png`));assert(matches.length===1,'Missing or duplicate CSV Pin');const r=matches[0];
  assert(r.Link===publicURL(`articles/${a.slug}.html`)&&r['Pinterest Board']===config.pinterestBoards[a.category],'Incorrect CSV destination/board');
  assert(r.Thumbnail===''&&r.Title&&Array.from(r.Title).length<=100&&Array.from(r.Description).length<=500,'CSV fields exceed Pinterest constraints');
}
const pinFiles=(await readdir(join(dist,'pins'))).filter(f=>f.endsWith('.png'));assert(pinFiles.length===articles.length*2,'Unexpected stale Pin images');
console.log(`PASS: ${pages.length} pages, all affiliate references, internal assets and anchors, Article/OG metadata, sitemap, RSS, ${pinFiles.length} PNGs, and ${rows.length} CSV rows.`);
if(new URL(config.siteUrl).hostname==='example.com')console.warn('Production setup needed: set siteUrl before deployment.');
