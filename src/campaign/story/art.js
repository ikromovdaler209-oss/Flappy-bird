// Canvas art for Quiet Sky. Render geometry shares the simulation's gap edges.
const pipePalettes = {
  day: ['#172e36','#36767b','#99d2bd','#193d45','#e8cb80'],
  night: ['#161b35','#40496a','#92a8d0','#272c50','#e0b0f7']
};
export function paintPipe(g, x, pipe, height, night) {
  const [ink, metal, rim, shadow, lamp] = pipePalettes[night ? 'night' : 'day'];
  const w=pipe.w, a=pipe.cy-pipe.gap/2, b=pipe.cy+pipe.gap/2, cap=17;
  function body(y, length, seam) {
    g.fillStyle=ink;g.fillRect(x,y,w,length);
    g.fillStyle=metal;g.fillRect(x+3,y,w-6,length);
    g.fillStyle=shadow;g.fillRect(x+6,y,8,length);g.fillRect(x+w-14,y,9,length);
    g.fillStyle=rim;g.fillRect(x+16,y,3,length);g.fillRect(x+w-20,y,2,length);
    for(let j=y+23;j<y+length-5;j+=29){
      g.fillStyle=shadow;g.fillRect(x+21,j,w-42,8);
      g.fillStyle=metal;g.fillRect(x+24,j+2,w-48,3);
    }
    g.fillStyle=ink;g.fillRect(x,seam,w,cap);
    g.fillStyle=metal;g.fillRect(x+2,seam+2,w-4,cap-4);
    g.fillStyle=rim;g.fillRect(x+2,seam+2,w-4,2);
    g.fillStyle=shadow;g.fillRect(x+9,seam+6,w-18,7);
    g.fillStyle=lamp;g.fillRect(x+16,seam+8,w-32,3);
    g.fillStyle=ink;g.fillRect(x+5,seam+8,3,3);g.fillRect(x+w-8,seam+8,3,3);
  }
  body(0,a,a-cap);
  body(b,height-b,b);
}

function path(g, points, fill, stroke=null, width=1) {
  g.beginPath();g.moveTo(...points[0]);
  for (const p of points.slice(1)) g.lineTo(...p);
  if(fill){g.closePath();g.fillStyle=fill;g.fill();}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
}
function light(g,x,y,r,color) {
  const glow=g.createRadialGradient(x,y,0,x,y,r);
  glow.addColorStop(0,color);glow.addColorStop(1,'#0000');
  g.fillStyle=glow;g.fillRect(x-r,y-r,2*r,2*r);
}
function disc(g,x,y,r,color) {
  g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
}

export function paintShard(g,x,y,t,broken=false) {
  g.save();g.translate(x,y);g.rotate(Math.sin(t*1.15)*.11);
  light(g,0,0,102,'#8154ca8b');
  path(g,[[0,-52],[44,-19],[35,21],[4,52],[-43,14],[-52,-14]],'#2c2252','#baa3f2',2);
  path(g,[[0,-52],[11,-13],[-14,6],[-52,-14]],'#7762b1');
  path(g,[[11,-13],[44,-19],[35,21],[4,52]],'#48366e');
  path(g,[[-14,6],[11,-13],[4,52]],'#191b38');
  path(g,[[-28,-8],[-9,-5],[-13,1],[-24,0]],'#efe3ff');
  path(g,[[17,-5],[33,-8],[30,0],[19,1]],'#efe3ff');
  for(let i=0;i<5;i++){
    const a=i*1.257+t*.5, r=(broken?75:66)+Math.sin(t*1.7+i)*9;
    const cx=Math.cos(a)*r,cy=Math.sin(a)*r*.66;
    path(g,[[cx-6,cy+6],[cx-2,cy-10],[cx+8,cy+1]],'#ad94e8');
  }
  g.restore();
}

export function paintScene(g, phase, frame, seconds, motion, actor) {
  const w=900,h=360,t=motion?seconds:1,storm=phase==='storm'||phase==='prologue'&&frame===1;
  const sunset=phase==='sunset',day=phase==='prologue'&&frame===2;
  const colors=storm?['#121329','#302049','#6d4277']:sunset?['#151834','#83445d','#e49468']:day?['#183659','#4b7a95','#dcab7c']:['#141d43','#394c78','#bb8b71'];
  const sky=g.createLinearGradient(0,0,0,h);colors.forEach((color,i)=>sky.addColorStop(i/2,color));
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  if(!day)for(let i=0;i<36;i++){
    g.globalAlpha=.52+.37*Math.sin(i+t*.8);
    g.fillStyle='#eee1d1';g.fillRect((i*173+83)%900,(i*59+12)%182,i%7===0?3:1,i%7===0?3:1);
  }
  g.globalAlpha=1;
  const lumX=sunset?665:690,lumY=sunset?146+frame*28:86;
  light(g,lumX,lumY,114,storm?'#6657b887':'#ffd0a684');
  if(!storm)disc(g,lumX,lumY,sunset?46:35,sunset?'#ffd19b':'#f5e8d1');
  for(let layer=0;layer<2;layer++)for(let i=-1;i<17;i++){
    const x=i*63-((t*(layer+1)*4)%63),top=245-layer*6-(i*97+233)%73;
    g.fillStyle=layer?'#171b31':'#37344b';g.fillRect(x,top,48+layer*6,h-top);
    for(let k=0;k<2;k++){
      g.fillStyle=sunset?'#a46766':'#565c80';
      g.fillRect(x+11+k*17,top+12,6,10);g.fillRect(x+11+k*17,top+33,6,7);
    }
  }

  if(phase==='prologue'&&frame<2){
    const center=450;
    g.save();g.translate(center,142);
    light(g,0,0,110,storm?'#bb73e998':'#f0c88089');
    for(let i=0;i<3;i++){
      g.strokeStyle=storm?'#c8a4eb77':'#ffe6a98a';g.lineWidth=2;g.beginPath();
      g.arc(0,0,41+14*i,(i*1.7+t*.55),i*1.7+t*.55+4.7);g.stroke();
    }
    path(g,[[0,-46],[13,-2],[0,15],[-13,-2]],'#ffe2a0');
    path(g,[[0,-17],[23,9],[0,26],[-23,9]],null,'#fff1c0',2);
    g.restore();
    actor(265-Math.sin(t)*17,135+Math.sin(t*2.8)*8,'owl',1,2.4,t,storm);
    actor(619+Math.sin(t)*17,134+Math.sin(t*2.8+2)*8,'rook',-1,2.4,t+.7,storm);
  } else if(storm&&frame===4){
    path(g,[[621,258],[621,138],[609,138],[647,106],[684,138],[674,138],[674,258]],'#101327','#a899d34c',2);
    light(g,650,95,64,'#b07ae66b');actor(647,105,'owl',-1,2.3,t,false);
  } else if(storm){
    const x=450+Math.sin(t*.85)*42;
    light(g,x,125,148,'#b66cdf8b');
    for(let i=0;i<3;i++){
      const dx=155*i, bend=Math.sin(t*2+i)*28;
      path(g,[[135+dx,-5],[253+dx,57],[217+dx+bend,93],[295+dx+bend,145],[267+dx,202]],null,i===1?'#edcbff':'#9d78db',i===1?3:1.5);
    }
    if(frame===0)paintShard(g,x,146,t,true);
    else{
      actor(371-26*frame+Math.sin(t*2.2)*14,137+Math.cos(t*2.8)*12,'player',1,2.45,t,true);
      actor(502+25*frame+Math.sin(t*1.8)*15,111+Math.sin(t*3)*10,frame===1?'rook':'lyra',-1,2.4,t+.4,true);
    }
  } else {
    const offset=Math.sin(t*.8)*28;
    actor(340+offset,142+Math.sin(t*2.9)*9,day?'player':'rook',1,2.4,t,false);
    actor(498+offset,137+Math.sin(t*2.3+1)*10,'lyra',-1,2.4,t+.6,false);
    if(sunset&&frame===2)actor(610+offset,161+Math.cos(t*2.5)*9,'player',-1,1.8,t+.2,false);
  }
  const vignette=g.createLinearGradient(0,0,0,h);vignette.addColorStop(0,'#080b19aa');vignette.addColorStop(.25,'#080b1900');vignette.addColorStop(.6,'#080b1900');vignette.addColorStop(1,'#080b19');
  g.fillStyle=vignette;g.fillRect(0,0,w,h);
}
