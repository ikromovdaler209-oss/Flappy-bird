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
async function write(path,body,who,expected=200){
 const url=new URL(db+'/'+path+'.json');url.searchParams.set('ns',project+'-default-rtdb');if(who)url.searchParams.set('auth',who.idToken);
 const r=await fetch(url,{method:'PUT',body:JSON.stringify(body)});
 if(expected===200)assert.equal(r.status,200,await r.text());else assert([401,403].includes(r.status),path+' '+r.status);
}
const [a,b]=await Promise.all([account(),account()]);
const ts={'.sv':'timestamp'},slot=u=>({uid:u.localId,nick:'Bird',keys:0,skin:0,seenAt:ts,connected:true});
const room='campaignRooms/HFC-ABCDEFGHJKMN',initial={hostUid:a.localId,createdAt:ts,expiresAt:Date.now()+600000,phase:'lobby',authority:'0',slots:{0:slot(a)}};
await write(room,initial,null,403);await write(room,initial,a);
await write(room+'/slots/1',slot(b),b);await write(room+'/phase','running',a);
await write(room+'/state',{seq:1,at:ts,payload:'{}'},a);
await write(room+'/slots/0',{...slot(a),connected:false},a);await write(room+'/authority','1',b);
await write(room+'/state',{seq:2,at:ts,payload:'{}'},b);await write(room+'/phase','won',b);
const result={schema:1,completed:1,prologueSeen:true,updatedAt:ts};
await write('campaignProgress/'+a.localId,result,a);await write('campaignProgress/'+a.localId,result,b,403);
console.log('PASS Firebase emulators: create, join, start, snapshot, transfer, complete and owner-only progress');
