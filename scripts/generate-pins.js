import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { root, config, readArticles, publicURL, truncate } from './content.js';
const require = createRequire(import.meta.url);
const W=1000, H=1500;
const h = (type,style,children) => ({type,props:{style,children}});
const div = (style,children) => h('div',{display:'flex',...style},children);
const text = (str,style={}) => div({flexShrink:0,...style},str);
const badge = str => text(str,{backgroundColor:'#059669',color:'#fff',padding:'15px 24px',borderRadius:30,fontSize:23,fontWeight:700,letterSpacing:3,alignSelf:'flex-start'});
// Fixed content budgets + adaptive text sizes keep long titles and hooks inside the canvas.
function headlineSize(s,max,min,budget) { return Math.max(min,Math.min(max,Math.floor(max*Math.sqrt(budget / Math.max(s.length,budget))))); }
export function pinTree(article,variant) {
  const headline = variant === 1 ? truncate(article.title,240) : truncate(article.pin_hook?.trim() || article.excerpt,300);
  const dark = variant === 1;
  const ink = dark ? '#F8FAFC' : '#111827';
  const muted = dark ? '#BFCBDA' : '#475569';
  const size = headlineSize(headline,dark ? 76 : 83,dark ? 48 : 46, dark ? 85 : 75);
  const main = div({flexDirection:'column',flex:1,justifyContent:'center',gap:42},[
    badge(dark ? 'COMPARISON' : article.category.toUpperCase()),
    text(headline,{fontWeight:700,fontSize:size,lineHeight:1.12,letterSpacing:-2,color:ink,overflowWrap:'anywhere'}),
    dark ? div({flexDirection:'column',padding:32,borderLeft:'6px solid #059669',backgroundColor:'#18332F',borderRadius:8,gap:18},[
      text(article.pin_comparison || 'THE KEY TAKEAWAY',{fontSize:article.pin_comparison ? 39 : 22,fontWeight:700,color:'#6EE7B7'}),
      text(truncate(article.pin_takeaway || article.excerpt,145),{fontSize:31,lineHeight:1.4,color:'#F8FAFC'})
    ]) : div({flexDirection:'column',gap:34},[
      text(truncate(article.title,160),{fontSize:29,lineHeight:1.45,color:muted}),
      text('Read Full Breakdown →',{alignSelf:'flex-start',fontSize:29,fontWeight:700,color:'#fff',backgroundColor:'#059669',borderRadius:40,padding:'23px 30px'})
    ])
  ]);
  return div({width:W,height:H,backgroundColor:dark ? '#0F172A' : '#FAFAFA',fontFamily:'Inter',padding:64,flexDirection:'column',borderTop:'14px solid #059669'},[
    div({justifyContent:'space-between',alignItems:'center',borderBottom:`1px solid ${dark ? '#334155' : '#E5E7EB'}`,paddingBottom:30},[
      text(config.siteName,{fontSize:34,fontWeight:700,color:ink}),text('THE SOFTWARE EDIT',{fontSize:17,letterSpacing:3,color:muted})
    ]),
    main,
    div({justifyContent:'space-between',alignItems:'center',borderTop:`1px solid ${dark ? '#334155' : '#E5E7EB'}`,paddingTop:28},[
      text(config.pinterestWatermark || new URL(config.siteUrl).hostname,{fontSize:27,fontWeight:700,color:ink}),text(dark ? 'COMPARE WITH CLARITY' : 'MAKE A BETTER CHOICE',{fontSize:17,letterSpacing:2,color:muted})
    ])
  ]);
}
export function csvCell(value) {
  let s=String(value ?? '');
  // Keep spreadsheet applications from treating author-written text as formulas.
  if (/^\s*[=+@-]/.test(s)) s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
export function manifestRows(articles) {
  return articles.flatMap(a => [1,2].map(variant => {
    const keywords = a.keywords?.length ? a.keywords.join(', ')+'. ' : '';
    const hashtags = ['#AI','#Productivity', '#'+a.category.replace(/[^a-zA-Z0-9]/g,'')].join(' ');
    const description = truncate(`${a.excerpt} ${keywords}`,500-hashtags.length-1).trim()+' '+hashtags;
    return [truncate(variant === 1 ? a.title : a.pin_hook?.trim() || a.excerpt,100),publicURL(`pins/${a.slug}-pin-${variant}.png`),config.pinterestBoards[a.category],'',description,publicURL(`articles/${a.slug}.html`)];
  }));
}
export async function generatePins() {
  const articles=await readArticles();
  const out=join(root,'dist/pins'); await mkdir(out,{recursive:true});
  const fonts=await Promise.all([400,700].map(async weight => ({name:'Inter',weight,style:'normal',data:await readFile(require.resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff`))})));
  const expected = new Set(['pinterest-upload-manifest.csv']);
  for (const a of articles) for (const variant of [1,2]) {
    const svg=await satori(pinTree(a,variant),{width:W,height:H,fonts});
    const png=new Resvg(svg,{fitTo:{mode:'width',value:W}}).render().asPng();
    const name=`${a.slug}-pin-${variant}.png`;expected.add(name);
    await writeFile(join(out,name),png);
    console.log(`Generated dist/pins/${name}`);
  }
  const rows=manifestRows(articles);
  const headers=['Title','Media URL','Pinterest Board','Thumbnail','Description','Link'];
  await writeFile(join(out,'pinterest-upload-manifest.csv'),[headers,...rows].map(row => row.map(csvCell).join(',')).join('\r\n')+'\r\n');
  // Remove only obsolete generated pins, never unrelated assets.
  for (const file of await readdir(out)) if (/-pin-[12]\.png$/.test(file) && !expected.has(file)) await unlink(join(out,file));
  if (new URL(config.siteUrl).hostname === 'example.com') console.warn('Set config/site.json siteUrl to your actual public domain and rebuild before uploading the CSV.');
  console.log(`Generated ${rows.length} Pins and pinterest-upload-manifest.csv. Deploy the site before importing the CSV.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await generatePins();
