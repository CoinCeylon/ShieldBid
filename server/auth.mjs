import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';

const roles=new Set(['Authority','Vendor','Verifier','Auditor']);
const usernamePattern=/^[a-z0-9][a-z0-9._-]{2,39}$/;
const passwordHash=(password,salt)=>scryptSync(password,salt,64).toString('hex');
const publicAccount=({username,role,organization,enabled})=>({username,role,organization,enabled});
export function createAuth(dir,secure=false){
 const file=join(dir,'accounts.json'),bootstrap=join(dir,'bootstrap.txt');
 let accounts=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[];
 const sessions=new Map(), attempts=new Map();
 function save(next){
  writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600});renameSync(file+'.tmp',file);accounts=next;
 }
 function add({username,password,role,organization}){
  if(typeof username!=='string'||!usernamePattern.test(username)||!roles.has(role)||typeof password!=='string'||password.length<12||password.length>128||typeof organization!=='string'||!organization.trim()||organization.length>120)throw new Error('Use a lowercase username (3–40 characters), organization and password (12–128 characters).');
  if(accounts.some(a=>a.username===username))throw new Error('Username already exists.');
  const salt=randomBytes(16).toString('hex'), account={username,role,organization:organization.trim(),enabled:true,salt,hash:passwordHash(password,salt)};
  save([...accounts,account]);return publicAccount(account);
 }
 if(!accounts.length){
  const password=process.env.AUTH_BOOTSTRAP_PASSWORD||randomBytes(24).toString('base64url');
  add({username:'admin',password,role:'Authority',organization:'ShieldBid'});
  if(!process.env.AUTH_BOOTSTRAP_PASSWORD)writeFileSync(bootstrap,'Username: admin\nPassword: '+password+'\nChange this password after first login and remove this file.\n',{mode:0o600});
  console.log('Initial authority account created. Credentials in the configured data directory (or supplied bootstrap environment).');
 }
 function token(req){return req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith('shieldbid_session='))?.slice(18);}
 function cookie(value,age){return 'shieldbid_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':'');}
 function current(req){
  const key=token(req),s=sessions.get(key);
  if(!s||s.expires<Date.now()){if(key)sessions.delete(key);return null;}
  const account=accounts.find(a=>a.username===s.username&&a.enabled);return account?publicAccount(account):null;
 }
 function login(req,input,res){
  const now=Date.now(),ip=req.socket.remoteAddress||'unknown';
  if(attempts.size>1000)for(const [key,val] of attempts)if(val.until<now)attempts.delete(key);
  const attempt=attempts.get(ip);if(attempt&&attempt.until>now&&attempt.count>=20)throw Object.assign(new Error('Too many login attempts. Try again later.'),{status:429});
  const username=typeof input.username==='string'?input.username:'',password=typeof input.password==='string'&&input.password.length<=128?input.password:'';
  const a=accounts.find(a=>a.username===username&&a.enabled);
  const actual=Buffer.from(passwordHash(password,a?.salt||'00000000000000000000000000000000'),'hex'), expected=Buffer.from(a?.hash||'0'.repeat(128),'hex');
  if(!a||!timingSafeEqual(actual,expected)){
   attempts.set(ip,{count:attempt&&attempt.until>now?attempt.count+1:1,until:attempt&&attempt.until>now?attempt.until:now+300000});
   throw Object.assign(new Error('Invalid username or password.'),{status:401});
  }
  attempts.delete(ip);for(const [key,value] of sessions)if(value.expires<now)sessions.delete(key);
  if(sessions.size>=1000)throw Object.assign(new Error('Session limit reached.'),{status:503});
  sessions.delete(token(req));const key=randomBytes(32).toString('base64url');sessions.set(key,{username:a.username,expires:now+28800000});
  res.setHeader('Set-Cookie',cookie(key,28800));return publicAccount(a);
 }
 function logout(req,res){sessions.delete(token(req));res.setHeader('Set-Cookie',cookie('',0));}
 function changePassword(actor,input){
  const a=accounts.find(a=>a.username===actor.username);
  if(typeof input.current!=='string'||input.current.length>128||!timingSafeEqual(Buffer.from(passwordHash(input.current,a.salt),'hex'),Buffer.from(a.hash,'hex')))throw new Error('Current password is incorrect.');
  if(typeof input.password!=='string'||input.password.length<12||input.password.length>128)throw new Error('New password must be 12–128 characters.');
  const salt=randomBytes(16).toString('hex');
  save(accounts.map(x=>x===a?{...x,salt,hash:passwordHash(input.password,salt)}:x));
  for(const [key,value] of sessions)if(value.username===actor.username)sessions.delete(key);
 }
 return {current,login,logout,add,list:()=>accounts.map(publicAccount),changePassword};
}
