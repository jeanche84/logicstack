import { createServer } from 'node:http';
import { readFile,stat } from 'node:fs/promises';
import { resolve,extname } from 'node:path';
import { root } from './content.js';
const dir=resolve(root,'dist');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.xml':'application/xml','.txt':'text/plain','.csv':'text/csv'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');const path=resolve(dir,'.'+decodeURIComponent(url.pathname));
  if(path!==dir&&!path.startsWith(dir+'/')){res.writeHead(403).end();return;}
  const file=(await stat(path)).isDirectory()?resolve(path,'index.html'):path;
  const body=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(body);
 }catch(_){res.writeHead(404).end('Not found');}
});
server.listen(Number(process.env.PORT||8017),'127.0.0.1',()=>console.log(`LogicStack preview: http://127.0.0.1:${server.address().port}`));
