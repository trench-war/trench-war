import {createBattle,teamColor} from './simulation.mjs';
import {WORLD,createNavigation,lootSites,districts,buildingAt} from './survival-map.mjs';
import {weapons,blade,gear,supplies,lootGear,protectionMax,hitDamage} from './combat.mjs';

export const rarities=[
  {name:'Common',color:'#adbbce'},{name:'Rare',color:'#57ccff'},
  {name:'Epic',color:'#d488ff'},{name:'Legendary',color:'#ffc468'}
];

const profiles=[
  {name:'Aggressive',fight:1.26,loot:.88,retreat:.27,range:200,pace:1.08},
  {name:'Cautious',fight:.87,loot:1,retreat:.55,range:300,pace:.92},
  {name:'Looter',fight:.75,loot:1.45,retreat:.39,range:245,pace:1.12},
  {name:'Sniper',fight:1,loot:1.04,retreat:.42,range:520,pace:.94},
  {name:'Camper',fight:.96,loot:1.02,retreat:.46,range:300,pace:.89},
  {name:'Balanced',fight:1,loot:1.12,retreat:.38,range:360,pace:1}
];
const {w,h}=WORLD;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const zoneTimes=[.19,.36,.51,.64,.765,.845,.925];
const radii=[7950,6600,5650,4670,3480,1600,440,42];
const bucket=420, stride=Math.ceil(w/bucket);
// Full Match: 5 minutes of drop and loot, then 8 zone phases, each 12% shorter than the one before.
export const FULL={duration:3600,loot:300,duel:3560,limit:3597};
const fullRadii=[7950,6700,5500,4400,3400,2450,1600,800,150];
const survivorsAfterPhase=[.82,.66,.51,.38,.27,.17,.09,.02];
function schedule(duration,full){
  if(!full)return zoneTimes.map(t=>[t*duration,t*duration+duration*.105]);
  const out=[],rate=.88,first=(duration-FULL.loot)*(1-rate)/(1-rate**8);
  for(let i=0,t=FULL.loot,len=first;i<8;i++,t+=len,len*=rate)out.push([t+len*.6,t+len]);
  return out;
}
// How many fighters may still be alive at this second. Fights stop while the field is at or below it.
export function quotaAt(b){
  const n=b.fighters.length,t=b.elapsed;
  if(t>=FULL.duel)return 1;
  let at=FULL.loot,alive=n;
  for(const [i,[,end]] of b.schedule.entries()){
    const stop=i===7?3540:end,next=Math.max(3,Math.round(n*survivorsAfterPhase[i]));
    if(t<stop)return Math.round(alive+(next-alive)*Math.max(0,t-at)/(stop-at));
    at=stop;alive=next;
  }
  return 2;
}
const held=b=>b.full&&b.living<=b.quota;
const cell=p=>Math.floor(p.y/bucket)*stride+Math.floor(p.x/bucket);
function addIndex(index,p){const key=cell(p); if(index.has(key))index.get(key).push(p);else index.set(key,[p]);}
function nearby(index,p,reach) {
  const items=[];
  for(let y=Math.max(0,Math.floor((p.y-reach)/bucket));y<=Math.floor((p.y+reach)/bucket);y++){
    for(let x=Math.max(0,Math.floor((p.x-reach)/bucket));x<=Math.min(stride-1,Math.floor((p.x+reach)/bucket));x++){
      const group=index.get(y*stride+x);
      if(group)items.push(...group);
    }
  }
  return items;
}
const within=(zone,p,margin=0)=>gap(zone,p)<zone.r-margin;
function randPoint(b,condition,center={x:w/2,y:h/2},reach=w*.72){
  for(let attempts=0;attempts<28;attempts++){
    const angle=b.random()*2*Math.PI, radius=Math.sqrt(b.random())*reach;
    const p=b.nav.nearest(center.x+Math.cos(angle)*radius,center.y+Math.sin(angle)*radius);
    if(condition(p))return p;
  }
  return b.nav.nearest(center.x,center.y);
}
export function planeAt(b){
  const {from,to,time}=b.flight;
  const t=clamp(b.elapsed/time,0,1);
  return {x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t};
}
export function airborneAt(b,f){
  const p=clamp((b.elapsed-f.jumpAt)/(f.landAt-f.jumpAt),0,1);
  return {x:f.jump.x+(f.x-f.jump.x)*p,y:f.jump.y+(f.y-f.jump.y)*p,lift:(1-p)*620};
}
function spawnLoot(b,p,rarity,base){
  const item={...lootGear(base,rarity),...p,rarity,id:++b.itemId};
  b.loot.push(item); addIndex(b.lootGrid,item);
}
const tag=f=>f.label??'$'+(f.symbol??f.id);
export function itemName(item){return item?rarities[item.rarity].name+' '+item.name:'—';}

export function createSurvival(roster,duration=600,random=Math.random,full=false){
  if(full)duration=FULL.duration;
  const b=createBattle(roster,'survival',random);
  Object.assign(b,{full,quota:roster.length,schedule:schedule(duration,full)});
  Object.assign(b,{nav:createNavigation(),duration,loot:[],lootGrid:new Map(),units:new Map(),events:[],eventsId:0,itemId:0,
    metrics:{pickups:0,heals:0,cover:0,storm:0,airDrops:0,airLoot:0,airContested:0,routes:0,
      hits:0,misses:0,criticals:0,reloads:0,brokenArmor:0,brokenHelmets:0,openingKOs:0,indoorPickups:0,indoorHits:0,entries:0,exits:0,grenades:0,smokes:0,weaponShots:{}},
    throwables:[],smoke:[],
    exchanges:new Map(),firefights:[],duels:[],phase:0,drop:null,nextDrop:duration*.30,indexAt:0});
  const ends=[{x:-650,y:3100+random()*3100},{x:w+650,y:5900+random()*2900}];
  if(random()<.5)ends.reverse();
  b.flight={from:ends[0],to:ends[1],time:27,landed:0,jumped:0};
  b.effectPool=[];
  const origin={x:w*.5,y:h*.5,r:(full?fullRadii:radii)[0]};
  b.zones=[origin];
  for(const radius of (full?fullRadii:radii).slice(1)){
    const prev=b.zones.at(-1);
    const shift=Math.min(1570,(prev.r-radius)*.68);
    const pos=randPoint(b,p=>gap(p,prev)<shift,prev,shift);
    b.zones.push({...(gap(pos,prev)<shift?pos:prev),r:radius});
  }
  b.zone={...origin};
  b.nextZone=b.zones[1];
  const landingSites=districts.filter(d=>d.type!=='river');
  b.fighters.forEach((f,i)=>{
    const candidate=landingSites[(i+Math.floor(random()*3))%landingSites.length];
    const p=randPoint(b,q=>gap(q,candidate)<850&&b.fighters.slice(0,i).every(o=>gap(o,q)>155),candidate,850);
    const portion=clamp((p.x-b.flight.from.x)/(b.flight.to.x-b.flight.from.x)+(random()-.5)*.1,.055,.95);
    const jumpAt=b.flight.time*portion;
    const jump={x:b.flight.from.x+(b.flight.to.x-b.flight.from.x)*portion,y:b.flight.from.y+(b.flight.to.y-b.flight.from.y)*portion};
    Object.assign(f,p,{jumpGoal:p,brain:profiles[i%profiles.length],action:'ON BOARD',jump,jumpAt,landAt:jumpAt+5+gap(jump,p)/650,landed:false,
      weaponItem:{...blade,rarity:0},melee:{...blade,rarity:0},grenade:0,smoke:0,building:null,armorItem:null,helmet:null,meds:0,ammo:22,rounds:0,reload:0,retreatUntil:0,retreatReady:0,
      pickups:0,heals:0,damageDealt:0,distance:0,shots:0,lastShotAt:-10,aimTarget:null,aimAt:0,landIndex:i,coverUses:0,path:[],heal:0,oldX:p.x,oldY:p.y,
      reconsider:random()*.7,tempo:clamp(1+(f.rate-1)*.19,.93,1.07)});
    if(f.skill){
      const skill=f.skill;
      f.brain={...f.brain,retreat:.23+.37*skill.caution,range:skill.favorite.range};
      f.weaponItem={...skill.favorite,rarity:0};
      f.rounds=f.weaponItem.mag;
    }
    f.maxHp=100;f.hp=100;
    f.armor=clamp((f.armor-.08)*.19,0,.055);
    f.damage=clamp(1+(f.damage-12)*.01,.94,1.06);
    for(let j=0;j<3;j++){
      const base=j===0?weapons[[0,1,2,3,9][i%5]]:supplies[Math.floor(random()*supplies.length)];
      spawnLoot(b,randPoint(b,q=>gap(q,p)<265,p,250),0,base);
    }
  });
  for(let i=0;i<lootSites.length;i++){
    const site=lootSites[i],p=site.building?site:b.nav.nearest(site.x,site.y),roll=random();
    const rarity=roll>(site.rich===2?.95:.998)?3:roll>(site.rich?.79:.94)?2:roll>(site.rich?.49:.74)?1:0;
    spawnLoot(b,p,rarity,gear[i%gear.length]);
    if(site.building&&i%7===0)spawnLoot(b,p,rarity,supplies[i%supplies.length]);
  }
  for(let i=0;i<180;i++)spawnLoot(b,randPoint(b,()=>true),random()<.13?1:0,gear[i%gear.length]);
  return b;
}
function notify(b,message,color='#9fd9e1'){
  b.events.unshift({id:++b.eventsId,time:b.elapsed,message,color});
  if(b.events.length>20)b.events.pop();
}
function effect(b,kind,f,color,life,extra={}){
  const e=b.effectPool.pop()??(b.effects.length>=300?b.effects.shift():{});
  Object.assign(e,{kind,x:f.x,y:f.y,color,life,max:life,seed:b.random()*10,text:null,impact:null,tx:0,ty:0,...extra});
  b.effects.push(e);
}
function value(f,item){
  if(!item)return -1;
  if(item.slot==='weapon')return (item.name===f.skill?.favorite.name?4:0)+item.dmg/Math.sqrt(item.delay)*.29+item.rarity*3.35+item.priority
    -Math.abs((f.building?Math.min(f.brain.range,230):f.brain.range)-item.range)*.022
    +(item.fx==='fire'&&f.building?5:0)+(item.mag?5:0)
    +(f.brain.name==='Sniper'&&['beam','rail','dmr'].includes(item.fx)?4:0)
    +(f.brain.name==='Aggressive'&&['smg','fire'].includes(item.fx)?2.5:0);
  if(item.slot==='armor'||item.slot==='helmet')return item.rarity*1.1+(item.integrity??protectionMax(item))/protectionMax(item);
  return 0;
}
function canTake(f,item){
  if(item.taken)return false;
  if(item.slot==='weapon')return value(f,item)>value(f,item.mag?f.weaponItem:f.melee)+.15
    ||item.mag>0&&!f.rounds&&!f.ammo;
  if(item.slot==='armor')return value(f,item)>value(f,f.armorItem);
  if(item.slot==='helmet')return value(f,item)>value(f,f.helmet);
  if(item.slot==='ammo')return f.ammo<65;
  return f[item.slot]<(item.slot==='meds'?4:2);
}
function take(b,f,item){
  item.taken=true;
  if(item.slot==='weapon'&&!item.mag){
    f.melee=item;
    if(!f.weaponItem.mag)f.weaponItem=item;
  }
  if(item.slot==='weapon'&&item.mag){
    f.ammo=Math.min(85,f.ammo+f.rounds+Math.ceil(item.mag*.5));
    f.weaponItem=item;f.rounds=Math.min(item.mag,f.ammo);f.ammo-=f.rounds;f.reload=0;f.cooldown=Math.max(f.cooldown,.46);
  }
  if(item.slot==='armor')f.armorItem={...item,integrity:protectionMax(item)};
  if(item.slot==='helmet')f.helmet={...item,integrity:protectionMax(item)};
  if(['meds','grenade','smoke'].includes(item.slot))f[item.slot]++;
  if(item.slot==='ammo')f.ammo=Math.min(85,f.ammo+23+item.rarity*7);
  f.pickups++; b.metrics.pickups++;
  if(item.fromDrop)b.metrics.airLoot++;
  if(item.building&&f.building===item.building){
    b.metrics.indoorPickups++;
    b.moment={time:b.elapsed,type:'HOUSE LOOT',fighter:f.id,weapon:item.name,x:f.x,y:f.y};
  }
  effect(b,'pickup',f,rarities[item.rarity].color,.9,{text:item.rarity>0?item.name.toUpperCase():'+'});
  if(item.rarity>0||f.pickups===1||f.building&&b.metrics.indoorPickups%4===1) notify(b,tag(f)+' acquired '+itemName(item),rarities[item.rarity].color);
}
function setGoal(b,f,p){
  if(!p){f.path=[];f.goal=null;return;}
  if(f.goal&&gap(p,f.goal)<38&&f.path.length)return;
  if(f.routeRetry>b.elapsed&&f.routeTarget&&gap(p,f.routeTarget)<115)return;
  f.path=b.nav.path(f,p);
  f.goal=p;
  f.routeTarget=p;
  f.routeRetry=b.elapsed+(f.path.length?0:2.6);
  if(f.path.length>1)b.metrics.routes++;
}
function cover(b,f,enemy){
  let choice=null,best=Infinity;
  for(let ring=1;ring<=3;ring++)for(let i=0;i<12;i++){
    const a=i*Math.PI/6, d=ring*54;
    const p={x:f.x+Math.cos(a)*d,y:f.y+Math.sin(a)*d};
    if(!within(b.zone,p,15)||!b.nav.free(p.x,p.y)||b.nav.clear(enemy,p)||!b.nav.clear(f,p)) continue;
    const score=d+Math.max(0,gap(enemy,f)-gap(enemy,p))*2;
    if(score<best){best=score;choice=p;}
  }
  return choice;
}
function decide(b,f){
  const {zone,random}=b;
  const enemies=nearby(b.units,f,780);
  let enemy=null,dist=Infinity,visible=false,bestCost=Infinity;
  const lowAmmo=f.skill&&f.rounds+f.ammo<=Math.ceil(f.weaponItem.mag*.25);
  const reach=f.rounds+f.ammo?f.weaponItem.range:f.melee.range;
  const tension=b.full?clamp((b.living-b.quota)/Math.max(2,b.quota*.08),0,1):clamp((b.elapsed/b.duration-.51)/.41,0,1);
  const detection=112+tension*620;
  const armed=b.full?b.elapsed>FULL.loot&&!held(b):b.elapsed>43;
  if(armed&&b.elapsed>f.landAt+9) for(const t of enemies){
    if(t===f||t.hp<=0||b.elapsed<t.landAt+9) continue;
    const d=gap(f,t);
    if((!f.skill&&d>=dist)||d>detection)continue;
    const sight=canSee(b,f,t);
    if(!sight&&d>(f.building||t.building?180:260))continue;
    if(f.skill){
      const cost=d+Math.max(0,d-reach)*1.6+(sight?0:120)+(t.building?45:0)
        +t.hp/t.maxHp*(lowAmmo?170:65)-(f.building&&sight?50:0);
      if(cost>=bestCost)continue;
      bestCost=cost;
    }
    dist=d;enemy=t;visible=sight;
  }
  f.target=enemy;
  const next=b.nextZone;
  const span0=b.schedule[b.phase];
  const until=b.closing||!span0?Math.max(0,b.zoneTimer):b.zoneTimer+span0[1]-span0[0];
  const urgent=b.phase>0&&(gap(next,f)-next.r>Math.max(45,until*(f.skill?108-f.skill.zone*52:94))||b.closing&&gap(next,f)>next.r+80);
  if(!within(zone,f,35)||urgent){
    f.action='ROTATING TO ZONE';
    if(!f.path.length||!f.goal||!within(next,f.goal,Math.min(34,next.r*.3))) {
      setGoal(b,f,randPoint(b,p=>within(next,p,next.r*.30),next,next.r*.68));
    }
    return;
  }
  const health=f.hp/f.maxHp;
  if(health<.76&&f.meds>0&&(!visible||dist>390)){
    f.action='HEALING';setGoal(b,f,null);f.heal=1.35;f.meds--;return;
  }
  const disengage=f.skill&&!b.duel&&b.living>2&&(health<.23||lowAmmo&&dist>reach*.7);
  const escape=disengage||health<f.brain.retreat&&(f.meds>0||f.hit>0||b.elapsed<f.retreatUntil)&&(b.elapsed>=f.retreatReady||b.elapsed<f.retreatUntil);
  if(disengage&&enemy&&!visible)f.target=enemy=null;
  if(enemy&&visible&&(escape||(f.brain.name==='Cautious'&&dist>f.weaponItem.range*.93&&dist<480))){
    if(escape&&b.elapsed>=f.retreatUntil){f.retreatUntil=b.elapsed+2.5;f.retreatReady=b.elapsed+8;}
    const p=cover(b,f,enemy);
    if(f.smoke&&dist>72&&b.elapsed>(f.utilityAt??0))throwUtility(b,f,f,'smoke');
    if(p){
      if(f.action!=='TAKING COVER'){f.coverUses++;b.metrics.cover++;}
      f.action='TAKING COVER';setGoal(b,f,p);return;
    }
    if(escape&&(!disengage||!lowAmmo||health<.23)){
      f.action='RETREATING';
      setGoal(b,f,randPoint(b,p=>gap(f,p)<440&&gap(enemy,p)>dist+70&&within(zone,p,25),f,430));
      return;
    }
  }
  if(b.drop&&!b.drop.landed&&within(zone,b.drop,55)&&gap(f,b.drop)<1180&&f.brain.name!=='Cautious'&&dist>300){
    f.action='CONTESTING AIRDROP';setGoal(b,f,{x:b.drop.x,y:b.drop.y});return;
  }
  if(visible&&enemy&&f.grenade&&dist>105&&dist<235&&b.elapsed>(f.utilityAt??0)&&
      (enemy.building||f.brain.name==='Aggressive'||f.weaponItem.range<dist))throwUtility(b,f,enemy,'grenade');
  let target=null, best=0;
  const current=f.weaponItem.mag&&!f.rounds&&!f.ammo?f.melee.range:f.weaponItem.range;
  const lootRange=b.elapsed<b.duration*.30?720:525;
  for(const item of nearby(b.lootGrid,f,lootRange)){
    if(!canTake(f,item)||!within(zone,item,15))continue;
    if(f.routeRetry>b.elapsed&&f.routeTarget===item)continue;
    const distance=gap(f,item);
    if(distance>lootRange)continue;
    const benefit=item.slot==='ammo'?(f.ammo+f.rounds<5?.94:.2):item.slot==='meds'?(health<.8?.72:.35):
      item.slot==='weapon'?(item.mag&&!f.weaponItem.mag?.9:.18):.22;
    const indoor=item.building&&item.building!==f.building?(f.brain.name==='Looter'?.18:-.12):0;
    const score=(.54+item.rarity*.30+benefit+(item.fromDrop?.45:0)+indoor)*f.brain.loot-distance/lootRange;
    if(score>best){target=item;best=score;}
  }
  if(lowAmmo&&enemy&&dist>reach*.7&&!b.duel)f.target=enemy=null;
  const threat=enemy?(.69+tension*.61-dist/700)*f.brain.fight+(visible&&dist<current?.28+tension*.28:0):0;
  if(target&&best>threat){
    f.action=target.fromDrop?'CONTESTING AIRDROP':target.building?'LOOTING ROOMS':'SCAVENGING';
    setGoal(b,f,target);
    return;
  }
  if(enemy&&(dist<current*.93||tension>.24||f.hit>0)){
    const engaging=visible&&dist<current*.94;
    f.action=engaging?(f.building?'FIRING FROM COVER':'ENGAGING'):enemy.building?'CLEARING ROOMS':'HUNTING';
    if(engaging){
      let p=null;
      if(dist<current*.44&&f.brain.name!=='Aggressive'&&dist>1){
        const retreat={x:f.x+(f.x-enemy.x)*62/dist,y:f.y+(f.y-enemy.y)*62/dist};
        if(b.nav.free(retreat.x,retreat.y)&&within(zone,retreat,20))p=retreat;
      }
      setGoal(b,f,p);
    } else if(f.brain.name==='Camper'&&f.building&&health>.48&&enemy.building!==f.building){
      f.action='HOLDING AMBUSH';setGoal(b,f,f.building.interior.points[2]);
    } else setGoal(b,f,{x:enemy.x,y:enemy.y});
    return;
  }
  if(f.building&&(f.brain.name==='Camper'||f.brain.name==='Sniper')&&within(next,f,100)&&f.weaponItem.mag&&f.ammo&&
    b.elapsed>70&&b.elapsed<(f.holdUntil??0)){
    f.action='HOLDING AMBUSH';
    const {rooms,windows}=f.building.interior;
    const window=windows[0],post={x:window.x+window.w/2,y:window.y+14};
    setGoal(b,f,f.brain.name==='Sniper'&&b.nav.free(post.x,post.y)?post:rooms.at(-1));
    return;
  }
  if(b.full&&armed&&(tension>.6||b.living<=8)){
    let prey=null,near=Infinity;
    for(const t of b.fighters)if(t!==f&&t.hp>0&&t.landed&&gap(f,t)<near){near=gap(f,t);prey=t;}
    if(prey){
      if(near<780){f.target=prey;}
      f.action='HUNTING';
      if(!f.path.length||!f.goal||gap(f.goal,prey)>240)setGoal(b,f,{x:prey.x,y:prey.y});
      return;
    }
  }
  if(f.path.length && f.action==='EXPLORING' && within(zone,f.goal,25))return;
  f.action='EXPLORING';
  const search=b.closing?next:zone;
  const span=Math.min(640+tension*810,search.r);
  const origin=b.elapsed<b.duration*.50&&within(search,f.jumpGoal,200)?f.jumpGoal:within(search,f,90)?f:search;
  setGoal(b,f,randPoint(b,p=>within(search,p,Math.min(27,search.r*.25))&&gap(f,p)>85,origin,span));
}
function eliminate(b,f,by,cause='STORM'){
  f.hp=0;f.dead=.64;b.living--;
  if(by)by.kills++;
  if(b.elapsed<80)b.metrics.openingKOs++;
  b.kills.unshift({by:by?.id??cause,target:f.id,time:b.elapsed,x:f.x,y:f.y});
  notify(b,(by?tag(by):cause)+' eliminated '+tag(f),'#ff8a96');
  effect(b,'death',f,teamColor(f,b.mode),.85);
  if(b.living===1)b.winner=b.fighters.find(unit=>unit.hp>0).id;
}
function canSee(b,a,c){
  if(!b.nav.clear(a,c))return false;
  for(const smoke of b.smoke){
    const dx=c.x-a.x,dy=c.y-a.y;
    const t=clamp(((smoke.x-a.x)*dx+(smoke.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
    if(Math.hypot(a.x+dx*t-smoke.x,a.y+dy*t-smoke.y)<smoke.radius&&gap(a,c)>38)return false;
  }
  return true;
}
function throwUtility(b,f,point,slot){
  f[slot]--;f.utilityAt=b.elapsed+9;
  const target={x:point.x,y:point.y};
  b.throwables.push({...target,slot,by:f,at:b.elapsed+(slot==='smoke'?.42:1.14)});
  effect(b,slot==='grenade'?'lob':'smokeLob',f,slot==='grenade'?'#ffc484':'#cbebef',.42,{tx:target.x,ty:target.y});
}
function utility(b){
  for(let i=b.smoke.length-1;i>=0;i--)if(b.smoke[i].until<=b.elapsed)b.smoke.splice(i,1);
  for(let i=b.throwables.length-1;i>=0;i--){
    const item=b.throwables[i];
    if(item.at>b.elapsed)continue;
    b.throwables.splice(i,1);
    if(item.slot==='smoke'){
      b.smoke.push({x:item.x,y:item.y,radius:97,until:b.elapsed+7.5});
      b.metrics.smokes++;
      continue;
    }
    b.metrics.grenades++;
    effect(b,'blast',item,'#ffb477',.82);
    for(const f of nearby(b.units,item,118)){
      const d=gap(f,item);
      if(f.hp<=0||d>=116||!b.nav.clear(item,f))continue;
      const damage=hitDamage({dmg:64*(1-d/140)},d,1,1,f.armorItem,null,f.armor);
      if(f.armorItem?.integrity===0){f.armorItem=null;b.metrics.brokenArmor++;}
      f.hp-=damage;f.hit=.24;f.reconsider=0;
      if(f!==item.by)item.by.damageDealt+=damage;
      effect(b,'hit',f,'#ffb477',.72,{text:'-'+damage});
      if(f.hp<=0){
        if(held(b)){f.hp=1;continue;}
        eliminate(b,f,f===item.by?null:item.by,'GRENADE');if(b.winner)return;
      }
    }
  }
}
function updateZone(b){
  const phase=b.phase;
  const from=b.zones[phase],to=b.zones[phase+1];
  if(!to){b.zoneTimer=0;return;}
  const [next,until]=b.schedule[phase];
  const mix=clamp((b.elapsed-next)/(until-next),0,1);
  b.zone={x:from.x+(to.x-from.x)*mix,y:from.y+(to.y-from.y)*mix,r:from.r+(to.r-from.r)*mix};
  b.closing=mix>0;b.zoneTimer=(b.closing?until:next)-b.elapsed;
  if(mix>=1){
    b.phase++;
    b.nextZone=b.zones[b.phase+1]??to;
    b.closing=false;
    notify(b,'Storm phase '+(b.phase+1),'#76daff');
  }
}
function airDrop(b){
  if(!b.drop?.landed && b.drop && b.elapsed>=b.drop.landing){
    const drop=b.drop;drop.landed=true;
    b.metrics.airDrops++;
    for(let i=0;i<6;i++){
      const p=randPoint(b,p=>gap(p,drop)<125,drop,120);
      spawnLoot(b,{...p,fromDrop:true},i===0?3:i<4?2:1,i===0?weapons[4]:gear[(i+b.metrics.airDrops*2)%gear.length]);
    }
    notify(b,'AIRDROP LANDED · EPIC SUPPLY','#ffc468');
    effect(b,'spawn',drop,'#ffc468',1.6);
  }
  if(b.elapsed>=b.nextDrop){
    const zone=b.closing?b.nextZone:b.zone;
    const contenders=b.fighters.filter(f=>f.landed&&f.hp>0&&within(zone,f,125));
    const scout=contenders[Math.floor(b.random()*contenders.length)]??zone;
    const point=randPoint(b,p=>within(zone,p,Math.min(75,zone.r*.4))&&gap(p,scout)<1000,scout,820);
    b.drop={...point,landing:b.elapsed+7,landed:false};
    b.nextDrop+=b.duration*(b.full?.11:.24);
    if(b.nextDrop>b.duration*.83)b.nextDrop=Infinity;
    notify(b,'AIRDROP INBOUND','#ffc468');
  }
  if(b.drop?.landed && !b.drop.contested &&
    nearby(b.units,b.drop,180).filter(f=>f.hp>0&&gap(f,b.drop)<180).length>1){
    b.drop.contested=true;b.metrics.airContested++;
  }
}

export function stepSurvival(b,dt){
  for(let i=b.effects.length-1;i>=0;i--)if((b.effects[i].life-=dt)<=0)b.effectPool.push(b.effects.splice(i,1)[0]);
  for(const f of b.fighters){
    f.dead=Math.max(0,f.dead-dt);f.hit=Math.max(0,f.hit-dt);
    f.recoil=Math.max(0,f.recoil-dt);f.intro=Math.max(0,f.intro-dt);
  }
  if(b.winner||b.living<2)return;
  b.elapsed+=dt;
  if(b.full){
    b.quota=quotaAt(b);
    // Resolve stragglers by health at the scheduled cut, even after a long stalemate.
    if(b.elapsed>=FULL.duel&&b.living>2){
      const ranked=b.fighters.filter(f=>f.hp>0).sort((a,c)=>c.hp-a.hp||a.landIndex-c.landIndex);
      for(const f of ranked.slice(2).reverse())eliminate(b,f,null,'ZONE');
    }
    if(!b.duel&&b.elapsed>=FULL.duel&&b.living===2){
      b.duel=true;
      // A large health pool: with match health one sniper round would end the finale in a second.
      for(const f of b.fighters)if(f.hp>0){f.hp=f.maxHp=600;f.reconsider=0;}
      notify(b,'FINAL DUEL','#ffc468');
    }
    if(b.elapsed>=FULL.limit){
      // The broadcast slot is fixed, so a duel that drags on is decided by health.
      const left=b.fighters.filter(f=>f.hp>0).sort((a,c)=>c.hp-a.hp||a.landIndex-c.landIndex);
      for(const f of left.slice(1).reverse())eliminate(b,f,null);
      return;
    }
  }
  updateZone(b);
  for(const f of b.fighters){
    if(f.landed)continue;
    if(f.action==='ON BOARD'&&b.elapsed>=f.jumpAt){f.action='PARACHUTING';b.flight.jumped++;}
    if(b.elapsed<f.landAt)continue;
    f.landed=true;f.action='SCAVENGING';b.flight.landed++;f.intro=.6;
    effect(b,'spawn',f,f.color,.9);
  }
  if(b.elapsed<=dt*1.1)notify(b,'TRANSPORT INBOUND','#8ce8f8');
  if(b.elapsed-dt<b.flight.time&&b.elapsed>=b.flight.time)notify(b,'TRANSPORT CLEAR · SCAVENGE AND ROTATE','#8ce8f8');
  if(b.elapsed>=b.indexAt){
    b.units.clear();
    for(const f of b.fighters)if(f.hp>0&&f.landed)addIndex(b.units,f);
    b.indexAt=b.elapsed+.17;
  }
  airDrop(b);
  utility(b);
  if(b.winner)return;
  for(const f of b.fighters){
    if(f.hp<=0||!f.landed)continue;
    if(!within(b.zone,f)||b.elapsed>b.duration){
      const storm=(.38+b.phase*b.phase*.21+(b.elapsed>b.duration?30:0))*dt;
      f.hp-=storm;b.metrics.storm+=storm;
      if(f.hp<=0){
        if(held(b))f.hp=1;
        else{eliminate(b,f,null);if(b.winner)break;continue;}
      }
    }
    if(f.heal>0){
      f.heal-=dt;f.moving=0;
      if(f.heal<=0){
        f.hp=Math.min(f.maxHp,f.hp+47);
        f.heals++;b.metrics.heals++;
        effect(b,'pickup',f,'#77ffab',1,{text:'+HP'});
      }
      continue;
    }
    f.cooldown=Math.max(0,f.cooldown-dt);
    if(f.reload>0){
      f.reload=Math.max(0,f.reload-dt);
      if(!f.reload){
        f.rounds=Math.min(f.weaponItem.mag,f.ammo);
        f.ammo-=f.rounds;
      }
    }else if(f.weaponItem.mag&&!f.rounds&&f.ammo){
      f.reload=f.weaponItem.reload/f.tempo;
      b.metrics.reloads++;
      effect(b,'reload',f,'#bee4fa',.64,{text:'RELOAD'});
    }
    if((f.reconsider-=dt)<=0){
      decide(b,f);
      f.reconsider=(.48+b.random()*.43)*(f.skill&&f.target?1.14-.42*f.skill.reaction:1);
    }
    const next=f.path[0];
    if(next){
      const d=gap(f,next);
      const pace=(151+(1-f.size)*20)*f.brain.pace*(f.action==='ROTATING TO ZONE'?1.35:1);
      const m=d?Math.min(1,pace*dt/d):0;
      const x=f.x+(next.x-f.x)*m,y=f.y+(next.y-f.y)*m;
      if(b.nav.free(x,y)){
        f.oldX+=(f.x-f.oldX)*Math.min(1,dt*7);f.oldY+=(f.y-f.oldY)*Math.min(1,dt*7);
        if(Math.abs(x-f.x)>1)f.face=x>f.x?1:-1;
        f.x=x;f.y=y;f.moving=1;f.distance+=d*m;
        const building=buildingAt(x,y);
        if(building!==f.building){
          if(building){b.metrics.entries++;f.holdUntil=b.elapsed+7+b.random()*9;}
          else b.metrics.exits++;
          f.building=building;
        }
        if(d<=pace*dt)f.path.shift();
      }else{f.path=[];f.reconsider=0;f.moving=0;}
    }else f.moving=0;
    if(f.goal?.slot&&gap(f,f.goal)<27&&b.nav.clear(f,f.goal)&&canTake(f,f.goal)){
      take(b,f,f.goal);f.goal=null;f.path=[];f.reconsider=0;
    }
    const target=f.target;
    if(!target||target.hp<=0||!target.landed||f.action==='RETREATING'||f.action==='TAKING COVER'||held(b)){f.aimTarget=null;continue;}
    if(f.cooldown>0||f.reload)continue;
    const weapon=f.rounds||!f.weaponItem.mag?f.weaponItem:f.melee;
    const distance=gap(f,target);
    if(distance>weapon.range||!canSee(b,f,target)||!weapon.mag&&f.building!==target.building){f.aimTarget=null;continue;}
    if(f.aimTarget!==target){
      f.aimTarget=target;f.aimStart=b.elapsed;f.aimAt=b.elapsed+(weapon.mag?.46+weapon.delay*.2:.25)*(f.skill?1.15-.5*f.skill.reaction:1);
    }
    if(b.elapsed<f.aimAt)continue;
    f.face=target.x>f.x?1:-1;f.shots++;f.lastShotAt=b.elapsed;
    if(weapon.mag)f.rounds--;
    f.cooldown=weapon.delay/f.tempo*(1.29+b.random()*.23);
    f.recoil=.25;f.kick=weapon.kick;
    const color=weapon.tint??teamColor(f,b.mode);
    b.metrics.weaponShots[weapon.name]=(b.metrics.weaponShots[weapon.name]??0)+1;
    f.lastWeapon=weapon;
    const spread=weapon.spread*(.64+distance/weapon.range*.84)+f.moving*.07+target.moving*.07-(weapon.rarity??0)*.018;
    const missed=b.random()<spread*(f.skill?1.2-.58*f.skill.accuracy:1);
    const cross=missed?(b.random()<.5?-1:1)*(27+b.random()*47):0;
    const ox=distance?(target.y-f.y)*cross/distance:0,oy=distance?(f.x-target.x)*cross/distance:0;
    effect(b,weapon.fx,f,color,.24,{tx:target.x+ox,ty:target.y+oy});
    const encounter=Math.min(f.landIndex,target.landIndex)*b.fighters.length+Math.max(f.landIndex,target.landIndex);
    let exchange=b.exchanges.get(encounter);
    if(!exchange||b.elapsed-exchange.last>3.65){
      exchange={start:f.aimStart,last:b.elapsed,shots:0,side:f.landIndex,returned:false};
      if(exchange.start<b.elapsed-1)exchange.start=b.elapsed;
      b.exchanges.set(encounter,exchange);
    }
    exchange.last=b.elapsed;exchange.shots++;
    exchange.returned ||= exchange.side!==f.landIndex;
    if(missed){
      b.metrics.misses++;
      effect(b,'hit',{x:target.x+ox,y:target.y+oy},'#c6eaff',.46,{text:'MISS'});
      continue;
    }
    b.metrics.hits++;
    if(f.building||target.building)b.metrics.indoorHits++;
    b.moment={time:b.elapsed,type:f.building||target.building?'INDOOR FIREFIGHT':
      weapon.fx==='fire'&&distance<100?'CLOSE QUARTERS':(weapon.fx==='beam'||weapon.fx==='dmr'||weapon.fx==='rail')&&distance>330?
        'LONG RANGE':'FIREFIGHT',fighter:f.id,target:target.id,weapon:weapon.name,distance,x:f.x,y:f.y,tx:target.x,ty:target.y};
    const critical=b.random()<.06+(weapon.rarity??0)*.01;
    if(critical)b.metrics.criticals++;
    const damage=hitDamage(weapon,distance,f.damage*(1+(weapon.rarity??0)*.043),
      critical?1.5+b.random()*.5:1,target.armorItem,target.helmet,target.armor);
    if(target.armorItem?.integrity===0){target.armorItem=null;b.metrics.brokenArmor++;}
    if(target.helmet?.integrity===0){target.helmet=null;b.metrics.brokenHelmets++;}
    target.hp-=damage;f.damageDealt+=damage;target.hit=.19;
    target.reconsider=Math.min(target.reconsider,.13);
    effect(b,'hit',target,critical?'#ffe27c':color,.68,{text:(critical?'CRIT ':'')+'-'+damage,impact:weapon.fx});
    if(target.hp<=0){
      if(weapon.mag){
        const time=b.elapsed-exchange.start;
        b.firefights.push(time);
        if(exchange.returned)b.duels.push(time);
      }
      b.exchanges.delete(encounter);
      eliminate(b,target,f);if(b.winner)break;
    }
  }
}
