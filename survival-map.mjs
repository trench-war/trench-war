import {interiorFor,contains,crosses,roomPath} from './interiors.mjs';

export const WORLD={w:12000,h:12000,tile:48};
export const CHUNK=600;
const {w,h,tile}=WORLD, cols=w/tile, rows=h/tile;
export function seeded(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
const site=(x,y,name,sub,type,ground,color)=>({x,y,name,sub,type,ground,color});
export const districts=[
  site(1750,1750,'GHOST DISTRICT','ABANDONED CITY','city','#283546','#8cf0dd'),
  site(4400,1800,'BLACKWATCH','MILITARY BASE','base','#293c36','#b6ec8a'),
  site(9700,1700,'NIGHTFALL PINES','FOREST','forest','#1b3936','#77d9b6'),
  site(1750,4750,'IRONWORKS','INDUSTRIAL COMPLEX','works','#38323b','#ffa878'),
  site(4380,4350,'VECTOR FIELD','AIRFIELD','air','#303c46','#a2d5fb'),
  site(9350,4300,'LANTERN RIDGE','HILL SETTLEMENT','village','#363844','#f8d898'),
  site(1850,7970,'SALT QUAY','CARGO PORT','port','#293b47','#86d8ff'),
  site(4450,8190,'ASHEN PRAIRIE','OPEN FIELDS','field','#344137','#d0e592'),
  site(9680,8200,'THE BREACH','RUINED FORTIFICATIONS','ruins','#42353d','#f3a09b'),
  site(9480,10820,'CINDER CROSSING','RIVERSIDE VILLAGE','village','#343e42','#e0afef'),
  site(4250,10720,'GLASSWATER','RIVER & BRIDGES','river','#253944','#8ed0e9'),
  site(1550,10600,'BASALT FLATS','ROCKY UPLANDS','rocks','#333544','#b6b3f4')
];
export const river=[[6820,0],[6550,1150],[6970,2500],[6350,3700],[6220,4800],[6820,5900],[7260,7050],[6990,8350],[6350,9600],[6430,10850],[6770,12000]];
export const bridges=[1560,4240,7620,10420];
const mix=(a,b,t)=>a+(b-a)*t;
export function riverX(y){
  let i=1;
  while(i<river.length-1&&y>river[i][1])i++;
  const a=river[i-1],b=river[i],p=river[Math.max(0,i-2)],q=river[Math.min(river.length-1,i+1)];
  const t=(y-a[1])/(b[1]-a[1]), slope=(m,n)=>(n[0]-m[0])/(n[1]-m[1])*(b[1]-a[1]);
  return mix(a[0],b[0],t*t*(3-2*t))+slope(p,b)*t*(1-t)**2+slope(a,q)*t*t*(t-1);
}
export const riverWidth=y=>225+27*Math.sin(y*.0023)+24*Math.sin(y*.00071);
const bay=y=>Math.exp(-(((y-7680)/1330)**2));
export const coast=y=>Math.max(0,165+220*Math.sin(y*.0013)+95*Math.cos(y*.0024)+860*bay(y));
export const wet=(x,y)=>x<coast(y)||Math.abs(x-riverX(y))<riverWidth(y)&&!bridges.some(by=>Math.abs(y-by)<105);
function curve(points,width,major=false){
  const samples=[];
  for(let i=1;i<points.length;i++){
    const p=points[Math.max(0,i-2)],a=points[i-1],b=points[i],q=points[Math.min(i+1,points.length-1)];
    const steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/85);
    for(let j=0;j<steps;j++){
      const t=j/steps;
      samples.push(a.map((v,k)=>mix(v,b[k],t*t*(3-2*t))+(b[k]-p[k])*.5*t*(1-t)**2+(q[k]-v)*.5*t*t*(t-1)));
    }
  }
  samples.push(points.at(-1));
  const xs=samples.map(p=>p[0]),ys=samples.map(p=>p[1]);
  return {samples,width,major,x0:Math.min(...xs)-width,y0:Math.min(...ys)-width,x1:Math.max(...xs)+width,y1:Math.max(...ys)+width};
}
const [a,b,c,d]=bridges, crossing=y=>[riverX(y),y];
export const roads=[
  curve([[440,1990],[1420,2410],[2470,1960],[3650,1830],[5150,1450],[6120,a],crossing(a),[7430,a],[8640,2050],[11080,2770]],114,true),
  curve([[320,3850],[1490,4250],[2620,4370],[3400,3970],[4600,4420],[5690,b],crossing(b),[7000,b],[8240,4500],[9410,4850],[11630,4260]],122,true),
  curve([[1040,8390],[2260,7640],[3290,7240],[4420,7690],[5820,8050],[6510,c],crossing(c),[7930,c],[8730,7970],[10100,7720],[11610,6950]],118,true),
  curve([[700,11220],[2450,10900],[3650,10190],[4860,10480],[5700,d],crossing(d),[7160,d],[8610,10760],[9860,10330],[11360,10680]],103,true),
  curve([[2680,530],[2830,1490],[2470,1960],[2600,3040],[2620,4370],[2390,5810],[3290,7240],[3430,9010],[3650,10190],[3100,11520]],93,true),
  curve([[8810,410],[8640,2050],[8050,3340],[8240,4500],[9130,5990],[8730,7970],[8370,9060],[8610,10760],[9300,11700]],82,true),
  curve([[10400,390],[9740,1350],[10270,2260],[9750,3130],[9410,4850]],42),
  curve([[460,2780],[1350,3290],[2340,2980],[2600,3040]],38),
  curve([[2260,7640],[2820,8600],[2230,9750],[2450,10900]],47),
  curve([[3430,9010],[4420,8720],[5550,8320],[5820,8050]],39),
  curve([[9520,6880],[10530,7250],[10100,7720],[10040,9270],[9860,10330]],42),
  curve([[5260,560],[4400,1270],[3650,1830],[3840,2840],[3400,3970]],49),
  curve([[4600,4420],[4730,4740],[5100,4920]],53)
];
export const runway={x:3540,y:4930,w:2080,h:260};
function nearRoad(x,y,r,pad){
  if(x<r.x0-pad||x>r.x1+pad||y<r.y0-pad||y>r.y1+pad)return false;
  const radius=r.width*.5+48+pad;
  return r.samples.some(([px,py])=>(x-px)**2+(y-py)**2<radius*radius);
}
const buildings=new Set(['building','house','hangar','warehouse']);
export const obstacles=[], chunks=new Map(), lootSites=[], interiors=[];
const chunkCols=w/CHUNK;
export function indexBox(map,o,pad=0){
  for(let y=Math.max(0,Math.floor((o.y-pad)/CHUNK));y<=Math.min(chunkCols-1,Math.floor((o.y+o.h+pad)/CHUNK));y++){
    for(let x=Math.max(0,Math.floor((o.x-pad)/CHUNK));x<=Math.min(chunkCols-1,Math.floor((o.x+o.w+pad)/CHUNK));x++){
      const key=y*chunkCols+x;
      if(!map.has(key))map.set(key,[]);
      map.get(key).push(o);
    }
  }
}
export function districtAt(x,y){
  let best=Infinity, choice;
  for(const d of districts){
    const dist=(x-d.x)**2+(y-d.y)**2;
    if(dist<best){best=dist;choice=d;}
  }
  return choice;
}
function add(d,type,x,y,w,h,art){
  const cx=x+w*.5,cy=y+h*.5;
  if(x<95||y<95||x+w>WORLD.w-95||y+h>WORLD.h-95||
    [x,cx,x+w].some(px=>[y,cy,y+h].some(py=>px<coast(py)+45||Math.abs(px-riverX(py))<riverWidth(py)+92))||
    (x<runway.x+runway.w+35&&x+w>runway.x-35&&y<runway.y+runway.h+35&&y+h>runway.y-35)||
    roads.some(r=>nearRoad(cx,cy,r,Math.max(w,h)*.415))||
    obstacles.some(o=>x<o.x+o.w+27&&x+w>o.x-27&&y<o.y+o.h+27&&y+h>o.y-27))return;
  const ob={type,x,y,w,h,tone:d.color,region:d.type,art};
  obstacles.push(ob); indexBox(chunks,ob,270);
  if(buildings.has(type)||type==='container'||type==='ruin'){
    lootSites.push({x:x+w*.5,y:y+h+53,rich:d.type==='base'?2:d.type==='air'||d.type==='works'?1:0},
      {x:x+w+56,y:y+h*.5,rich:d.type==='base'?2:0});
  }
  return true;
}
const rnd=seeded(74129);
const landmark=[
  ['building',1670,1550,342,252,'city'],['hangar',4630,1930,330,213,'bunker'],
  ['building',10070,1380,216,157,'watch'],['warehouse',1630,4620,340,240,'works'],
  ['hangar',4830,5200,406,265,'hangar'],['house',9280,4250,218,165,'water'],
  ['warehouse',1060,7930,300,216,'crane'],['house',4310,8390,205,160,'farm'],
  ['ruin',9670,8280,300,216,'ruin'],['house',9670,10890,195,145,'shop'],
  ['rock',5660,10830,208,188,'monolith'],['rock',1430,10600,270,210,'monolith']
];
for(const [i,d] of districts.entries()){
  const [type,x,y,width,height,art]=landmark[i];
  let placed=add(d,type,x,y,width,height,art);
  for(let ring=1;ring<=5&&!placed;ring++)for(let side=0;side<12&&!placed;side++){
    const angle=side*Math.PI/6;
    placed=add(d,type,x+Math.cos(angle)*130*ring,y+Math.sin(angle)*130*ring,width,height,art);
  }
}
for(const d of districts){
  const fill=(n,type,sx,sy,max,depth=sx)=>{
    for(let i=0;i<n;i++){
      const angle=rnd()*Math.PI*2, radius=Math.sqrt(rnd())*.56;
      const lobes=1+.16*Math.sin(3*angle+d.x)+.11*Math.cos(5*angle+d.y);
      add(d,type,d.x+Math.cos(angle)*radius*lobes*sx,d.y+Math.sin(angle)*radius*lobes*sy,max*(.65+rnd()*.58),depth*(.65+rnd()*.58));
    }
  };
  if(d.type==='city'){
    for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++)
      add(d,'building',d.x+i*257+24*rnd(),d.y+j*244+22*rnd(),116+rnd()*82,105+rnd()*62);
    fill(36,'barrier',2500,2400,102,39);fill(38,'car',2700,2170,104,46);
    fill(16,'ruin',2960,2470,185,136);
  }else if(d.type==='base'||d.type==='air'){
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)add(d,'hangar',d.x+i*403,d.y+j*367,237,142);
    fill(53,'barrier',2360,2170,155,29);
    fill(48,'container',2230,2100,103,44);fill(14,'car',2600,2180,105,44);
  }else if(d.type==='works'||d.type==='port'){
    fill(35,'warehouse',2600,2650,330,220);
    fill(85,d.type==='works'?'tank':'container',2550,2640,98,d.type==='works'?92:39);
    fill(37,'container',2600,2450,102,39);fill(15,'car',2710,2620,109,45);
  }else if(d.type==='village'){
    for(let j=-2;j<=2;j++)for(let i=-3;i<=3;i++)
      add(d,'house',d.x+i*224+36*rnd(),d.y+j*239+42*rnd(),78+rnd()*30,81+rnd()*28);
    fill(50,'tree',2650,2610,54,49);
  }else if(d.type==='forest'){
    fill(420,'tree',4070,3260,61,47);fill(29,'rock',3580,2660,74,66);
  }else if(d.type==='ruins'){
    fill(83,'ruin',2640,2750,168,68);fill(40,'rock',2790,2630,68,57);
  }else{
    fill(53,d.type==='river'?'tree':'rock',2540,2400,69,56);
    fill(18,'house',2510,2300,95,82);
  }
}
for(let i=0;i<32;i++){
  const y=400+i*360;
  add(districtAt(riverX(y),y),i%3?'tree':'rock',riverX(y)+(i%2?1:-1)*(375+rnd()*120),y,55,48);
}

for(let i=0;i<890;i++){
  const x=100+rnd()*(w-200),y=100+rnd()*(h-200),d=districtAt(x,y);
  const grove=Math.sin(x*.0029)+Math.cos(y*.0036)+Math.sin((x+y)*.00134);
  if(grove<.28||d.type==='air'&&grove<1.5)continue;
  const type=grove>1.75?'tree':grove>.83?'shrub':'rock';
  add(d,type,x,y,48+rnd()*38,37+rnd()*38);
}

// Keep the rest of the map solid and preserve the authored exterior footprints.
for(const type of ['building','warehouse','hangar','house']){
  const candidates=obstacles.filter(o=>o.type===type&&o.w>=76&&o.h>=80&&!['crane','water','watch'].includes(o.art));
  for(const [i,o] of candidates.entries()){
    if(i%3!==0)continue;
    if(wet(o.x+o.w/2,o.y+o.h+70)||obstacles.some(other=>other!==o&&[12,36,60,84].some(dist=>contains(other,o.x+o.w/2,o.y+o.h+dist,17))))continue;
    o.interior=interiorFor(o);
    const rich=o.region==='base'?2:o.type==='warehouse'||o.type==='hangar'?1:0;
    interiors.push(o);
    for(const p of o.interior.rooms)lootSites.push({...p,rich,building:o});
    lootSites.push({x:o.interior.door.x,y:o.interior.door.y+15,rich:0,building:o,entrance:true});
  }
}
const at=(x,y)=>chunks.get(Math.floor(y/CHUNK)*chunkCols+Math.floor(x/CHUNK));
export function buildingAt(x,y){return at(x,y)?.find(o=>o.interior&&contains(o,x,y))??null;}
let navigation;
export function createNavigation(){
  if(navigation)return navigation;
  const open=new Uint8Array(cols*rows),points=[];
  const index=(x,y)=>Math.floor(y/tile)*cols+Math.floor(x/tile);
  const point=i=>({x:(i%cols+.5)*tile,y:(Math.floor(i/cols)+.5)*tile});
  for(let i=0;i<open.length;i++){
    const p=point(i), group=chunks.get(Math.floor(p.y/CHUNK)*chunkCols+Math.floor(p.x/CHUNK));
    if(p.x<tile||p.y<tile||p.x>w-tile||p.y>h-tile||wet(p.x,p.y)||group?.some(o=>
      p.x>=o.x-25&&p.x<=o.x+o.w+25&&p.y>=o.y-25&&p.y<=o.y+o.h+25))continue;
    open[i]=1;points.push(p);
  }
  const outdoorFree=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&open[index(x,y)]===1;
  // Connected regions of open cells, so a route to a sealed pocket fails at once instead of flooding the map.
  // Diagonal moves require both side cells open, so 4-connectivity matches what A* can reach.
  const region=new Int32Array(open.length);
  for(let seed=0,id=0;seed<open.length;seed++){
    if(!open[seed]||region[seed])continue;
    const queue=[seed];region[seed]=++id;
    for(let q=0;q<queue.length;q++)for(const n of [queue[q]-1,queue[q]+1,queue[q]-cols,queue[q]+cols])
      if(open[n]&&!region[n]){region[n]=id;queue.push(n);}
  }
  function free(x,y){
    const group=at(x,y);
    const building=group?.find(o=>o.interior&&contains(o,x,y,67));
    if(!building)return outdoorFree(x,y);
    if(building.interior.solid.some(o=>contains(o,x,y,4)))return false;
    if(outdoorFree(x,y))return true;
    return !wet(x,y)&&!group.some(o=>o!==building&&contains(o,x,y,o.interior?4:16));
  }
  function sight(a,b){
    const dx=b.x-a.x,dy=b.y-a.y,steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/20));
    const minX=Math.min(a.x,b.x),maxX=Math.max(a.x,b.x),minY=Math.min(a.y,b.y),maxY=Math.max(a.y,b.y);
    for(let cy=Math.floor(minY/CHUNK);cy<=Math.floor(maxY/CHUNK);cy++){
      for(let cx=Math.floor(minX/CHUNK);cx<=Math.floor(maxX/CHUNK);cx++){
        const group=chunks.get(cy*chunkCols+cx);
        if(group?.some(o=>o.interior&&crosses(a,b,o)&&o.interior.shooting.some(wall=>crosses(a,b,wall))))return false;
      }
    }
    for(let i=0;i<=steps;i++){
      const x=a.x+dx*i/steps,y=a.y+dy*i/steps;
      if(outdoorFree(x,y))continue;
      const group=at(x,y);
      if(!group?.some(o=>o.interior&&contains(o,x,y,65))||wet(x,y)||
        group.some(o=>!o.interior&&contains(o,x,y,6)))return false;
    }
    return true;
  }
  function clear(a,b){
    const dx=b.x-a.x,dy=b.y-a.y,steps=Math.ceil(Math.hypot(dx,dy)/21);
    for(let i=1;i<=steps;i++)if(!outdoorFree(a.x+dx*i/steps,a.y+dy*i/steps))return false;
    return true;
  }
  function nearest(x,y){
    x=Math.max(tile*1.5,Math.min(w-tile*1.5,x));y=Math.max(tile*1.5,Math.min(h-tile*1.5,y));
    const middle=index(x,y), mx=middle%cols,my=Math.floor(middle/cols);
    if(open[middle])return {x,y};
    for(let r=1;r<=22;r++){
      for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
        if(Math.max(Math.abs(dx),Math.abs(dy))!==r||mx+dx<1||mx+dx>=cols-1||my+dy<1||my+dy>=rows-1)continue;
        const i=(my+dy)*cols+mx+dx;if(open[i])return point(i);
      }
    }
    return points[0];
  }
  const stamps=new Uint32Array(open.length),parents=new Int32Array(open.length),scores=new Float32Array(open.length);
  const heap=[], offsets=[-1,1,-cols,cols,-cols-1,-cols+1,cols-1,cols+1];
  let stamp=0;
  function push(entry){
    let i=heap.length;heap.push(entry);
    while(i>0){const p=(i-1)>>1;if(heap[p].priority<=entry.priority)break;heap[i]=heap[p];i=p;}
    heap[i]=entry;
  }
  function pop(){
    const root=heap[0],last=heap.pop();
    if(heap.length){
      let i=0;
      while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1].priority<heap[j].priority)j++;
        if(heap[j].priority>=last.priority)break;heap[i]=heap[j];i=j;}
      heap[i]=last;
    }
    return root;
  }
  function outdoorPath(a,b){
    if(clear(a,b))return [b];
    const from=index(a.x,a.y),to=index(b.x,b.y);
    if(!open[to]||!open[from]||region[to]!==region[from])return [];
    const tx=to%cols,ty=Math.floor(to/cols);
    heap.length=0;stamp++;
    stamps[from]=stamp;scores[from]=0;push({node:from,score:0,priority:0});
    let found=false;
    while(heap.length){
      const {node,score}=pop();
      if(score>scores[node]+.002)continue;
      if(node===to){found=true;break;}
      for(let j=0;j<offsets.length;j++){
        const n=node+offsets[j];
        if(!open[n]||(j>=4&&(!open[node+(j%2?1:-1)]||!open[node+(j<6?-cols:cols)])))continue;
        const cost=score+(j<4?1:1.4142);
        if(stamps[n]===stamp&&scores[n]<=cost+.002)continue;
        const dx=Math.abs(n%cols-tx),dy=Math.abs(Math.floor(n/cols)-ty);
        stamps[n]=stamp;scores[n]=cost;parents[n]=node;
        push({node:n,score:cost,priority:cost+1.7*(Math.max(dx,dy)+.4142*Math.min(dx,dy))});
      }
    }
    if(!found)return [];
    const reverse=[b];
    for(let n=to;n!==from;n=parents[n])reverse.push(point(n));
    const route=[];
    let last=a;
    for(let i=reverse.length-1;i>=0;i--){
      if(i>0&&i%12!==0)continue;
      if(i>0&&clear(last,reverse[Math.max(0,i-12)]))continue;
      const candidate=reverse[i];
      if(clear(last,candidate)){route.push(candidate);last=candidate;continue;}
      // A sampled shortcut can graze a blocked corner. Keep the original A* cells in this segment.
      const start=Math.min(reverse.length-1,i+11);
      for(let j=start;j>=i;j--)if(clear(last,reverse[j])){route.push(reverse[j]);last=reverse[j];}
    }
    if(last!==b&&clear(last,b))route.push(b);
    if(route.at(-1)!==b)return reverse.reverse();
    return route;
  }
  function portal(building){
    const {x,y}=building.interior.door;
    const threshold={x,y:y+4};
    for(let d=33;d<=79;d+=4)if(outdoorFree(x,y+d))return {threshold,outside:{x,y:y+d}};
    return {threshold,outside:nearest(x,y+68)};
  }
  function nearDoor(p){
    if(outdoorFree(p.x,p.y))return null;
    return at(p.x,p.y)?.find(o=>o.interior&&Math.abs(o.interior.door.x-p.x)<14&&
      p.y>=o.interior.door.y&&p.y<o.interior.door.y+76)??null;
  }
  function path(a,b){
    const from=buildingAt(a.x,a.y),to=buildingAt(b.x,b.y);
    if(from&&from===to)return roomPath(a,b,from);
    const entry=from??nearDoor(a),destination=to??nearDoor(b);
    if(!entry&&!destination)return outdoorPath(a,b);
    const start=entry&&portal(entry),end=destination&&portal(destination);
    const exit=from?roomPath(a,start.threshold,from):[];
    const enter=to?roomPath(end.threshold,b,to):[b];
    if(from&&!exit.length||to&&!enter.length)return [];
    const outside=outdoorPath(start?.outside??a,end?.outside??b);
    if(!outside.length)return [];
    return [...exit,...(start?[start.outside]:[]),...outside,...(end?(to?[end.threshold,...enter]:enter):[])];
  }
  navigation={free,clear:sight,path,points,nearest};
  return navigation;
}
