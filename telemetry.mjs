// Isolate deterministic math and catch-up work from the landing page.
import './dmath.mjs';
import {slotAt} from './schedule.mjs';
import {trainedBattle,FIRST,outcome,simulate,HZ as hz} from './career.mjs';
import records from './career-data.mjs';
import {stepSurvival,airborneAt,planeAt,FULL} from './survival.mjs';


let offset=0;
fetch('./?clock='+Date.now(),{method:'HEAD',cache:'no-store'}).then(response=>{
  const drift=Date.parse(response.headers.get('date'))+500-Date.now();
  if(Number.isFinite(drift)&&Math.abs(drift)>2500)offset=drift;
}).catch(()=>{});
let number, battle, tick, paused=false;
function sample(){
  const b=battle;
  const points=new Float32Array(3*b.fighters.length);
  b.fighters.forEach((f,i)=>{
    const p=b.elapsed<f.jumpAt?planeAt(b):b.elapsed<f.landAt?airborneAt(b,f):f;
    points.set([p.x,p.y,Math.max(0,f.hp/f.maxHp)],3*i);
  });
  return {living:b.living,points,t:b.elapsed,z:{...b.zone},phase:b.phase};
}
function update(){
  if(paused)return;
  const slot=slotAt(Date.now()+offset);
  if(number!==slot.number){
    if(battle?.winner&&number===FIRST+records.length)records.push(outcome(battle));
    while(FIRST+records.length<slot.number)records.push(simulate(FIRST+records.length,records).record);
    number=slot.number;
    tick=0;
    battle=trainedBattle(number,records);
    postMessage({number,zones:battle.zones,ends:[FULL.loot,...battle.schedule.map(s=>s[1])]});
  }
  const due=Math.floor(slot.seconds*hz),start=performance.now();
  while(tick<due&&!battle.winner){
    stepSurvival(battle,1/hz);
    tick++;
    if(tick%90===0&&performance.now()-start>60)break;
  }
  const ready=tick>=due||!!battle.winner;
  if(ready)postMessage({kills:battle.kills,now:sample(),winner:battle.winner});
  setTimeout(update,ready?125:0);
}
onmessage=({data})=>{
  if(paused&&!data){paused=false;update();}
  else paused=data;
};
update();
