// Deterministic chapter simulation. No DOM, storage, rewards or Firebase access.
export const STEP=1/120, WIDTH=900, HEIGHT=540;
export const SCENES={prologue:3,sunset:3,storm:5};
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const damp=(v,target,tau,dt)=>target+(v-target)*Math.exp(-dt/tau);
export function obstacles(phase){return Array.from({length:phase==='night'?15:10},(_,i)=>({id:i,x:500+i*380,gap:phase==='night'?230:270,cy:270+Math.sin(i*1.7)*65,w:66}));}
export function fresh(players=1,skipPrologue=false){return {version:1,phase:skipPrologue?'day':'prologue',frame:0,tick:0,phaseTick:0,phaseAge:0,elapsed:0,charged:[0,0,0],bossStep:0,players:Array.from({length:players},(_,i)=>({x:130+i*45,y:270,vx:0,vy:0,dir:1,alive:true,eligible:true,connected:true,offlineUntil:0,score:0,passed:[],wingPhase:0,wingPower:0,prev:0,next:false}))};}
export function copy(s){return JSON.parse(JSON.stringify(s));}
export function validate(s){
 if(!s||s.version!==1||!['prologue','day','sunset','night','boss','storm','won','lost'].includes(s.phase)||![1,2].includes(s.players?.length))return false;
 const finite=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
 if(!finite(s.tick,0,1e7)||!Number.isInteger(s.tick)||!finite(s.phaseTick,0,1e7)||!finite(s.phaseAge,0,1800)||!finite(s.elapsed,0,1800)||!finite(s.frame,0,4)||!finite(s.bossStep,0,3))return false;
 if(!Array.isArray(s.charged)||s.charged.length!==3||!s.charged.every(x=>finite(x,0,2)))return false;
 return s.players.every(p=>p&&finite(p.x,0,7000)&&finite(p.y,0,HEIGHT)&&finite(p.vx,-400,400)&&finite(p.vy,-500,500)&&[-1,1].includes(p.dir)&&['alive','eligible','connected','next'].every(k=>typeof p[k]==='boolean')&&finite(p.offlineUntil,0,1e15)&&Number.isInteger(p.score)&&finite(p.score,0,15)&&Array.isArray(p.passed)&&p.passed.length<=15&&new Set(p.passed).size===p.passed.length&&p.passed.every(x=>Number.isInteger(x)&&x>=0&&x<15)&&finite(p.wingPhase,0,Math.PI*2+.001)&&finite(p.wingPower,0,1)&&Number.isInteger(p.prev)&&finite(p.prev,0,31));
}
export function enter(s,phase){s.phase=phase;s.phaseAge=0;s.phaseTick=0;s.frame=0;for(const [i,p] of s.players.entries()){p.next=false;if(['day','night','boss'].includes(phase)){p.x=130+i*45;p.y=270;p.vx=0;p.vy=0;p.passed=[];p.score=0;}}}
export function presence(s,index,connected,now){const p=s.players[index];if(!p||!p.eligible)return;if(!connected&&p.connected){p.connected=false;p.offlineUntil=now+30000;}else if(connected&&!p.connected){if(now>p.offlineUntil){p.eligible=false;p.alive=false;return;}p.connected=true;p.offlineUntil=0;}}
export function hazard(s){const t=s.phaseAge%4.6,round=Math.floor(s.phaseAge/4.6);return {warning:t<1.8,active:t>=1.8&&t<2.4,gapY:[135,390,260,165][round%4],gap:150};}
export function node(s){return [{x:740,y:130},{x:190,y:390},{x:730,y:300}][s.bossStep]||null;}
export function step(s,inputs,now,dt=STEP){
 if(['won','lost'].includes(s.phase))return s;
 dt=clamp(dt,0,1/30);s.tick++;s.phaseTick++;s.phaseAge+=dt;s.elapsed+=dt;
 for(const p of s.players)if(!p.connected&&p.eligible&&now>p.offlineUntil){p.eligible=false;p.alive=false;}
 const available=s.players.filter(p=>p.connected&&p.eligible);
 if(!available.length)return s;
 const buttons=s.players.map((p,i)=>Number.isInteger(inputs[i])?clamp(inputs[i],0,31):0);
 if(SCENES[s.phase]){
   for(const [i,p] of s.players.entries()){if(p.connected&&p.eligible&&s.phaseAge>.35&&(buttons[i]&16)&&!(p.prev&16))p.next=true;p.prev=buttons[i];}
   if(available.every(p=>p.next)){for(const p of s.players)p.next=false;s.frame++;s.phaseAge=0;
     if(s.frame>=SCENES[s.phase])enter(s,({prologue:'day',sunset:'night',storm:'won'})[s.phase]);}
   return s;
 }
 const pipes=s.phase==='boss'?[]:obstacles(s.phase),maxX=s.phase==='boss'?WIDTH-18:6600;
 for(const [i,p] of s.players.entries()){
   if(!p.alive||!p.eligible||!p.connected)continue;
   const k=buttons[i],horizontal=Number(!!(k&2))-Number(!!(k&1)),vertical=Number(!!(k&8))-Number(!!(k&4));
   p.prev=k;if(horizontal)p.dir=horizontal;p.vx=damp(p.vx,horizontal*175,horizontal?.12:.08,dt);
   p.vy=vertical?damp(p.vy,vertical*300,.18,dt):Math.min(340,p.vy+350*dt);
   const lift=vertical<0&&p.vy<0;p.wingPower=damp(p.wingPower,lift?1:0,lift?.10:.22,dt);p.wingPhase=(p.wingPhase+2*Math.PI*(3+6*p.wingPower)*dt)%(2*Math.PI);
   p.x=clamp(p.x+p.vx*dt,18,maxX);p.y+=p.vy*dt;
   if(p.y<14||p.y>HEIGHT-14){p.y=clamp(p.y,14,HEIGHT-14);p.alive=false;continue;}
   for(const pipe of pipes){if(p.x+13>pipe.x&&p.x-13<pipe.x+pipe.w&&(p.y-13<pipe.cy-pipe.gap/2||p.y+13>pipe.cy+pipe.gap/2)){p.alive=false;break;}
     if(p.x>pipe.x+pipe.w+13&&!p.passed.includes(pipe.id)){p.passed.push(pipe.id);p.score=p.passed.length;}}
   if(s.phase==='boss'){
     const h=hazard(s);if(h.active&&Math.abs(p.y-h.gapY)>h.gap/2-13)p.alive=false;
   }
 }
 if(!s.players.some(p=>p.alive&&p.eligible&&(p.connected||now<=p.offlineUntil))){enter(s,'lost');return s;}
 const alive=available.filter(p=>p.alive);
 if(s.phase==='day'&&alive.some(p=>p.score>=10)){enter(s,'sunset');return s;}
 if(s.phase==='night'&&alive.some(p=>p.score>=15)){enter(s,'boss');return s;}
 if(s.phase==='boss'){
   const n=node(s),count=n?alive.filter(p=>Math.hypot(p.x-n.x,p.y-n.y)<55).length:0;
   if(count){s.charged[s.bossStep]=Math.min(2,s.charged[s.bossStep]+dt*count);if(s.charged[s.bossStep]>=(s.players.length===2?1.6:.9)){s.bossStep++;if(s.bossStep===3)enter(s,'storm');}}
 }
 return s;
}
export function eligibleWinners(s){return s.phase==='won'?s.players.map((p,i)=>p.connected&&p.eligible?i:-1).filter(i=>i>=0):[];}
