import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {createTender,apply,commitment} from '../server/domain.mjs';

const dir=resolve('data/demo'),file=resolve(dir,'tenders.json');
if(existsSync(file))throw new Error('Demo tender data already exists; refusing to overwrite it.');
const accounts=JSON.parse(readFileSync(resolve(dir,'accounts.json'),'utf8'));
if(!['admin','vendor-a','vendor-b','verifier','auditor'].every(username=>accounts.some(a=>a.username===username)))throw new Error('Create the isolated demo accounts before seeding.');
const now=Date.now(),digest=s=>createHash('sha256').update(s).digest('hex');
const plan=[{name:'Equipment delivery',percent:40},{name:'Installation and testing',percent:40},{name:'Handover',percent:20}];
const input={title:'DEMO | District hospital solar installation',description:'Synthetic demonstration procurement for rooftop solar installation and commissioning. No real contract or payment.',category:'Infrastructure',requirements:'Registered electrical contractor; experience in solar installations; provide registration evidence.',budget:12500000,bidSeconds:604800,revealSeconds:86400,plan};
const open=createTender(input,now);
apply(open,'qualify',{vendor:'vendor-a',registration:'DEMO-ENG-001',statement:'Synthetic registration evidence for the demonstration only.',digest:digest('demo electrical registration')},now);
const second=createTender({...input,title:'DEMO | School laboratory equipment',description:'Synthetic supply tender for laboratory equipment and commissioning.',category:'Education',requirements:'Registered supplier with after-sales support.',budget:4500000,plan:[{name:'Delivery',percent:70},{name:'Acceptance',percent:30}]},now);
const old=now-172800000;
const awarded=createTender({...input,title:'DEMO | Community water monitoring system',description:'Synthetic awarded contract with first milestone ready for verification.',category:'Infrastructure',requirements:'Registered engineering contractor.',budget:8000000,bidSeconds:3600,revealSeconds:3600},old);
for(const [vendor,amount,registration] of [['vendor-a',6200000,'DEMO-ENG-001'],['vendor-b',7100000,'DEMO-CON-002']]){
 const nonce=randomBytes(32).toString('hex');
 apply(awarded,'qualify',{vendor,registration,statement:'Synthetic eligibility evidence.',digest:digest(registration)},old+1000);
 apply(awarded,'review',{vendor,decision:'approved',reason:'Demo qualification accepted.'},old+2000);
 apply(awarded,'commit',{vendor,commitment:commitment(awarded.id,vendor,amount,nonce)},old+3000);
 apply(awarded,'reveal',{vendor,amount,nonce},old+3601000);
}
apply(awarded,'finalize',{},old+3602000);
apply(awarded,'evidence',{vendor:'vendor-a',index:0,description:'Synthetic delivery evidence; demo fixture only.',digest:digest('ShieldBid synthetic delivery evidence\n')},old+86400000);
writeFileSync(file,JSON.stringify([open,second,awarded]),{flag:'wx',mode:0o600});
console.log('Created three synthetic tenders in data/demo. No real tender or payment was created.');
