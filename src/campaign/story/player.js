import {fresh,step,obstacles,hazard,node,eligibleWinners,SCENES,STEP,WIDTH,HEIGHT,clamp} from './engine.js';
import {text,scenes} from './text.js';
import {paintPipe,paintScene,paintShard} from './art.js';
// Reuse the parent's authenticated Firebase app and wallet bridge, never initialize a second account.
const parentBridge=await parentImport();
async function parentImport(){if(parent===window||parent.location.origin!==location.origin)throw Error('Open from High Fly campaign');return parent.HighFlyStoryBridge;}
import {StoryRoom} from './network.js';
const $=id=>document.getElementById(id),query=new URLSearchParams(location.search),lang=query.get('lang')||'EN',mode=query.get('mode')==='coop'?'coop':'solo',t=k=>text(lang,k);
// Network helpers refer to this window; point only at the existing parent account services.
if(!parentBridge)throw Error('Campaign bridge unavailable');
window.HighFlyStorySDK=parentBridge.sdk;window.flyingBirdAuth=parent.flyingBirdAuth;window.flyingBirdGetRTDBURL=parent.flyingBirdGetRTDBURL;
const uid=parentBridge.userId(),canvas=$('world'),ctx=canvas.getContext('2d'),keys=new Set(),pointers=new Map();
let state=null,previous=null,net=null,runId=null,slot=0,acc=0,last=0,camera=0,paused=false,done=false,saving=false,saved=false,closed=false,frameMark='',nextTimer=0,terminalBusy=false,publishAt=0,lastRoomSeq=-1,sceneMarked=false,oldAuthority=false,errorText='',receivedAt=0,renderAt=0,cameraAt=0;const wingRender=[0,0];
let sceneAt=0,starting=false,paintPhase='';
const mobile=matchMedia('(pointer:coarse)').matches;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||parent.flyingBirdTrainingSettings?.().reducedMotion;
const map={KeyA:1,ArrowLeft:1,KeyD:2,ArrowRight:2,KeyW:4,Space:4,ArrowUp:4,KeyS:8,ArrowDown:8};
const input=()=>{let n=0;for(const key of keys)n|=map[key]||0;for(const n2 of pointers.values())n|=n2;if(performance.now()<nextTimer)n|=16;return n;};
function clear(){keys.clear();pointers.clear();nextTimer=0;document.querySelectorAll('[data-input]').forEach(b=>b.classList.remove('held'));if(net)net.input=0;}
function error(e){errorText=t('error')+' '+String(e?.code||e?.message||'').slice(0,90);$('netError').textContent=errorText;}
for(const [id,k] of Object.entries({title:'title',lobbyTitle:'title',pause:'pause',exit:'back',rotateExit:'back',rotateText:'rotate',rotateHint:mode==='coop'?'coopPause':'pause',soloStart:'start',replayIntro:'replay',create:'create',join:'join',restore:'restore',coopStart:'start',continue:'next',again:'retry',save:'pending',controls:'controls'}))$(id).textContent=t(k);
$('code').placeholder=t('code');$('code').setAttribute('aria-label',t('code'));$('hint').textContent=t(mobile?'touch':mode==='coop'?'movement':'controls');document.documentElement.lang=({RU:'ru',EN:'en',ZH:'zh',ES:'es',PT:'pt'})[lang]||'en';document.title='High Fly — '+t('title');
$('create').hidden=mode!=='coop';$('joinForm').hidden=mode!=='coop';$('soloStart').hidden=mode!=='solo';
$('pause').hidden=true;$('replayIntro').hidden=mode!=='solo'||!parentBridge.progress(uid).prologueSeen;$('controls').textContent=t(mode==='coop'?'movement':'controls');
for(const button of document.querySelectorAll('[data-input]'))button.setAttribute('aria-label',t({1:'left',2:'right',4:'up',8:'down'}[button.dataset.input]));
let ticket=null;try{if(uid)ticket=localStorage.getItem('highFlyStoryRoom:'+uid);}catch{}if(mode==='coop'&&ticket){$('restore').hidden=false;$('restore').onclick=()=>connect(ticket);}
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);canvas.width=Math.max(1,r.width*d);canvas.height=Math.max(1,r.height*d);if(innerHeight>innerWidth){clear();if(mode==='solo'&&state&&!done)paused=true;}}
function renderSnapshot(s){return {phase:s.phase,players:s.players.map(({x,y})=>({x,y}))};}
function startSolo(replay=false){clear();state=fresh(1,!replay&&!!parentBridge.progress(uid).prologueSeen);previous=renderSnapshot(state);runId='SOLO-'+crypto.randomUUID();slot=0;acc=0;last=performance.now();camera=0;done=false;saved=false;paused=false;frameMark='';sceneMarked=false;terminalBusy=false;errorText='';$('netError').textContent='';$('lobby').hidden=true;$('again').hidden=true;$('save').hidden=true;}
async function connect(code=null){
 if(net)return;
 errorText='';$('netError').textContent='';
 const buttons=['create','join','restore'].map($);
 buttons.forEach(button=>button.disabled=true);
 const n=new StoryRoom(changed,error);net=n;
 try{
   await n.open(code);if(closed)return;
   slot=n.slot;runId=n.code;
   $('roomCode').textContent=t('code')+' · '+n.code;
   $('restore').hidden=true;$('joinForm').hidden=true;$('create').hidden=true;
   changed(n);
 }catch(e){if(!closed)error(e);await n.close();net=null;buttons.forEach(button=>button.disabled=false);}
}
function changed(n){if(closed||!n.room)return;
 $('coopStart').hidden=n.slot!==0||n.room.phase!=='lobby';$('coopStart').disabled=starting||!n.connected||!n.room.slots?.[1]?.connected;
 if(n.slot<0)return;
 slot=n.slot;runId=n.code;
 if(n.room.phase==='lobby'){
   if(starting&&state){state=null;previous=null;lastRoomSeq=-1;frameMark='';$('dialog').hidden=true;}
   $('lobby').hidden=false;$('hint').textContent=t('waiting');return;
 }
 const authoritative=n.isAuthority(),remote=n.snapshot();
 if(remote&&(!state||!authoritative||!oldAuthority)&&n.room.state.seq>lastRoomSeq){previous=renderSnapshot(state||remote);state=remote;lastRoomSeq=n.room.state.seq;receivedAt=performance.now();}
 oldAuthority=authoritative;
 if(state){$('lobby').hidden=true;if(['won','lost'].includes(n.room.phase)&&!terminalBusy)finishUI();}
}
$('soloStart').onclick=()=>startSolo();
$('replayIntro').onclick=()=>startSolo(true);
$('create').onclick=()=>connect();
$('joinForm').onsubmit=e=>{e.preventDefault();const code=$('code').value.trim();if(code)connect(code);};
$('coopStart').onclick=async()=>{
 if(!net||starting||$('coopStart').disabled)return;
 const room=net;
 starting=true;$('coopStart').disabled=true;
 try{await room.start(fresh(2,[0,1].every(i=>room.room.slots?.[i]?.prologueSeen===true)));}
 catch(e){if(!closed)error(e);}
 finally{starting=false;if(net===room)changed(room);}
};
function next(){
 if(!state||done)return;
 if(paused){paused=false;last=performance.now();acc=0;clear();return;}
 if(SCENES[state.phase]&&!state.players[slot]?.next)nextTimer=performance.now()+900;
}
$('continue').onclick=next;
$('pause').onclick=()=>{if(mode==='solo'&&state&&!done){clear();paused=!paused;acc=0;last=performance.now();}};
$('again').onclick=async()=>{
 if(saving||starting)return;
 clear();$('again').disabled=true;
 try{
   if(mode==='solo'){startSolo();return;}
   await net?.close();
   net=null;state=null;previous=null;done=false;saved=false;terminalBusy=false;oldAuthority=false;lastRoomSeq=-1;frameMark='';sceneMarked=false;errorText='';
   $('dialog').hidden=true;$('lobby').hidden=false;$('create').hidden=false;$('joinForm').hidden=false;
   $('create').disabled=false;$('join').disabled=false;$('coopStart').hidden=true;$('roomCode').textContent='';$('netError').textContent='';
   $('hint').textContent=t(mobile?'touch':'movement');
 }finally{$('again').disabled=false;}
};
async function save(){if(saving||saved||!state||state.phase!=='won'||!eligibleWinners(state).includes(slot))return;saving=true;$('again').disabled=true;$('save').disabled=true;try{const amount=await parentBridge.finish(runId,uid);saved=true;$('save').hidden=true;$('dialogText').textContent=t('saved')+(amount?' · +'+amount+' '+t('coins'):'');}catch(e){$('save').hidden=false;$('dialogText').textContent=t('pending');error(e);}finally{saving=false;$('again').disabled=false;$('save').disabled=false;}}
$('save').onclick=save;
function finishUI(){if(done||!state)return;done=true;clear();$('dialog').hidden=false;$('dialogTitle').textContent=t(state.phase==='won'?'win':'lost');$('continue').hidden=true;$('again').hidden=false;$('dialogText').textContent='';$('sceneArt').hidden=true;$('dialog').classList.remove('cinematic');$('subtitle').textContent='';if(state.phase==='won'){if(eligibleWinners(state).includes(slot))save();else $('dialogText').textContent=t('excluded');}}
async function exit(){if(closed)return;closed=true;clear();net?.close();parent.postMessage({type:'highfly:close-story'},location.origin);}
$('exit').onclick=exit;$('rotateExit').onclick=exit;addEventListener('pagehide',()=>net?.close());
addEventListener('keydown',e=>{
 if(innerHeight>innerWidth||e.target.closest?.('input,textarea,[contenteditable=true]')||e.ctrlKey||e.metaKey||e.altKey)return;
 const onButton=e.target.closest?.('button');
 if(e.code==='Escape'&&!e.repeat&&mode==='solo'){$('pause').click();return;}
 if(onButton&&(e.code==='Space'||e.code==='Enter'))return;
 if((e.code==='Enter'||e.code==='Space')&&(paused||SCENES[state?.phase])){
   e.preventDefault();if(!e.repeat)next();return;
 }
 if(map[e.code]&&!paused&&state?.players[slot]?.alive&&!done){e.preventDefault();keys.add(e.code);}
});
addEventListener('keyup',e=>keys.delete(e.code));
for(const b of document.querySelectorAll('[data-input]')){b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,Number(b.dataset.input));b.classList.add('held');};const release=e=>{pointers.delete(e.pointerId);b.classList.remove('held');};b.onpointerup=release;b.onpointercancel=release;b.onlostpointercapture=release;}
addEventListener('blur',()=>{clear();if(mode==='solo'&&state&&!done)paused=true;});document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();if(mode==='solo'&&state&&!done)paused=true;}});addEventListener('resize',resize);
const worldContext=ctx;
function bird(p,x,y,skin=null,ctx=worldContext){ctx.save();ctx.translate(x,y);ctx.scale(p.dir,1);const wing=Math.sin(p.wingPhase)*(reduced?(.8+1.2*p.wingPower):(1.2+1.8*p.wingPower));let drawn=false;try{drawn=parent.flyingBirdTrainingArt(ctx,wing,state?.elapsed||0,skin);}catch{}if(!drawn){ctx.fillStyle='#ffd23f';ctx.fillRect(-12,-9,24,18);ctx.fillStyle='#ff871b';ctx.fillRect(-8,-2+wing,12,6);ctx.fillStyle='#fff';ctx.fillRect(5,-6,5,5);}ctx.restore();}
function city(night,pipes){
 try{if(parent.flyingBirdStoryBackdrop?.(ctx,!night,state?.elapsed||0,camera,pipes))return;}catch{}
 const gradient=ctx.createLinearGradient(0,0,0,HEIGHT);
 gradient.addColorStop(0,night?'#11142c':'#4d94d4');gradient.addColorStop(1,night?'#614268':'#c9e4e8');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,WIDTH,HEIGHT);
 ctx.fillStyle=night?'#e4e3c8':'#ffe4a0';ctx.beginPath();ctx.arc(760,85,28,0,7);ctx.fill();
 for(let i=-1;i<15;i++){
   const x=i*86-(camera*.2%86),h=85+(i*31+110)%95;
   ctx.fillStyle=night?'#252741':'#7695b2';ctx.fillRect(x,HEIGHT-h,65,h);
   ctx.fillStyle=night?'#d4ad6c':'#cde4e4';
   for(let j=0;j<3;j++)ctx.fillRect(x+12+j*15,HEIGHT-h+20,5,9);
 }
 for(const pipe of pipes){
   const x=pipe.x-camera;
   if(x+pipe.w>0&&x<WIDTH)paintPipe(ctx,x,pipe,HEIGHT-12);
 }
 ctx.fillStyle='#383c43';ctx.fillRect(0,HEIGHT-12,WIDTH,12);
}
function sceneArt() {
 const g=$('sceneArt').getContext('2d');
 const palette=parent.flyingBirdFriendSkinPalette||[];
 const byName=name=>{const i=palette.findIndex(s=>s.name===name);return i>=0?i:null;};
 const skins={player:null,lyra:2,rook:byName('ROYAL RAVEN'),owl:byName('ARCTIC OWL')};
 paintScene(g,state.phase,state.frame,(performance.now()-sceneAt)/1000,!reduced,(x,y,role,dir,scale,t,power)=>{
   g.save();g.translate(x,y);g.scale(dir*scale,scale);
   let drawn=false;
   try{drawn=parent.flyingBirdTrainingArt(g,reduced?0:Math.sin(t*(power?39:18))*(power?3:1.6),t,skins[role]);}catch{}
   if(!drawn){g.fillStyle='#ffd686';g.fillRect(-10,-6,20,13);g.fillStyle='#293249';g.fillRect(-7,2,11,4);}
   g.restore();
 });
}
function paint(){
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
 const scale=Math.min(canvas.width/WIDTH,canvas.height/HEIGHT);
 ctx.setTransform(scale,0,0,scale,(canvas.width-WIDTH*scale)/2,(canvas.height-HEIGHT*scale)/2);
 ctx.save();ctx.beginPath();ctx.rect(0,0,WIDTH,HEIGHT);ctx.clip();const phase=state?.phase||'day',night=['night','boss','storm','won'].includes(phase);
 if(phase!==paintPhase){paintPhase=phase;camera=0;cameraAt=performance.now();}
 if(!state){city(night,[]);ctx.restore();return;}
 const focus=state.players[slot]?.alive?slot:state.players.findIndex(p=>p.alive&&p.connected),lead=state.players[Math.max(0,focus)];const target=['day','night'].includes(phase)?clamp(lead.x-280,0,5800):0;const cameraDt=Math.min(.05,Math.max(0,(performance.now()-cameraAt)/1000));cameraAt=performance.now();camera+=(target-camera)*(1-Math.exp(-8*cameraDt));
 city(night,phase==='day'||phase==='night'?obstacles(phase):[]);
 if(phase==='day'&&camera<300){bird({dir:1,wingPhase:0,wingPower:0},300-camera,380,2);bird({dir:-1,wingPhase:0,wingPower:0},360-camera,380,parent.flyingBirdFriendSkinPalette?.findIndex(s=>s.name==='ROYAL RAVEN')??0);ctx.fillStyle='#fff';ctx.font='14px system-ui';ctx.fillText(t('lira'),270-camera,360);ctx.fillText(t('rook'),335-camera,400);}
 if(phase==='boss'){
   const h=hazard(state),edge=h.gapY-h.gap/2;
   if(h.warning||h.active){
     ctx.fillStyle='#b6ffe424';ctx.fillRect(0,edge,WIDTH,h.gap);
     ctx.fillStyle=h.active?'#6e4c98bb':'#70548461';
     ctx.fillRect(0,0,WIDTH,edge);ctx.fillRect(0,edge+h.gap,WIDTH,HEIGHT-edge-h.gap);
     ctx.strokeStyle='#ccffe8';ctx.lineWidth=h.active?4:2;
     ctx.setLineDash(h.warning?[11,8]:[]);ctx.strokeRect(0,edge,WIDTH,h.gap);ctx.setLineDash([]);
   }
   paintShard(ctx,450,106,reduced?0:state.phaseAge);
   const n=node(state);
   if(n){
     const progress=Math.min(1,state.charged[state.bossStep]/(state.players.length===2?1.6:.9));
     ctx.strokeStyle='#ffdc8b';ctx.lineWidth=3;ctx.beginPath();ctx.arc(n.x,n.y,55,0,Math.PI*2);ctx.stroke();
     ctx.lineWidth=7;ctx.beginPath();ctx.arc(n.x,n.y,51,-Math.PI/2,Math.PI*2*progress-Math.PI/2);ctx.stroke();
     ctx.fillStyle='#ffdc8b';ctx.font='bold 19px system-ui';ctx.textAlign='center';ctx.fillText(String(state.bossStep+1),n.x,n.y+7);ctx.textAlign='start';
   }
 }
 const remote=net&&!net.isAuthority(),alpha=remote?clamp((performance.now()-receivedAt)/100,0,1):clamp(acc/STEP,0,1);const renderDt=Math.min(.05,Math.max(0,(performance.now()-renderAt)/1000));renderAt=performance.now();
 state.players.forEach((p,i)=>{if(!p.alive||!p.connected)return;const before=previous?.players[i]||p,blend=previous?.phase===state.phase?alpha:1;wingRender[i]=(wingRender[i]+2*Math.PI*(3+6*p.wingPower)*renderDt)%(2*Math.PI);ctx.globalAlpha=i===slot?1:.6;bird({...p,wingPhase:wingRender[i]},before.x+(p.x-before.x)*blend-camera,before.y+(p.y-before.y)*blend,net?.room?.slots?.[i]?.skin??null);});ctx.restore();
}
const bossCue=$('bossCue'), cueText=$('bossCueText'), portrait=$('lyraPortrait');
$('lyraName').textContent=t('lira');
let lastCue='';
function updateBossCue() {
 const shown=state?.phase==='boss'&&!paused&&!done;
 bossCue.hidden=!shown;
 if(!shown){lastCue='';return;}
 const h=hazard(state);
 const key=h.warning||h.active
  ? (h.gapY>HEIGHT*.6?'dodgeDown':h.gapY<HEIGHT*.4?'dodgeUp':'dodgeCenter')
  : 'chargePoint';
 if(key===lastCue)return;
 lastCue=key;
 cueText.textContent=t(key);
 const g=portrait.getContext('2d');
 g.clearRect(0,0,48,40);
 bird({dir:1,wingPhase:0,wingPower:0},24,20,2,g);
 if(!reduced&&key!=='chargePoint')portrait.animate?.([{transform:'translateX(-6px)',opacity:.6},{transform:'none',opacity:1}],{duration:180,easing:'ease-out'});
}
function ui(){
 updateBossCue();
 const scene=!!SCENES[state?.phase],p=state?.players[slot];
 $('touch').hidden=!p?.alive||paused||done||scene;
 $('pause').hidden=mode!=='solo'||!state||done;
 $('pause').textContent=t(paused?'resume':'pause');
 if(!state){$('hud').textContent='';$('subtitle').textContent='';return;}
 const score=Math.max(...state.players.map(x=>x.score));
 const label=!p.eligible?t('excluded'):!p.alive?t('spectate'):scene?'':state.phase==='boss'
   ?t('boss')+' · '+state.bossStep+'/3':t(state.phase)+' · '+score+'/'+(state.phase==='night'?15:10);
 const hud=net&&!net.connected?t('offline'):errorText||label;
 if($('hud').textContent!==hud){$('hud').textContent=hud;$('hud').title=hud;}
 if(done)return;
 $('dialog').classList.toggle('cinematic',scene&&!paused);
 $('sceneArt').hidden=!scene||paused;
 $('continue').disabled=false;
 if(paused){
   $('dialog').hidden=false;$('dialogTitle').textContent=t('pause');
   $('dialogText').textContent=t(mobile?'touch':'controls');
   $('continue').hidden=false;$('continue').textContent=t('resume');$('subtitle').textContent='';return;
 }
 if(scene){
   const mark=state.phase+':'+state.frame;
   if(frameMark!==mark){clear();frameMark=mark;sceneAt=performance.now();}
   sceneArt();
   $('dialog').hidden=false;
   $('dialogTitle').textContent=t(state.phase)+' · '+(state.frame+1)+'/'+SCENES[state.phase];
   $('dialogText').textContent=(state.phase==='sunset'&&state.frame===0?t('d10')+'\n':'')+t(scenes[state.phase][state.frame]);
   $('continue').hidden=false;$('continue').disabled=!!p.next;
   $('continue').textContent=t(p.next?'sceneWait':'next');$('subtitle').textContent='';
 }else{
   $('dialog').hidden=true;
   const key=state.phase==='day'?'d'+([7,5,3,1].find(n=>score>=n)||0)
    :state.phase==='night'?'n'+([13,10,8,5,2].find(n=>score>=n)||0):null;
   const subtitle=key?t(key==='d0'&&mobile?'d0Touch':key):'';
   if($('subtitle').textContent!==subtitle)$('subtitle').textContent=subtitle;
 }
}
async function terminal(){if(terminalBusy||done)return;terminalBusy=true;try{if(net){if(await net.terminal(state))finishUI();}else finishUI();}catch(e){error(e);}finally{terminalBusy=false;}}
function loop(now){if(closed)return;const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
 if(parentBridge.userId()!==uid){errorText=t('error');clear();exit();return;}
 const controlsBlocked=paused||innerHeight>innerWidth;
 if(net)net.input=controlsBlocked?0:input();
 if(state&&!done&&!paused&&!starting&&(!net||net.isAuthority())){
  if(net)net.reconcile(state);acc+=dt;
  while(acc>=STEP){previous=renderSnapshot(state);step(state,net?net.inputs().map((k,i)=>i===slot?(controlsBlocked?0:input()):k):[input()],net?net.now():Date.now());acc-=STEP;}
  if(['won','lost'].includes(state.phase))terminal();else if(net&&now-publishAt>100){publishAt=now;net.publish(state);}
 }
 if(state&&!sceneMarked&&state.phase==='day'){sceneMarked=true;parentBridge.markProgress(uid,false).catch(error);}
 ui();if(!SCENES[state?.phase]||paused||done)paint();requestAnimationFrame(loop);
}
resize();requestAnimationFrame(loop);
