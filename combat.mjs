const weapon=(name,range,dmg,delay,mag,reload,spread,fx,kick,priority,tint)=>({
  slot:'weapon',name,range,dmg,delay,mag,reload,spread,fx,kick,priority,tint
});
export const weapons=[
  weapon('Pulse Pistol',285,25,.64,9,1.3,.19,'bolt',.75,1,'#a4eeff'),
  weapon('Viper SMG',235,20,.25,20,1.6,.27,'smg',.55,1.5,'#83ffad'),
  weapon('Arc Assault Rifle',380,34,.54,15,1.8,.15,'burst',1.05,2,'#ffdd91'),
  weapon('Scattergun',195,65,1.04,5,1.95,.12,'fire',1.55,2,'#ffaa64'),
  weapon('Rail Sniper',560,85,1.68,4,2.12,.10,'beam',1.7,2.5,'#b7a9ff'),
  weapon('Knife',68,28,.45,0,0,.04,'slash',.35,.3,'#b2f4ff'),
  weapon('Bat',92,34,.68,0,0,.07,'swing',.54,.4,'#ffdc98'),
  weapon('Axe',84,47,.92,0,0,.08,'chop',.74,.7,'#ff9fa2'),
  weapon('Hammer',76,58,1.22,0,0,.11,'smash',1,.6,'#ffd682'),
  weapon('Scout Carbine',430,29,.47,12,1.45,.12,'carbine',.8,2,'#75e9e5'),
  weapon('Sentinel DMR',500,48,.79,8,1.85,.095,'dmr',1.24,2.3,'#ffaefd')
];
const legendary=weapon('Sunpiercer Rifle',630,100,1.82,4,2.25,.08,'rail',1.95,3,'#ffe39a');
export const blade=weapons[5];
export const supplies=[{slot:'armor',name:'Body Armor'},{slot:'helmet',name:'Combat Helmet'},
  {slot:'meds',name:'Medkit'},{slot:'ammo',name:'Ammo Pack'},
  {slot:'grenade',name:'Grenade'},{slot:'smoke',name:'Smoke'}];
export const gear=[...weapons,...supplies];
export function lootGear(base,rarity){
  return base.slot==='weapon'&&base.fx==='beam'&&rarity===3?legendary:base;
}
export const protectionLevel=item=>Math.min(3,item.rarity+1);
export const protectionMax=item=>(item.slot==='helmet'?36:58)+(protectionLevel(item)-1)*(item.slot==='helmet'?18:35);
export function hitDamage(weapon,range,modifier,critical,armor,helmet,marketProtection){
  const falloff=weapon.fx==='fire'?1-.67*Math.max(0,range/weapon.range-.24)/.76:1;
  const base=weapon.dmg*falloff*modifier;
  let extra=base*(critical-1);
  if(helmet&&extra>0){
    extra*=1-[.43,.63,.80][protectionLevel(helmet)-1];
    helmet.integrity=Math.max(0,helmet.integrity-base*.51);
  }
  let total=base+extra;
  if(armor){
    total*=1-[.20,.35,.50][protectionLevel(armor)-1];
    armor.integrity=Math.max(0,armor.integrity-(base+extra)*.62);
  }
  return Math.max(1,Math.round(total*(1-marketProtection)));
}
