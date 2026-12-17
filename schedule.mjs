// The broadcast clock. Match number and seed derive only from UTC, so every viewer computes the same match.
export const EPOCH=Date.UTC(2026,11,1);
export const SLOT=(3600+120)*1000;
export function slotAt(ms){
  const number=Math.floor((ms-EPOCH)/SLOT), start=EPOCH+number*SLOT;
  return {number,start,end:start+SLOT,seconds:(ms-start)/1000};
}
export function seedFor(number,start){
  const text=new Date(start).toISOString()+'#'+number;
  let h=2166136261;
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
  return h>>>0;
}
