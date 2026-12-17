import {WORLD} from './survival-map.mjs';

export function attachSpectatorControls({canvas,radar,camera,active,pick,cancel,reset,follow,selected,following}) {
  const keys=new Set(), touches=new Map();
  const moves=new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright']);
  let drag=null, travelled=0, suppressUntil=0;
  const relative=e=>{
    const rect=canvas.getBoundingClientRect();
    return {x:e.clientX-rect.left,y:e.clientY-rect.top};
  };
  const span=()=>{
    const [a,b]=touches.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};
  };
  function clear(){keys.clear();touches.clear();drag=null;travelled=0;suppressUntil=0;canvas.classList.remove('panning');}
  function suppressClick(event){return active()&&event.pointerType==='touch'&&performance.now()<suppressUntil;}

  canvas.closest('.arena').addEventListener('contextmenu',e=>{if(active())e.preventDefault();});
  canvas.addEventListener('wheel',e=>{
    if(!active())return;
    e.preventDefault();
    const {x,y}=relative(e), pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1);
    cancel();
    camera.zoomAt(x,y,Math.exp(-Math.max(-250,Math.min(250,pixels))*.0021));
  },{passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(!active()||(e.pointerType!=='touch'&&e.button!==2))return;
    if(e.pointerType==='touch'){
      if(!touches.size){travelled=0;suppressUntil=0;}
      touches.set(e.pointerId,relative(e));
      if(touches.size>1)travelled=7;
    }else{
      e.preventDefault();
      drag={...relative(e),id:e.pointerId};
      canvas.classList.add('panning');
    }
    if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!active())return;
    const p=relative(e);
    if(drag?.id===e.pointerId){
      cancel();camera.pan(p.x-drag.x,p.y-drag.y);
      Object.assign(drag,p);return;
    }
    if(!touches.has(e.pointerId)){
      if(e.pointerType==='mouse')canvas.style.cursor=pick(e)?'pointer':'grab';
      return;
    }
    const old=touches.get(e.pointerId);
    const prior=touches.size>1?span():null;
    touches.set(e.pointerId,p);
    travelled+=Math.hypot(p.x-old.x,p.y-old.y);
    if(travelled<5)return;
    cancel();
    if(prior){
      const next=span();
      if(prior.d>8&&next.d>8)camera.zoomAt(next.x,next.y,next.d/prior.d,prior.x,prior.y);
      else camera.pan(next.x-prior.x,next.y-prior.y);
    }else camera.pan(p.x-old.x,p.y-old.y);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
    if(drag?.id===e.pointerId){drag=null;canvas.classList.remove('panning');}
    if(touches.delete(e.pointerId)&&travelled>=5)suppressUntil=performance.now()+500;
  });
  canvas.addEventListener('dblclick',e=>{
    if(!active())return;
    const f=pick(e);
    if(f?.hp>0)follow(f.id);
  });
  radar.addEventListener('click',e=>{
    if(!active())return;
    const r=radar.getBoundingClientRect();
    cancel();camera.center((e.clientX-r.left)/r.width*WORLD.w,(e.clientY-r.top)/r.height*WORLD.h,camera.overview()?.67:undefined);
  });
  window.addEventListener('keydown',e=>{
    if(!active()||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLElement&&
      e.target.matches('select,input,textarea,[contenteditable]'))return;
    const key=e.key.toLowerCase();
    if(moves.has(key)){e.preventDefault();keys.add(key);return;}
    if(e.repeat)return;
    if(key==='home'){e.preventDefault();reset();}
    if(key==='f'){
      if(following())cancel();
      else if(selected()?.hp>0)follow(selected().id);
    }
    if(key===' '&&selected()){
      e.preventDefault();
      const f=selected();camera.center(f.x,f.y);
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',clear);
  function step(dt){
    const x=Number(keys.has('a')||keys.has('arrowleft'))-Number(keys.has('d')||keys.has('arrowright'));
    const y=Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown'));
    if(x||y){cancel();camera.pan(x*470*dt,y*470*dt);}
  }
  return {clear,step,suppressClick};
}


