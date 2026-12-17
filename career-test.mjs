import {FIRST,simulate} from './career.mjs';
import {slotAt} from './schedule.mjs';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import archive from './career-data.mjs';
const save=process.argv.includes('--save');
const records=save?archive.slice():[],winners=new Set();
const end=save?slotAt(Date.now()).number-FIRST:10;
for(let i=records.length;i<end;i++){
  const n=FIRST+i;
  const {record,duel,winner}=simulate(n,records);
  console.log(n,winner,duel,record.time);
  assert.equal(new Set(record.order).size,100);
  assert(duel>=3540&&duel<=3600&&record.time<=3600);
  if(archive[i])assert.deepEqual(record,archive[i]);
  records.push(record);
  winners.add(winner);
}
if(!save)assert(winners.size>1);
console.log(save?'Archived matches':'Unique winners',save?records.length:winners.size);
if(save)writeFileSync(new URL('career-data.mjs',import.meta.url),'export default '+JSON.stringify(records)+';\n');
