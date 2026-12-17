import {roster} from './fighters.mjs';
import {coast,river,roads,districts} from './survival-map.mjs';

const $=s=>document.querySelector(s), front=$('#front');
const reduce=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(pointer:fine)');
const clamp=x=>Math.max(0,Math.min(1,x)),pad=n=>String(n).padStart(2,'0');
const clock=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60));
const title=$('#overview h1');
title.innerHTML=[...title.textContent].map((c,i)=>'<span style="--i:'+i+'">'+(c===' '?'&nbsp;':c)+'</span>').join('');

// The playable world has a western coastline. Extend the silhouette outside
// its square bounds, keeping the river, roads and unit coordinates in place.
const shore=Array.from({length:121},(_,i)=>[Math.round(coast(i*100)),i*100]);
const land='M'+shore.join(' L')+' Q1200 13000 2200 12400 T4200 12450 Q5600 13300 6700 12000 Q7400 12800 8100 12400 C9600 11900 10300 13900 11700 12300 S12000 10400 12600 9400 S12000 8100 12400 7400 Q13400 6800 12500 5500 T12400 3400 Q13000 2700 12300 1750 T11200 -200 Q10400 -1100 9400 -450 T6820 0 Q5100 -1300 3900 -600 T2200 -450 Q1600 -800 900 -470Z';
const water='M'+river.join(' L');
$('#isle').innerHTML='<path pathLength="1" d="'+land+'" fill="#c6c6c3" stroke="#a5a5a1" stroke-width="42"/><path d="'+water+'" fill="none" stroke="#e8e8e6" stroke-width="220"/>';
$('#terrainLines').innerHTML='<g fill="none" stroke="#aeaeab" stroke-width="26"><path d="'+land+'"/><path d="'+water+'" stroke-width="150" opacity=".55"/>'+
  roads.map(r=>'<path d="M'+r.samples.join(' L')+'" opacity=".7"/>').join('')+'</g>'+
  districts.map(d=>'<text x="'+d.x+'" y="'+d.y+'" text-anchor="middle" fill="#858583" font-family="monospace" font-size="255">'+d.name+'</text>').join('');

let selected;
for(const [i,name] of ['VOLT','REAPER','VIPER','NOVA','TITAN','GHOST'].entries()){
  const unit=roster.find(f=>f.name===name);
  const mark=new DOMParser().parseFromString(decodeURIComponent(unit.logo.split(',')[1]),'image/svg+xml').querySelector('path');
  const card=document.createElement('button');
  card.innerHTML='<small>'+pad(i+1)+'</small><svg viewBox="-33 -33 66 66"><path fill-rule="evenodd" d="'+mark.getAttribute('d')+'"/></svg><b>'+name+'</b>';
  card.setAttribute('aria-pressed','false');
  card.onclick=()=>{
    $('#deck [aria-pressed=true]')?.setAttribute('aria-pressed','false');
    selected=unit;
    card.setAttribute('aria-pressed','true');
    inspect();
  };
  $('#deck').append(card);
}
function inspect(){
  if(!selected||!synced)return;
  const id=selected.id,hp=now.points[3*selected.index+2];
  const death=kills.find(k=>k.target===id);
  $('#intel').textContent=id+'  //  '+(death?'ELIMINATED '+clock(death.time):Math.ceil(hp*100)+'% HP')+'  //  '+kills.filter(k=>k.by===id).length+' KO  //  MATCH #'+number;
}

const worker=new Worker(new URL('./telemetry.mjs',import.meta.url),{type:'module'});
let now,number,zones,history=[],kills=[],winner,start,previous,elapsed,synced=false,received;
worker.onmessage=({data})=>{
  if(data.number!==undefined){
    ({number,zones,elapsed}=data);
    synced=false;start=performance.now();
    history=[];now=previous=null;
    $('#phases').innerHTML=data.ends.map((end,i)=>'<span style="width:'+((end-(data.ends[i-1]||0))/36)+'%">'+(i?'Z'+i:'DROP')+'</span>').join('');
  }
  history.push(...data.frames);
  if(data.kills)kills=data.kills;
  if(data.now){
    synced=true;received=performance.now();
    previous=now;
    ({now,winner}=data);
    inspect();
  }else if(data.frames.length){now=history.at(-1);}
};
worker.onerror=()=>$('#readout').textContent='SYNC UNAVAILABLE';
document.addEventListener('visibilitychange',()=>worker.postMessage(document.hidden));
$('#ticks').innerHTML=Array.from({length:13},(_,i)=>'<span>'+i*5+'m</span>').join('');

// Interpolate positions only. Death, health and phase changes use recorded states.
function sample(t){
  let lo=0,hi=history.length;
  while(lo+1<hi){
    const mid=(lo+hi)>>1;
    if(history[mid].t<=t)lo=mid;else hi=mid;
  }
  let a=history[lo],b=history[lo+1]||now;
  if(previous&&previous.t>a.t&&previous.t<=t)a=previous;
  if(t>=now.t)a=now;
  const mix=clamp((t-a.t)/(b.t-a.t||1));
  const lerp=(x,y)=>x+(y-x)*mix;
  return {a,b,lerp,t};
}
const radar=$('#overviewRadar'),tactical=$('#tactical');
let scrollProgress=0,heroVisible=true,reportVisible=false;
function layout(){
  for(const canvas of [radar,tactical]){
    const scale=Math.min(devicePixelRatio,2);
    canvas.width=Math.round(canvas.clientWidth*scale);
    canvas.height=Math.round(canvas.clientHeight*scale);
  }
  scrollState();
}
function scrollState(){
  const top=$('#report').getBoundingClientRect().top;
  scrollProgress=clamp(1-top/(innerHeight*.8));
  heroVisible=top>0;
  reportVisible=top<innerHeight&&$('#units').getBoundingClientRect().top>0;
}
addEventListener('resize',layout);
addEventListener('scroll',scrollState,{passive:true});
layout();
const orange='#ff4f00';
function draw(canvas,{a,b,t,lerp},hero){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const scale=Math.min(w,h)/(hero?16600:16800),px=Math.min(devicePixelRatio,2)/scale;
  ctx.resetTransform();ctx.clearRect(0,0,w,h);
  ctx.translate(w/2,h/2);ctx.scale(scale,scale);ctx.translate(-6000,-6000);
  function ring(x,y,r,color,width=1){
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
    ctx.strokeStyle=color;ctx.lineWidth=width*px;ctx.stroke();
  }
  if(hero){
    ctx.strokeStyle='#2225';ctx.lineWidth=px*.7;ctx.beginPath();
    ctx.moveTo(-2100,6000);ctx.lineTo(14100,6000);ctx.moveTo(6000,-2100);ctx.lineTo(6000,14100);ctx.stroke();
  }else for(const z of zones.slice(1))ring(z.x,z.y,z.r,'#1c1c1c66',.8);
  const radius=lerp(a.z.r,b.z.r);
  ring(lerp(a.z.x,b.z.x),lerp(a.z.y,b.z.y),radius,orange,1.7);
  let count=0,core=0,critical;
  const dot=hero?2.45:2.9;
  for(let i=0;i<roster.length;i++){
    const j=i*3,hp=a.points[j+2];
    if(!hp)continue;
    count++;if(i<20)core++;
    const x=lerp(a.points[j],b.points[j]),y=lerp(a.points[j+1],b.points[j+1]);
    const danger=hp<=.15;
    if(danger&&!critical)critical={id:roster[i].id,x,y};
    ctx.fillStyle=danger?orange:hero?'#555552ac':'#222c';
    ctx.beginPath();ctx.arc(x,y,px*dot,0,Math.PI*2);ctx.fill();
  }
  if(!reduce.matches)for(const k of kills){
    const age=(t-k.time)/(hero&&t<now.t-1?32:1);
    if(age>=0&&age<1){
      ctx.globalAlpha=1-age;ring(k.x,k.y,px*(3+age*15),orange,2);ctx.globalAlpha=1;
    }
  }
  if(hero){
    const replay=!synced||t<now.t-1;
    const label=(replay?'REPLAY ':winner?'FINAL ':'LIVE ')+clock(t)+'<br>FIGHTERS: '+count;
    if($('#readout').innerHTML!==label)$('#readout').innerHTML=label;
  }else{
    if(critical){
      ctx.fillStyle=orange;ctx.font=(12*px)+'px monospace';
      ctx.textAlign=critical.x>6000?'right':'left';
      ctx.fillText(critical.id+' [DYING]',critical.x,critical.y-10*px);
    }
    updateReport(t,core,count,a.phase,critical);
  }
}
let lastReport='';
function updateReport(t,core,count,phase,critical){
  const progress=t/3600;
  $('#fill').style.transform='scaleX('+progress+')';
  $('#pin').style.left=(progress*100)+'%';
  const state=!synced||t<now.t-.5?'REPLAY':winner?'FINAL':'LIVE';
  const key=[number,clock(t),count,phase,critical?.id,state].join('/');
  if(key===lastReport)return;
  lastReport=key;
  $('#remaining').textContent=core;
  $('#stamp').textContent=state+' #'+number;
  $('#pin').textContent=clock(t);
  $('#caption').textContent=count+' / 100 ALIVE  //  '+(t<300?'DROP': 'ZONE '+Math.min(8,phase+1))+(state==='FINAL'?'  //  WINNER '+winner:'');
  const rows=kills.filter(k=>k.time<=t).slice(0,7).reverse();
  $('#log').innerHTML=rows.map(k=>'<div><time>'+clock(k.time)+'</time>'+k.by+' &gt; '+k.target+'</div>').join('')||'NO ELIMINATIONS YET';
  if(critical)$('#log').insertAdjacentHTML('beforeend','<div class="critical"><time>'+clock(t)+'</time>'+critical.id+' [DYING]</div>');
}

const observer=new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting){e.target.classList.add('shown');observer.unobserve(e.target);}
});
document.querySelectorAll('.reveal').forEach(el=>observer.observe(el));
const manual=$('#manual');
$('#rules').onclick=()=>manual.showModal();
$('#manual button').onclick=()=>manual.close();
for(const link of document.querySelectorAll('#front a[href^="#"]'))link.onclick=e=>{
  e.preventDefault();target=null;
  $(link.hash).scrollIntoView({behavior:reduce.matches?'instant':'smooth'});
};
$('.launch').onclick=e=>{
  if(e.ctrlKey||e.metaKey||reduce.matches)return;
  e.preventDefault();front.classList.add('leaving');
  const href=e.currentTarget.href;
  setTimeout(()=>location.assign(href),340);
};
addEventListener('pageshow',()=>front.classList.remove('leaving'));

let x=0,y=0,dx=0,dy=0,target=null,light=false;
const pointer=$('#pointer');
addEventListener('pointermove',e=>{
  if(!fine.matches||reduce.matches||light)return;
  dx=e.clientX-innerWidth/2;dy=e.clientY-innerHeight/2;
  pointer.style.display='block';front.classList.add('custom');
  pointer.style.transform='translate('+e.clientX+'px,'+e.clientY+'px)';
  pointer.classList.toggle('large',!!e.target.closest('button,a'));
});
document.addEventListener('pointerleave',()=>pointer.style.display='none');
for(const el of document.querySelectorAll('.launch,#deck button')){
  el.onpointermove=e=>{
    if(!fine.matches||reduce.matches||light)return;
    const r=el.getBoundingClientRect(),u=(e.clientX-r.left)/r.width-.5,v=(e.clientY-r.top)/r.height-.5;
    el.style.transitionDuration='.12s';
    el.style.transitionProperty='transform,background,border-color';
    el.style.transform='perspective(700px) translate('+u*14+'px,'+v*14+'px) rotateX('+(-v*12)+'deg) rotateY('+u*12+'deg)';
  };
  el.onpointerleave=()=>{el.style.transitionDuration='.45s';el.style.transform='';};
}
addEventListener('wheel',e=>{
  if(!fine.matches||reduce.matches||light||manual.open||e.ctrlKey||e.deltaMode||Math.abs(e.deltaY)<45)return;
  e.preventDefault();
  target=Math.max(0,Math.min(document.documentElement.scrollHeight-innerHeight,(target??scrollY)+e.deltaY));
},{passive:false});
for(const type of ['keydown','pointerdown','touchstart'])addEventListener(type,()=>target=null);
let last=0,paint=0,slow=0;
function frame(ms){
  requestAnimationFrame(frame);
  const dt=Math.min(ms-last,100);last=ms;
  slow=Math.max(0,slow+(dt>25?1:-.25));
  if(slow>22&&!light){light=true;front.classList.remove('custom');pointer.style.display='none';}
  if(target!==null){
    const d=target-scrollY;
    if(Math.abs(d)<1||reduce.matches){scrollTo(0,target);target=null;}
    else scrollBy(0,Math.sign(d)*Math.ceil(Math.abs(d)*(1-Math.exp(-dt/92))));
  }
  if(heroVisible&&!light&&!reduce.matches&&Math.abs(dx-x)+Math.abs(dy-y)>.5){
    x+=(dx-x)*.09;y+=(dy-y)*.09;
    for(const [key,rate] of [['g',.007],['m',.022],['l',.014]]){
      front.style.setProperty('--'+key+'x',x*rate+'px');front.style.setProperty('--'+key+'y',y*rate+'px');
    }
  }
  if(!now||ms-paint<(reduce.matches?500:light?32:0))return;
  paint=ms;
  if(heroVisible){
    const p=reduce.matches?1:clamp((ms-start)/26000);
    const live=previous&&p===1&&!reduce.matches?previous.t+(now.t-previous.t)*clamp((ms-received)/125):now.t;
    const t=p===1?live:Math.min(now.t,40+Math.max(0,elapsed-40)*p);
    draw(radar,sample(t),true);
  }
  if(reportVisible&&synced)draw(tactical,sample(now.t*(reduce.matches?1:scrollProgress)),false);
}
requestAnimationFrame(frame);
