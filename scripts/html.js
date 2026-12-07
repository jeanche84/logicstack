import { load } from 'cheerio';
import { marked } from 'marked';
import { config, escapeHTML as esc, validHttpURL } from './content.js';
export function renderContent(markdown) {
  const $=load(marked.parse(markdown),{},false);
  if ($('script,style,iframe,object,embed,form,input,button,link,meta,base').length) throw new Error('Article body contains disallowed active HTML.');
  if ($('h1').length) throw new Error('Do not add H1 to article bodies; title is generated.');
  $('*').each((_,el)=>{
    for (const [key,value] of Object.entries(el.attribs || {})) {
      if (/^on/i.test(key) || key === 'srcdoc') throw new Error('Inline event handlers are not allowed.');
      if (['href','src'].includes(key) && /^\s*(?:javascript|data|vbscript):/i.test(value)) throw new Error('Unsafe article URL.');
    }
  });
  const ids=new Set();
  $('[id]').each((_,el)=>{const id=$(el).attr('id');if(ids.has(id))throw new Error('Duplicate section ID: '+id);ids.add(id);});
  const toc=[];
  $('h2,h3').each((_,el)=>{
    const heading=$(el);if(heading.closest('aside').length)return;
    let id=heading.attr('id') || (heading.parent().is('section') ? heading.parent().attr('id') : null);
    if (!id) {
      const base=heading.text().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'section';
      id=base;let i=2;while(ids.has(id))id=base+'-'+i++;ids.add(id);heading.attr('id',id);
    }
    if (el.tagName==='h2')toc.push(`<a href="#${esc(id)}">${esc(heading.text())}</a>`);
  });
  $('table').each((_,el)=>{
    if (!$(el).parent().hasClass('table-scroll'))$(el).wrap('<div class="table-scroll" tabindex="0" role="region" aria-label="Comparison table, scroll horizontally"></div>');
  });
  return {body:$.html(),toc:toc.join('')};
}
export function injectAffiliates(html) {
  const $=load(html);
  $('[data-affiliate]').each((_,el)=>{
    if(el.tagName!=='a')throw new Error('data-affiliate must be on an anchor.');
    const slug=$(el).attr('data-affiliate');
    if(!Object.hasOwn(config.affiliateLinks,slug))throw new Error('Unknown affiliate slug: '+slug);
    const url=validHttpURL(config.affiliateLinks[slug]);
    $(el).attr({href:url.href,rel:'nofollow sponsored noopener noreferrer',target:'_blank'});
  });
  $('a[target="_blank"]').each((_,el)=>{
    const rel=new Set(($(el).attr('rel')||'').split(/\s+/).filter(Boolean));rel.add('noopener');rel.add('noreferrer');$(el).attr('rel',[...rel].join(' '));
  });
  return $.html();
}
