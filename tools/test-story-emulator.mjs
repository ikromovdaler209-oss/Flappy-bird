// Runs only against the local Auth and Realtime Database emulators.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const project='demo-high-fly';
function localHost(name) {
  const host=process.env[name];
  assert.match(host||'',/^(localhost|127\.0\.0\.1):\d+$/,name+' must point to the local emulator');
  return 'http://'+host;
}
const auth=localHost('FIREBASE_AUTH_EMULATOR_HOST'),db=localHost('FIREBASE_DATABASE_EMULATOR_HOST');
async function account(){
 const res=await fetch(auth+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:randomUUID()+'@example.test',password:randomUUID(),returnSecureToken:true})});
 assert.equal(res.status,200);return res.json();
}
async function write(path,body,who,expected=200,method='PUT'){
 const url=new URL(db+'/'+path+'.json');url.searchParams.set('ns',project+'-default-rtdb');if(who)url.searchParams.set('auth',who.idToken);
 const r=await fetch(url,{method,body:JSON.stringify(body)});
 if(expected===200)assert.equal(r.status,200,await r.text());else assert([401,403].includes(r.status),path+' '+r.status);
}
const [a,b]=await Promise.all([account(),account()]);
const ts={'.sv':'timestamp'},slot=u=>({uid:u.localId,nick:'Bird',keys:0,skin:0,seenAt:ts,connected:true});
const room='campaignRooms/HFC-ABCDEFGHJKMN',initial={hostUid:a.localId,createdAt:ts,expiresAt:Date.now()+600000,phase:'lobby',authority:'0',slots:{0:slot(a)}};
await write(room,initial,null,403);await write(room,initial,a);
await write(room+'/slots/1',slot(b),b);
const opening={seq:1,at:ts,payload:'{}'};
await write(room+'/state',opening,a,403);
await write(room,{phase:'running',state:opening},a,200,'PATCH');
await write(room+'/slots/0',{...slot(a),connected:false},a);await write(room+'/authority','1',b);
await write(room+'/state',{seq:2,at:ts,payload:'{}'},b);await write(room+'/phase','won',b);
const result={schema:1,completed:1,prologueSeen:true,updatedAt:ts};
await write('campaignProgress/'+a.localId,result,a);await write('campaignProgress/'+a.localId,result,b,403);
console.log('PASS Firebase emulators: create, join, start, snapshot, transfer, complete and owner-only progress');

// Create a race through the existing lobby and check both new snapshot fields.
const code='FBM-ABCD-EFGH', lobby='multiplayerRooms/'+code;
const meta={capacity:3,layout:'LANDSCAPE',map:'CITY',diff:'NORMAL',version:0,createdAt:ts};
const seat=(who,skin,ready=false)=>({uid:who.localId,skin,ready,rev:0,joinedAt:ts});
await write(lobby,{hostUid:a.localId,meta,seatOf:{[a.localId]:'0'},slots:{0:seat(a,0)}},a);
await write(lobby+'/seatOf/'+b.localId,'1',b);
await write(lobby+'/slots/1',seat(b,1),b);
await write(lobby+'/slots/0/ready',true,a);
await write(lobby+'/slots/1/ready',true,b);
const round='multiplayerRounds/'+code+'/r0';
const legacy={status:'ALIVE',tick:0,y:132,vy:0,score:0,elapsedMs:0,lastSeen:ts};
await write(round,{
 meta:{hostUid:a.localId,seed:17,startAt:Date.now()+10500,createdAt:ts,map:'CITY',diff:'NORMAL',layout:'LANDSCAPE',version:0},
 roster:{[a.localId]:true,[b.localId]:true},seats:{0:a.localId,1:b.localId},
 players:{[a.localId]:{...legacy,x:120,dir:1},[b.localId]:legacy}
},a);
const hostState=round+'/players/'+a.localId, guestState=round+'/players/'+b.localId;
await write(hostState,{x:72,dir:-1},a,200,'PATCH');
await write(guestState,{x:168,dir:1},b,200,'PATCH');
await write(hostState,{x:169,dir:-1},a,403,'PATCH');
await write(hostState,{x:110,dir:0},a,403,'PATCH');
await write(hostState,{x:110,dir:-1},b,403,'PATCH');
console.log('PASS Firebase emulators: classic race snapshots support old and new fields, coordinate bounds and owner writes');
