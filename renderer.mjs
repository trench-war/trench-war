import { assets } from './assets/manifest.mjs';
import { teamColor } from './simulation.mjs';

import {WORLD} from './survival-map.mjs';
import {createSurvivalScene} from './survival-scene.mjs';
import {createSpectator} from './spectator.mjs';
import {rarities,airborneAt} from './survival.mjs';

const TAU=Math.PI*2;
const loadImage=src=>{
  const img=new Image();
  img.src=src;
  return img;
};
const ready=img=>img?.complete && img.naturalWidth>0;

function makeShadow() {
  const stamp=document.createElement('canvas');
  stamp.width=stamp.height=64;
  const ctx=stamp.getContext('2d');
  const falloff=ctx.createRadialGradient(32,32,3,32,32,32);
  falloff.addColorStop(0,'#02060be8');
  falloff.addColorStop(.55,'#02060baf');
  falloff.addColorStop(1,'#02060b00');
  ctx.fillStyle=falloff;
  ctx.fillRect(0,0,64,64);
  return stamp;
}

export function createRenderer(canvas, radar, roster) {
  const ctx=canvas.getContext('2d');
  const terrain=document.getElementById('terrain');
  terrain.style.backgroundImage='linear-gradient(#050d1866,transparent 30%,transparent 75%,#050d1866), url("'+assets.background+'")';
  const worldLayer=document.createElement('div');
  worldLayer.className='survival-terrain';
  terrain.after(worldLayer);
  worldLayer.hidden=true;
  const shadow=makeShadow();
  const map=radar.getContext('2d',{alpha:false});
  const effectImages=Object.fromEntries(Object.entries(assets.effects).map(([kind,clip])=>[kind,{...clip,img:loadImage(clip.src)}]));
  // SVG art is rasterized once: drawing an SVG image at a new size every frame re-renders the vector.
  const skin=new Map();
  function artFor(f){
    let states=skin.get(f.art);
    if(!states){
      states={idle:{img:null,anchorX:.5}};
      skin.set(f.art,states);
      const source=loadImage(f.art);
      source.addEventListener('load',()=>{
        const c=document.createElement('canvas');c.width=c.height=256;
        c.getContext('2d').drawImage(source,0,0,256,256);
        Object.assign(c,{complete:true,naturalWidth:256,naturalHeight:256});
        states.idle.img=c;
      },{once:true});
    }
    return states;
  }
  let w=0,h=0,dpr=1,hitboxes=[],clean=false,lastMap=-1,lastTransform='';
  let zoom=1, targetZoom=1, offsetX=0, offsetY=0;
  let density=1, worldMode=false, scene, lastBattle, survivalMapTime=-1;
  const spectator=createSpectator(WORLD);
  const visibility=matchMedia('(prefers-reduced-motion: reduce)');

  function resize() {
    const r=canvas.getBoundingClientRect();
    w=Math.max(1,Math.round(r.width));
    h=Math.max(1,Math.round(r.height));
    dpr=Math.min(window.devicePixelRatio||1,1.5);
    spectator.resize(w,h);
    canvas.width=Math.round(w*dpr);
    canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function sprite(f,mode,clock,selected) {
    const x=worldMode?f.x:f.x*w, y=worldMode?f.y:f.y*h;
    const color=teamColor(f,mode);
    const scale=(.82+(f.y-.36)*.65)*f.size;
    const size=worldMode?125*f.size:Math.min(w*.118,h*.182)*scale*density;
    const reduced=visibility.matches;
    const step=clock*(7.5+f.index%5*.5)+f.phase;
    const stride=Math.sin(step);
    const bounce=reduced?0:(f.moving>.2?-Math.abs(stride):stride*.28)*(2.1+(f.index%4)*.65);
    const recoil=f.recoil/.25;
    const thrust=recoil>.76 ? (1-recoil)/.24 : (recoil/.76)**2;
    const dash=(f.dodge>0?Math.sin(f.dodge/.23*Math.PI)*13:0)*-f.face;
    const lift=f.index===3 || f.index===4 || f.index===19 ? 5+Math.sin(step*.52)*3:0;
    const fade=f.hp<=0?f.dead/.64:1;
    const enter=1-Math.max(0,(f.intro-.32)/.68);
    ctx.save();
    ctx.globalAlpha=Math.max(0,Math.min(1,fade*enter));
    const shadowWidth=size*(lift ? .78 : .88);
    const shadowHeight=size*.28;
    ctx.drawImage(shadow,x-shadowWidth/2+dash*.32,y+2-shadowHeight/2,shadowWidth,shadowHeight);
    ctx.strokeStyle=color; ctx.globalAlpha*=selected?1:.47;
    ctx.lineWidth=selected?2:1;
    ctx.beginPath(); ctx.ellipse(x,y+1,size*.31,size*.091,0,0,TAU); ctx.stroke();
    ctx.restore();

    const style=f.skin??f.id;
    const states=artFor(f);
    const state=f.hp<=0?'death':f.hit>0?'hit':thrust>0?'attack':f.dodge>0?'dodge':f.moving>.3?'run':'idle';
    const clip=ready(states?.[state]?.img)?states[state]:states?.idle;
    const baseFace=(clip?.facing??'right')==='left'?-1:1;
    const artY=y+bounce-lift+(f.hp<=0?(1-fade)*11:0);
    const weapon=states?.weapon;
    ctx.save();
    ctx.translate(x+dash+f.face*thrust*(worldMode?-3*(f.kick??1):f.attack==='slash'?11:-5),artY);
    const sway=reduced?0:(stride*.053+f.face*.04)*f.moving;
    ctx.rotate(sway+f.face*thrust*(f.attack==='shock'?.15:-.055)+(f.hp<=0?(1-fade)*.42:0));
    ctx.scale(baseFace*f.face,1);
    ctx.globalAlpha=Math.max(0,Math.min(1,fade*enter));
    if(f.hit>.10 && !reduced) {
      ctx.translate(-f.face*f.hit*18,0);
      ctx.scale(1+f.hit*.16,1-f.hit*.15);
    }
    if (ready(clip?.img)) {
      const cols=clip.columns||1, rows=clip.rows||1, frames=Math.min(clip.frames||cols*rows,cols*rows);
      const fw=clip.img.naturalWidth/cols, fh=clip.img.naturalHeight/rows;
      const actionTime=state==='attack'?.25-f.recoil:state==='hit'?.19-f.hit:state==='death'?.64-f.dead:state==='dodge'?.23-f.dodge:null;
      const frame=actionTime===null ? Math.floor((clock+f.phase)*(clip.fps||10))%frames : Math.min(frames-1,Math.floor(actionTime*(clip.fps||10)));
      const artW=size*fw/fh;
      ctx.drawImage(clip.img,(frame%cols)*fw,Math.floor(frame/cols)*fh,fw,fh,
        -artW*(clip.anchorX??.5),-size*(clip.anchorY??.95),artW,size);
      if(ready(weapon?.img)) {
        const height=size*(weapon.size??.4);
        ctx.drawImage(weapon.img,size*(weapon.x??0),size*(weapon.y??-.5),height*weapon.img.naturalWidth/weapon.img.naturalHeight,height);
      }
    } else {
      ctx.fillStyle=color; ctx.strokeStyle='#050c16'; ctx.lineWidth=3;
      ctx.beginPath(); ctx.roundRect(-size*.19,-size*.53,size*.38,size*.49,6); ctx.fill(); ctx.stroke();
      ctx.font=`bold ${Math.round(size*.44)}px system-ui`;
      ctx.textAlign='center'; ctx.fillText(f.avatar,0,-size*.48);
    }
    ctx.restore();
    if(f.hp>0&&worldMode){
      const held=f.recoil>0?(f.lastWeapon??f.weaponItem):f.weaponItem;
      const side=f.face,rarity=rarities[held.rarity].color,fx=held.fx;
      const length={bolt:13,smg:20,fire:26,burst:32,carbine:29,dmr:35,beam:43,rail:48,slash:18,swing:29,chop:27,smash:31}[fx]??22;
      ctx.save();ctx.translate(x+side*size*.18,artY-size*.36);ctx.scale(side,1);ctx.rotate(!held.mag?-.74+thrust*.66:-thrust*.24*(held.kick??1));
      ctx.fillStyle='#091822';ctx.strokeStyle='#111c22';ctx.lineWidth=2;
      ctx.beginPath();
      if(!held.mag&&fx!=='slash'){
        ctx.strokeStyle=held.tint;ctx.lineWidth=fx==='swing'?4:2.7;ctx.moveTo(-4,2);ctx.lineTo(length-3,0);ctx.stroke();
        ctx.fillStyle=held.tint;
        if(fx==='chop'){ctx.beginPath();ctx.moveTo(length-8,-6);ctx.lineTo(length+4,-9);ctx.lineTo(length+1,2);ctx.lineTo(length-8,1);ctx.fill();}
        if(fx==='smash')ctx.fillRect(length-7,-8,10,14);
      }else if(fx==='slash'){
        ctx.moveTo(-4,-1);ctx.lineTo(length-2,-3);ctx.lineTo(length+2,-1);ctx.lineTo(length-4,3);ctx.lineTo(-4,3);ctx.closePath();
        ctx.fillStyle=rarity;ctx.fill();ctx.stroke();ctx.fillRect(5,-5,3,9);
      }else{
        const body=fx==='bolt'?length:length*.72;
        ctx.roundRect(-3,-5,body+3,8,1.8);ctx.fill();
        ctx.fillRect(body-2,-3,length-body+3,fx==='fire'?5:3);
        ctx.fillRect(2,2,fx==='smg'?5:4,fx==='smg'?9:6);
        if(fx==='burst'||fx==='rail')ctx.fillRect(10,2,6,5);
        if(['beam','rail','dmr'].includes(fx))ctx.fillRect(8,-8,fx==='dmr'?6:10,3);
        if(fx==='carbine')ctx.fillRect(-7,-4,7,4);
        if(fx==='fire')ctx.fillRect(9,-1,length-9,4);
        ctx.fillStyle=rarity;ctx.fillRect(1,-4,Math.max(6,body-3),2);
        ctx.fillStyle='#b9f2ef';ctx.fillRect(length-4,-2,4,1.6);
      }
      ctx.restore();
      if(f.armorItem){
        ctx.strokeStyle=rarities[f.armorItem.rarity].color;ctx.lineWidth=2.4;ctx.beginPath();
        ctx.arc(x,artY-size*.39,size*.18,.2,Math.PI-.2);ctx.stroke();
      }
    }
    if (f.hp<=0) return;

    const labelY=artY-size*.96-6;
    hitboxes.push({f,x,y,size,labelY,color,selected});
    if(worldMode&&f.weaponItem.range>85){
      ctx.fillStyle=rarities[f.weaponItem.rarity].color;
      ctx.fillRect(x-7,y+11,14,2);
    }
    if(worldMode&&f.heal>0){
      ctx.strokeStyle='#83ffc0';ctx.lineWidth=4;
      ctx.beginPath();ctx.arc(x,y-30,25,-Math.PI/2,-Math.PI/2+TAU*(1-f.heal/1.35));ctx.stroke();
    }
  }

  function paratrooper(f,x,y){
    const clip=artFor(f).idle;
    if(!ready(clip?.img))return;
    const fw=clip.img.naturalWidth/(clip.columns??1),fh=clip.img.naturalHeight/(clip.rows??1);
    const height=51,width=height*fw/fh;
    ctx.drawImage(clip.img,0,0,fw,fh,x-width*.5,y-2,width,height);
  }

  function drawLabel(box, occupied) {
    const {f,x,size,labelY,color,selected}=box;
    const bar=Math.max(28,Math.min(63,size*.62));
    const label=f.label??'$'+(f.symbol??f.id).slice(0,18);
    if(occupied) {
      const half=Math.max(bar/2+1,label.length*2.9);
      if(occupied.some(other=>Math.abs(other.x-x)<half+other.half && Math.abs(other.y-labelY)<19)) return;
      occupied.push({x,y:labelY,half});
    }
    ctx.font=`800 ${w<600?9:11}px "Segoe UI",sans-serif`;
    ctx.textAlign='center';
    ctx.lineJoin='round';
    ctx.strokeStyle='#050a12';
    ctx.lineWidth=3;
    ctx.strokeText(label,x,labelY);
    ctx.fillStyle=selected?color:'#f5fbff';
    ctx.fillText(label,x,labelY);
    ctx.fillStyle='#0a141f';
    ctx.fillRect(x-bar/2-1,labelY+4,bar+2,6);
    ctx.strokeStyle='#82979c';
    ctx.lineWidth=.65;
    ctx.strokeRect(x-bar/2-1,labelY+4,bar+2,6);
    const hp=f.hp/f.maxHp;
    ctx.fillStyle=hp<.28?'#ff6478':color;
    ctx.fillRect(x-bar/2,labelY+5,bar*hp,4);
  }

  function drawEffect(e) {
    const unitX=worldMode?1:w,unitY=worldMode?1:h;
    const x=e.x*unitX, y=e.y*unitY, tx=e.tx*unitX, ty=e.ty*unitY;
    const scale=worldMode?1.45:Math.min(w,h)/650;
    const center=worldMode?39:Math.max(12,h*.046);
    const alpha=e.life/e.max, t=1-alpha;
    ctx.save();
    ctx.globalAlpha=alpha;
    ctx.strokeStyle=e.color;
    ctx.fillStyle=e.color;
    ctx.lineWidth=2.1;
    const reduced=visibility.matches;
    const clip=effectImages[e.kind];
    if(ready(clip?.img)&&(!worldMode||e.kind==='death'||e.kind==='hit')) {
      const cols=clip.columns||1, rows=clip.rows||1;
      const frames=Math.min(clip.frames||cols*rows,cols*rows);
      const frame=Math.min(frames-1,Math.floor(clip.fps?t*e.max*clip.fps:t*frames));
      const fw=clip.img.naturalWidth/cols, fh=clip.img.naturalHeight/rows;
      const size=(worldMode?820:h)*(clip.size??.12), width=size*fw/fh;
      const projectile=['bolt','burst','beam','fire'].includes(e.kind);
      const px=projectile?x+(tx-x)*t:(e.kind==='shock'?tx:x);
      const py=projectile?y+(ty-y)*t:(e.kind==='shock'?ty:y);
      ctx.drawImage(clip.img,(frame%cols)*fw,Math.floor(frame/cols)*fh,fw,fh,px-width/2,py-size*.75,width,size);
      if(e.kind!=='hit'){ctx.restore();return;}
    }
    if(e.kind==='pickup') {
      ctx.beginPath();ctx.ellipse(x,y,8+t*29,4+t*10,0,0,TAU);ctx.stroke();
      if(!clean&&zoom>.5){
        ctx.font='800 16px monospace';ctx.textAlign='center';
        ctx.fillText(e.text,x,y-39-t*36);
      }
    } else if(e.kind==='spawn') {
      ctx.beginPath();ctx.ellipse(x,y,9+t*30,3+t*12,0,0,TAU);ctx.stroke();
      ctx.lineWidth=1;ctx.beginPath();
      for(let i=0;i<5;i++){const offset=(i-2)*8*scale;ctx.moveTo(x+offset,y);ctx.lineTo(x+offset,y-(.7+t)*center);}
      ctx.stroke();
    } else if (e.kind==='death'||e.kind==='hit') {
      const death=e.kind==='death';
      const cy=y-center*.75;
      if (death) {
        ctx.beginPath(); ctx.ellipse(x,y,6+55*t,4+27*t,0,0,TAU); ctx.stroke();
        ctx.lineWidth=5*(1-t)+.4; ctx.stroke();
      }
      ctx.beginPath();
      const count=reduced?3:death?21:e.impact==='fire'?13:e.impact==='beam'||e.impact==='rail'?5:9;
      for(let i=0;i<count;i++) {
        const a=e.seed+i*2.39996;
        const r=(9+t*(death?70:31))*(.5+(i%6)*.12)*scale;
        const px=x+Math.cos(a)*r,py=cy+Math.sin(a)*r*.75;
        ctx.moveTo(px,py);ctx.lineTo(px+Math.cos(a)*(2+7*alpha),py+Math.sin(a)*(2+7*alpha));
      }
      ctx.stroke();
      if(t<.27 && !reduced) {
        ctx.fillStyle='#fff5d5';
        ctx.beginPath();ctx.ellipse(x,cy,(1-t)*9,(1-t)*5,0,0,TAU);ctx.fill();
        ctx.fillStyle=e.color;
      }
      if (e.text && !clean && (w>=600 || e.text.startsWith('CRIT'))) {
        ctx.font=`800 ${e.text.startsWith('CRIT')?16:12}px Consolas,monospace`;
        ctx.textAlign='center';
        ctx.strokeStyle='#0b111b';ctx.lineWidth=3;
        ctx.strokeText(e.text,x,cy-8-t*35);
        ctx.fillText(e.text,x,cy-8-t*35);
      }
    } else if(e.kind==='reload') {
      ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(x,y-center-12,9,-Math.PI/2,-Math.PI/2+t*TAU);ctx.stroke();
    } else if(e.kind==='lob'||e.kind==='smokeLob'){
      const px=x+(tx-x)*t,py=y+(ty-y)*t-65*Math.sin(Math.PI*t)-18;
      ctx.beginPath();ctx.ellipse(px,py,5,7,t*8,0,TAU);ctx.fill();
    } else if(e.kind==='blast'){
      ctx.lineWidth=7*alpha+1;ctx.beginPath();ctx.ellipse(x,y,20+96*t,10+47*t,0,0,TAU);ctx.stroke();
      ctx.beginPath();for(let i=0;i<14;i++){
        const a=i*TAU/14+e.seed,r=(18+82*t)*(i%3+2)/4;
        ctx.moveTo(x+Math.cos(a)*r,y+Math.sin(a)*r*.65);
        ctx.lineTo(x+Math.cos(a)*(r+14*alpha),y+Math.sin(a)*(r+14*alpha)*.65);
      }ctx.stroke();
    } else if(['slash','swing','chop','smash','shock'].includes(e.kind)) {
      const a=Math.atan2(ty-y,tx-x);
      ctx.lineWidth=3.5;
      ctx.beginPath();
      if(e.kind!=='shock'&&e.kind!=='smash') ctx.ellipse(x+Math.cos(a)*20,y-center+Math.sin(a)*15,20+t*(e.kind==='swing'?54:36),11+t*17,a,-1.25,e.kind==='chop'?.6:1.25);
      else ctx.ellipse(tx,ty,9+t*48,4+t*25,0,0,TAU);
      ctx.stroke();
      ctx.strokeStyle='#f3ffff'; ctx.lineWidth=1; ctx.stroke();
    } else {
      const oy=y-center, ey=ty-center*.83;
      const dx=tx-x, dy=ey-oy;
      const precision=e.kind==='beam'||e.kind==='rail'||e.kind==='dmr';
      const trail=precision?0:Math.max(0,t-.42);
      const head=precision?1:Math.min(1,t*1.72+.15);
      const distance=Math.hypot(dx,dy)||1;
      const spread=e.kind==='fire'&&worldMode?5:e.kind==='burst'&&!worldMode?3:1;
      ctx.beginPath();
      for(let i=0;i<spread;i++) {
        const offset=(i-(spread-1)/2)*Math.min(23,distance*.09);
        const px=-dy/distance*offset,py=dx/distance*offset;
        ctx.moveTo(x+(dx+px)*trail,oy+(dy+py)*trail);
        ctx.lineTo(x+(dx+px)*head,oy+(dy+py)*head);
      }
      ctx.lineWidth=e.kind==='rail'?9:e.kind==='fire'||e.kind==='burst'&&worldMode?6:e.kind==='smg'?2.5:4;
      ctx.stroke();
      ctx.lineWidth=precision?1.8:1.1;ctx.strokeStyle='#fff5df';ctx.stroke();
      if(t<.48 && !reduced) {
        const flare=(1-t/.48)*(e.kind==='rail'?23:e.kind==='fire'?17:e.kind==='smg'?8:12);
        const angle=Math.atan2(dy,dx);
        ctx.fillStyle=e.color;
        ctx.beginPath();ctx.ellipse(x,oy,flare+2,flare*.42+1,angle,0,TAU);ctx.fill();
        ctx.fillStyle='#fff5df';
        ctx.beginPath();ctx.ellipse(x,oy,flare*.65+1,flare*.20+1,angle,0,TAU);ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawMap(battle,clock) {
    const mw=radar.width,mh=radar.height, cx=mw/2,cy=mh/2;
    map.fillStyle='#0a202a';map.fillRect(0,0,mw,mh);
    map.strokeStyle='#224853';map.lineWidth=1;
    map.beginPath();
    for(let x=13;x<mw;x+=21){map.moveTo(x,0);map.lineTo(x,mh);}
    for(let y=5;y<mh;y+=21){map.moveTo(0,y);map.lineTo(mw,y);}
    map.stroke();
    map.strokeStyle='#44727c';
    for(const r of [22,45,69]){map.beginPath();map.arc(cx,cy,r,0,TAU);map.stroke();}
    const spin=visibility.matches ? .6 : clock*.85;
    map.fillStyle='#63ffb32b';map.beginPath();
    map.moveTo(cx,cy);map.arc(cx,cy,68,spin-.65,spin);map.closePath();map.fill();
    for(const f of battle.fighters) if(f.hp>0) {
      const x=(f.x-.20)/.60*(mw-42)+21, y=(f.y-.35)/.51*(mh-26)+13;
      map.fillStyle=teamColor(f,battle.mode);map.fillRect(x-2.5,y-2.5,5,5);
    }
  }

  function updateCamera(target, dt) {
    const eased=visibility.matches?1:1-Math.exp(-7*dt);
    zoom+=(targetZoom-zoom)*eased;
    if(Math.abs(zoom-targetZoom)<.002) zoom=targetZoom;
    const px=target?target.x*w:w/2;
    const py=target?target.y*h-Math.min(w,h)*.065:h/2;
    const left=Math.max(w*(1-zoom),Math.min(0,w/2-px*zoom));
    const top=Math.max(h*(1-zoom),Math.min(0,h/2-py*zoom));
    offsetX+=(left-offsetX)*eased;
    offsetY+=(top-offsetY)*eased;
    if(Math.abs(left-offsetX)<.25) offsetX=left;
    if(Math.abs(top-offsetY)<.25) offsetY=top;
    const transform=zoom===1 && offsetX===0 && offsetY===0?'none':
      'translate('+offsetX.toFixed(2)+'px,'+offsetY.toFixed(2)+'px) scale('+zoom.toFixed(4)+')';
    if(transform!==lastTransform) {
      terrain.style.transform=transform;
      lastTransform=transform;
    }
  }

  function render(battle,clock,selected,target,dt,hidden,economy=false) {
    clean=hidden;
    const survival=battle.mode==='survival';
    if(worldMode!==survival){
      worldMode=survival;
      terrain.hidden=worldMode;
      worldLayer.hidden=!worldMode;
      zoom=1;offsetX=offsetY=0;
    }
    lastBattle=battle;
    if(worldMode){
      if(!scene){
        scene=createSurvivalScene();
        worldLayer.append(scene.terrain);
      }
      const focus=target?.action==='PARACHUTING'?(()=>{const p=airborneAt(battle,target);return {x:p.x,y:p.y-p.lift*.85};})():target;
      spectator.step(dt,focus,visibility.matches);
      ({scale:zoom,x:offsetX,y:offsetY}=spectator.view);
      const view=[zoom.toFixed(5),offsetX.toFixed(3),offsetY.toFixed(3)].join(',');
      if(canvas.dataset.view!==view){
        canvas.dataset.view=view;
        scene.terrain.dataset.view=view;
      }
    }else updateCamera(target,dt);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.setTransform(dpr*zoom,0,0,dpr*zoom,dpr*offsetX,dpr*offsetY);
    const visible=(x,y,margin=0)=>x*zoom+offsetX>=-margin*zoom&&x*zoom+offsetX<=w+margin*zoom
      &&y*zoom+offsetY>=-margin*zoom&&y*zoom+offsetY<=h+margin*zoom;
    if(worldMode){
      scene.paintGround(spectator.view,w,h,dpr,economy);
      scene.draw(ctx,battle,visible,zoom,clock,paratrooper);
    }
    hitboxes=[];
    density=Math.min(1,Math.sqrt(25/battle.fighters.length));
    const ordered=battle.fighters.filter(f=>(f.hp>0||f.dead>0)&&(!worldMode||f.landed&&visible(f.x,f.y,190))).sort((a,b)=>a.y-b.y);
    for(const f of ordered){
      if(!worldMode){sprite(f,battle.mode,clock,selected===f.id);continue;}

      if(zoom>=(economy?.44:.29)){sprite(f,battle.mode,clock,selected===f.id);continue;}
      if(f.hp<=0)continue;
      const radius=(selected===f.id?4:2.6)/zoom;
      ctx.beginPath();ctx.arc(f.x,f.y,radius,0,TAU);ctx.fillStyle=f.color;ctx.fill();
      hitboxes.push({f,x:f.x,y:f.y+radius,labelY:f.y-radius,size:radius*3,color:f.color,selected:selected===f.id});
    }
    if(!clean) {
      if(worldMode){
        ctx.setTransform(dpr,0,0,dpr,0,0);
        const occupied=[];
        const labels=hitboxes.filter(box=>zoom>=(economy?.44:.29)||box.selected).map(box=>({...box,x:box.x*zoom+offsetX,labelY:box.labelY*zoom+offsetY,size:box.size*zoom}));
        labels.sort((a,b)=>Number(b.selected)-Number(a.selected)||a.labelY-b.labelY);
        for(const box of labels) drawLabel(box,occupied);
        ctx.setTransform(dpr*zoom,0,0,dpr*zoom,dpr*offsetX,dpr*offsetY);
      }else if(w<600) {
        const occupied=[];
        const priority=hitboxes.find(box=>box.selected);
        if(priority) drawLabel(priority,occupied);
        for(let i=hitboxes.length-1;i>=0;i--) if(hitboxes[i]!==priority) drawLabel(hitboxes[i],occupied);
      } else {
        for(const box of hitboxes) drawLabel(box);
      }
    }
    for(const effect of battle.effects) if(!worldMode||zoom>=(economy?.44:.29)&&visible(effect.x,effect.y,530))drawEffect(effect);
    if(!clean){
      if(worldMode){
        const now=performance.now();
        if(now-survivalMapTime>(economy?220:82)){scene.radar(map,battle,spectator.view,w,h);survivalMapTime=now;}
      }else if(clock-lastMap>.08 || clock<lastMap){drawMap(battle,clock);lastMap=clock;}
    }
  }

  function pick(event) {
    const rect=canvas.getBoundingClientRect();
    const x=(event.clientX-rect.left-offsetX)/zoom, y=(event.clientY-rect.top-offsetY)/zoom;
    for(let i=hitboxes.length-1;i>=0;i--) {
      const box=hitboxes[i];
      if(Math.abs(x-box.x)<box.size*.45 && y>box.labelY-9 && y<box.y+7) return box.f;
    }
    if(worldMode&&lastBattle){
      let best=Math.max(16,9/zoom),found;
      for(const item of lastBattle.loot){
        if(item.taken)continue;
        const d=Math.hypot(item.x-x,item.y-y);
        if(d<best){best=d;found=item;}
      }
      return found;
    }
  }

  function setZoom(value) {
    targetZoom=Math.max(1,Math.min(2.1,value));
    return targetZoom;
  }
  return {render,pick,setZoom,spectator};
}


