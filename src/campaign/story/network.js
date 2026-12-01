import {sdk,userId,progress} from './bridge.js';
import {validate,copy,presence} from './engine.js';
const alphabet='23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function roomCode(){const bytes=crypto.getRandomValues(new Uint8Array(12));return 'HFC-'+Array.from(bytes,x=>alphabet[x%alphabet.length]).join('');}
export class StoryRoom {
 constructor(onChange,onError){this.changed=onChange;this.error=onError;this.uid=userId();this.slot=-1;this.stops=[];this.room=null;this.offset=0;this.input=0;this.closed=false;this.sending=false;this.connected=false;this.lastSent=0;this.lastInput=-1;this.claiming=false;this.lastSeq=-1;}
 now(){return Date.now()+this.offset;}
 isAuthority(){return this.connected&&this.room?.authority===String(this.slot);}
 async open(code=null){
   if(!this.uid||window.flyingBirdAuth.auth.currentUser.isAnonymous)throw Error('auth');
   this.d=await (window.HighFlyStorySDK||sdk)();if(this.closed)throw Error('closed');const d=this.d;this.db=d.getDatabase(window.flyingBirdAuth.auth.app,window.flyingBirdGetRTDBURL());
   this.code=code?code.trim().toUpperCase():roomCode();if(!/^HFC-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{12}$/.test(this.code))throw Error('code');
   this.path='campaignRooms/'+this.code;this.ref=d.ref(this.db,this.path);
   const player={uid:this.uid,nick:'Player',skin:0,keys:0,connected:true,seenAt:d.serverTimestamp(),prologueSeen:!!progress(this.uid).prologueSeen};
   try{const profile=JSON.parse(localStorage.getItem('flyingBirdProfile')||'{}');player.nick=String(profile.nick||'Player').slice(0,32);player.skin=Math.max(0,Math.min(64,Math.floor(Number(profile.av?.skin)||0)));}catch{}
   if(!code){const offset=await d.get(d.ref(this.db,'.info/serverTimeOffset'));this.offset=Number(offset.val())||0;const now=this.now();const result=await d.runTransaction(this.ref,old=>old?undefined:{hostUid:this.uid,createdAt:d.serverTimestamp(),expiresAt:now+1500000,phase:'lobby',authority:'0',slots:{0:player}});if(!result.committed)throw Error('collision');this.slot=0;}
   else{
     const snap=await d.get(this.ref),room=snap.val();if(!room)throw Error('missing');
     this.slot=room.slots?.[0]?.uid===this.uid?0:room.slots?.[1]?.uid===this.uid?1:-1;
     if(this.slot>=0){if(['won','lost'].includes(room.phase)||room.expiresAt<Date.now())throw Error('finished');if(room.phase==='running'&&Date.now()-room.slots[this.slot].seenAt>30000)throw Error('expired');}
     else{if(room.phase!=='lobby')throw Error('started');const result=await d.runTransaction(d.ref(this.db,this.path+'/slots/1'),old=>old?undefined:player);if(!result.committed)throw Error('full');this.slot=1;}
   }
   if(userId()!==this.uid)throw Error('identity');
   this.own=d.ref(this.db,this.path+'/slots/'+this.slot);
   if(this.closed){await d.update(this.own,{connected:false,keys:0,seenAt:d.serverTimestamp()});throw Error('closed');}
   this.stops.push(d.onValue(d.ref(this.db,'.info/serverTimeOffset'),s=>{this.offset=Number(s.val())||0;}));
   this.stops.push(d.onValue(d.ref(this.db,'.info/connected'),s=>{this.connected=!!s.val();if(this.connected)this.register().catch(this.error);this.changed(this);}));
   this.stops.push(d.onValue(this.ref,s=>{if(this.closed)return;this.room=s.val();if(!this.room){this.error(Error('missing'));return;}this.changed(this);this.tryAuthority();},this.error));
   localStorage.setItem('highFlyStoryRoom:'+this.uid,this.code);
   this.timer=setInterval(()=>this.pulse(),100);return this;
 }
 async register(){
   if(this.closed||userId()!==this.uid)return;
   const d=this.d;
   this.disconnect=d.onDisconnect(this.own);await this.disconnect.update({connected:false,keys:0,seenAt:d.serverTimestamp()});
   if(this.closed){await this.disconnect.cancel();return;}
   await d.update(this.own,{connected:true,keys:0,seenAt:d.serverTimestamp()});
 }
 async pulse(){
   if(this.closed||!this.connected)return;if(userId()!==this.uid){this.close();this.error(Error('identity'));return;}
   if(this.pulsing)return;const now=this.now();if(now-this.lastSent<900&&this.input===this.lastInput)return;
   this.pulsing=true;this.lastSent=now;this.lastInput=this.input;
   try{await this.d.update(this.own,{keys:this.input,connected:true,seenAt:this.d.serverTimestamp()});}catch(e){this.error(e);}finally{this.pulsing=false;}
   this.tryAuthority();
 }
 async tryAuthority(){
   if(this.closed||!this.connected||this.claiming||!this.room||this.room.phase!=='running'||this.isAuthority())return;
   const current=this.room.slots?.[this.room.authority];if(current?.connected&&this.now()-current.seenAt<4500)return;
   this.claiming=true;try{await this.d.runTransaction(this.d.ref(this.db,this.path+'/authority'),old=>old===this.room.authority?String(this.slot):undefined);}catch(e){if(e.code!=='PERMISSION_DENIED')this.error(e);}finally{this.claiming=false;}
 }
 async start(state){
   if(!this.isAuthority()||!this.room.slots?.[1]?.connected||this.room.phase!=='lobby')throw Error('waiting');
   // Leave the lobby retryable if the initial snapshot cannot be saved.
   if(!await this.publish(state,'running'))throw Error('state');
 }
 inputs(){return [0,1].map(i=>{const p=this.room?.slots?.[i];return p?.connected&&this.now()-p.seenAt<4500?p.keys:0;});}
 reconcile(state){for(let i=0;i<2;i++){const p=this.room?.slots?.[i];const live=!!p?.connected&&this.now()-p.seenAt<4500;presence(state,i,live,live?this.now():Math.min(this.now(),(p?.seenAt||this.now())+(p?.connected?4500:0)));if(!live&&state.players[i]?.offlineUntil&&this.now()>state.players[i].offlineUntil){state.players[i].eligible=false;state.players[i].alive=false;}}}
 snapshot(){try{const data=this.room?.state;if(!data||data.payload.length>48000)return null;const s=JSON.parse(data.payload);return validate(s)?s:null;}catch{return null;}}
 async publish(state,phase=null){
   if(this.closed||!this.isAuthority()||this.sending)return false;
   this.sending=true;const seq=Math.max(state.tick,this.lastSeq+1,(this.room?.state?.seq||0)+1);this.lastSeq=seq;
   try{
     const snapshot={seq,at:this.d.serverTimestamp(),payload:JSON.stringify(copy(state))};
     if(phase)await this.d.update(this.ref,{phase,state:snapshot});
     else await this.d.set(this.d.ref(this.db,this.path+'/state'),snapshot);
     return true;
   }catch(e){this.error(e);return false;}finally{this.sending=false;}
 }
 async terminal(state){const ok=await this.publish(state);if(ok)await this.d.set(this.d.ref(this.db,this.path+'/phase'),state.phase);return ok;}
 async close(){if(this.closed)return;this.closed=true;clearInterval(this.timer);this.stops.forEach(stop=>stop());try{if(this.own){await this.d.update(this.own,{connected:false,keys:0,seenAt:this.d.serverTimestamp()});await this.disconnect?.cancel();}}catch{} }
}
