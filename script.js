// Full Clash of Tanks prototype — visuals updated
// Changes in this build:
// - restored shaded textured field background (grid + vignette)
// - enhanced tank shading, panels, rivets and subtle texture depending on rank
// - cards/buttons now pick up the tank color and darker/light contrast text
// - other gameplay features (waves, gems, upgrades) unchanged

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const gemsDisplay = document.getElementById('gems');
const maxGemsLabel = document.getElementById('maxGemsLabel');
const goldDisplay = document.getElementById('gold');
const goldDisplay2 = document.getElementById('gold2');
const messageEl = document.getElementById('message');

const upgradesBtn = document.getElementById('upgradesBtn');
const upgradesOverlay = document.getElementById('upgradesOverlay');
const upgradesList = document.getElementById('upgradesList');
const closeUpgrades = document.getElementById('closeUpgrades');
const resetUpgrades = document.getElementById('resetUpgrades');

const playBtn = document.getElementById('playBtn');
const menuOverlay = document.getElementById('menuOverlay');
const instructionsOverlay = document.getElementById('instructionsOverlay');
const instructionsBtn = document.getElementById('instructionsBtn');
const closeInstructions = document.getElementById('closeInstructions');

const pauseBtn = document.getElementById('pauseBtn');
const resetBtn = document.getElementById('resetBtn');
const menuBtn = document.getElementById('menuBtn');
const difficultyLabel = document.getElementById('difficultyLabel');

const diffButtons = Array.from(document.querySelectorAll('.diffBtn'));
const cardEls = Array.from(document.querySelectorAll('.card'));

const STORAGE_KEYS = { gold: 'cot_gold_v1', upgrades: 'cot_upgrades_v1' };

// ---- Tank specs & palette ----
const tankTypes = {
  scout:     { cost:2, speed:2.6, hp:30,  dmg:5,  name:'Scout',     rank:1, range:80 },
  medium:    { cost:3, speed:2.0, hp:50,  dmg:7,  name:'Medium',    rank:2, range:85 },
  destroyer: { cost:4, speed:1.6, hp:40,  dmg:10, name:'Destroyer', rank:3, range:90 },
  assault:   { cost:4, speed:1.9, hp:45,  dmg:9,  name:'Assault',   rank:3, range:95 },
  siege:     { cost:5, speed:1.2, hp:60,  dmg:12, name:'Siege',     rank:4, range:100 },
  ultimate:  { cost:10,speed:1.0, hp:120, dmg:20, name:'Ultimate',  rank:5, range:110 }
};

// colors per rank (kept from previous)
const RANK_COLORS = ['#7dd3fc','#7ee787','#ffd27a','#ff9a9a','#d6a6ff'];

// ---- Difficulty presets ----
const DIFFICULTY_KEYS = ['easy','medium','hard','extreme'];
const DIFFICULTY_PRESETS = {
  easy:   { label:'TO EZ', startGems:12, maxGems:16, playerGemMs:1600, gemsPerTick:1, enemySpawnMinSec:8, enemySpawnMaxSec:11, enemyMaxTanks:3, enemyStatMult:{speed:0.85,hp:0.9,dmg:0.9} },
  medium: { label:'Medium', startGems:8, maxGems:12, playerGemMs:2000, gemsPerTick:1, enemySpawnMinSec:6, enemySpawnMaxSec:10, enemyMaxTanks:4, enemyStatMult:{speed:0.9,hp:0.95,dmg:0.95} },
  hard:   { label:'Hard', startGems:6, maxGems:10, playerGemMs:2200, gemsPerTick:1, enemySpawnMinSec:4.5, enemySpawnMaxSec:8, enemyMaxTanks:6, enemyStatMult:{speed:1.0,hp:1.0,dmg:1.0} },
  extreme:{ label:'OOOHHH MYYY GOD', startGems:1, maxGems:18, playerGemMs:1000, gemsPerTick:5, enemySpawnMinSec:0.18, enemySpawnMaxSec:0.45, enemyMaxTanks:200, enemyStatMult:{speed:1.8,hp:3.5,dmg:3.5}, enemyTowerDmgMult:3.5, initialBurst:45, waveSize:12, waveIntervalSec:12 }
};
let currentDifficultyKey = 'extreme';
let CURRENT_DIFFICULTY = DIFFICULTY_PRESETS[currentDifficultyKey];

// ---- Persistence: gold & upgrades ----
function loadGold(){ const v = localStorage.getItem(STORAGE_KEYS.gold); return v ? Number(v) : 0; }
function saveGold(v){ localStorage.setItem(STORAGE_KEYS.gold, String(v)); }
function defaultUpgrades(){ const o={}; Object.keys(tankTypes).forEach(k=>o[k]={level:0}); return o; }
function loadUpgrades(){ try{ const j = localStorage.getItem(STORAGE_KEYS.upgrades); return j?JSON.parse(j):defaultUpgrades(); }catch(e){ return defaultUpgrades(); } }
function saveUpgrades(u){ localStorage.setItem(STORAGE_KEYS.upgrades, JSON.stringify(u)); }

let playerGold = loadGold();
let upgrades = loadUpgrades();

function updateGoldUI(){ goldDisplay.textContent = playerGold; if (goldDisplay2) goldDisplay2.textContent = playerGold; }

// ---- World constants ----
const TANK_W = 28, TANK_H = 16;
const BULLET_R = 3;
const RIVER_W = 50;
const riverX = canvas.width/2 - RIVER_W/2;
const bridges = [{ y:140, h:50 }, { y:300, h:50 }];

// ---- Entities ----
let towers = { player: [], enemy: [] };
let tanks = [];
let bullets = [];
let fx = [];

let gems = 0;
let gameOver = false;
let gameState = 'menu'; // menu | playing | paused | ended

// timers
let gemIntervalId = null;
let spawnTimeoutId = null;
let waveIntervalId = null;

// ---- UI wiring ----
diffButtons.forEach(btn=>{
  btn.addEventListener('click', ()=>{
    diffButtons.forEach(b=>b.classList.remove('selected'));
    btn.classList.add('selected');
    currentDifficultyKey = btn.dataset.diff;
    CURRENT_DIFFICULTY = DIFFICULTY_PRESETS[currentDifficultyKey];
    difficultyLabel.textContent = `Difficulty: ${CURRENT_DIFFICULTY.label}`;
  });
});

playBtn.addEventListener('click', ()=>{ menuOverlay.classList.add('hidden'); startNewMatchWithDifficulty(); });
instructionsBtn.addEventListener('click', ()=>{ menuOverlay.classList.add('hidden'); instructionsOverlay.classList.remove('hidden'); });
closeInstructions.addEventListener('click', ()=>{ instructionsOverlay.classList.add('hidden'); menuOverlay.classList.remove('hidden'); });

upgradesBtn.addEventListener('click', ()=>openUpgrades());
closeUpgrades.addEventListener('click', ()=>upgradesOverlay.classList.add('hidden'));
resetUpgrades.addEventListener('click', ()=>{
  if(confirm('Reset all upgrades and gold?')){ upgrades = defaultUpgrades(); playerGold = 0; saveUpgrades(upgrades); saveGold(playerGold); updateGoldUI(); renderUpgrades(); alert('Reset done'); }
});

menuBtn.addEventListener('click', ()=>goToMainMenu());
pauseBtn.addEventListener('click', ()=>{ if(gameState==='playing') pauseGame(); else if(gameState==='paused') resumeGame(); });
resetBtn.addEventListener('click', ()=>resetMatch());

// drag & drop cards
let draggedType = null;
cardEls.forEach(card=>{
  card.addEventListener('dragstart', e=>{ draggedType = e.target.dataset.type; });
});
canvas.addEventListener('dragover', e=>e.preventDefault());
canvas.addEventListener('drop', e=>{
  if (gameState !== 'playing') return;
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  if (x < riverX && draggedType && gems >= tankTypes[draggedType].cost){
    spawnTank('player', draggedType, x, y);
    gems -= tankTypes[draggedType].cost;
  }
});

// ---- Upgrades UI ----
function upgradeCost(type){
  const base = 50 * (tankTypes[type].rank || 1);
  const lvl = (upgrades[type] && upgrades[type].level) || 0;
  return Math.floor(base * Math.pow(1.9, lvl));
}
function applyUpgradeMultipliers(type){
  const lvl = (upgrades[type] && upgrades[type].level) || 0;
  return { hpMult: 1 + 0.15*lvl, dmgMult: 1 + 0.12*lvl, speedMult: 1 + 0.06*lvl };
}
function openUpgrades(){
  renderUpgrades();
  upgradesOverlay.classList.remove('hidden');
}
function renderUpgrades(){
  upgradesList.innerHTML = '';
  Object.keys(tankTypes).forEach(key=>{
    const spec = tankTypes[key];
    const row = document.createElement('div'); row.className = 'upgradeRow';
    const info = document.createElement('div'); info.className='upgradeInfo';
    const icon = document.createElement('div'); icon.innerHTML = tankIconSVG(key,true); icon.style.width='60px';
    const txt = document.createElement('div'); txt.innerHTML = `<div><strong>${spec.name}</strong> <span class="small">(level ${upgrades[key].level})</span></div><div class="small">HP ${spec.hp} • DMG ${spec.dmg} • SPD ${spec.speed}</div>`;
    info.appendChild(icon); info.appendChild(txt);
    const btns = document.createElement('div');
    const cost = upgradeCost(key);
    const buy = document.createElement('button'); buy.textContent = `Upgrade ${cost}G`;
    buy.onclick = ()=>{ if (playerGold >= cost){ playerGold -= cost; upgrades[key].level++; saveUpgrades(upgrades); saveGold(playerGold); updateGoldUI(); renderUpgrades(); } else alert('Not enough gold'); };
    btns.appendChild(buy);
    row.appendChild(info); row.appendChild(btns);
    upgradesList.appendChild(row);
  });
  updateGoldUI();
}
function tankIconSVG(type, small=false){
  const rank = tankTypes[type].rank || 1;
  const colors = RANK_COLORS;
  const c = colors[Math.min(colors.length-1,rank-1)];
  const size = small ? 56 : 96;
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 60" xmlns="http://www.w3.org/2000/svg"><rect x="5" y="28" width="90" height="16" rx="6" fill="#222" /><rect x="10" y="22" width="80" height="16" rx="4" fill="${c}" /><rect x="50" y="14" width="34" height="10" rx="3" fill="#222" /><rect x="54" y="10" width="26" height="10" rx="3" fill="${shade(c,-12)}" /><circle cx="20" cy="46" r="6" fill="#333" /><circle cx="80" cy="46" r="6" fill="#333" /></svg>`;
}
function shade(hex, percent){ const f=parseInt(hex.slice(1),16),t=percent<0?0:255,p=Math.abs(percent)/100;const R=f>>16,G=f>>8&0x00FF,B=f&0x0000FF;return '#'+(0x1000000+(Math.round((t-R)*p)+R)*0x10000+(Math.round((t-G)*p)+G)*0x100+(Math.round((t-B)*p)+B)).toString(16).slice(1); }

// === Visuals: field texture + tank shading ===
function drawFieldBackground(){
  // base
  const bg1 = '#1e2a31', bg2 = '#20303a';
  const g = ctx.createLinearGradient(0,0,0,canvas.height);
  g.addColorStop(0, bg1); g.addColorStop(1, bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0,0,canvas.width,canvas.height);

  // subtle grid texture (thin horizontal lines)
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.02)';
  ctx.lineWidth = 1;
  for (let y=0;y<canvas.height;y+=18){
    ctx.beginPath(); ctx.moveTo(0, y+0.5); ctx.lineTo(canvas.width, y+0.5); ctx.stroke();
  }
  ctx.restore();

  // slight vignette
  const vignette = ctx.createRadialGradient(canvas.width/2, canvas.height/2, 20, canvas.width/2, canvas.height/2, Math.max(canvas.width,canvas.height));
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vignette; ctx.fillRect(0,0,canvas.width,canvas.height);
}

function drawRiverAndBridges(){
  const g = ctx.createLinearGradient(riverX,0,riverX+RIVER_W,0);
  g.addColorStop(0, '#2f7bd6'); g.addColorStop(1, '#3fb0ff');
  ctx.fillStyle = g; ctx.fillRect(riverX, 0, RIVER_W, canvas.height);
  bridges.forEach((b, idx) => {
    const bx = riverX; const by = b.y;
    // bridge wood planks with shading
    const woodGrad = ctx.createLinearGradient(bx, by, bx+RIVER_W, by+b.h);
    woodGrad.addColorStop(0, '#a26b43'); woodGrad.addColorStop(1, '#8b5a2b');
    ctx.fillStyle = woodGrad; ctx.fillRect(bx, by, RIVER_W, b.h);

    ctx.strokeStyle = '#6b3f1d'; ctx.lineWidth = 2;
    const planks = 6;
    for (let i=0;i<=planks;i++){
      const py = by + (i/planks) * b.h;
      ctx.beginPath(); ctx.moveTo(bx + 4, py); ctx.lineTo(bx + RIVER_W - 4, py); ctx.stroke();
    }

    // darker edge
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(bx, by + b.h - 4, RIVER_W, 4);
  });

  // river edges shadow
  ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(riverX-6, 0, 6, canvas.height); ctx.fillRect(riverX+RIVER_W, 0, 6, canvas.height);
}

// tank drawing now has richer shading + panel lines + subtle track texture
function drawTankVisual(t){
  const x = t.x, y = t.y, w = t.w, h = t.h;
  const spec = tankTypes[t.type]; const rank = spec.rank;
  const color = RANK_COLORS[Math.min(RANK_COLORS.length-1, rank-1)];

  // compute gradient & metal sheen
  const grad = ctx.createLinearGradient(x, y, x+w, y+h);
  grad.addColorStop(0, shade(color, -18));
  grad.addColorStop(0.5, color);
  grad.addColorStop(1, shade(color, 6));

  ctx.save();
  ctx.translate(x + w/2, y + h/2);
  ctx.rotate(t.currentAngle);

  // shadow / ground ellipse
  ctx.restore(); // draw shadow under tank not rotated
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x + w/2, y + h + 6, w/1.4, 6, 0, 0, Math.PI*2);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x + w/2, y + h/2);
  ctx.rotate(t.currentAngle);

  // body base
  ctx.fillStyle = grad;
  roundRect(ctx, -w/2, -h/2, w, h, 3, true, false);

  // subtle panel lines (texture)
  ctx.strokeStyle = shade(color, -28);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-w/2 + 4, -h/2 + 6);
  ctx.lineTo(w/2 - 6, -h/2 + 6);
  ctx.stroke();

  // rivets along sides
  ctx.fillStyle = shade(color, -36);
  for (let i=0;i<3;i++){
    ctx.beginPath(); ctx.arc(-w/2 + 6 + i*10, h/2 - 4, 1.5, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(w/2 - 6 - i*10, h/2 - 4, 1.5, 0, Math.PI*2); ctx.fill();
  }

  // turret shapes by rank
  ctx.fillStyle = shade(color, -12);
  if (rank <= 2){
    ctx.fillRect(-6, -6, 14, 8);
    ctx.fillStyle = '#1f2930';
    ctx.fillRect(3, -3, 10, 3);
  } else if (rank === 3){
    roundRect(ctx, -8, -8, 18, 10, 4, true, false);
    ctx.fillStyle = '#1f2930'; ctx.fillRect(6, -4, 12, 4);
  } else if (rank === 4){
    ctx.beginPath(); ctx.ellipse(0, -6, w/2.2, 7, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#111'; ctx.fillRect(w/6, -3, w/1.2, 4);
    // metallic lines
    ctx.strokeStyle = shade(color,-36); ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(-10,-6); ctx.lineTo(10,-6); ctx.stroke();
  } else {
    // ultimate - ornate
    ctx.beginPath(); ctx.ellipse(0, -6, w/2.4, 8, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#111'; ctx.fillRect(w/5, -4, w/1.0, 4);
    // highlight band
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-w/2+4, 0); ctx.lineTo(w/2-4, 0); ctx.stroke();
    // extra panel details
    ctx.fillStyle = shade(color, -30); roundRect(ctx, -w/2+2, -h/2+4, 6, 6, 2, true, false);
  }

  ctx.restore();
}

// tiny helper: rounded rect
function roundRect(ctx, x, y, width, height, radius, fill, stroke) {
  if (typeof stroke === 'undefined') stroke = true;
  if (typeof radius === 'undefined') radius = 5;
  if (typeof radius === 'number') radius = {tl: radius, tr: radius, br: radius, bl: radius};
  ctx.beginPath();
  ctx.moveTo(x + radius.tl, y);
  ctx.lineTo(x + width - radius.tr, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius.tr);
  ctx.lineTo(x + width, y + height - radius.br);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius.br, y + height);
  ctx.lineTo(x + radius.bl, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius.bl);
  ctx.lineTo(x, y + radius.tl);
  ctx.quadraticCurveTo(x, y, x + radius.tl, y);
  ctx.closePath();
  if (fill) ctx.fill();
  if (stroke) ctx.stroke();
}

// ---- Game helpers & logic (unchanged core, only visuals touched) ----
function moveTowards(unit,tx,ty){
  const dx=tx-(unit.x+unit.w/2), dy=ty-(unit.y+unit.h/2);
  const ang=Math.atan2(dy,dx);
  let diff = ang - unit.currentAngle;
  while(diff > Math.PI) diff -= Math.PI*2;
  while(diff < -Math.PI) diff += Math.PI*2;
  unit.currentAngle += diff * 0.12;
  unit.x += Math.cos(unit.currentAngle)*unit.speed;
  unit.y += Math.sin(unit.currentAngle)*unit.speed;
}
function reached(obj,tx,ty,threshold=6){
  const cx=obj.x+obj.w/2, cy=obj.y+obj.h/2; return Math.hypot(cx-tx,cy-ty) <= threshold;
}
function nearestToPoint(x,y,list){ if(!list||list.length===0) return null; let best=list[0], bd=Math.hypot((best.x+best.w/2)-x,(best.y+best.h/2)-y); for(let i=1;i<list.length;i++){const t=list[i]; const d=Math.hypot((t.x+t.w/2)-x,(t.y+t.h/2)-y); if(d<bd){bd=d;best=t;}} return best; }

// ---- Spawning & gameplay functions (kept same) ----
function spawnTank(side,type,x,y){
  const spec = tankTypes[type];
  const mult = side==='enemy' ? CURRENT_DIFFICULTY.enemyStatMult : {speed:1,hp:1,dmg:1};
  const bridge = bridges.reduce((p,c)=> Math.abs((c.y+c.h/2)-y) < Math.abs((p.y+p.h/2)-y) ? c : p);
  const entryX = side==='player' ? (riverX - 6) : (riverX + RIVER_W + 6);
  const exitX  = side==='player' ? (riverX + RIVER_W + 6) : (riverX - 6);
  const bridgeCenterY = bridge.y + bridge.h/2;
  const up = applyUpgradeMultipliers(type);
  const tank = {
    id:`t${Date.now()}_${Math.floor(Math.random()*1000)}`, side, type,
    x, y, w:TANK_W, h:TANK_H,
    hp: Math.max(1, Math.round(spec.hp * mult.hp * up.hpMult)),
    maxHp: Math.max(1, Math.round(spec.hp * mult.hp * up.hpMult)),
    dmg: Math.max(1, Math.round(spec.dmg * mult.dmg * up.dmgMult)),
    speed: spec.speed * (mult.speed || 1) * up.speedMult,
    range: spec.range || 80,
    targetType: spec.target || 'any',
    phase: 'toBridgeEntry',
    bridgeIndex: bridges.indexOf(bridge),
    bridgeEntry: { x: entryX, y: bridgeCenterY },
    bridgeExit:  { x: exitX,  y: bridgeCenterY },
    targetX: null, targetY: null, attacking:null, currentAngle:0, attackCooldown:0, attackInterval:25
  };
  tank.targetX = tank.bridgeEntry.x; tank.targetY = tank.bridgeEntry.y;
  tanks.push(tank);
}

function shoot(shooter, targetObj, kind){
  const sx = shooter.x + (shooter.w?shooter.w/2:0), sy = shooter.y + (shooter.h?shooter.h/2:0);
  const tx = targetObj.x + (targetObj.w?targetObj.w/2:0); const ty = targetObj.y + (targetObj.h?targetObj.h/2:0);
  const dx = tx - sx, dy = ty - sy; const dist = Math.hypot(dx,dy) || 1; const speed = 4;
  bullets.push({ x:sx,y:sy, vx:(dx/dist)*speed, vy:(dy/dist)*speed, dmg: shooter.dmg || 8, target: targetObj, kind, ownerSide: shooter.side });
}
function towerAutoFire(){
  if (gameState !== 'playing' || gameOver) return;
  const all = [...towers.player, ...towers.enemy];
  all.forEach(tw=>{
    if (!tw) return;
    if (tw.cooldown > 0){ tw.cooldown--; return; }
    const side = towers.player.includes(tw) ? 'player' : 'enemy';
    const enemySide = side==='player' ? 'enemy':'player';
    const enemyTanks = tanks.filter(t=>t.side===enemySide);
    const RANGE = 180; let nearest=null, nd=Infinity;
    enemyTanks.forEach(e=>{ const d = Math.hypot((e.x+e.w/2)-(tw.x+tw.w/2),(e.y+e.h/2)-(tw.y+tw.h/2)); if (d<nd && d<=RANGE){ nd=d; nearest=e; }});
    if (nearest){
      const isEnemyTower = (side==='enemy');
      const dmgBase = 10;
      const dmg = isEnemyTower ? Math.round(dmgBase * (CURRENT_DIFFICULTY.enemyTowerDmgMult || (CURRENT_DIFFICULTY.enemyStatMult.dmg||1))) : dmgBase;
      const baseCooldown = tw.type==='alpha' ? 60 : 40;
      const cooldown = isEnemyTower ? Math.max(4, Math.round(baseCooldown / (CURRENT_DIFFICULTY.enemyStatMult.speed || 1))) : baseCooldown;
      tw.cooldown = cooldown;
      shoot({ x: tw.x + tw.w/2, y: tw.y + tw.h/2, dmg, side }, nearest, 'tank');
    }
  });
}

function weightedEnemyChoice(){
  if (currentDifficultyKey === 'extreme'){
    const weighted = ['ultimate','ultimate','ultimate','ultimate','siege','siege','siege','destroyer','assault','medium','scout','scout'];
    return weighted[Math.floor(Math.random()*weighted.length)];
  }
  const entries = Object.entries({scout:30,medium:25,destroyer:15,assault:15,siege:10,ultimate:5});
  const total = entries.reduce((s,[,w])=>s+w,0);
  let r = Math.random()*total;
  for(const [type,w] of entries){ if(r < w) return type; r -= w; }
  return 'scout';
}

function scheduleNextSpawn(){
  if (spawnTimeoutId) clearTimeout(spawnTimeoutId);
  const minMs = CURRENT_DIFFICULTY.enemySpawnMinSec*1000;
  const maxMs = CURRENT_DIFFICULTY.enemySpawnMaxSec*1000;
  const delay = Math.max(10, minMs + Math.random()*(Math.max(0, maxMs-minMs)));
  spawnTimeoutId = setTimeout(()=>{
    if (gameState==='playing' && !gameOver) enemySpawnCycle();
    if (gameState==='playing' && !gameOver) scheduleNextSpawn();
  }, delay);
}
function enemySpawnCycle(){
  const currentPlayer = tanks.filter(t=>t.side==='player').length;
  const currentEnemy  = tanks.filter(t=>t.side==='enemy').length;
  const cap = Math.max(2, currentPlayer);
  const globalCap = CURRENT_DIFFICULTY.enemyMaxTanks;
  if (currentEnemy < cap && currentEnemy < globalCap){
    const choice = weightedEnemyChoice();
    const bridge = bridges[Math.floor(Math.random()*bridges.length)];
    const y = bridge.y + bridge.h/2 + (Math.random()*40 - 20);
    spawnTank('enemy', choice, canvas.width - 100, y);
  }
}
function spawnWave(){
  if (gameState !== 'playing' || gameOver) return;
  if (currentDifficultyKey !== 'extreme') return;
  const waveSize = CURRENT_DIFFICULTY.waveSize || 12;
  const heavyPool = Array(30).fill('ultimate').concat(Array(20).fill('siege')).concat(Array(12).fill('destroyer')).concat(Array(10).fill('assault')).concat(Array(6).fill('medium')).concat(Array(6).fill('scout'));
  for (let i=0;i<waveSize;i++){
    const type = heavyPool[Math.floor(Math.random()*heavyPool.length)];
    const bridge = bridges[i % bridges.length];
    const y = bridge.y + bridge.h/2 + (Math.random()*40 - 20);
    setTimeout(()=> spawnTank('enemy', type, canvas.width - 80 - Math.random()*60, y), Math.floor(Math.random()*800));
  }
}

// ---- Main update loop ----
function update(){
  if (gameState !== 'playing' || gameOver) return;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  drawFieldBackground(); drawRiverAndBridges(); drawTowers();

  towerAutoFire();

  // update tanks
  for (let i=tanks.length-1;i>=0;i--){
    const t = tanks[i];
    if (t.hp <= 0){ fx.push({x:t.x+t.w/2,y:t.y+t.h/2,life:20}); tanks.splice(i,1); continue; }
    if (t.attackCooldown > 0) t.attackCooldown--;
    if (t.attacking && t.attacking.obj && t.attacking.obj.hp > 0){
      if (t.attackCooldown <= 0){ shoot(t, t.attacking.obj, t.attacking.kind); t.attackCooldown = t.attackInterval || 25; }
    } else {
      t.attacking = null;
      if (t.phase === 'toBridgeEntry'){ moveTowards(t, t.targetX, t.targetY); if (reached(t,t.targetX,t.targetY)){ t.phase='toBridgeExit'; t.targetX=t.bridgeExit.x; t.targetY=t.bridgeExit.y; } }
      else if (t.phase === 'toBridgeExit'){ moveTowards(t,t.targetX,t.targetY); if (reached(t,t.targetX,t.targetY)){ t.phase='toTower'; const enemyT = t.side==='player'?towers.enemy:towers.player; if(enemyT.length>0){ const nt = nearestToPoint(t.x,t.y,enemyT); t.targetX = nt.x + nt.w/2; t.targetY = nt.y + nt.h/2; } } }
      else if (t.phase === 'toTower'){ if (t.targetX==null){ const enemyT = t.side==='player'?towers.enemy:towers.player; if(enemyT.length>0){ const nt = nearestToPoint(t.x,t.y,enemyT); t.targetX = nt.x + nt.w/2; t.targetY = nt.y + nt.h/2; } } if (t.targetX!=null) moveTowards(t,t.targetX,t.targetY); }
      // find nearby enemy tanks
      const enemyTanks = tanks.filter(o=>o.side!==t.side);
      let nearestEnemy=null, nd=Infinity;
      for (const e of enemyTanks){ const d=Math.hypot((e.x+e.w/2)-(t.x+t.w/2),(e.y+e.h/2)-(t.y+t.h/2)); if(d<nd && d<=t.range){ nd=d; nearestEnemy=e; } }
      if(nearestEnemy){ if(!t.attacking || t.attacking.kind !== 'tower'){ t.attacking = { obj: nearestEnemy, kind: 'tank' }; t.attackCooldown = 0; } }
      else {
        const enemyT = t.side==='player'?towers.enemy:towers.player;
        let nearestTower=null; nd=Infinity;
        for (const tw of enemyT){ const d=Math.hypot((tw.x+tw.w/2)-(t.x+t.w/2),(tw.y+tw.h/2)-(t.y+t.h/2)); if(d<nd){ nd=d; nearestTower=tw; } }
        if(nearestTower && nd <= 80){ if(!t.attacking || t.attacking.kind === 'tank'){ t.attacking = { obj: nearestTower, kind: 'tower' }; t.attackCooldown = 0; } }
      }
    }
  }

  // bullets
  for (let i=bullets.length-1;i>=0;i--){
    const b = bullets[i];
    b.x += b.vx; b.y += b.vy;
    if (!b.target || b.target.hp <= 0){ bullets.splice(i,1); continue; }
    if (b.kind === 'tank'){ const tx = b.target.x + b.target.w/2, ty = b.target.y + b.target.h/2; if (Math.hypot(b.x-tx,b.y-ty) < Math.max(b.target.w,b.target.h)/2 + BULLET_R){ b.target.hp -= b.dmg; bullets.splice(i,1); } }
    else if (b.kind === 'tower'){ const tw=b.target; if (b.x>=tw.x && b.x<=tw.x+tw.w && b.y>=tw.y && b.y<=tw.y+tw.h){ tw.hp -= b.dmg; bullets.splice(i,1); } }
    else { const tx = b.target.x + (b.target.w?b.target.w/2:0), ty = b.target.y + (b.target.h?b.target.h/2:0); if (Math.hypot(b.x-tx,b.y-ty) < 10){ b.target.hp -= b.dmg; bullets.splice(i,1); } }
  }

  // remove destroyed towers
  for (const side of ['player','enemy']){
    for (let i=towers[side].length-1;i>=0;i--){
      if (towers[side][i].hp <= 0){ fx.push({x:towers[side][i].x + towers[side][i].w/2, y:towers[side][i].y + towers[side][i].h/2, life:40, big:true}); towers[side].splice(i,1); }
    }
  }

  // fx
  for (let i=fx.length-1;i>=0;i--){ fx[i].life--; if(fx[i].life<=0) fx.splice(i,1); }

  // draw units & bullets & fx
  drawAll();

  // HUD
  gemsDisplay.textContent = Math.floor(gems);
  maxGemsLabel.textContent = CURRENT_DIFFICULTY.maxGems;

  // victory condition
  const playerAlpha = towers.player.find(t=>t.type==='alpha');
  const enemyAlpha = towers.enemy.find(t=>t.type==='alpha');
  if (!playerAlpha){ endGame('DEFEAT!'); return; }
  if (!enemyAlpha){ endGame('VICTORY!'); return; }

  requestAnimationFrame(update);
}

// ---- Drawing helpers ----
function drawTowers(){
  for (const side of ['player','enemy']){
    const list = towers[side];
    list.forEach(t=>{ ctx.save(); ctx.globalAlpha=0.25; ctx.fillStyle='#000'; ctx.fillRect(t.x+4,t.y+t.h-8,t.w,8); ctx.restore(); ctx.fillStyle = side==='player'? '#3d6cff' : '#ff4f4f'; ctx.fillRect(t.x,t.y,t.w,t.h); ctx.fillStyle='#fff'; ctx.font='11px Arial'; ctx.textAlign='center'; ctx.fillText(Math.floor(t.hp), t.x+t.w/2, t.y-14); });
  }
}
function drawAll(){
  // background & river already drawn in update loop sequence
  tanks.forEach(t=>{ drawTankVisual(t); const hbX=t.x, hbY=t.y-8, hbW=t.w; ctx.fillStyle='#4a1f1f'; ctx.fillRect(hbX,hbY,hbW,5); ctx.fillStyle='#61d07a'; ctx.fillRect(hbX,hbY,hbW * Math.max(0,t.hp/t.maxHp),5); ctx.strokeStyle='rgba(0,0,0,0.4)'; ctx.strokeRect(hbX,hbY,hbW,5); });
  bullets.forEach(b=>{ ctx.beginPath(); ctx.fillStyle='rgba(255,223,75,0.95)'; ctx.arc(b.x,b.y,BULLET_R,0,Math.PI*2); ctx.fill(); });
  fx.forEach(p=>{ const lifeRatio=p.life/40; ctx.beginPath(); ctx.fillStyle = p.big ? `rgba(255,140,0,${0.5*lifeRatio})` : `rgba(255,200,50,${0.5*lifeRatio})`; ctx.arc(p.x,p.y,(p.big?28:12)*(1-lifeRatio)+2,0,Math.PI*2); ctx.fill(); });
}

// ---- Game lifecycle ----
const initialTowersPlayer = [
  { id:'p1', x:100, y:100, w:40, h:100, hp: Math.round(188*1.5), maxHp: Math.round(188*1.5), type:'small', cooldown:0 },
  { id:'p2', x:100, y:300, w:40, h:100, hp: Math.round(188*1.5), maxHp: Math.round(188*1.5), type:'small', cooldown:0 },
  { id:'pA', x:50,  y:200, w:40, h:100, hp: Math.round(750*2.0), maxHp: Math.round(750*2.0), type:'alpha', cooldown:0 }
];
const initialTowersEnemy = [
  { id:'e1', x:760, y:100, w:40, h:100, hp: Math.round(188*1.5), maxHp: Math.round(188*1.5), type:'small', cooldown:0 },
  { id:'e2', x:760, y:300, w:40, h:100, hp: Math.round(188*1.5), maxHp: Math.round(188*1.5), type:'small', cooldown:0 },
  { id:'eA', x:810, y:200, w:40, h:100, hp: Math.round(750*2.0), maxHp: Math.round(750*2.0), type:'alpha', cooldown:0 }
];

function clearTimers(){
  if (gemIntervalId) { clearInterval(gemIntervalId); gemIntervalId=null; }
  if (spawnTimeoutId) { clearTimeout(spawnTimeoutId); spawnTimeoutId=null; }
  if (waveIntervalId) { clearInterval(waveIntervalId); waveIntervalId=null; }
}

function startNewMatchWithDifficulty(){
  clearTimers();
  tanks=[]; bullets=[]; fx=[]; towers.player = initialTowersPlayer.map(t=>({...t})); towers.enemy = initialTowersEnemy.map(t=>({...t}));
  gems = CURRENT_DIFFICULTY.startGems; CURRENT_DIFFICULTY.maxGems = CURRENT_DIFFICULTY.maxGems || (CURRENT_DIFFICULTY.startGems+4);
  gameOver=false; gameState='playing'; messageEl.textContent=''; difficultyLabel.textContent = `Difficulty: ${CURRENT_DIFFICULTY.label}`;
  pauseBtn.style.display='inline-block'; resetBtn.style.display='inline-block'; pauseBtn.textContent='Pause';

  // gem regen
  const tickMs = CURRENT_DIFFICULTY.playerGemMs || 1000;
  const perTick = CURRENT_DIFFICULTY.gemsPerTick || 1;
  gemIntervalId = setInterval(()=>{
    if (!gameOver && gameState==='playing' && gems < CURRENT_DIFFICULTY.maxGems) gems = Math.min(CURRENT_DIFFICULTY.maxGems, gems + perTick);
  }, tickMs);

  // schedule spawns
  scheduleNextSpawn();

  // extreme waves
  if (currentDifficultyKey === 'extreme'){
    if (waveIntervalId) clearInterval(waveIntervalId);
    waveIntervalId = setInterval(()=>spawnWave(), (CURRENT_DIFFICULTY.waveIntervalSec||12)*1000);
    // initial brutal burst
    if (CURRENT_DIFFICULTY.initialBurst){
      const heavyPool = Array(22).fill('ultimate').concat(Array(10).fill('siege')).concat(Array(6).fill('destroyer')).concat(Array(6).fill('assault')).concat(Array(4).fill('medium'));
      for (let i=0;i<CURRENT_DIFFICULTY.initialBurst;i++){
        const type = heavyPool[Math.floor(Math.random()*heavyPool.length)];
        const bridge = bridges[i % bridges.length];
        const y = bridge.y + bridge.h/2 + (Math.random()*40 - 20);
        setTimeout(()=> spawnTank('enemy', type, canvas.width - 80 - Math.random()*60, y), i*40);
      }
    }
  }

  update();
}

function pauseGame(){ if (gameState !== 'playing') return; gameState='paused'; messageEl.textContent='PAUSED'; pauseBtn.textContent='Resume'; clearTimers(); }
function resumeGame(){ if (gameState !== 'paused') return; gameState='playing'; messageEl.textContent=''; pauseBtn.textContent='Pause';
  // resume gem regen
  const tickMs = CURRENT_DIFFICULTY.playerGemMs || 1000;
  const perTick = CURRENT_DIFFICULTY.gemsPerTick || 1;
  gemIntervalId = setInterval(()=>{ if(!gameOver && gameState==='playing' && gems < CURRENT_DIFFICULTY.maxGems) gems = Math.min(CURRENT_DIFFICULTY.maxGems, gems + perTick); }, tickMs);
  scheduleNextSpawn();
  if (currentDifficultyKey === 'extreme') waveIntervalId = setInterval(()=>spawnWave(), (CURRENT_DIFFICULTY.waveIntervalSec||12)*1000);
  update();
}
function resetMatch(){ clearTimers(); tanks=[]; bullets=[]; fx=[]; towers.player = initialTowersPlayer.map(t=>({...t})); towers.enemy = initialTowersEnemy.map(t=>({...t})); gems = CURRENT_DIFFICULTY.startGems; gameOver=false; messageEl.textContent=''; startNewMatchWithDifficulty(); }
function goToMainMenu(){ clearTimers(); gameState='menu'; pauseBtn.style.display='none'; resetBtn.style.display='none'; menuOverlay.classList.remove('hidden'); }

// ---- Rewards ----
function grantVictoryGold(){
  const baseGold = 100;
  const idx = DIFFICULTY_KEYS.indexOf(currentDifficultyKey);
  const multiplier = Math.pow(2, Math.max(0, idx)); // doubles per step
  const earned = Math.round(baseGold * multiplier);
  playerGold += earned; saveGold(playerGold); saveUpgrades(upgrades); updateGoldUI();
  showFloatingMessage(`+${earned}G`);
}
function showFloatingMessage(text){ messageEl.textContent = text; setTimeout(()=>{ if (messageEl.textContent===text) messageEl.textContent=''; },1500); }

// ---- End game ----
function endGame(text){
  gameOver=true; gameState='ended'; if (text==='VICTORY!') grantVictoryGold(); messageEl.textContent = text; clearTimers(); setTimeout(()=>{ menuOverlay.classList.remove('hidden'); },900);
}

// ---- Init: style cards to match colors + ensure upgrades keys ----
(function init(){
  // ensure upgrades keys
  Object.keys(tankTypes).forEach(k=>{ if(!upgrades[k]) upgrades[k]={level:0}; });
  saveUpgrades(upgrades); updateGoldUI();

  // color the cards to match tank colors (gradient + border), choose readable text color
  cardEls.forEach(card=>{
    const type = card.dataset.type;
    const rank = (tankTypes[type] && tankTypes[type].rank) || 1;
    const color = RANK_COLORS[Math.min(RANK_COLORS.length-1, rank-1)];
    const dark = shade(color, -20);
    card.style.background = `linear-gradient(135deg, ${dark}, ${color})`;
    card.style.borderColor = shade(color, -36);
    // choose text color for contrast
    const txtColor = getReadableTextColor(color);
    card.style.color = txtColor;
  });

  menuOverlay.classList.remove('hidden');
})();

// tiny luminance helper to select readable text color
function hexToRgb(hex){ const p = hex.replace('#',''); const r = parseInt(p.substring(0,2),16); const g = parseInt(p.substring(2,4),16); const b = parseInt(p.substring(4,6),16); return {r,g,b}; }
function luminance(hex){ const {r,g,b} = hexToRgb(hex); const a=[r,g,b].map(v=>{ v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055,2.4); }); return 0.2126*a[0]+0.7152*a[1]+0.0722*a[2]; }
function getReadableTextColor(hex){ return luminance(hex) > 0.55 ? '#111' : '#fff'; }

/* EOF */
