import './dmath.mjs';
import { roster as ownRoster, soldier } from './fighters.mjs';
import { slotAt, seedFor } from './schedule.mjs';
import {seeded} from './survival-map.mjs';
import { DemoMarketDataAdapter, fighterStats, uniqueRoster } from './market.mjs';
import { LiveMarketDataAdapter } from './live-market.mjs';
import { assets } from './assets/manifest.mjs';
import { createBattle,stepBattle,teamColor } from './simulation.mjs';
import { createRenderer } from './renderer.mjs';

import {createSurvival,stepSurvival,itemName,rarities,planeAt} from './survival.mjs';
import {protectionLevel,protectionMax} from './combat.mjs';
import {attachSpectatorControls} from './spectator-controls.mjs';

const byId=id=>document.getElementById(id);
const adapter=new DemoMarketDataAdapter();
const styles=await adapter.getSnapshot();
const demo={source:'own',tokens:ownRoster};
const live=new LiveMarketDataAdapter(styles.tokens);
const source=byId('source'), refresh=byId('refresh'), restart=byId('restart');
const autoButton=byId('auto'), shell=byId('shell');
let latest=demo, matchSnapshot=demo, inFlight, auto=false, nextAt=0, clean=false;
let zoom=1, following=null, director=false, nextCut=0, cameraStage='', fighterById=new Map();
const historyKey='trench-war:winners:v2';
let history=[];
try { history=JSON.parse(localStorage.getItem(historyKey))??[]; } catch {}
if(!Array.isArray(history)) history=[];
const ticker=f=>f.label??'$'+(f.symbol??f.id);
const labelFor=id=>ticker(fighterById.get(id)??{id});
const timeStamp=value=>new Date(value).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
const priceFormat=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumSignificantDigits:6});
const mode=byId('mode'),duration=byId('duration'),combatants=byId('combatants');
const survival=()=>battle?.mode==='survival';
const fullMode=()=>mode.value==='full';
// Only the own roster is identical for everyone; LIVE MARKET data differs per viewer, so it plays locally.
const synced=()=>fullMode()&&source.value==='own';
const broadcast=()=>mode.value==='broadcast'||fullMode();
const continuous=()=>broadcast()||auto;
const params=new URLSearchParams(location.search);
const trailer=params.get('trailer')==='1';
const FULL_HZ=15;
let slot=null, tick=0, clockOffset=Number(params.get('offset'))*1000||0, trailerFrame=0, trailerStart=0;
const utcNow=()=>Date.now()+clockOffset;
// Viewers' system clocks drift; the static host's Date header is a free shared reference.
if(!params.has('offset'))fetch(location.pathname+'?clock='+Date.now(),{method:'HEAD',cache:'no-store'}).then(response=>{
  const server=Date.parse(response.headers.get('date'))+500;
  if(Number.isFinite(server)&&Math.abs(server-Date.now())>2500)clockOffset=server-Date.now();
}).catch(()=>{});
const winsKey='trench-war:wins:v1';
let wins={counts:{},seen:[]};
try { const saved=JSON.parse(localStorage.getItem(winsKey)); if(saved?.counts&&Array.isArray(saved.seen))wins=saved; } catch {}
function updateWins(){
  const top=Object.entries(wins.counts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5);
  byId('wins').replaceChildren(...(top.length?top.map(([name,count])=>{
    const li=make('li');li.append(make('span',name),make('b',String(count)));return li;
  }):[make('li','No finished matches yet')]));
}
const cameraButton=byId('cameraMode');
let hotCheck=0,preferDirector=true,shotFocus=null,shotTime=-1,lastAirDrop=null,cutCount=0;
const canvas=byId('battle');
const renderer=createRenderer(canvas,byId('radar'));
const start=byId('start'), pause=byId('pause'), winner=byId('winner'), profile=byId('profile');
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:1});
const timeString=t=>[Math.floor(t/60),Math.floor(t)%60].map(n=>String(n).padStart(2,'0')).join(':');
const speeds=[...document.querySelectorAll('[data-speed]')];
const portraits=new Map();
let battle, state, selected, speed=1, boardKey='', feedKey='', lastAudio=0;
let audio, sound=false;
const sounds=Object.fromEntries(Object.entries(assets.audio).map(([key,src])=>[key,new Audio(src)]));
let lastFrame=0, simClock=0, lastHud=0, sample=0, frames=0, accumulator=0;

function updateMarketStatus() {
  const status=byId('marketStatus');
  let label='Simulated data';
  status.title='';
  if(source.value==='live') {
    if(latest.updatedAt) {
      label='DEX Screener · '+(latest.status==='stale'?'STALE · ':'')+'Updated '+timeStamp(latest.updatedAt);
      if(matchSnapshot.updatedAt && matchSnapshot.updatedAt!==latest.updatedAt) label+=' · Match '+timeStamp(matchSnapshot.updatedAt);
      if(inFlight) label+=' · Refreshing';
      status.title=new Date(latest.updatedAt).toLocaleString();
    } else label='DEX Screener · '+(latest.status==='error'?'UNAVAILABLE':'Loading…');
  }
  status.textContent=label;
  status.classList.toggle('stale',source.value==='live' && ['stale','error'].includes(latest.status));
  if(source.value==='own')status.textContent=synced()&&slot?'MATCH #'+slot.number+' · same for every viewer':'Local match';
  byId('recordSource').textContent=source.value==='own'?'SIMULATION':
    'LIVE MARKET · DEX SCREENER'+(latest.status==='stale'?' · STALE':latest.status==='error'?' · UNAVAILABLE':'');
  refresh.disabled=Boolean(inFlight);
}

async function loadMarket() {
  if(source.value!=='live' || inFlight) return;
  inFlight=live.getSnapshot();
  updateMarketStatus();
  const data=await inFlight;
  inFlight=null;
  if(source.value!=='live') return;
  latest=data;
  if(state==='standby') reset(continuous() && latest.tokens.length>=2?'running':'standby');
  else updateMarketStatus();
}

function camera(value) {
  if(survival()){
    renderer.spectator.zoomAt(canvas.clientWidth/2,canvas.clientHeight/2,value/renderer.spectator.view.zoom);
    return;
  }
  zoom=renderer.setZoom(value);
  byId('viewReset').textContent=Number(zoom.toFixed(2))+'×';
}
function cameraStatus(label){
  const display=byId('shotLabel');
  if(display.textContent!==label)display.textContent=label;
  if(cameraButton.getAttribute('aria-pressed')!==String(director)){
    cameraButton.setAttribute('aria-pressed',String(director));
    cameraButton.querySelector('span').textContent=director?'Auto camera':'Manual camera';
  }
}
function stopFollowing(manual=true){
  director=false;following=null;shotFocus=null;shell.removeAttribute('data-following');
  if(manual&&broadcast())preferDirector=false;
  cameraStatus('MANUAL');
}
function clearCamera(manual=true) {
  stopFollowing(manual);
  if(survival())renderer.spectator.reset();else camera(1);
}
function followFighter(id,zoomIn=true,manual=true){
  if(!fighterById.get(id)?.hp)return;
  stopFollowing(manual);
  following=id;
  cameraStatus(manual?'FOLLOWING':'VICTORY');
  shell.dataset.following=id;
  if(survival()&&zoomIn&&renderer.spectator.view.zoom<.97)camera(.97);
  else if(!survival())camera(Math.max(zoom,1.52));
}

function updateHistory() {
  const items=history.map(entry=>{
    const li=make('li');
    const score=entry.winnerKills==null?entry.kos+' TOTAL KO':entry.winnerKills+' KO';
    li.append(make('b',entry.name),make('small',entry.source+' · '+entry.mode+' · '+entry.time+' SURVIVED · '+score));
    li.title=new Date(entry.at).toLocaleString();
    return li;
  });
  byId('history').replaceChildren(...(items.length?items:[make('li','No completed matches')]));
  byId('historyCount').textContent=history.length;
}

function stateLabel(next) {
  state=next;
  byId('status').textContent={standby:'STANDBY',running:broadcast()?'LIVE BROADCAST':'BATTLE LIVE',paused:'PAUSED',ended:'MATCH COMPLETE'}[state];
  for(const control of [pause,restart,autoButton,duration,combatants,...speeds])control.disabled=synced();
  byId('statusDot').classList.toggle('running',state==='running');
  start.disabled=state==='running'||battle.fighters.length<2;
  restart.disabled=battle.fighters.length<2;
  start.querySelector('span').textContent=state==='paused'?'Resume':state==='ended'?'New Battle':'Start Battle';
  pause.disabled=state!=='running'||synced();
  if(synced())start.disabled=restart.disabled=true;
}

function reset(next) {
  nextAt=0;
  const changedSource=latest.source!==matchSnapshot.source;
  matchSnapshot=latest;
  if(changedSource) portraits.clear();
  const world=mode.value==='survival'||broadcast();
  if(synced()){slot=slotAt(utcNow());next='running';}
  tick=0;
  const requested=fullMode()||trailer?100:world?Number(combatants.value):20;
  let entrants=uniqueRoster(matchSnapshot.tokens,requested);
  if(matchSnapshot.source==='live')entrants=entrants.map(t=>({...t,art:ownRoster[t.index%20].art,logo:ownRoster[t.index%20].logo}));
  if(trailer)entrants=entrants.map(f=>({...f,art:soldier('#8d9aa1'),color:'#b9c6cc',label:''}));
  const roster=fighterStats(entrants);
  const rosterNote=byId('rosterNote');
  rosterNote.hidden=requested===roster.length;
  rosterNote.textContent=roster.length+' available / '+requested+' requested';
  if(synced())battle=createSurvival(roster,3600,seeded(seedFor(slot.number,slot.start)),true);
  else if(trailer)battle=createSurvival(roster,510,seeded(Number(params.get('seed'))||20261216));
  else battle=world?createSurvival(roster,Number(duration.value)+(duration.value==='480'?30:0),Math.random,fullMode()):createBattle(roster,mode.value);
  shell.classList.toggle('survival',survival());
  shell.classList.toggle('broadcast',broadcast());
  cameraButton.hidden=!survival();
  autoButton.disabled=broadcast();autoButton.setAttribute('aria-pressed',String(continuous()));
  byId('boardTitle').textContent=broadcast()?'BROADCAST LEADERBOARD':'LIVE LEADERBOARD';
  byId('arena').dataset.mode=battle.mode;
  duration.hidden=combatants.hidden=!survival()||fullMode();
  byId('winsPanel').hidden=!fullMode();
  byId('loserLabel').textContent=matchSnapshot.source==='live'?'BIGGEST LOSER':'LOWEST HEALTH';
  byId('radar').height=survival()?142:176;
  byId('feedKind').textContent=survival()&&!broadcast()?'FIELD LOG':'KILL FEED';
  accumulator=0;
  if(survival())renderer.spectator.reset(true);
  spectatorControls.clear();
  fighterById=new Map(battle.fighters.map(f=>[f.id,f]));
  byId('volumeLabel').textContent=matchSnapshot.source==='live'?'24H POOL VOL.':'MATCH LENGTH';
  byId('volume').textContent=matchSnapshot.source!=='live'?(fullMode()?'60 MIN':survival()?Math.round(battle.duration/60)+' MIN':'QUICK'):roster.length?money.format(roster.reduce((value,f)=>value+f.volume,0)):'—';
  byId('total').textContent=' / '+roster.length;
  clearCamera(false);
  if(survival()){
    renderer.spectator.reset(true,true);
    renderer.spectator.center(1850,1810);
    renderer.spectator.step(0,null,true);
  }
  selected=null;
  boardKey='';
  feedKey='';
  winner.hidden=true;
  byId('countdown').textContent='';
  byId('fieldMode').textContent=broadcast()?'LIVE ARENA':survival()?'SURVIVAL':mode.value==='teams'?'BULL vs BEAR':'FREE FOR ALL';
  if(profile.open) profile.close();
  stateLabel(next);
  if(next==='running') deploy();
  updateMarketStatus();
  updateHud();
}

// Read-only match counters for repeatable measurements in the browser.
if(params.has('diagnostics')){
  window.readMatch=()=>({time:battle.elapsed,state,living:battle.living,total:battle.fighters.length,winner:battle.winner,
    phase:battle.phase,zone:battle.zone,flight:battle.flight,metrics:{...battle.metrics},drop:battle.drop,
    firefights:battle.firefights?.slice(),duels:battle.duels?.slice(),
    camera:{...renderer.spectator.view},fighter:following,director,shot:byId('shotLabel').textContent,moment:battle.moment,source:matchSnapshot.source,tokens:matchSnapshot.tokens.length});
}
function deploy() {
  if(survival()){
    renderer.spectator.reset(true);
    director=battle.fighters.length>0&&(!broadcast()||preferDirector);
    cameraStage='';nextCut=0;shotFocus=null;shotTime=-1;lastAirDrop=null;cutCount=0;
    cameraStatus(director?'DIRECTOR':'MANUAL');
    return;
  }
  for(const f of battle.fighters) {
    f.intro=.46+(f.index%5)*.045;
    battle.effects.push({kind:'spawn',x:f.x,y:f.y,color:teamColor(f,battle.mode),life:.55,max:.55});
  }
}

function make(tag,text,style) {
  const element=document.createElement(tag);
  if(text!=null) element.textContent=text;
  if(style) element.className=style;
  return element;
}

function avatar(f,slot) {
  const key=slot?slot+':'+f.id+':'+(f.logo??''):null;
  if(key && portraits.has(key)) return portraits.get(key);
  const wrapper=make('span',f.avatar,'coin');
  wrapper.style.setProperty('--tone',f.color);
  wrapper.setAttribute('aria-hidden','true');
  if(key) portraits.set(key,wrapper);
  if(!f.logo) return wrapper;
  const img=new Image();
  img.alt='';
  img.src=f.logo;
  img.addEventListener('load',()=>wrapper.replaceChildren(img),{once:true});
  if(img.complete && img.naturalWidth) wrapper.replaceChildren(img);
  return wrapper;
}

function spotlight(id,f,stat) {
  byId(id).replaceChildren(avatar(f,id),make('span',ticker(f)+' '+stat));
}

function updateBoard(ranked) {
  const top=ranked.slice(0,5);
  if (selected && !top.some(f=>f.id===selected)) {
    const current=battle.fighters.find(f=>f.id===selected);
    if(current) top.push(current);
  }
  const key='board:'+top.map(f=>`${f.id}:${Math.round(100*f.hp/f.maxHp)}:${f.kills}`).join('|');
  if(key===boardKey) return;
  boardKey=key;
  const leaders=byId('leaders');
  const active=document.activeElement?.dataset.fighter;
  const entries=top.map(f=>{
    const li=make('li');
    const button=make('button',null,'rank'+(f.hp>0?'':' dead'));
    button.dataset.fighter=f.id;
    button.append(make('span','#'+String(ranked.indexOf(f)+1).padStart(2,'0'),'place'),avatar(f,'rank'),
      make('span',ticker(f),'token'),make('span',f.hp>0?Math.ceil(f.hp/f.maxHp*100)+'%':'K.O.','hp'));
    button.addEventListener('click',()=>openProfile(f));
    li.append(button);
    return li;
  });
  leaders.replaceChildren(...entries);
  if(active) entries.find(el=>el.firstChild.dataset.fighter===active)?.firstChild.focus({preventScroll:true});
  const strongest=ranked[0];
  if(!strongest) {
    byId('strongest').textContent=byId('loser').textContent='—';
    return;
  }
  const own=matchSnapshot.source!=='live';
  const loser=own?(ranked.filter(f=>f.hp>0).sort((a,b)=>a.hp-b.hp)[0]??ranked[0]):ranked.reduce((lowest,f)=>f.change<lowest.change?f:lowest,ranked[0]);
  spotlight('strongest',strongest,strongest.kills?`${strongest.kills} KO`:`${Math.round(survival()?strongest.damageDealt:strongest.damage)} DMG`);
  spotlight('loser',loser,own?Math.ceil(Math.max(0,loser.hp))+' HP':`${loser.change.toFixed(1)}%`);
}

function updateFeed() {
  const key=`${state}:${battle.kills.length}:${battle.eventsId??0}`;
  if (key===feedKey) return;
  feedKey=key;
  const showField=survival()&&(!broadcast()||!battle.kills.length);
  const items=showField?battle.events.slice(0,5).map(event=>{
    const item=make('li');
    const message=make('b',event.message);
    message.style.color=event.color;
    item.append(make('time',timeString(event.time)),message);
    return item;
  }):battle.kills.slice(0,5).map(k=>{
    const item=make('li');
    item.append(make('time',timeString(k.time)),(fighterById.has(k.by)?labelFor(k.by):k.by)+' eliminated ',make('b',labelFor(k.target)));
    return item;
  });
  if(state==='ended') {
    const item=make('li');
    item.append(make('time',timeString(battle.elapsed)),make('b','MATCH COMPLETE'));
    items.unshift(item);
  } else if(!items.length) {
    items.push(make('li',state==='standby'?(battle.fighters.length?'» Roster loaded. Awaiting start.':'» Awaiting DEX Screener roster.'):'» Combatants deployed.'));
    items.push(make('li',mode.value==='teams'?'» Bull and Bear squads assigned.':survival()?'» Scavenge · Equip · Survive':'» Free-for-all rules active.'));
  }
  byId('feed').replaceChildren(...items.slice(0,5));
}

function updateHud() {
  const timer=byId('time');
  const tick=timeString(battle.elapsed);
  if(timer.textContent!==tick) timer.textContent=tick;
  const alive=byId('alive');
  if(alive.textContent!==String(battle.living)) alive.textContent=battle.living;
  const ranked=[...battle.fighters].sort((a,b)=>(b.hp>0)-(a.hp>0)||b.kills-a.kills||b.hp-a.hp||b.damage-a.damage);
  updateBoard(ranked);
  updateFeed();
  if(broadcast()){
    const leader=ranked.find(f=>f.hp>0),label=leader?ticker(leader)+' · '+leader.kills+' KO':'—';
    if(byId('broadcastLeader').textContent!==label)byId('broadcastLeader').textContent=label;
  }
  if(survival()){
    const field=byId('zone');
    const phase=battle.phase+1;
    const label=state==='standby'?'DEPLOYMENT':battle.flight.landed<battle.fighters.length?'AIRBORNE \u00b7 '+battle.flight.landed+' LANDED':battle.elapsed<battle.duration*.10?'SCAVENGE':
      (battle.closing?'ZONE CLOSING':'NEXT ZONE')+' '+timeString(Math.max(0,Math.ceil(battle.zoneTimer??0)));
    let value='PHASE '+phase+' · '+label;
    if(battle.full){
      const t=battle.elapsed;
      value=battle.duel?'FINAL DUEL':t<300?'DROP & LOOT · FIGHTS OPEN IN '+timeString(Math.ceil(300-t)):
        'PHASE '+Math.min(phase,8)+' / 8 · '+(battle.living<=2?'DUEL AT '+timeString(3565):(battle.closing?'ZONE CLOSING ':'NEXT ZONE ')+timeString(Math.max(0,Math.ceil(battle.zoneTimer??0))));
    }
    if(field.textContent!==value)field.textContent=value;
    const intro=byId('intro');
    const hidden=state!=='running'||battle.elapsed>3.4;
    if(intro.hidden!==hidden)intro.hidden=hidden;
  }
  if(profile.open && profile.dataset.kind==='fighter') {
    const f=fighterById.get(selected);
    if(!f)return;
    if(survival()){
      const equipment={profileIntent:f.action,profileWeapon:itemName(f.weaponItem),profileArmor:protectionLabel(f.armorItem),
        profileHelmet:protectionLabel(f.helmet),profileSupplies:supplyLabel(f),
        profileMelee:itemName(f.melee),profileLocation:f.building?.interior.kind??'Outdoors'};
      for(const [id,value] of Object.entries(equipment))if(byId(id).textContent!==value)byId(id).textContent=value;
    }
    byId('profileHp').textContent=`${Math.ceil(f.hp)} / ${Math.ceil(f.maxHp)}`;
    byId('profileKo').textContent=f.kills;
  }
}

const protectionLabel=item=>item?'L'+protectionLevel(item)+' '+itemName(item)+' · '+Math.ceil(100*item.integrity/protectionMax(item))+'%':itemName(item);
const supplyLabel=f=>f.meds+' MED · '+f.rounds+' / '+f.ammo+' AMMO · '+f.grenade+' FRAG · '+f.smoke+' SMOKE'+(f.reload>0?' · RELOADING':'');

function openProfile(f) {
  selected=f.id;
  profile.dataset.kind='fighter';
  const heading=make('h2',null,'profile-name');
  heading.id='fighterHeading';
  heading.append(avatar(f),f.name+' · '+ticker(f));
  profile.setAttribute('aria-labelledby',heading.id);
  const list=make('dl');
  const rows=[
    ...(survival()?[
      ['Style',f.brain.name],['Tactics',f.action,'profileIntent'],['Weapon',itemName(f.weaponItem),'profileWeapon'],
      ['Body armor',protectionLabel(f.armorItem),'profileArmor'],['Helmet',protectionLabel(f.helmet),'profileHelmet'],
      ['Melee',itemName(f.melee),'profileMelee'],['Location',f.building?.interior.kind??'Outdoors','profileLocation'],
      ['Supplies',supplyLabel(f),'profileSupplies']
    ]:[['Weapon',f.weapon],['Team',battle.mode==='teams'?f.team.toUpperCase():'Solo']]),
    ['Health',Math.ceil(f.hp)+' / '+Math.ceil(f.maxHp),'profileHp'],
    ['Eliminations',f.kills,'profileKo'], [survival()?'Market damage bonus':'Attack power',survival()?Math.round((f.damage-1)*100)+'%':f.damage.toFixed(1)],
    ['Attack speed',(survival()?f.tempo:f.rate).toFixed(2)+'×'], [survival()?'Market armor':'Armor',Math.round(f.armor*100)+'%'],
    ['Size',f.size.toFixed(2)+'×'], ...(f.price==null?[]:[['Price',priceFormat.format(f.price)],['Network',f.chain]]), ['Market cap',money.format(f.marketCap)],
    ['24h volume',money.format(f.volume)], ['Liquidity',money.format(f.liquidity)],
    ['24h price change',(f.change>=0?'+':'')+f.change.toFixed(1)+'%']
  ];
  for(const [label,value,id] of rows) {
    const dd=make('dd',value);
    if(id) dd.id=id;
    list.append(make('dt',label),dd);
  }
  const follow=make('button','Follow fighter','follow');
  follow.addEventListener('click',()=>{
    followFighter(f.id);
    profile.close();
  });
  if(f.own)rows.splice(rows.findIndex(row=>row[0]==='Market cap'),4);
  const origin=matchSnapshot.source==='live'?'DEX SCREENER · '+timeStamp(matchSnapshot.updatedAt):'TRENCH WAR FIGHTER · SIMULATION';
  byId('profileBody').replaceChildren(heading,make('div',origin,'profile-tag'),list,follow);
  if(!profile.open) {if(survival())profile.show();else profile.showModal();}
}

function playHit(death=false) {
  if(!sound || audio?.state!=='running' || audio.currentTime-lastAudio<.085) return;
  lastAudio=audio.currentTime;
  const clip=sounds[death?'death':'attack'];
  if(clip) {
    clip.currentTime=0;
    clip.play().catch(()=>{});
    return;
  }
  const voice=audio.createOscillator(), gain=audio.createGain();
  voice.type=death?'triangle':'square';
  voice.frequency.setValueAtTime(death?145:270,lastAudio);
  voice.frequency.exponentialRampToValueAtTime(death?46:88,lastAudio+.095);
  gain.gain.setValueAtTime(.032,lastAudio);
  gain.gain.exponentialRampToValueAtTime(.001,lastAudio+.105);
  voice.connect(gain).connect(audio.destination);
  voice.start();
  voice.stop(lastAudio+.11);
}

function finish() {
  stateLabel('ended');
  const teams=battle.mode==='teams';
  const victor=teams
    ? battle.fighters.filter(f=>f.hp>0).sort((a,b)=>b.kills-a.kills || b.hp-a.hp)[0]
    : fighterById.get(battle.winner);
  const art=byId('winnerArt');
  art.hidden=!victor;
  if(victor) {
    art.src=victor.art;
    followFighter(victor.id,true,false);
    if(!survival())camera(1.35);
  }
  winner.classList.toggle('bear',teams&&battle.winner==='bear');
  const name=teams?battle.winner.toUpperCase()+' SQUAD':labelFor(battle.winner);
  const time=timeString(battle.elapsed);
  byId('winnerName').textContent=name;
  byId('winnerRibbon').textContent=teams?'TEAM VICTORY':survival()?'SURVIVAL VICTORY':'LAST FIGHTER STANDING';
  byId('winnerDetail').textContent=time+' · '+battle.kills.length+' ELIMINATED · '+battle.living+' SURVIVED'+
    (victor?' · '+(teams?ticker(victor)+' ':'')+victor.kills+' KO':'')+
    (victor&&survival()?' · '+victor.damageDealt+' DMG · '+victor.pickups+' ITEMS · '+victor.heals+' HEALS · '+Math.round(victor.distance)+' m':'');
  winner.hidden=false;
  const counted=synced()&&wins.seen.includes(slot.number);
  if(synced()&&!counted){
    wins.counts[name]=(wins.counts[name]??0)+1;
    wins.seen=[...wins.seen,slot.number].slice(-500);
    try { localStorage.setItem(winsKey,JSON.stringify(wins)); } catch {}
    updateWins();
  }
  if(!counted&&!trailer){
    const entry={at:Date.now(),name,source:matchSnapshot.source==='live'?'LIVE':'SIM',
      mode:teams?'SQUADS':fullMode()?'FULL MATCH':broadcast()?'LIVE ARENA':survival()?'SURVIVAL':'ROYALE',time,winnerKills:victor?.kills??0};
    history=[entry,...history].slice(0,18);
    try { localStorage.setItem(historyKey,JSON.stringify(history)); } catch {}
    updateHistory();
  }
  nextAt=continuous()&&!synced()&&!trailer?performance.now()+(fullMode()?120000:6000):0;
  updateHud();
}

// The brightest fight: most shooters packed together, with fresh eliminations weighted on top.
function hottestFight(){
  const t=battle.elapsed;
  const shooting=battle.fighters.filter(f=>f.hp>0&&f.landed&&t-f.lastShotAt<3&&f.target?.hp>0);
  let best=null,top=0;
  for(const f of shooting){
    let score=1-Math.min(1,(t-f.lastShotAt)/3);
    for(const o of shooting)if(o!==f&&Math.abs(o.x-f.x)<520&&Math.abs(o.y-f.y)<520)score+=1;
    for(const k of battle.kills){
      if(t-k.time>6)break;
      if(Math.abs(k.x-f.x)<600&&Math.abs(k.y-f.y)<600)score+=2.5;
    }
    if(score>top){top=score;best=f;}
  }
  return best;
}
function directedTarget(){
  if(!director||battle.elapsed<2.6)return null;
  if(battle.elapsed<21){
    if(cameraStage!=='plane'){cameraStage='plane';camera(.48);cameraStatus('COMBAT FLIGHT');}
    const p=planeAt(battle);
    return {x:p.x,y:p.y-115};
  }
  if(battle.elapsed<36&&cameraStage==='plane'){
    const jumper=battle.fighters.find(f=>f.action==='PARACHUTING');
    if(jumper){nextCut=37;cameraStage='drop';followCut(jumper,.69,'PARACHUTE DROP');}
  }
  let target=fighterById.get(following);
  // A quiet shot gives way as soon as shooting starts anywhere.
  if(battle.elapsed>=hotCheck||battle.elapsed<hotCheck-2){
    hotCheck=battle.elapsed+1;
    if(['FIELD WATCH','LEADER SPOTLIGHT'].includes(byId('shotLabel').textContent)&&hottestFight())nextCut=battle.elapsed;
  }
  if((battle.elapsed>=nextCut&&battle.flight.landed>0)||target?.hp<=0){
    const fighters=battle.fighters.filter(f=>f.landed&&f.hp>0);
    if(!fighters.length)return null;
    const time=battle.elapsed,moment=battle.moment,drop=battle.drop;
    const near=fighters.filter(f=>f.target?.hp>0&&Math.hypot(f.x-f.target.x,f.y-f.target.y)<650);
    near.sort((a,b)=>b.lastShotAt-a.lastShotAt||b.kills-a.kills);
    const leader=fighters.reduce((best,f)=>f.kills>best.kills?f:best);
    const final=battle.full?battle.living<=6:battle.zone.r<540;
    const hot=hottestFight();
    nextCut=time+Math.max(8,4.8*speed);
    cutCount++;
    shotFocus=null;
    if(broadcast()&&drop&&drop!==lastAirDrop&&(!drop.landed||drop.contested||!near.length)){
      lastAirDrop=drop;shotFocus=drop;followCut(null,.88,'AIRDROP');
    }else if(final){
      const pool=hot?[hot]:fighters;
      target=pool[cutCount%pool.length];
      const rival=target.target?.hp>0?target.target:fighters.find(f=>f!==target);
      const close=rival&&Math.hypot(target.x-rival.x,target.y-rival.y)<520;
      if(close)shotFocus={a:target,b:rival};
      nextCut=time+5;
      followCut(target,close?1.75:2.1,battle.duel?'FINAL DUEL':'FINAL '+fighters.length+' · CLOSE-UP');
    }else if(hot){
      target=hot;
      shotFocus={a:hot,b:hot.target};
      const indoor=hot.building||hot.target.building;
      followCut(hot,indoor?1.55:Math.hypot(hot.x-hot.target.x,hot.y-hot.target.y)>330?.88:1.25,indoor?'INDOOR FIREFIGHT':'HOTTEST FIGHT');
    }else if(moment?.target&&moment.time!==shotTime&&time-moment.time<4){
      shotTime=moment.time;
      target=fighterById.get(moment.fighter);
      const opponent=fighterById.get(moment.target);
      if(opponent&&target) shotFocus={a:target,b:opponent};
      const scale=moment.type==='LONG RANGE'?.87:moment.type==='INDOOR FIREFIGHT'?1.62:final?1.55:1.25;
      followCut(target,scale,moment.type);
    }else if(near.length&&cutCount%5!==0){
      target=near.find(f=>f!==target)??near[0];
      shotFocus={a:target,b:target.target};
      followCut(target,final?1.50:1.04,final?'FINAL ZONE':'FIGHTERS CONVERGING');
    }else{
      target=cutCount%5===0?leader:fighters.find(f=>f!==target)??fighters[0];
      followCut(target,1.03,cutCount%5===0?'LEADER SPOTLIGHT':'FIELD WATCH');
    }
  }
  if(shotFocus?.a)return {x:(shotFocus.a.x+shotFocus.b.x)/2,y:(shotFocus.a.y+shotFocus.b.y)/2-36};
  return shotFocus??target;
}
function followCut(target,scale,label){
  following=target?.id??null;
  if(following)shell.dataset.following=following;else shell.removeAttribute('data-following');
  camera(scale);
  cameraStatus(label);
}

const before=new Map();
function fingerprint(){
  let h=2166136261;
  const bits=new Int32Array(new Float64Array(battle.fighters.flatMap(f=>[f.x,f.y,f.hp,f.kills])).buffer);
  for(const v of bits)h=Math.imul(h^v,16777619);
  return (h>>>0).toString(16);
}
const checkpoints=params.has('diagnostics')?(window.checkpoints={}):null;
function stepShared(now){
  const current=slotAt(utcNow());
  if(current.number!==slot.number){reset('running');deploy();}
  const due=(utcNow()-slot.start)/1000*FULL_HZ;
  const t0=performance.now(), behind=due-tick>FULL_HZ*3;
  while(tick<Math.floor(due)&&!battle.winner){
    if(Math.floor(due)-tick===1)for(const f of battle.fighters)before.set(f.id,[f.x,f.y]);
    stepSurvival(battle,1/FULL_HZ);tick++;
    if(checkpoints&&tick%900===0)checkpoints[slot.number+':'+tick/900]=fingerprint();
    if(performance.now()-t0>(behind?45:12))break;
  }
  if(battle.winner)while(tick<Math.floor(due)&&battle.fighters.some(f=>f.dead>0)){stepSurvival(battle,1/FULL_HZ);tick++;}
  const catching=!battle.winner&&due-tick>FULL_HZ*3;
  const overlay=byId('sync');
  if(overlay.hidden===catching)overlay.hidden=!catching;
  if(catching)byId('syncText').textContent=Math.floor(100*tick/due)+'%';
  return catching?null:due-Math.floor(due);
}
function frame(now) {
  if(trailer)return trailerLoop(now);
  const real=(now-lastFrame)/1000;
  const dt=lastFrame?Math.min(real,survival()?.10:.05):0;
  lastFrame=now;
  let blend=null;
  if(synced()){
    const kills=battle.kills.length;
    blend=stepShared(now);
    if(blend!==null&&kills!==battle.kills.length)playHit(true);
    if(state==='running'&&battle.winner)finish();
    simClock+=dt;
  } else if(state==='running'||state==='ended') {
    const step=dt;
    const before=battle.kills.length;
    let shot=false;
    if(survival()){
      const tick=1/30;
      accumulator+=dt*speed;
      const count=battle.effects.length;
      while(accumulator>=tick){stepSurvival(battle,tick);accumulator-=tick;}
      shot=battle.effects.length>count;
    }else for(let i=0;i<speed;i++){
      const count=battle.effects.length;
      stepBattle(battle,step);
      if(battle.effects.length>count) shot=true;
    }
    if(shot||before!==battle.kills.length) playHit(before!==battle.kills.length);
    if(state==='running'&&battle.winner) finish();
    simClock+=dt*speed;
  } else if(state==='standby') {
    simClock+=dt;
    for(const f of battle.fighters) f.intro=Math.max(0,f.intro-dt);
  }
  if(nextAt && now>=nextAt) {reset('running');deploy();}
  if(survival()){
    spectatorControls.step(dt);
    if(!director&&following&&fighterById.get(following)?.hp<=0)stopFollowing();
    const scale=renderer.spectator.view.zoom.toFixed(2)+'×';
    const key=byId('viewReset');
    if(key.textContent!==scale)key.textContent=scale;
  }
  const target=survival()&&state==='running'&&director?directedTarget():fighterById.get(following);
  // The shared match simulates at 15 Hz; draw between the last two ticks so motion stays smooth.
  let actual=null;
  if(blend!==null&&!battle.winner){
    actual=battle.fighters.map(f=>[f.x,f.y]);
    for(const f of battle.fighters){
      const p=before.get(f.id);
      if(p&&f.hp>0&&f.landed){f.x=p[0]+(f.x-p[0])*blend;f.y=p[1]+(f.y-p[1])*blend;}
    }
  }
  renderer.render(battle,simClock,following??selected,target,dt,clean);
  if(actual)battle.fighters.forEach((f,i)=>{[f.x,f.y]=actual[i];});
  if(state==='ended') {
    const wait=synced()?Math.ceil((slot.end-utcNow())/1000):Math.ceil((nextAt-now)/1000);
    const text=synced()||nextAt?'NEXT MATCH IN '+timeString(Math.max(0,wait)):'';
    const countdown=byId('countdown');
    if(countdown.textContent!==text) countdown.textContent=text;
  }
  if(!clean && now-lastHud>200){updateHud();lastHud=now;}
  if(!sample) sample=now;
  frames++;
  if(now-sample>=1200) {
    if(!clean) byId('fps').textContent=Math.round(frames*1000/(now-sample))+' FPS';
    sample=now;frames=0;
  }
  requestAnimationFrame(frame);
}
// Trailer: simulation and camera advance in fixed 1/60 s frames, so frame N is the same on every take.
function trailerLoop(now){
  trailerStart||=now;
  const due=Math.min(trailerFrame+4,Math.floor((now-trailerStart)*.06));
  while(trailerFrame<due){
    trailerFrame++;
    if(trailerFrame%2===0)stepSurvival(battle,1/30);
    renderer.spectator.step(1/60,null);
  }
  simClock=trailerFrame/60;
  const target=battle.winner?fighterById.get(battle.winner):directedTarget();
  renderer.render(battle,simClock,null,target,1/60,true);
  requestAnimationFrame(frame);
}

start.addEventListener('click',()=>{
  if(state==='ended')reset('running');
  else {
    if(state==='standby') {
      if(survival()&&!autoConfigured){auto=true;autoButton.setAttribute('aria-pressed','true');}
      deploy();
    }
    stateLabel('running');
  }
  updateHud();
});
pause.addEventListener('click',()=>{stateLabel('paused');updateHud();});
restart.addEventListener('click',()=>reset('running'));
mode.addEventListener('change',()=>{preferDirector=true;reset(continuous()&&latest.tokens.length>=2?'running':'standby');if(state==='running')deploy();});
for(const control of [duration,combatants])control.addEventListener('change',()=>reset(state==='running'?'running':'standby'));
source.addEventListener('change',()=>{
  const isLive=source.value==='live';
  refresh.hidden=!isLive;
  latest=isLive?{source:'live',status:'loading',tokens:[]}:demo;
  reset(continuous()&&latest.tokens.length>=2?'running':'standby');
  if(isLive) loadMarket();
});
refresh.addEventListener('click',loadMarket);
setInterval(loadMarket,60000);
let autoConfigured=false;
autoButton.addEventListener('click',()=>{
  autoConfigured=true;
  auto=!auto;
  autoButton.setAttribute('aria-pressed',String(auto));
  if(auto && state==='standby' && latest.tokens.length>=2) reset('running');
  nextAt=auto && state==='ended'?performance.now()+6000:0;
});
function setClean(hidden) {
  clean=hidden;
  shell.classList.toggle('clean',clean);
  if(clean&&profile.open) profile.close();
  (clean?byId('restoreHud'):byId('hudToggle')).focus({preventScroll:true});
  if(!clean) updateHud();
}
byId('hudToggle').addEventListener('click',()=>setClean(true));
byId('restoreHud').addEventListener('click',()=>setClean(false));
document.addEventListener('keydown',event=>{
  if(event.key.toLowerCase()==='h' && !event.repeat && (!profile.open||survival()) && !event.ctrlKey && !event.altKey && !event.metaKey) setClean(!clean);
});
byId('zoomOut').addEventListener('click',()=>{stopFollowing();camera(survival()?renderer.spectator.view.zoom/1.25:zoom-.2);});
byId('zoomIn').addEventListener('click',()=>{stopFollowing();camera(survival()?renderer.spectator.view.zoom*1.25:zoom+.2);});
byId('viewReset').addEventListener('click',()=>clearCamera());
cameraButton.addEventListener('click',()=>{
  if(director){stopFollowing();return;}
  preferDirector=true;director=true;nextCut=0;cameraStage='';shotFocus=null;
  cameraStatus('DIRECTOR');
});
canvas.addEventListener('wheel',event=>{
  if(survival())return;
  if(!event.ctrlKey && !event.metaKey && !event.altKey) return;
  event.preventDefault();
  camera(zoom-Math.sign(event.deltaY)*.12);
},{passive:false});
speeds.forEach(button=>button.addEventListener('click',()=>{
  speed=Number(button.dataset.speed);
  speeds.forEach(candidate=>candidate.setAttribute('aria-pressed',String(candidate===button)));
}));
byId('sound').addEventListener('click',async event=>{
  const button=event.currentTarget;
  try {
    if(!sound) {
      audio??=new AudioContext();
      await audio.resume();
    }
    sound=!sound;
    button.setAttribute('aria-pressed',String(sound));
    button.querySelector('span').textContent=sound?'Sound On':'Sound Off';
    if(sound)playHit();
  } catch {
    button.querySelector('span').textContent='Audio unavailable';
  }
});
byId('fullscreen').addEventListener('click',async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await byId('shell').requestFullscreen();
  }catch{
    byId('fullscreen').querySelector('span').textContent='Fullscreen unavailable';
  }
});
document.addEventListener('fullscreenchange',()=>{
  byId('fullscreen').querySelector('span').textContent=document.fullscreenElement?'Exit Fullscreen':'Fullscreen';
});
canvas.addEventListener('click',event=>{
  const f=renderer.pick(event);
  if(!f||spectatorControls.suppressClick(event))return;
  if(clean){if(survival()&&!f.slot)selected=f.id;return;}
  if(f.slot){
    profile.dataset.kind='item';
    const heading=make('h2',itemName(f),'profile-name');
    heading.id='itemHeading';heading.style.color=rarities[f.rarity].color;
    profile.setAttribute('aria-labelledby',heading.id);
    const detail=f.range?'Weapon · '+f.range+' m range':({armor:'Body armor',helmet:'Head protection',meds:'Healing supply',ammo:'Ammunition',grenade:'Area burst',smoke:'Smoke cover'})[f.slot];
    byId('profileBody').replaceChildren(heading,make('p',detail));
    if(!profile.open)profile.show();
    return;
  }
  openProfile(f);
});
canvas.addEventListener('pointermove',event=>{
  if(!survival())canvas.style.cursor=renderer.pick(event)?'pointer':'default';
});
byId('closeProfile').addEventListener('click',()=>profile.close());
profile.addEventListener('close',()=>{if(!survival())selected=null;});
const spectatorControls=attachSpectatorControls({
  canvas,radar:byId('radar'),camera:renderer.spectator,active:survival,pick:renderer.pick,
  cancel:stopFollowing,reset:clearCamera,follow:followFighter,
  selected:()=>fighterById.get(selected),following:()=>following
});
source.value='own';
mode.value=trailer?'survival':params.get('broadcast')==='1'&&params.get('mode')==='arena'?'broadcast':'full';
updateHistory();
updateWins();
reset(broadcast()||trailer?'running':'standby');
if(broadcast())deploy();
if(trailer){
  director=true;cameraStage='';nextCut=0;
  speed=1;
  // &t=240 starts the take four minutes into the match.
  const skip=Math.min(500,Number(params.get('t'))||0);
  while(battle.elapsed<skip&&!battle.winner)stepSurvival(battle,1/30);
  shell.classList.add('trailer');
}
if(params.get('feed')==='clean'||trailer)setClean(true);
requestAnimationFrame(frame);




