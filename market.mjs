export class DemoMarketDataAdapter{async getSnapshot(){return {source:'demo',tokens:[]};}}
export function uniqueRoster(tokens, limit=100) {
  const ids=new Set(), symbols=new Set(), result=[];
  for(const token of tokens){
    if(result.length>=limit)break;
    const symbol=(token.symbol??token.id).toUpperCase();
    if(ids.has(token.id)||symbols.has(symbol))continue;
    ids.add(token.id);symbols.add(symbol);result.push(token);
  }
  return result;
}

function scale(values) {
  const sorted = values.map(value => Math.log1p(Math.max(0,value))).sort((a,b)=>a-b);
  const low = sorted[Math.floor((sorted.length-1)*.10)];
  const high = sorted[Math.ceil((sorted.length-1)*.90)];
  return value => high === low ? .5 : Math.max(0,Math.min(1,(Math.log1p(Math.max(0,value))-low)/(high-low)));
}

export function fighterStats(tokens) {
  const cap = scale(tokens.map(t=>t.marketCap));
  const vol = scale(tokens.map(t=>t.volume));
  const liq = scale(tokens.map(t=>t.liquidity));
  return tokens.map(token => {
    const move = Math.tanh(token.change/12);
    return { ...token, size:.79+cap(token.marketCap)*.32, rate:.63+vol(token.volume)*.7,
      armor:.08+liq(token.liquidity)*.27, damage:12+move*6, maxHp:100+move*22 };
  });
}