import { readFile,writeFile,mkdir,readdir,cp,unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { config as c,root,readArticles,escapeHTML as esc,jsonForHTML,publicURL,verificationTag,googleVerificationTag } from './content.js';
import { renderContent,injectAffiliates } from './html.js';
const articles=await readArticles();
const dist=join(root,'dist');
const common={brand:esc(c.siteName),tagline:esc(c.tagline),url:esc(c.siteUrl.replace(/\/$/,'')),pinterestVerification:verificationTag(),googleVerification:googleVerificationTag()};
const substitute=(text,values)=>text.replace(/\{\{(\w+)\}\}/g,(token,key)=>Object.hasOwn(values,key)?values[key]:token);
function finish(text) {
  text=substitute(text,common);
  if (/\{\{\w+\}\}/.test(text)) throw new Error('Unresolved template token.');
  return injectAffiliates(text);
}
await mkdir(join(dist,'articles'),{recursive:true});
const outputs=new Map();
const articleTemplate=await readFile(join(root,'templates/article.html'),'utf8');
for (const a of articles) {
  const {body,toc}=renderContent(a.body);
  const url=publicURL(`articles/${a.slug}.html`),image=publicURL(`pins/${a.slug}-pin-1.png`);
  const schema={'@context':'https://schema.org','@type':'Article',headline:a.title,name:a.title,description:a.excerpt,url,mainEntityOfPage:url,datePublished:a.date+'T00:00:00Z',dateModified:a.updated+'T00:00:00Z',articleSection:a.category,keywords:a.keywords||[],image:[image],author:{'@type':'Organization',name:c.siteName},publisher:{'@type':'Organization',name:c.siteName,url:c.siteUrl}};
  const metadata=`<meta property="article:published_time" content="${esc(schema.datePublished)}"><meta property="article:modified_time" content="${esc(schema.dateModified)}"><meta property="article:author" content="${esc(c.siteName)}"><meta property="article:section" content="${esc(a.category)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="1000"><meta property="og:image:height" content="1500"><meta property="og:image:alt" content="${esc(a.title)}"><script type="application/ld+json">${jsonForHTML(schema)}</script>`;
  const ctas=[a.primary_affiliate,a.secondary_affiliate].filter(Boolean).map(slug=>`<a data-affiliate="${esc(slug)}">Explore ${esc(c.affiliateNames?.[slug] || slug)}</a>`).join('');
  const articleCtas=ctas?`<aside class="verdict"><span class="eyebrow">Take the next step</span><p>Confirm current plans and fit directly with the provider.</p><div class="cta-row">${ctas}</div></aside>`:'';
  outputs.set(`articles/${a.slug}.html`,finish(substitute(articleTemplate,{articleTitle:esc(a.title),category:esc(a.category),excerpt:esc(a.excerpt),updated:esc(a.updated),verifiedDate:esc(a.verified_date),articleUrl:esc(url),articleBody:body,articleToc:toc,articleMetadata:metadata,articleCtas})));
}
const categoryFilters='<div class="filters" role="group" aria-label="Filter guides by category"><button type="button" data-filter="all" aria-pressed="true">All guides</button>'+Object.keys(c.pinterestBoards).map(cat=>`<button type="button" data-filter="${esc(cat)}" aria-pressed="false">${esc(cat)}</button>`).join('')+'</div>';
const articleCards=articles.map(a=>`<article class="card" data-category="${esc(a.category)}"><div class="art" aria-hidden="true"><span class="tile mini">${esc(a.pin_comparison||a.category)}</span></div><div class="card-body"><span class="eyebrow">${esc(a.category)}</span><h3><a href="articles/${a.slug}.html">${esc(a.title)}</a></h3><p>${esc(a.excerpt)}</p><span class="meta">Updated ${esc(a.updated)}</span></div></article>`).join('');
for (const file of ['index.html','disclosure.html'])outputs.set(file,finish(substitute(await readFile(join(root,'templates',file),'utf8'),{categoryFilters,articleCards,articleCount:String(articles.length)})));
// Only write after every article and affiliate reference has compiled successfully.
for(const [path,html] of outputs){await writeFile(join(dist,path),html);console.log('Built dist/'+path);}
for(const file of await readdir(join(dist,'articles')))if(file.endsWith('.html')&&!outputs.has('articles/'+file))await unlink(join(dist,'articles',file));
await cp(join(root,'assets'),join(dist,'assets'),{recursive:true});
await cp(join(root,'public'),dist,{recursive:true});
await writeFile(join(dist,'.nojekyll'),'');
const urls=[{path:'',updated:null},{path:'disclosure.html',updated:null},...articles.map(a=>({path:`articles/${a.slug}.html`,updated:a.updated}))];
await writeFile(join(dist,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(u=>`<url><loc>${esc(publicURL(u.path))}</loc>${u.updated?`<lastmod>${u.updated}</lastmod>`:''}</url>`).join('')+'</urlset>\n');
const rss='<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>'+`<title>${esc(c.siteName)}</title><link>${esc(publicURL(''))}</link><description>${esc(c.tagline)}</description><language>en</language><atom:link href="${esc(publicURL('rss.xml'))}" rel="self" type="application/rss+xml"/>`+articles.map(a=>`<item><title>${esc(a.title)}</title><link>${esc(publicURL(`articles/${a.slug}.html`))}</link><guid isPermaLink="true">${esc(publicURL(`articles/${a.slug}.html`))}</guid><pubDate>${new Date(a.date+'T00:00:00Z').toUTCString()}</pubDate><category>${esc(a.category)}</category><description>${esc(a.excerpt)}</description></item>`).join('')+'</channel></rss>\n';
await writeFile(join(dist,'rss.xml'),rss);
await writeFile(join(dist,'robots.txt'),`User-agent: *\nAllow: /\nSitemap: ${publicURL('sitemap.xml')}\n`);
console.log(`Built ${articles.length} articles, home page, disclosure, sitemap, and RSS in dist/.`);
