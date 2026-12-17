const limits = { left:.21, right:.79, back:.375, front:.84 };
const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
const range = { slash:100, shock:117, bolt:174, fire:166, beam:204, burst:157 };
const dist = (a,b) => Math.hypot((a.x-b.x)*1000,(a.y-b.y)*680);
const friendly = (a,b,mode) => mode==='teams' && a.team===b.team;

export function createBattle(roster, mode, random=Math.random) {
  const cols=Math.max(1,Math.ceil(Math.sqrt(roster.length*1.25)));
  const rows=Math.ceil(roster.length/cols);
  const fighters = roster.map((token,index) => {
    const team = token.change>=0 ? 'bull' : 'bear';
    const column=index%cols, row=Math.floor(index/cols);
    return { ...token, team, hp:token.maxHp, kills:0, x:.225+column*(.54/Math.max(1,cols-1))+(row%2)*.012,
      y:.415+row*(.37/Math.max(1,rows-1)), face:1, phase:index*1.93, cooldown:.18+random()*.95,
      reconsider:0, target:null, dodge:0, hit:0, recoil:0, intro:.55+random()*.45,
      dead:0, moving:0 };
  });
  if (mode==='teams') {
    for (const team of ['bull','bear']) {
      const side=fighters.filter(f=>f.team===team);
      const sideCols=Math.max(1,Math.ceil(Math.sqrt(side.length*.75)));
      side.forEach((f,i)=>{
        f.x=(team==='bull'?.23:.57)+(i%sideCols)*(.18/Math.max(1,sideCols-1));
        f.y=.427+Math.floor(i/sideCols)*(.36/Math.max(1,Math.ceil(side.length/sideCols)-1));
        f.face = team==='bull' ? 1 : -1;
      });
    }
  }
  const soleTeam=mode==='teams' && fighters.every(f=>f.team===fighters[0]?.team);
  return { fighters, mode, random, elapsed:0, living:fighters.length, winner:soleTeam?fighters[0]?.team:null, effects:[], kills:[] };
}

export function stepBattle(battle,dt) {
  const { fighters,random,mode,effects } = battle;
  for (let i=effects.length-1;i>=0;i--) {
    effects[i].life-=dt;
    if (effects[i].life<=0) effects.splice(i,1);
  }
  for (const f of fighters) {
    f.dead=Math.max(0,f.dead-dt);
    f.hit=Math.max(0,f.hit-dt);
    f.recoil=Math.max(0,f.recoil-dt);
    f.intro=Math.max(0,f.intro-dt);
  }
  if (battle.winner) return;
  battle.elapsed+=dt;
  for (const f of fighters) {
    if (f.hp<=0) continue;
    f.cooldown-=dt;
    f.reconsider-=dt;
    f.dodge=Math.max(0,f.dodge-dt);
    if (!f.target || f.target.hp<=0 || f.reconsider<=0) {
      let nearest=Infinity;
      f.target=null;
      for (const enemy of fighters) {
        if (enemy===f || enemy.hp<=0 || friendly(f,enemy,mode)) continue;
        const score=dist(f,enemy)+(enemy.target===f ? -9 : 0)+random()*28;
        if (score<nearest) { nearest=score; f.target=enemy; }
      }
      f.reconsider=.35+random()*.48;
    }
    const enemy=f.target;
    if (!enemy) continue;
    const distance=dist(f,enemy);
    const angle=Math.atan2((enemy.y-f.y)*680,(enemy.x-f.x)*1000);
    const reach=range[f.attack] ?? range.bolt;
    f.face=enemy.x>f.x ? 1 : -1;
    const walk=distance>reach*.86 ? 1 : distance<reach*.47 ? -.7 : .05;
    const strafe=Math.sin(battle.elapsed*2.4+f.phase)*.64;
    const pace=(51+(1-f.size)*46+(f.index%5)*3)*(f.dodge>0 ? 2.1 : 1);
    let vx=Math.cos(angle)*walk-Math.sin(angle)*strafe;
    let vy=Math.sin(angle)*walk+Math.cos(angle)*strafe;
    for (const other of fighters) {
      if (other===f || other.hp<=0) continue;
      const gap=dist(f,other);
      if (gap>=56 || gap<.01) continue;
      vx+=(f.x-other.x)*1000/gap*(1-gap/56)*1.3;
      vy+=(f.y-other.y)*680/gap*(1-gap/56)*1.3;
    }
    f.x=clamp(f.x+vx*pace*dt/1000,limits.left,limits.right);
    f.y=clamp(f.y+vy*pace*dt/680,limits.back,limits.front);
    f.moving=Math.min(1,Math.hypot(vx,vy));
    if (distance>reach || f.cooldown>0) continue;
    f.cooldown=(.81+random()*.44)/f.rate;
    f.recoil=.25;
    const avoided=enemy.dodge>.08 || random()<.12;
    const critical=random()<.16;
    const damage=Math.round(f.damage*(critical?1.6:1)*(1-enemy.armor)*(.84+random()*.34));
    if (avoided) enemy.dodge=.23;
    else {
      enemy.hp=Math.max(0,enemy.hp-damage);
      enemy.hit=.19;
    }
    const color=teamColor(f,mode);
    effects.push({ kind:f.attack,x:f.x,y:f.y, tx:enemy.x,ty:enemy.y,color,life:.31,max:.31,seed:random()*10 });
    effects.push({ kind:'hit',x:enemy.x,y:enemy.y,color:avoided?'#c6eaff':color,life:.67,max:.67,
      text:avoided?'DODGE':`${critical?'CRIT ':''}-${damage}`,seed:random()*10 });
    if (enemy.hp===0 && !avoided) {
      enemy.dead=.64;
      f.kills++;
      battle.living--;
      battle.kills.unshift({ by:f.id, target:enemy.id, time:battle.elapsed });
      effects.push({ kind:'death',x:enemy.x,y:enemy.y,color:teamColor(enemy,mode),life:.85,max:.85,seed:random()*10 });
      const survivors=fighters.filter(unit=>unit.hp>0);
      if (survivors.length===1 || (mode==='teams' && survivors.every(unit=>unit.team===survivors[0].team))) {
        battle.winner=mode==='teams' ? survivors[0].team : survivors[0].id;
        break;
      }
    }
  }
}

export const teamColor = (f, mode) => mode==='teams' ? (f.team==='bull'?'#62ff9e':'#ff667c') : f.color;
