export type Chain = 'Cardano' | 'Midnight';
export type WalletConnection = {chain:Chain; address:string; network:'Preprod'};

type Dict=Record<string,unknown>;
function object(value:unknown):Dict {
  return typeof value==='object'&&value!==null ? value as Dict : {};
}
function method(target:Dict,name:string):(...args:unknown[])=>Promise<unknown>{
  const fn=target[name];
  if(typeof fn!=='function')throw new Error('Wallet does not support '+name+'.');
  return (...args)=>Promise.resolve(Reflect.apply(fn,target,args));
}
function select(registry:unknown,action:string):Dict{
  const entries=Object.values(object(registry)).map(object).filter(x=>typeof x[action]==='function');
  const wallet=entries.find(x=>typeof x.name==='string'&&x.name.toLowerCase().includes('lace'))??entries[0];
  if(!wallet)throw new Error('Install Lace and unlock your wallet.');
  return wallet;
}

async function cardanoApi(registry:unknown){
  const wallet=select(registry,'enable');
  const api=object(await method(wallet,'enable')({extensions:[{cip:142}]}));
  if(await method(api,'getNetworkId')()!==0)throw new Error('Switch Cardano to Preprod before connecting.');
  const magic=await method(object(api.cip142),'getNetworkMagic')();
  if(magic!==1)throw new Error('Select Cardano Preprod, not Preview.');
  const address=await method(api,'getChangeAddress')();
  if(typeof address!=='string'||!(/^[0-9a-f]{58,}$/i.test(address))||address.length%2!==0||(parseInt(address.slice(0,2),16)&15)!==0)throw new Error('Wallet returned an invalid testnet address.');
  return {api,address:address.toLowerCase()};
}
export async function connectCardano(registry:unknown):Promise<WalletConnection>{const {address}=await cardanoApi(registry);return {chain:'Cardano',address,network:'Preprod'};}
export async function cardanoSigningApi(registry:unknown){
 const {api,address}=await cardanoApi(registry);
 return {address,async signData(message:string){const payload=Array.from(new TextEncoder().encode(message),b=>b.toString(16).padStart(2,'0')).join('');const signature=object(await method(api,'signData')(address,payload));if(typeof signature.key!=='string'||typeof signature.signature!=='string')throw new Error('Invalid data signature.');return {key:signature.key,signature:signature.signature};},async signTx(tx:string){const result=await method(api,'signTx')(tx,true);if(typeof result!=='string'||!(/^[0-9a-f]+$/i.test(result)))throw new Error('Invalid transaction witness.');return result.toLowerCase();}};
}
export async function connectMidnight(registry:unknown):Promise<WalletConnection>{
  const wallet=select(registry,'connect');
  const api=object(await method(wallet,'connect')('preprod'));
  const status=object(await method(api,'getConnectionStatus')());
  if(status.status!=='connected')throw new Error('Midnight wallet is not connected.');
  const {unshieldedAddress}=object(await method(api,'getUnshieldedAddress')());
  if(typeof unshieldedAddress!=='string'||!unshieldedAddress.startsWith('mn_addr_preprod1'))throw new Error('Wallet returned an invalid Midnight Preprod address.');
  return {chain:'Midnight',address:unshieldedAddress,network:'Preprod'};
}
