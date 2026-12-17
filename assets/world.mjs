const tau=Math.PI*2;
export const disc=(ctx,x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,tau);};
export const surface=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};

export function aircraft(ctx,x,y,heading,lift,clock){
  ctx.save();ctx.translate(x,y);ctx.rotate(heading);
  ctx.fillStyle='#000a16a0';ctx.beginPath();ctx.ellipse(-20,0,104,55,0,0,tau);ctx.fill();
  ctx.restore();
  ctx.save();ctx.translate(x,y-lift);ctx.rotate(heading);
  const shape=()=>{ctx.beginPath();ctx.moveTo(120,0);for(const [a,b] of [[91,-14],[21,-18],[-19,-100],[-47,-101],[-44,-18],[-83,-11],[-99,-46],[-121,-45],[-109,0],[-121,45],[-99,46],[-83,11],[-44,18],[-47,101],[-19,100],[21,18],[91,14]])ctx.lineTo(a,b);ctx.closePath();};
  shape();ctx.fillStyle='#13212d';ctx.save();ctx.translate(-2,8);ctx.fill();ctx.restore();
  shape();const paint=ctx.createLinearGradient(0,-105,0,105);paint.addColorStop(0,'#91c9cb');paint.addColorStop(.5,'#537987');paint.addColorStop(1,'#25414d');
  ctx.fillStyle=paint;ctx.strokeStyle='#c9efed';ctx.lineWidth=3;ctx.fill();ctx.stroke();
  ctx.fillStyle='#141f32';ctx.beginPath();ctx.ellipse(79,0,17,9,0,0,tau);ctx.fill();
  for(const side of [-1,1]){
    const y=side*36;ctx.fillStyle='#243642';ctx.fillRect(-19,y-8,57,16);
    const lamp=side<0?'#7dffce':'#ff7183';
    ctx.fillStyle=lamp;disc(ctx,-35,side*91,4+Math.sin(clock*9)**2*3);ctx.fill();
    ctx.strokeStyle='#78eeed95';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-23,y);ctx.lineTo(-66-Math.sin(clock*13)*16,y);ctx.stroke();
  }
  ctx.restore();
}
export function canopy(ctx,x,y,color,size=1){
  ctx.save();ctx.translate(x,y);ctx.scale(size,size);
  ctx.lineWidth=1.8;ctx.strokeStyle='#d2ecebcc';
  for(const dx of [-46,-25,0,25,46]){ctx.beginPath();ctx.moveTo(dx,-54);ctx.lineTo(0,0);ctx.stroke();}
  ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(0,-55,48,24,0,Math.PI,tau);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle='#09192683';
  for(const dx of [-24,0,24]){ctx.beginPath();ctx.moveTo(dx,-55);ctx.lineTo(dx*.5,-76);ctx.stroke();}
  ctx.restore();
}
