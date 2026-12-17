import './dmath.mjs';
import {roster} from './fighters.mjs';
import {fighterStats,uniqueRoster} from './market.mjs';
import {weapons} from './combat.mjs';
import {seeded} from './survival-map.mjs';
import {createSurvival,stepSurvival,FULL} from './survival.mjs';
import {seedFor,EPOCH,SLOT} from './schedule.mjs';

export const FIRST=374, HZ=15;
const seed=n=>seedFor(n,EPOCH+n*SLOT);
const entrants=fighterStats(uniqueRoster(roster,100));
const guns=weapons.filter(w=>w.mag);
export function trainedBattle(number,records){
  const matches=Math.max(0,number-FIRST);
  if(records.length<matches)throw Error('Incomplete career');
  const fighters=entrants.map((f,i)=>{
    const random=seeded(seed(FIRST)^Math.imul(i+1,2654435761));
    const favorite=guns[Math.floor(random()*guns.length)];
    let wins=0,xp=0;
    for(let j=0;j<matches;j++){
      const rank=records[j].order[i];
      const win=rank===99;
      if(win)wins++;
      xp+=(.05+rank/99+(win?2:0))*(.9+.2*seeded(seed(FIRST+j)^i)());
    }
    const stat=()=>1-(.7-random()*.48)/(1+xp*.045);
    return {...f,skill:{matches,wins,favorite,accuracy:stat(),reaction:stat(),caution:stat(),zone:stat()}};
  });
  return createSurvival(fighters,FULL.duration,seeded(seed(number)),true);
}
export function outcome(b){
  if(!b.winner||b.kills.length!==99)throw Error('Incomplete match');
  const order=new Map(b.kills.map((k,i)=>[k.target,98-i]));
  const winner=b.fighters.find(f=>f.id===b.winner);
  return {order:b.fighters.map(f=>order.get(f.id)??99),ko:winner.kills,time:Math.floor(b.elapsed)};
}
export function simulate(number,records){
  const b=trainedBattle(number,records);
  let duel;
  for(let t=0;t<FULL.duration*HZ&&!b.winner;t++){
    stepSurvival(b,1/HZ);
    if(b.living===2)duel??=b.elapsed;
  }
  return {record:outcome(b),duel,winner:b.winner};
}