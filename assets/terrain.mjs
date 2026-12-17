import {WORLD,CHUNK,districts,roads,runway,bridges,riverWidth,riverX,coast,seeded} from '../survival-map.mjs';
import {surface} from './world.mjs';
import {bridgeArt,drawFrame} from './world-art.mjs';

const {w,h}=WORLD,tau=Math.PI*2, gridSize=600;
const rgb={
  forest:[28,63,54], meadow:[72,89,58], stone:[82,84,79], earth:[82,69,52], town:[73,77,75],
  sand:[128,112,79], water:[24,59,71], deep:[18,43,57]
};
const clamp=x=>Math.max(0,Math.min(1,x));
const blend=(a,b,v)=>a.map((c,i)=>c+(b[i]-c)*v);
const point=(p,x,y)=>p.lineTo(x,y);
const elevation=(x,y)=>.46*Math.sin(x*.00081+y*.00037)+.37*Math.cos(x*.00112-y*.00067)+
  .22*Math.sin(x*.00198+y*.00122)+.11*Math.cos(x*.0045-y*.0023);
const brushColor=['#12372d','#2a5140','#869565','#b5a36b'];

const roadsPaint=roads.map(r=>{
  const path=new Path2D();
  r.samples.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));
  return {...r,path};
});
const tributaries=[
  [[200,6680],[1250,6445,2150,6520,2970,6100],[3720,5730,4240,6530,4960,6830],[5610,7040,6240,6340,6990,6490]],
  [[6700,2810],[7690,2710,8070,2850,8580,3100],[9200,3410,9380,3110,9870,2770],[10400,2410,11010,2570,12000,2430]],
  [[6380,9850],[5710,9910,5500,9590,5190,9290],[4880,8990,4370,9190,3950,9730]]
].map(([start,...segments])=>{
  const path=new Path2D();
  path.moveTo(...start);
  for(const segment of segments)path.bezierCurveTo(...segment);
  return path;
});

export function createTerrainPainter(){
  const base=surface(gridSize,gridSize), basePen=base.getContext('2d');
  const masks=Array.from({length:3},()=>surface(gridSize,gridSize).getContext('2d'));
  const mapPixels=basePen.createImageData(gridSize,gridSize);
  const maskPixels=masks.map(mask=>mask.createImageData(gridSize,gridSize));
  const random=seeded(10699);
  const towns=districts.filter(d=>['city','base','works','port','air','ruins'].includes(d.type));
  for(let j=0;j<gridSize;j++){
    const y=(j+.5)*h/gridSize, shore=coast(y),river=riverX(y),width=riverWidth(y);
    for(let i=0;i<gridSize;i++){
      const x=(i+.5)*w/gridSize,index=(j*gridSize+i)*4;
      const a=elevation(x,y),slope=35*(elevation(x+85,y+65)-a);
      const distance=Math.min(x-shore,Math.abs(x-river)-width);
      const vegetation=clamp(.62+a*.47+Math.sin(x*.0042+y*.0048)*.095+Math.cos(x*.008-y*.006)*.08);
      const earth=clamp(.23-a*.58+Math.cos(x*.0016-y*.00178)*.24);
      const highland=clamp((a-.43)*1.7)*clamp((y-6900)/2550)*clamp((4800-x)/3200);
      let town=0;
      for(const d of towns){
        const ux=(x-d.x)/1500,uy=(y-d.y)/1270;
        town=Math.max(town,Math.max(0,1-ux*ux-uy*uy+(vegetation-.52)*.85)**2);
      }
      const sand=clamp(1-distance/227)*clamp((distance+25)/35);
      let color=blend(blend(rgb.meadow,rgb.forest,vegetation*.94),rgb.earth,earth*.74);
      color=blend(blend(blend(color,rgb.stone,highland),rgb.town,clamp(town)*.89),rgb.sand,sand*.91);
      if(distance<0)color=blend(rgb.water,rgb.deep,clamp(-distance/230));
      const contour=Math.abs((a*13)%1)<.067&&distance>125?-.85:0;
      const grain=(random()-.5)*(distance<0?4.0:10);
      for(let k=0;k<3;k++)mapPixels.data[index+k]=color[k]+grain+slope+contour*4.8;
      mapPixels.data[index+3]=255;
      const land=clamp(distance/38);
      const weights=[(1-earth*.84)*(1-sand)*(1-clamp(town)*.66),earth*.83+clamp(town)*.45,sand];
      weights.forEach((weight,k)=>maskPixels[k].data[index+3]=land*clamp(weight)*255);
    }
  }
  basePen.putImageData(mapPixels,0,0);
  masks.forEach((mask,i)=>mask.putImageData(maskPixels[i],0,0));
  const stamp=surface(CHUNK,CHUNK),stampPen=stamp.getContext('2d');
  let patterns=[];
  function setTextures(sheet){
    if(!sheet)return;
    const sw=sheet.width/2,sh=sheet.height/2;
    patterns=Array.from({length:4},(_,i)=>{
      const tile=surface(256,256),p=tile.getContext('2d');
      // Mirror adjacent samples so each edge wraps cleanly across world-space chunks.
      for(let y=0;y<2;y++)for(let x=0;x<2;x++){
        p.setTransform(x?-1:1,0,0,y?-1:1,x*256,y*256);
        p.drawImage(sheet,(i%2)*sw+2,Math.floor(i/2)*sh+2,sw-4,sh-4,0,0,128,128);
      }
      return p.createPattern(tile,'repeat');
    });
  }
  function paintTerrain(ctx,x,y,width,height,lod,art){
    const detail=lod===2, mid=lod>0;
    const g=gridSize/w;
    ctx.drawImage(base,x*g,y*g,width*g,height*g,x,y,width,height);
    if(detail&&patterns.length){
      ctx.save();ctx.globalCompositeOperation='soft-light';ctx.globalAlpha=.67;
      masks.forEach((mask,i)=>{
        stampPen.setTransform(1,0,0,1,-x,-y);
        stampPen.globalCompositeOperation='copy';stampPen.fillStyle=patterns[i];stampPen.fillRect(x,y,width,height);
        stampPen.globalCompositeOperation='destination-in';
        stampPen.drawImage(mask.canvas,x*g,y*g,width*g,height*g,x,y,width,height);
        ctx.drawImage(stamp,x,y);
      });
      ctx.restore();
    }
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    for(const creek of tributaries){
      ctx.strokeStyle='#bab18145';ctx.lineWidth=52;ctx.stroke(creek);
      ctx.strokeStyle='#4c7880b0';ctx.lineWidth=27;ctx.stroke(creek);
      ctx.strokeStyle='#86a4a358';ctx.lineWidth=8;ctx.stroke(creek);
    }
    const waterRandom=seeded((x+343)*3613+y*9941);
    if(mid){
      for(let i=0;i<76;i++){
        const px=x+waterRandom()*width,py=y+waterRandom()*height,off=Math.min(px-coast(py),Math.abs(px-riverX(py))-riverWidth(py));
        if(off<0){
          ctx.fillStyle=i%4?'#9acccc32':'#b4e5df65';
          const ripple=8+waterRandom()*40;
          ctx.fillRect(px,py,ripple,detail?1.8:3.2);
        }else if(detail){
          ctx.fillStyle=brushColor[i%brushColor.length]+'21';
          ctx.beginPath();ctx.ellipse(px,py,4+waterRandom()*19,2+waterRandom()*5,i*.2,0,tau);ctx.fill();
        }
      }
    }
    paintLandmarks(ctx,detail);
    for(const road of roadsPaint){
      const {path,major,x0,y0,x1,y1}=road;
      if(x>x1||y>y1||x+width<x0||y+height<y0)continue;
      ctx.lineWidth=road.width+(major?23:14);ctx.strokeStyle=major?'#1e302e':'#6e6650';ctx.stroke(path);
      ctx.lineWidth=road.width;ctx.strokeStyle=major?'#40484a':'#917c57';ctx.stroke(path);
      if(detail&&patterns.length){
        ctx.strokeStyle=patterns[major?3:1];ctx.globalAlpha=.52;ctx.stroke(path);ctx.globalAlpha=1;
      }
      if(major){
        ctx.strokeStyle=mid?'#baad78a2':'#d6b988b0';ctx.lineWidth=mid?3:13;
        ctx.setLineDash(mid?[26,35]:[82,29]);ctx.stroke(path);ctx.setLineDash([]);
      }
    }
    const r=runway;
    if(r.x<x+width&&r.x+r.w>x&&r.y<y+height&&r.y+r.h>y){
      ctx.fillStyle='#233037';ctx.fillRect(r.x-21,r.y-21,r.w+42,r.h+42);
      ctx.fillStyle='#4a5152';ctx.fillRect(r.x,r.y,r.w,r.h);
      if(detail&&patterns.length){
        ctx.globalAlpha=.64;ctx.fillStyle=patterns[3];ctx.fillRect(r.x,r.y,r.w,r.h);ctx.globalAlpha=1;
      }
      ctx.strokeStyle='#c6b895a0';ctx.lineWidth=mid?3:10;ctx.strokeRect(r.x+8,r.y+8,r.w-16,r.h-16);
      ctx.fillStyle='#ddd7b1b9';
      for(let i=165;i<r.w-165;i+=108)ctx.fillRect(r.x+i,r.y+r.h*.5,57,5);
      for(const px of [r.x+39,r.x+r.w-96])for(let i=0;i<8;i++)ctx.fillRect(px,r.y+27+i*29,58,9);
      ctx.font='bold 61px system-ui';ctx.fillText('09',r.x+116,r.y+87);ctx.fillText('27',r.x+r.w-173,r.y+224);
    }
    for(const [i,py] of bridges.entries()){
      const px=riverX(py),frame=art.get(bridgeArt[i]),span=765,deck=260;
      if(px+span/2<x||px-span/2>x+width||py+deck<y||py-deck>y+height)continue;
      ctx.fillStyle='#172831';ctx.fillRect(px-span/2,py-63,span,139);
      if(frame)drawFrame(ctx,frame,px-span/2,py-deck*.51,span,deck);
      else{
        ctx.strokeStyle='#a9a287';ctx.lineWidth=8;
        for(const side of [-1,1]){
          ctx.beginPath();ctx.moveTo(px-span/2,py+side*81);ctx.lineTo(px+span/2,py+side*81);ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
  return {paintTerrain,setTextures};
}

function paintLandmarks(ctx,detail){
  const quay=new Path2D('M 744 7200 L 1290 7200 L 1330 8070 L 985 8340 L 674 8170 L 688 7960 L 346 7975 L 346 7820 L 725 7805 L 731 7500 L 417 7510 L 417 7355 L 744 7350 Z');
  ctx.strokeStyle='#22434a';ctx.lineWidth=27;ctx.stroke(quay);
  ctx.fillStyle='#777565';ctx.fill(quay);
  ctx.strokeStyle='#b3a78a';ctx.lineWidth=9;ctx.stroke(quay);
  if(detail){
    ctx.save();ctx.clip(quay);ctx.strokeStyle='#292d2e55';ctx.lineWidth=3;
    for(let x=320;x<1340;x+=26){ctx.beginPath();ctx.moveTo(x,7200);point(ctx,x+68,8300);ctx.stroke();}
    ctx.restore();
  }
  const field=new Path2D('M 3560 7960 Q 3930 7790 4290 8010 Q 4590 8180 4900 8120 L 4730 8490 Q 4290 8450 3920 8720 L 3590 8600 Q 3500 8300 3560 7960 Z');
  ctx.fillStyle='#7d864f73';ctx.fill(field);
  ctx.save();ctx.clip(field);ctx.strokeStyle='#bbc18b44';ctx.lineWidth=detail?5:13;
  for(let y=7650;y<8950;y+=detail?32:71){ctx.beginPath();ctx.moveTo(3480,y);ctx.quadraticCurveTo(4230,y-220,5000,y+130);ctx.stroke();}
  ctx.restore();
  const apron=new Path2D('M 4430 4880 L 4430 4660 L 5160 4560 L 5560 4770 L 5570 5240 L 4490 5300 Z');
  ctx.fillStyle='#515a5980';ctx.fill(apron);
}
