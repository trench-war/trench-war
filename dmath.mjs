// The spec lets each browser round sin, cos, exp and friends differently. An hour-long shared match
// amplifies one differing bit into a different winner, so these use only + - * / and sqrt, which are exact.
// Import this before any module that simulates or generates the map.
const HALF_PI_HI=1.5707963267341256, HALF_PI_LO=6.077100506506192e-11;
function kernelSin(x){const z=x*x;return x*(1+z*(-1/6+z*(1/120+z*(-1/5040+z*(1/362880+z*(-1/39916800+z*(1/6227020800+z*(-1/1307674368000))))))));}
function kernelCos(x){const z=x*x;return 1+z*(-1/2+z*(1/24+z*(-1/720+z*(1/40320+z*(-1/3628800+z*(1/479001600+z*(-1/87178291200+z*(1/20922789888000))))))));}
function trig(x,shift){
  if(x!==x||x===Infinity||x===-Infinity)return NaN;
  const n=Math.round(x/1.5707963267948966), r=(x-n*HALF_PI_HI)-n*HALF_PI_LO;
  switch((n+shift)&3){case 0:return kernelSin(r);case 1:return kernelCos(r);case 2:return -kernelSin(r);default:return -kernelCos(r);}
}
function atan(x){
  if(x!==x)return NaN;
  const sign=x<0?-1:1;let a=x*sign;
  const invert=a>1;if(invert)a=1/a;
  for(let i=0;i<3;i++)a=a/(1+Math.sqrt(1+a*a));
  const z=a*a;let sum=0;
  for(let k=21;k>=1;k-=2)sum=1/k-z*sum;
  let out=8*a*sum;
  if(invert)out=1.5707963267948966-out;
  return sign*out;
}
function atan2(y,x){
  if(x>0)return atan(y/x);
  if(x<0)return atan(y/x)+(y<0?-Math.PI:Math.PI);
  return y>0?Math.PI/2:y<0?-Math.PI/2:0;
}
function exp(x){
  if(x!==x)return NaN;
  if(x>709.7)return Infinity;
  if(x<-745)return 0;
  let k=Math.round(x/0.6931471805599453);
  const r=(x-k*0.6931471803691238)-k*1.9082149292705877e-10;
  let p=1;for(let i=16;i>=1;i--)p=1+p*r/i;
  for(;k>0;k--)p*=2;
  for(;k<0;k++)p*=.5;
  return p;
}
function log1p(x){
  if(x!==x||x<-1)return NaN;
  if(x===-1)return -Infinity;
  if(x===Infinity)return Infinity;
  let m=1+x,k=0;
  while(m>1.4142135623730951){m*=.5;k++;}
  while(m<0.7071067811865476){m*=2;k--;}
  const s=k===0&&Math.abs(x)<.4?x/(2+x):(m-1)/(m+1),z=s*s;
  let sum=0;for(let i=41;i>=1;i-=2)sum=1/i+z*sum;
  return k*0.6931471805599453+2*s*sum;
}
Object.assign(Math,{
  sin:x=>trig(x,0),
  cos:x=>trig(x,1),
  atan2,exp,log1p,
  tanh:x=>{if(x>20)return 1;if(x<-20)return -1;const e=exp(2*x);return (e-1)/(e+1);},
  hypot:(...v)=>{let s=0;for(const n of v)s+=n*n;return Math.sqrt(s);}
});
