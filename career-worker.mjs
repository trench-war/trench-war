import {FIRST,simulate} from './career.mjs';
onmessage=({data:{number,records}})=>{
  while(FIRST+records.length<number){
    const {record}=simulate(FIRST+records.length,records);
    records.push(record);
    postMessage(record);
  }
};
