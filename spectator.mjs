const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

export function createSpectator(world) {
  let w=0,h=0,fit=1, target={x:0,y:0,scale:1};
  const view={x:0,y:0,scale:1,zoom:1};
  const limits=(offset,length,screen)=>length<=screen?(screen-length)/2:clamp(offset,screen-length,0);
  function aim(x,y,scale){
    target={x:limits(x,world.w*scale,w),y:limits(y,world.h*scale,h),scale};
    view.zoom=scale;
  }
  function center(x,y,scale=target.scale){ aim(w/2-x*scale,h/2-y*scale,scale); }
  function reset(instant=false,detail=false){
    center(world.w/2,world.h/2,detail?Math.max(fit,Math.min(.84,h/640)):fit);
    if(instant) Object.assign(view,target);
  }
  function resize(width,height){
    if(w===width&&h===height)return;
    const point=w?worldAt(w/2,h/2):{x:world.w/2,y:world.h/2};
    w=width; h=height;
    fit=Math.min(w/world.w,h/world.h);
    center(point.x,point.y,clamp(target.scale,fit,3));
    Object.assign(view,target);
  }
  function worldAt(x,y){ return {x:(x-view.x)/view.scale,y:(y-view.y)/view.scale}; }
  function zoomAt(x,y,multiplier,originX=x,originY=y){
    const p=worldAt(originX,originY);
    const scale=clamp(target.scale*multiplier,fit,3);
    aim(x-p.x*scale,y-p.y*scale,scale);
  }
  function pan(x,y){ aim(target.x+x,target.y+y,target.scale); }
  function step(dt,follow,instant=false){
    if(follow)center(follow.x,follow.y);
    const t=instant?1:1-Math.exp(-12*dt);
    view.scale+=(target.scale-view.scale)*t;
    view.x=limits(view.x+(target.x-view.x)*t,world.w*view.scale,w);
    view.y=limits(view.y+(target.y-view.y)*t,world.h*view.scale,h);
  }
  const overview=()=>view.scale/fit<1.13;
  return {view,overview,resize,step,reset,worldAt,zoomAt,pan,center};
}

