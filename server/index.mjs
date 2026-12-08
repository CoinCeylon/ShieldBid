import {createServer} from 'node:http';
import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync,statSync,createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {createTender,apply,publicView} from './domain.mjs';
import {createAuth} from './auth.mjs';

const data=resolve(process.env.DATA_DIR||'data'),dist=resolve('dist');
mkdirSync(data,{recursive:true});
const auth=createAuth(data,process.env.COOKIE_SECURE==='1');
const file=resolve(data,'tenders.json');
let tenders=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[];
function persist(next){
 writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600});
 renameSync(file+'.tmp',file);tenders=next;
}
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};
const reject=(status,message)=>{throw Object.assign(new Error(message),{status});};
function permit(actor,role){if(actor.role!==role)reject(403,'You do not have permission for this action.');}
async function body(req){
 let result='';for await(const chunk of req){result+=chunk;if(result.length>16384)reject(413,'Request too large.');}
 const v=JSON.parse(result);
 if(!v||typeof v!=='object'||Array.isArray(v))reject(400,'Invalid request.');
 return v;
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/api/health'&&req.method==='GET')return json(res,200,{ok:true,mode:'local-prototype'});
  if(path.startsWith('/api/')){
   const actor=auth.current(req);
   if(req.method==='POST'){
    if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)reject(403,'Origin rejected.');
    if(!req.headers['content-type']?.startsWith('application/json'))reject(415,'JSON required.');
    const input=await body(req);
    if(path==='/api/login')return json(res,200,auth.login(req,input,res));
    if(!actor)reject(401,'Sign in required.');
    if(path==='/api/logout'){auth.logout(req,res);return json(res,200,{ok:true});}
    if(path==='/api/password'){auth.changePassword(actor,input);auth.logout(req,res);return json(res,200,{ok:true});}
    if(path==='/api/accounts'){
     permit(actor,'Authority');
     if(input.role==='Authority')reject(403,'Only the initial authority account is supported.');
     return json(res,201,auth.add(input));
    }
    const next=structuredClone(tenders);
    if(path==='/api/tenders'){
     permit(actor,'Authority');const t=createTender(input);next.unshift(t);persist(next);return json(res,201,publicView(t,Date.now(),actor));
    }
    const match=path.match(/^\/api\/tenders\/([a-f0-9-]+)\/(qualify|review|commit|reveal|finalize|evidence|approve|release)$/);
    if(match){
     const t=next.find(t=>t.id===match[1]);if(!t)reject(404,'Tender not found.');
     const action=match[2];
     if(['qualify','commit','reveal','evidence'].includes(action)){
      permit(actor,'Vendor');input.vendor=actor.username;
     }else permit(actor,action==='approve'?'Verifier':'Authority');
     apply(t,action,input);persist(next);return json(res,200,publicView(t,Date.now(),actor));
    }
   }
   if(!actor)reject(401,'Sign in required.');
   if(req.method==='GET'&&path==='/api/session')return json(res,200,actor);
   if(req.method==='GET'&&path==='/api/accounts'){permit(actor,'Authority');return json(res,200,auth.list());}
   if(req.method==='GET'&&path==='/api/tenders')return json(res,200,tenders.map(t=>publicView(t,Date.now(),actor)));
   return json(res,404,{error:'Not found.'});
  }
  if(req.method!=='GET')return json(res,405,{error:'Method not allowed.'});
  const target=resolve(dist,'.'+decodeURIComponent(path==='/'?'/index.html':path));
  if(!target.startsWith(dist+sep)||!existsSync(target)||!statSync(target).isFile())return json(res,404,{error:'Run npm run build first, or check the URL.'});
  res.writeHead(200,{'Content-Type':types[extname(target)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
  createReadStream(target).pipe(res);
 }catch(error){json(res,error.status||400,{error:error instanceof Error?error.message:'Request failed.'});}
});
server.listen(Number(process.env.PORT||4173),process.env.HOST||'127.0.0.1',()=>console.log('ShieldBid listening on port '+server.address().port));
