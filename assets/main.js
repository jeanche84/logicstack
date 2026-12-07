(() => {
 const toggle=document.querySelector('[data-theme-toggle]');
 const isDark=()=>document.documentElement.dataset.theme==='dark'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme: dark)').matches);
 const label=()=>{toggle.textContent=isDark()?'Light mode':'Dark mode';toggle.setAttribute('aria-pressed',String(isDark()));};
 if(toggle){label();toggle.addEventListener('click',()=>{document.documentElement.dataset.theme=isDark()?'light':'dark';try{localStorage.setItem('logicstack-theme',document.documentElement.dataset.theme);}catch(_){}label();});}
 const buttons=[...document.querySelectorAll('[data-filter]')];
 const search=document.querySelector('[data-search]');
 let category='all';
 const normalize=s=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function update(){
   const terms=normalize(search?.value.trim()||'').split(/\s+/).filter(Boolean);let count=0;
   document.querySelectorAll('.card[data-category]').forEach(card=>{
     const content=normalize(card.textContent);
     card.hidden=!(category==='all'||card.dataset.category===category)||!terms.every(term=>content.includes(term));
     if(!card.hidden)count++;
   });
   const counter=document.querySelector('[data-count]');if(counter)counter.textContent=count+(count===1?' guide':' guides');
   const empty=document.querySelector('[data-empty]');if(empty)empty.hidden=count!==0;
 }
 buttons.forEach(b=>b.addEventListener('click',()=>{category=b.dataset.filter;buttons.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));update();}));
 search?.addEventListener('input',update);
 if('IntersectionObserver' in window){
   const links=[...document.querySelectorAll('.toc a')];
   const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting)links.forEach(a=>{if(a.hash==='#'+e.target.id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});}),{rootMargin:'-10% 0px -65% 0px'});
   document.querySelectorAll('article section[id],article h2[id]').forEach(s=>observer.observe(s));
 }
})();
