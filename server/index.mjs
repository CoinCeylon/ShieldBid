import {createServer} from 'node:http';
import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync,statSync,createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {createTender,apply,publicView} from './domain.mjs';
const data=resolve(process.env.DATA_DIR||'data'), dist=resolve('dist');
mkdirSync(data,{recursive:true});
const file=resolve(data,'tenders.json');
let tenders=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[];
function persist(next){
  writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600});
  renameSync(file+'.tmp',file);
  tenders=next;
}
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};
async function body(req){
  let result='';
  for await(const chunk of req){result+=chunk;if(result.length>16384)throw new Error('Request too large.');}
  const v=JSON.parse(result);
  if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Invalid request.');
  return v;
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/api/health'&&req.method==='GET')return json(res,200,{ok:true,mode:'local-prototype'});
    if(path==='/api/tenders'&&req.method==='GET')return json(res,200,tenders.map(t=>publicView(t)));
    if(req.method==='POST'&&path.startsWith('/api/')){
      if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return json(res,403,{error:'Origin rejected.'});
      if(!req.headers['content-type']?.startsWith('application/json'))return json(res,415,{error:'JSON required.'});
      const input=await body(req), next=structuredClone(tenders);
      if(path==='/api/tenders'){
        const t=createTender(input);next.unshift(t);persist(next);return json(res,201,publicView(t));
      }
      const match=path.match(/^\/api\/tenders\/([a-f0-9-]+)\/(commit|reveal|finalize|approve|release)$/);
      if(match){
        const t=next.find(t=>t.id===match[1]);if(!t)return json(res,404,{error:'Tender not found.'});
        apply(t,match[2],input);persist(next);return json(res,200,publicView(t));
      }
    }
    if(path.startsWith('/api/'))return json(res,404,{error:'Not found.'});
    if(req.method!=='GET')return json(res,405,{error:'Method not allowed.'});
    const target=resolve(dist,'.'+decodeURIComponent(path==='/'?'/index.html':path));
    if(!target.startsWith(dist+sep)||!existsSync(target)||!statSync(target).isFile())return json(res,404,{error:'Run npm run build first, or check the URL.'});
    res.writeHead(200,{'Content-Type':types[extname(target)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});
    createReadStream(target).pipe(res);
  }catch(error){json(res,400,{error:error instanceof Error?error.message:'Request failed.'});}
});
server.listen(Number(process.env.PORT||4173),process.env.HOST||'127.0.0.1',()=>console.log('ShieldBid listening on port '+server.address().port));
