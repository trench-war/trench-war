const kinds={house:'Small House',warehouse:'Warehouse',building:'Office',hangar:'Hangar'};
const wall=(x,y,w,h)=>({x,y,w,h});
export function interiorFor(o){
  const kind=o.region==='base'?'Military Building':o.type==='house'&&o.w<92?'Shack':kinds[o.type];
  const {x,y,w,h}=o, right=x+w, bottom=y+h, mid=x+w/2;
  const divide=y+h*.49;
  const door=Math.min(50,w*.48), left=mid-door/2, edge=mid+door/2;
  const frame=[
    wall(x,y,7,h),wall(right-7,y,7,h),wall(x,bottom-7,left-x,7),wall(edge,bottom-7,right-edge,7)
  ];
  const windows=[wall(x+w*.61,y,Math.min(33,w*.27),7)];
  const north=[wall(x,y,windows[0].x-x,7),wall(windows[0].x+windows[0].w,y,right-windows[0].x-windows[0].w,7)];
  const partitions=kind==='Shack'?[]:[wall(x,divide,left-x,7),wall(edge,divide,right-edge,7)];
  if(w>=140&&kind!=='Hangar')partitions.push(wall(mid-3,y+7,7,Math.max(10,h*.24)));
  const furniture=kind==='Shack'?[wall(x+12,y+13,13,15)]:[
    wall(x+14,bottom-Math.min(33,h*.32),Math.min(42,w*.19),13),
    wall(right-Math.min(48,w*.28),y+15,Math.min(29,w*.18),Math.min(23,h*.16))
  ];
  const shooting=[...frame,...north,...partitions,...furniture];
  const solid=[...shooting,...windows];
  const points=[
    {x:mid,y:bottom+4},{x:mid,y:bottom-16},{x:mid,y:divide+18},{x:mid,y:divide-12},
    {x:x+w*.28,y:y+h*.30},{x:x+w*.77,y:y+h*.32},
    {x:x+w*.24,y:y+h*.68},{x:x+w*.79,y:y+h*.66}
  ];
  const rooms=points.slice(4).filter(p=>!solid.some(o=>contains(o,p.x,p.y,6)));
  return {kind,door:{x:mid,y:bottom},frame,north,windows,partitions,furniture,shooting,solid,points:[...points.slice(0,4),...rooms],rooms};
}
export const contains=(o,x,y,pad=0)=>x>=o.x-pad&&x<=o.x+o.w+pad&&y>=o.y-pad&&y<=o.y+o.h+pad;
export function crosses(a,b,o,pad=0){
  const dx=b.x-a.x,dy=b.y-a.y;
  const left=o.x-pad,right=o.x+o.w+pad,top=o.y-pad,bottom=o.y+o.h+pad;
  if((a.x<left&&b.x<left)||(a.x>right&&b.x>right)||(a.y<top&&b.y<top)||(a.y>bottom&&b.y>bottom))return false;
  const x1=dx?(left-a.x)/dx:-Infinity,x2=dx?(right-a.x)/dx:Infinity;
  const y1=dy?(top-a.y)/dy:-Infinity,y2=dy?(bottom-a.y)/dy:Infinity;
  return Math.max(0,Math.min(x1,x2),Math.min(y1,y2))<=Math.min(1,Math.max(x1,x2),Math.max(y1,y2));
}
export function roomPath(a,b,building){
  const points=[a,...building.interior.points,b], parents=[-1], queue=[0], last=points.length-1;
  for(let i=0;i<queue.length;i++){
    const from=queue[i];
    for(let to=1;to<points.length;to++){
      if(parents[to]!==undefined||building.interior.solid.some(o=>crosses(points[from],points[to],o,4)))continue;
      parents[to]=from;
      if(to===last){
        const path=[];
        for(let node=last;node!==0;node=parents[node])path.push(points[node]);
        return path.reverse();
      }
      queue.push(to);
    }
  }
  return [];
}
