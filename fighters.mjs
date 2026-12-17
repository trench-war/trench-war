// Original TRENCH WAR roster: 20 emblems, 100 callsigns. All art is generated here as SVG.
export const emblem={
  bolt:'M6-28L-16 6H-1L-6 28L16-6H1Z',
  skull:'M0-25C-30-25-30 8-14 13V25H14V13C30 8 30-25 0-25ZM-11-9A7 7 0 1 1-11 5A7 7 0 1 1-11-9ZM11-9A7 7 0 1 1 11 5A7 7 0 1 1 11-9Z',
  flame:'M0-28C6-12 24-4 22 11A22 22 0 0 1-22 11C-22 0-14-8-8-13C-8-3-3 2 2 3C10-6 7-18 0-28Z',
  star:'M0-28L8-9L28-8L12 5L18 25L0 14L-18 25L-12 5L-28-8L-8-9Z',
  crown:'M-27 20V-19L-13-4L0-26L13-4L27-19V20Z',
  eye:'M-29 0C-13-25 13-25 29 0C13 25-13 25-29 0ZM0-11A11 11 0 1 0 0 11A11 11 0 1 0 0-11Z',
  snow:'M-4-28H4V-7L19-22L25-16L10-1H28V7H10L25 22L19 28L4 13V28H-4V13L-19 28L-25 22L-10 7H-28V-1H-10L-25-16L-19-22L-4-7Z',
  anchor:'M-4-9A10 10 0 1 1 4-9V16C13 15 18 10 20 3L13 5L23-10L28 8H24C20 22 11 27 0 27S-20 22-24 8H-28L-23-10L-13 5L-20 3C-18 10-13 15-4 16Z',
  fang:'M-25-22H25L16 25L5-4H-5L-16 25Z',
  wing:'M-28-20C4-24 24-12 28 2L10-1L19 13L0 7L6 25C-16 16-28 0-28-20Z',
  target:'M0-27A27 27 0 1 0 0 27A27 27 0 1 0 0-27ZM0-17A17 17 0 1 1 0 17A17 17 0 1 1 0-17ZM0-7A7 7 0 1 0 0 7A7 7 0 1 0 0-7Z',
  axe:'M-4-28H4V-20C28-28 28 12 4 4V28H-4V4C-28 12-28-28-4-20Z',
  moon:'M9-27A28 28 0 1 0 27 15A23 23 0 0 1 9-27Z',
  peak:'M-29 23L-7-24L4-2L12-15L29 23Z',
  wave:'M-28-13C-14-30-4-30 7-15C14-5 20-5 28-14V3C16 19 6 19-5 4C-13-7-19-7-28 4ZM-28 13C-14-2-4-2 7 12C14 21 20 21 28 13V27H-28Z',
  gear:'M-6-28H6L8-19L17-23L25-15L19-7L28-5V7L19 9L23 18L15 26L7 20L5 28H-7L-9 19L-18 23L-26 15L-20 7L-28 5V-7L-19-9L-23-18L-15-26L-7-20ZM0-10A10 10 0 1 0 0 10A10 10 0 1 0 0-10Z',
  cross:'M-9-27H9V-9H27V9H9V27H-9V9H-27V-9H-9Z',
  diamond:'M0-28L27 0L0 28L-27 0ZM0-12L-12 0L0 12L12 0Z',
  spade:'M0-28C10-13 27-5 27 10C27 25 10 25 4 12L10 28H-10L-4 12C-10 25-27 25-27 10C-27-5-10-13 0-28Z',
  claw:'M-27 25C-27-3-22-19-10-28C-15-5-14 10-12 25ZM-6 25C-6-3-1-19 11-28C6-5 7 10 9 25ZM15 25C15 4 19-10 28-19C25-2 25 12 27 25Z'
};
const squad=[
  ['VOLT','#ffd84a','bolt'],['REAPER','#b58cff','skull'],['CINDER','#ff6b3d','flame'],['NOVA','#59d8ff','star'],
  ['MONARCH','#f0b429','crown'],['WATCHER','#4ee6a8','eye'],['FROST','#a9e4ff','snow'],['HARBOR','#4f8dff','anchor'],
  ['VIPER','#8be03b','fang'],['FALCON','#e9a06b','wing'],['DEADEYE','#ff4f6d','target'],['HATCHET','#d9534f','axe'],
  ['NIGHTFALL','#8292ff','moon'],['SUMMIT','#9fc3a5','peak'],['RIPTIDE','#22c7d6','wave'],['RIVET','#c6a27e','gear'],
  ['MEDIC','#ff8fb3','cross'],['SHARD','#e26dff','diamond'],['ACE','#e8edf2','spade'],['GRIZZLY','#c77b30','claw']
];
const recruits=`ASH BADGER BARREL BASALT BISHOP BLITZ BOLTON BRICK BRIAR BULLET CANNON CARBON
  CHROME CIPHER COBALT COMET COPPER CROW DAGGER DELTA DIESEL DRIFT DUSK DUST
  ECHO EMBER FLINT FLARE FORGE FOX GHOST GRANITE GRIT GUNNER HAMMER HAVOC
  HAWK HAZE HORNET HUNTER IRON IVORY JACKAL JET KESTREL KNOX LANCE LYNX
  MACE MAGNET MAKO MAVERICK MORTAR MUSTANG NEEDLE NICKEL ONYX OUTLAW OWL PIKE
  PILOT QUARTZ RAVEN RAZOR RIDGE ROGUE ROOK RUST SABLE SCOUT SLATE SMOKE
  SPARK STORM TALON TEMPEST THORN TITAN TRACER WOLF`.split(/\s+/);

const tone=(hex,amount)=>'#'+[1,3,5].map(i=>{
  const c=parseInt(hex.slice(i,i+2),16);
  return Math.round(amount<0?c*(1+amount):c+(255-c)*amount).toString(16).padStart(2,'0');
}).join('');
const uri=svg=>'data:image/svg+xml,'+encodeURIComponent(svg);
export function soldier(color,mark){
  const badge=mark?`<g transform="translate(100 158) scale(.62)"><path d="${emblem[mark]}" fill="#fff" fill-rule="evenodd"/></g>`:
    '<circle cx="100" cy="158" r="11" fill="#cfd8dc"/>';
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="-20 0 240 240">
<g stroke="#0b1117" stroke-width="6" stroke-linejoin="round">
<path d="M68 188h25v38H60q-8 0-6-12zM107 188h25l14 26q2 12-6 12h-33z" fill="#2b332c"/>
<rect x="32" y="118" width="34" height="66" rx="16" fill="#4c5a40"/>
<rect x="52" y="108" width="96" height="94" rx="30" fill="#5f6f4d"/>
<path d="M62 124h76v62q-38 16-76 0z" fill="${tone(color,-.3)}"/>
<circle cx="100" cy="76" r="62" fill="#e7c9a5"/>
<path d="M30 78Q22 8 100 6T170 78Q100 58 30 78z" fill="${color}"/>
<path d="M52 36Q96 10 140 32" fill="none" stroke="${tone(color,.45)}"/>
<path d="M58 82q58-12 112 0v26q-56 13-112 0z" fill="#14212b"/>
<path d="M112 91h43v9h-43z" fill="${tone(color,.35)}" stroke="none"/>
<path d="M96 122q18 7 36-1" fill="none"/>
<rect x="138" y="140" width="66" height="24" rx="8" fill="#1d252c"/>
<rect x="156" y="158" width="18" height="34" rx="6" fill="#1d252c"/>
<circle cx="146" cy="160" r="19" fill="#4c5a40"/>
</g>${badge}</svg>`);
}
export function badge(color,mark){
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="-48 -48 96 96">
<circle r="45" fill="${tone(color,-.55)}" stroke="${color}" stroke-width="6"/>
<path transform="scale(1.02)" d="${emblem[mark]}" fill="${tone(color,.35)}" fill-rule="evenodd"/></svg>`);
}
function make(name,color,mark,index){
  return {id:name,name,label:name,own:true,index,color,emblem:mark,avatar:name[0],
    art:soldier(color,mark),logo:badge(color,mark),weapon:'Service rifle',attack:'bolt',
    marketCap:1e8,volume:1e7,liquidity:1e7,change:((index*37)%21-10)*.6};
}
const shades=[0,.28,-.22,.48,-.38];
export const roster=[
  ...squad.map(([name,color,mark],i)=>make(name,color,mark,i)),
  ...recruits.map((name,i)=>{
    const [,color,mark]=squad[(i*7+3)%20];
    return make(name,tone(color,shades[1+Math.floor(i/20)]),mark,i+20);
  })
];
