import {WebSocket,WebSocketServer} from 'ws';
const token=()=>process.env.MIDNIGHT_BLOCKFROST_PROJECT_ID?.trim();
const upstream=(ws=false)=>{
 const url=new URL(ws?'wss://midnight-preprod.blockfrost.io/api/v0/ws':'https://midnight-preprod.blockfrost.io/api/v0');
 if(!token())throw new Error('Midnight Preprod project token is not configured.');
 url.searchParams.set('project_id',token());return url.href;
};
export function indexerConfigured(){return !!token();}
export function indexerUrls(){return {queryURL:upstream(),subscriptionURL:upstream(true)};}
export async function indexerHttp(req,res){
 const response=await fetch(upstream(),{method:'POST',headers:{'content-type':'application/json'},body:await read(req),signal:AbortSignal.timeout(30000)});
 res.writeHead(response.status,{'content-type':'application/json','cache-control':'no-store'});
 const value=await response.text();res.end(token()?value.replaceAll(token(),'[redacted]'):value);
}
async function read(req){const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>65536)throw new Error('Indexer query too large.');chunks.push(chunk);}return Buffer.concat(chunks);}
export function installIndexerWs(server,auth){
 const wss=new WebSocketServer({noServer:true,maxPayload:1048576});
 server.on('upgrade',(req,socket,head)=>{
  try{if(req.url!=='/api/midnight/ws'||!indexerConfigured()||!auth.current(req)||!req.headers.origin||new URL(req.headers.origin).host!==req.headers.host){socket.destroy();return;}}catch{socket.destroy();return;}
  wss.handleUpgrade(req,socket,head,client=>{
   const remote=new WebSocket(upstream(true),'graphql-transport-ws',{maxPayload:1048576,handshakeTimeout:15000});
   const pending=[];let bytes=0;
   client.on('message',(data,binary)=>{if(remote.readyState===WebSocket.OPEN)remote.send(data,{binary});else if(remote.readyState===WebSocket.CONNECTING){bytes+=data.length;if(bytes>65536){client.close(1009);remote.terminate();return;}pending.push([data,binary]);}});
   remote.on('open',()=>{for(const [data,binary] of pending)remote.send(data,{binary});pending.length=0;});
   remote.on('message',(data,binary)=>{if(client.readyState===WebSocket.OPEN)client.send(data,{binary});});
   remote.on('error',()=>client.close(1011,'Indexer unavailable'));
   remote.on('close',()=>client.close());client.on('close',()=>remote.close());client.on('error',()=>remote.close());
  });
 });
}
