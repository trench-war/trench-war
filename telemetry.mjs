// Isolate deterministic math and catch-up work from the landing page.
import './dmath.mjs';
import {slotAt} from './schedule.mjs';
import {trainedBattle,FIRST,outcome,simulate,HZ as hz} from './career.mjs';
import records from './career-data.mjs';
import {stepSurvival,airborneAt,planeAt,FULL} from './survival.mjs';


let number, battle, tick, paused=false;
function sample(){
  const b=battle;
  const points=new Float32Array(3*b.fighters.length);
  b.fighters.forEach((f,i)=>{
    const p=b.elapsed<f.jumpAt?planeAt(b):b.elapsed<f.landAt?airborneAt(b,f):f;
    points.set([p.x,p.y,Math.max(0,f.hp/f.maxHp)],3*i);
  });
  return {points,t:b.elapsed,z:{...b.zone},phase:b.phase};
}
function update(){
  if(paused)return;
  const slot=slotAt(Date.now());
  if(number!==slot.number){
    if(battle?.winner&&number===FIRST+records.length)records.push(outcome(battle));
    while(FIRST+records.length<slot.number)records.push(simulate(FIRST+records.length,records).record);
    number=slot.number;
    tick=0;
    battle=trainedBattle(number,records);
    postMessage({number,elapsed:slot.seconds,zones:battle.zones,ends:[FULL.loot,...battle.schedule.map(s=>s[1])],frames:[sample()]});
  }
  const due=Math.floor(slot.seconds*hz),frames=[],start=performance.now();
  while(tick<due&&!battle.winner){
    const count=battle.kills.length;
    stepSurvival(battle,1/hz);
    tick++;
    if(tick%(hz*10)===0||count!==battle.kills.length)frames.push(sample());
    if(tick%90===0&&performance.now()-start>60)break;
  }
  const ready=tick>=due||!!battle.winner;
  postMessage({frames,kills:battle.kills,now:ready?sample():null,winner:battle.winner});
  setTimeout(update,ready?125:0);
}
onmessage=({data})=>{
  if(paused&&!data){paused=false;update();}
  else paused=data;
};
update();
