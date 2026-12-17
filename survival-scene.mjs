import {WORLD,CHUNK,districts,chunks,obstacles,interiors} from './survival-map.mjs';
import {rarities,planeAt,airborneAt} from './survival.mjs';
import {disc,surface,aircraft,canopy} from './assets/world.mjs';
import {createTerrainPainter} from './assets/terrain.mjs';
import {openWorldArt,paintObject,objectArt} from './assets/world-art.mjs';

const {w,h}=WORLD, cols=w/CHUNK, tau=Math.PI*2;
const between=(a,min,max)=>Math.max(min,Math.min(a,max));
export function createSurvivalScene(){
  const atlas=surface(1200,1200), ap=atlas.getContext('2d',{alpha:false}), ratio=atlas.width/w;
  const {paintTerrain,setTextures}=createTerrainPainter();
  let art=new Map();
  const ordered=new Map(Array.from(chunks,([key,items])=>[key,[...items].sort((a,b)=>a.y+a.h-b.y-b.h)]));
  const atlasObjects=[...obstacles].sort((a,b)=>a.y+a.h-b.y-b.h);
  const cache=new Map(),lights=[],smoke=[];
  for(const o of obstacles){
    const kind=objectArt(o),px=o.x+o.w*.5,py=o.y+o.h*.79;
    if(['hangar','shed','shop','crane','watch'].includes(kind))lights.push({x:px,y:py-33,kind});
    if(kind==='works'||kind==='ruin'&&o.art)smoke.push({x:px+o.w*.29,y:py-o.h*.95,seed:o.x*.05});
  }
  function bakeAtlas(){
    ap.setTransform(ratio,0,0,ratio,0,0);
    paintTerrain(ap,0,0,w,h,0,art);
    for(const o of atlasObjects)paintObject(ap,o,art);
    ap.strokeStyle='#83b3a988';ap.lineWidth=18;ap.strokeRect(12,12,w-24,h-24);
  }
  const terrain=surface(1,1), ground=terrain.getContext('2d',{alpha:false});
  let last='';
  bakeAtlas();
  openWorldArt().then(({frames,textures})=>{
    art=frames;setTextures(textures);bakeAtlas();cache.clear();last='';
  });
  function chunk(cx,cy,lod){
    const cell=cy*cols+cx,key=cell+lod*cols*cols;
    let tile=cache.get(key);
    if(tile){cache.delete(key);cache.set(key,tile);return tile;}
    const resolution=lod===2?1:.55;
    tile=surface(CHUNK*resolution,CHUNK*resolution);
    const pen=tile.getContext('2d',{alpha:false}),x=cx*CHUNK,y=cy*CHUNK;
    pen.setTransform(resolution,0,0,resolution,-x*resolution,-y*resolution);
    paintTerrain(pen,x,y,CHUNK,CHUNK,lod,art);
    for(const o of ordered.get(cell)??[])if(!o.interior)paintObject(pen,o,art);
    cache.set(key,tile);
    if(cache.size>58)cache.delete(cache.keys().next().value);
    return tile;
  }
  function paintGround(view,width,height,dpr,economy){
    const {x,y,scale}=view;
    const key=[x.toFixed(2),y.toFixed(2),scale.toFixed(5),width,height,dpr,economy].join(',');
    if(last===key)return;
    const tw=Math.round(width*dpr),th=Math.round(height*dpr);
    if(terrain.width!==tw||terrain.height!==th){terrain.width=tw;terrain.height=th;}
    ground.setTransform(1,0,0,1,0,0);
    ground.fillStyle='#0a1621';ground.fillRect(0,0,tw,th);
    ground.setTransform(scale*dpr,0,0,scale*dpr,x*dpr,y*dpr);
    const [left,top,right,bottom]=[-x/scale,-y/scale,(width-x)/scale,(height-y)/scale];
    const x0=between(Math.floor(left/CHUNK),0,cols-1),x1=between(Math.floor(right/CHUNK),0,cols-1);
    const y0=between(Math.floor(top/CHUNK),0,cols-1),y1=between(Math.floor(bottom/CHUNK),0,cols-1);
    // Keep the geographic atlas as a low-resolution fallback while visible chunks are decoded.
    const count=(x1-x0+1)*(y1-y0+1);
    const lod=!economy&&scale>=.72?2:1;
    if(count>(economy?24:53)||scale<(economy?.42:.26))ground.drawImage(atlas,0,0,w,h);
    else{
      let budget=lod===2?2:3,pending=false;
      const pixel=scale*dpr;
      ground.setTransform(1,0,0,1,0,0);
      for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){
        const key=cy*cols+cx+lod*cols*cols,has=cache.has(key),px=cx*CHUNK,py=cy*CHUNK;
        const tx=Math.round(px*pixel+x*dpr),ty=Math.round(py*pixel+y*dpr);
        const sw=Math.round((px+CHUNK)*pixel+x*dpr)-tx,sh=Math.round((py+CHUNK)*pixel+y*dpr)-ty;
        if(!has&&!budget){
          pending=true;
          ground.drawImage(atlas,px*ratio,py*ratio,CHUNK*ratio,CHUNK*ratio,tx,ty,sw,sh);
        }else{
          if(!has)budget--;
          ground.drawImage(chunk(cx,cy,lod),tx,ty,sw,sh);
        }
      }
      if(pending){last='';return;}
    }
    last=key;
  }
  const lootMarks=rarities.map(r=>{
    const stamp=surface(28,28), pen=stamp.getContext('2d');
    const glow=pen.createRadialGradient(14,14,2,14,14,14);
    glow.addColorStop(0,r.color+'b0');glow.addColorStop(1,r.color+'00');
    pen.fillStyle=glow;pen.fillRect(0,0,28,28);
    pen.translate(14,14);pen.rotate(Math.PI/4);
    pen.fillStyle=r.color;pen.fillRect(-4,-4,8,8);pen.fillStyle='#152332';pen.fillRect(-2,-2,4,4);
    return stamp;
  });
  const makeGlow=(color,edge)=>{
    const stamp=surface(64,64),pen=stamp.getContext('2d');
    const glow=pen.createRadialGradient(32,32,1,32,32,32);
    glow.addColorStop(0,color);glow.addColorStop(.38,edge);glow.addColorStop(1,edge.slice(0,7)+'00');
    pen.fillStyle=glow;pen.fillRect(0,0,64,64);
    return stamp;
  };
  const ember=makeGlow('#ffcc85bf','#ffa0524c'),mist=makeGlow('#afb8a982','#65768455');
  const floorCache=new WeakMap();
  const floors={'Small House':'#443f38',Warehouse:'#3a4650',Office:'#29484c',Hangar:'#4b4d48',Shack:'#534839','Military Building':'#3d483c'};
  function floor(o){
    if(floorCache.has(o))return floorCache.get(o);
    const layer=surface(Math.ceil(o.w+22),Math.ceil(o.h+22)),pen=layer.getContext('2d');
    const {frame,north,partitions,furniture,door,windows,kind}=o.interior;
    pen.translate(11-o.x,11-o.y);
    pen.fillStyle='#060c15cd';pen.fillRect(o.x-7,o.y-7,o.w+14,o.h+14);
    pen.fillStyle=floors[kind];pen.fillRect(o.x,o.y,o.w,o.h);
    pen.strokeStyle='#9ac7bf24';pen.lineWidth=1;pen.beginPath();
    for(let x=o.x+11;x<o.x+o.w;x+=13){pen.moveTo(x,o.y);pen.lineTo(x,o.y+o.h);}
    for(let y=o.y+11;y<o.y+o.h;y+=13){pen.moveTo(o.x,y);pen.lineTo(o.x+o.w,y);}
    pen.stroke();
    for(const p of [...frame,...north,...partitions,...furniture]){
      pen.fillStyle='#09141c';pen.fillRect(p.x,p.y,p.w,p.h+3);
      pen.fillStyle='#607775';pen.fillRect(p.x,p.y,p.w,Math.min(3,p.h));
    }
    for(const p of windows){pen.fillStyle='#68e6f0';pen.fillRect(p.x,p.y,p.w,3);}
    pen.strokeStyle='#ffd58e';pen.setLineDash([4,3]);pen.beginPath();
    pen.moveTo(door.x-13,door.y-3);pen.lineTo(door.x+13,door.y-3);pen.stroke();pen.setLineDash([]);
    floorCache.set(o,layer);
    return layer;
  }
  function draw(ctx,b,viewport,scale,clock,paratrooper){
    const cutaways=new Set();
    if(scale>=.26){
      if(scale>=.53) for(const f of b.fighters)if(f.hp>0&&f.building)cutaways.add(f.building);
      for(const o of interiors)if(viewport(o.x+o.w/2,o.y+o.h/2,Math.max(o.w,o.h)*1.5)){
        if(cutaways.has(o))ctx.drawImage(floor(o),o.x-11,o.y-11);
        else paintObject(ctx,o,art);
      }
      for(const cloud of b.smoke)if(viewport(cloud.x,cloud.y,cloud.radius+20)){
        const {x,y,radius}=cloud;
        for(let i=0;i<7;i++){
          const angle=i*tau/7+clock*.27, r=radius*(.43+.1*Math.sin(clock+i));
          ctx.globalAlpha=.78;
          ctx.drawImage(mist,x+Math.cos(angle)*radius*.46-r,y+Math.sin(angle)*radius*.46-r,2*r,2*r);
        }
        ctx.globalAlpha=1;
      }
    }
    if(scale>=.52){
      for(const light of lights)if(viewport(light.x,light.y,104)){
        ctx.globalAlpha=.73+.22*Math.sin(clock*2+light.x);
        ctx.drawImage(ember,light.x-55,light.y-42,110,84);
      }
      for(const source of smoke)if(viewport(source.x,source.y,268)){
        for(let i=0;i<5;i++){
          const life=(clock*.34+source.seed+i*.2)%1, r=16+life*46;
          ctx.globalAlpha=Math.sin(life*Math.PI)*.51;
          ctx.drawImage(mist,source.x+58*life-r,source.y-122*life-r,r*2,r*2);
        }
      }
      ctx.globalAlpha=1;
    }
    const {x,y,r}=b.zone;
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.arc(x,y,r,0,tau);
    ctx.fillStyle=b.closing?'#3b194b89':'#142a5966';ctx.fill('evenodd');
    disc(ctx,x,y,r);ctx.strokeStyle=b.closing?'#a3a9ff':'#6faaf2';ctx.lineWidth=Math.max(3,1.3/scale);ctx.stroke();
    ctx.strokeStyle='#5392ff38';ctx.lineWidth=Math.max(17,3/scale);ctx.stroke();
    if(b.nextZone.r<r){
      ctx.setLineDash([Math.max(15,4/scale),Math.max(12,3/scale)]);disc(ctx,b.nextZone.x,b.nextZone.y,b.nextZone.r);
      ctx.strokeStyle='#9cd7fbb0';ctx.lineWidth=Math.max(2,1/scale);ctx.stroke();ctx.setLineDash([]);
    }
    if(scale<.29){
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='800 '+Math.round(10/scale)+'px system-ui';
      for(const d of districts) if(viewport(d.x,d.y,100)){
        ctx.fillStyle='#18272bec';disc(ctx,d.x,d.y,4.3/scale);ctx.fill();
        ctx.strokeStyle=d.color;ctx.lineWidth=1.25/scale;ctx.stroke();
        ctx.lineWidth=3.8/scale;ctx.strokeStyle='#0e171de8';
        ctx.strokeText(d.name,d.x,d.y+12/scale,100/scale);
        ctx.fillStyle='#e7e3cc';ctx.fillText(d.name,d.x,d.y+12/scale,100/scale);
      }
      ctx.textAlign='start';ctx.textBaseline='alphabetic';
    }else{
      for(const item of b.loot) if(!item.taken&&(!item.building||item.entrance||cutaways.has(item.building))&&viewport(item.x,item.y,20)){
        const size=item.rarity?29:21;
        ctx.drawImage(lootMarks[item.rarity],item.x-size/2,item.y-size/2,size,size);
      }
      for(const f of b.fighters) if(f.hp>0&&f.landed&&f.moving&&viewport(f.x,f.y,45)){
        ctx.beginPath();ctx.moveTo(f.oldX,f.oldY);ctx.lineTo(f.x,f.y);
        ctx.strokeStyle=f.color+'58';ctx.lineWidth=5;ctx.stroke();
      }
    }
    if(b.elapsed<b.flight.time){
      const p=planeAt(b),{from,to}=b.flight;
      if(scale<.23){
        ctx.strokeStyle='#9bedec90';ctx.lineWidth=1.6/scale;ctx.setLineDash([6/scale,5/scale]);ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);ctx.stroke();ctx.setLineDash([]);
      }
      if(viewport(p.x,p.y,560)){
        const factor=Math.max(1,.16/scale);
        ctx.save();ctx.translate(p.x,p.y);ctx.scale(factor,factor);
        aircraft(ctx,0,0,Math.atan2(to.y-from.y,to.x-from.x),scale>.23?260:0,clock);ctx.restore();
      }
    }
    for(const f of b.fighters){
      if(!f.landed&&f.action==='PARACHUTING'){
        const p=airborneAt(b,f);
        if(!viewport(p.x,p.y,680))continue;
        const lift=scale>.24?p.lift:0, factor=Math.max(1,.13/scale);
        canopy(ctx,p.x,p.y-lift,f.color,factor);
        if(scale>=.28)paratrooper(f,p.x,p.y-lift);
        else{disc(ctx,p.x,p.y-lift,8*factor);ctx.fillStyle=f.color;ctx.fill();}
      }
    }
    const drop=b.drop;
    if(!drop||!viewport(drop.x,drop.y,430))return;
    const lift=Math.max(0,drop.landing-b.elapsed)*43,dy=drop.y-lift, factor=Math.max(1,.22/scale);
    ctx.save();ctx.translate(drop.x,drop.y);ctx.scale(factor,factor);
    ctx.lineWidth=2.8;ctx.strokeStyle='#ffc468';ctx.fillStyle='#ffc468';
    disc(ctx,0,0,28+(Math.sin(b.elapsed*6)+1)*6);ctx.stroke();
    const offset=(dy-drop.y)/factor;
    if(lift>0)canopy(ctx,0,offset,'#ef9970',.86);
    ctx.fillStyle='#352b2c';ctx.fillRect(-14,offset-14,28,23);
    ctx.strokeRect(-14,offset-14,28,23);
    ctx.fillStyle='#ffc468';ctx.fillRect(-5,offset-14,10,23);
    ctx.restore();
  }
  function radar(ctx,b,view,width,height){
    const mw=ctx.canvas.width,mh=ctx.canvas.height,sx=mw/w,sy=mh/h;
    ctx.drawImage(atlas,0,0,mw,mh);
    ctx.save();ctx.scale(sx,sy);
    for(const [zone,color,dashed] of [[b.zone,'#a4baff',false],[b.nextZone,'#e0edff',true]]){
      ctx.lineWidth=dashed?64:79;ctx.strokeStyle=color;ctx.setLineDash(dashed?[160,135]:[]);
      disc(ctx,zone.x,zone.y,zone.r);ctx.stroke();
    }
    ctx.restore();
    for(const item of b.loot) if(!item.taken&&item.rarity>0){
      ctx.fillStyle=rarities[item.rarity].color;ctx.fillRect(item.x*sx,item.y*sy,1.25,1.25);
    }
    for(const f of b.fighters) if(f.hp>0&&(f.landed||f.action==='PARACHUTING')){
      const p=f.landed?f:airborneAt(b,f);
      ctx.fillStyle=f.color;disc(ctx,p.x*sx,p.y*sy,f.landed?1.85:2.4);ctx.fill();
    }
    if(b.elapsed<b.flight.time){
      const p=planeAt(b);ctx.fillStyle='#a1f6ff';disc(ctx,p.x*sx,p.y*sy,3.2);ctx.fill();
    }
    if(b.drop){ctx.strokeStyle='#ffc468';ctx.lineWidth=2;disc(ctx,b.drop.x*sx,b.drop.y*sy,4.5);ctx.stroke();}
    ctx.strokeStyle='#fbffff';ctx.lineWidth=1.7;
    ctx.strokeRect(-view.x/view.scale*sx,-view.y/view.scale*sy,width/view.scale*sx,height/view.scale*sy);
  }
  return {draw,radar,terrain,paintGround};
}
