const folder='./assets/world-v05/';
const definitions={
 structures:{cols:4,rows:3,names:['city','ruin','farm','shop','bunker','sandbags','hangar','works','crane','shed','water','watch'],
  boxes:[[37,21,325,353],[11,27,317,358],[18,64,357,351],[42,91,330,352],[15,83,348,305],[12,81,349,302],
   [11,47,347,306],[18,21,345,361],[33,6,335,338],[5,89,356,337],[86,6,277,341],[96,0,274,345]]},
 props:{cols:4,rows:3,names:['pine','maple','oak','shrub','boulder','monolith','pickup','hatch','red-container','blue-container','concrete','rubble'],
  boxes:[[62,11,310,349],[22,25,337,343],[14,41,351,336],[50,124,319,333],[21,51,340,328],[43,28,319,328],
   [18,49,342,328],[36,56,342,324],[29,46,336,339],[29,46,337,340],[19,77,338,312],[19,84,348,305]]},
 bridges:{cols:2,rows:2,names:['truss','stone','bailey','coast'],
  boxes:[[49,97,840,379],[44,129,842,384],[43,99,844,336],[39,104,845,370]]}
};
export const bridgeArt=definitions.bridges.names;
export const openWorldArt=async()=>{
  const urls=[...Object.keys(definitions),'textures'];
  const files=await Promise.all(urls.map(async name=>{
    const image=new Image();
    image.src=folder+name+'.webp';
    try{await image.decode();return [name,image];}catch{return [name,null];}
  }));
  const frames=new Map();
  for(const [sheet,img] of files){
    if(!img||!definitions[sheet])continue;
    const {cols,rows,names,boxes}=definitions[sheet];
    for(const [i,name] of names.entries()){
      const dx=Math.floor(i%cols*img.width/cols),dy=Math.floor(Math.floor(i/cols)*img.height/rows);
      const [x,y,right,bottom]=boxes[i];
      frames.set(name,{img,x:dx+x,y:dy+y,w:right-x,h:bottom-y});
    }
  }
  return {frames,textures:files.at(-1)[1]};
};
export function objectArt(o){
  if(o.art)return o.art;
  const n=Math.floor(o.x*371+o.y*589)%19;
  switch(o.type){
    case 'building': return n%4===0?'ruin':'city';
    case 'house': return n%4<2?'farm':'shop';
    case 'warehouse': return o.region==='port'?(n%7===0?'crane':'shed'):(n%9===0?'water':'works');
    case 'barrier': return o.region==='base'?'sandbags':'concrete';
    case 'hangar': return o.region==='base'?(n%5===0?'watch':'bunker'):'hangar';
    case 'ruin': return n%4===0?'ruin':'rubble';
    case 'rock': return n%5===0?'monolith':'boulder';
    case 'tree': return o.region==='forest'||n%5<2?'pine':n%5===2?'maple':'oak';
    case 'container': return n%3===0?'red-container':'blue-container';
    case 'car': return n%3===0?'pickup':'hatch';
    case 'tank': return n%3===0?'water':'blue-container';
    default: return 'shrub';
  }
}
export function drawFrame(ctx,frame,x,y,w,h){
  if(frame)ctx.drawImage(frame.img,frame.x,frame.y,frame.w,frame.h,x,y,w,h);
}
export function paintObject(ctx,o,frames){
  const kind=objectArt(o), frame=frames.get(kind);
  if(!frame)return;
  const flora=o.type==='tree'||o.type==='shrub';
  const slender=kind==='watch'||kind==='water';
  const width=o.w*(flora?1.43:slender?.87:1.18);
  const height=Math.min((width*frame.h/frame.w)*(flora?1.31:.94),o.h+(flora?94:244));
  const cx=o.x+o.w*.5, foot=o.y+o.h*.83;
  ctx.fillStyle='#0a171ab2';ctx.beginPath();
  ctx.ellipse(cx+width*.16,foot+o.h*.03,width*.65,Math.max(9,o.h*.24),.15,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#0c13158a';ctx.beginPath();
  ctx.ellipse(cx,foot,width*.45,Math.max(5,o.h*.16),0,0,Math.PI*2);ctx.fill();
  drawFrame(ctx,frame,cx-width*.5,foot-height,width,height);
}
