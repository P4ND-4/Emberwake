let yaw = 0, pitch = .38, lock = null;
const pad = {x:0, y:0, prev:[]};
function moveVec() {
  const ix = (keys.d?1:0) - (keys.a?1:0) + pad.x, iy = (keys.s?1:0) - (keys.w?1:0) + pad.y;
  const c = Math.cos(yaw), n = Math.sin(yaw);
  return {x: -iy*c - ix*n, y: -iy*n + ix*c};
}
const cv = document.getElementById('c'), g = cv.getContext('2d');
const W = 960, H = 540, WORLD = 2800, LANTERN = {x:130, y:270};
const BLADES = [
  {name:'Ash', color:'#ff8a3d', info:'hits burn'},
  {name:'Rime', color:'#8fe3ff', info:'hits slow'},
  {name:'Squall', color:'#b6f27a', info:'longer waves'}
];
const FORMS = [
  {name:'Sleeping', dmg:1, reach:0},
  {name:'Kindled', dmg:1.35, reach:14},
  {name:'Unbound', dmg:1.8, reach:30}
];
const TYPES = {
  husk:   {hp:60,  r:15, spd:95,  dmg:18, range:48,  wind:.5,  poise:30,  reward:40,  color:'#8a7f72'},
  spitter:{hp:45,  r:13, spd:70,  dmg:14, range:300, wind:.7,  poise:20,  reward:55,  color:'#6f9a72'},
  brute:  {hp:170, r:24, spd:65,  dmg:38, range:72,  wind:.9,  poise:80,  reward:150, color:'#8b4b55'},
  tyrant: {hp:900, r:38, spd:90,  dmg:30, range:100, wind:.8,  poise:160, reward:2000,color:'#5b3a78'}
};
const SPAWNS = [['husk',600,200],['husk',760,380],['spitter',1100,130],['husk',1200,350],
  ['brute',1500,270],['spitter',1800,420],['husk',1850,180],['brute',2050,300],['tyrant',2550,270]];

let save = {vig:0, end:0, str:0, embers:0, blade:0, won:false, drop:null};
try { Object.assign(save, JSON.parse(localStorage.getItem('emberwake')) || {}); } catch (e) {}
const store = () => { try { localStorage.setItem('emberwake', JSON.stringify(save)); } catch (e) {} };

const keys = {};
let p, foes, shots, message = '', msgTime = 0, resting = false, dead = 0;
const say = (t, s = 2.5) => { message = t; msgTime = s; };
const maxHp = () => 100 + save.vig * 20;
const maxSt = () => 100 + save.end * 15;
const cost = () => 100 + (save.vig + save.end + save.str) * 60;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const inArc = (from, dir, to, half) =>
  Math.abs(Math.atan2(Math.sin(angle(from,to)-dir), Math.cos(angle(from,to)-dir))) < half;

function reset() {
  p = {x:LANTERN.x+50, y:270, r:14, hp:maxHp(), st:maxSt(), res:0, form:0, flasks:4,
       dir:0, act:null, t:0, inv:0, tired:0, dx:0, dy:0};
  foes = SPAWNS.filter(s => !(s[0]==='tyrant' && save.won)).map(([k,x,y]) =>
    ({...TYPES[k], kind:k, x, y, hx:x, hy:y, max:TYPES[k].hp, state:'idle', t:0,
      stagger:0, hurt:0, burn:0, slow:0, move:0, dir:0}));
  shots = [];
}

function act(name) {
  if (dead || resting || p.act) return;
  const need = {light:18, heavy:32, dodge:24, parry:14, wave:10, heal:0}[name];
  if (p.st <= 0) return;
  if (name === 'wave' && p.res < 20) return say('Not enough resonance');
  if (name === 'heal' && !p.flasks) return say('Your flask is empty');
  p.st -= need; p.act = name;
  p.t = {light:.32, heavy:.7, dodge:.38, parry:.4, wave:.45, heal:.9}[name];
  p.hit = false;
  if (name === 'dodge') {
    let {x, y} = moveVec();
    if (!x && !y) { x = -Math.cos(p.dir); y = -Math.sin(p.dir); }
    const l = Math.hypot(x,y), v = p.form ? 520 : 360;   // awakened = ember step
    p.dx = x/l*v; p.dy = y/l*v; p.inv = .26;
  }
}

function awaken() {
  if (dead || resting) return;
  const next = p.res >= 100 ? 2 : p.res >= 50 ? 1 : 0;
  if (next <= p.form) return say('Build resonance by striking and parrying');
  p.form = next; p.inv = .4;
  say(BLADES[save.blade].name + ' blade: ' + FORMS[next].name);
}

function hurtFoe(f, dmg, poise) {
  if (f.stagger > 0) { dmg *= 2; f.stagger = 0; say('Riposte!', .8); }
  f.hp -= dmg; f.hurt = .15; f.poiseHit = (f.poiseHit || 0) + poise;
  if (save.blade === 0) f.burn = 3;
  if (save.blade === 1) f.slow = 2;
  if (f.poiseHit >= f.poise) { f.poiseHit = 0; f.stagger = 1.5; f.state = 'idle'; }
  if (f.state === 'idle') f.state = 'chase';
}

function hurtPlayer(dmg, from, blockable) {
  if (p.inv > 0 || dead) return;
  if (blockable && p.act === 'parry' && p.t > .18) {
    p.res = Math.min(100, p.res + 25); p.st = Math.min(maxSt(), p.st + 25); p.inv = .3;
    if (from) { from.stagger = 1.6; from.state = 'idle'; }
    return say('Parried', .8);
  }
  p.hp -= dmg; p.inv = .5; p.act = null;
  if (p.hp <= 0) {
    dead = 3; save.drop = save.embers ? {x:p.x, y:p.y, n:save.embers} : null;
    save.embers = 0; store();
  }
}

function shoot(x, y, a, spd, dmg, mine, life, color) {
  shots.push({x, y, vx:Math.cos(a)*spd, vy:Math.sin(a)*spd, dmg, mine, life, color, seen:new Set()});
}

function updatePlayer(dt) {
  const m = moveVec();
  if (lock && (lock.hp <= 0 || !foes.includes(lock) || dist(p,lock) > 500)) lock = null;
  if (lock) p.dir = angle(p,lock);
  else if ((m.x || m.y) && !p.act) p.dir = Math.atan2(m.y, m.x);
  p.inv -= dt; p.tired -= dt;
  const power = FORMS[p.form].dmg * (1 + save.str * .1);
  if (p.form) {
    p.res -= dt * (p.form === 2 ? 9 : 4);
    if (p.res <= 0) { p.res = 0; p.tired = p.form === 2 ? 4 : 0; p.form = 0; say('The blade sleeps'); }
  }
  let speed = 170 + p.form * 20;
  if (p.act) {
    speed = p.act === 'heal' ? 60 : 30;
    p.t -= dt;
    const heavy = p.act === 'heavy';
    if ((p.act === 'light' && p.t < .2) || (heavy && p.t < .25)) {
      if (!p.hit) {
        p.hit = true;
        for (const f of foes)
          if (dist(p,f) < 55 + FORMS[p.form].reach + f.r && inArc(p, p.dir, f, heavy ? 1.3 : 1)) {
            hurtFoe(f, (heavy ? 42 : 20) * power, heavy ? 45 : 15);
            if (!p.form) p.res = Math.min(100, p.res + (heavy ? 14 : 8));
          }
      }
    }
    if (p.act === 'wave' && p.t < .2 && !p.hit) {
      p.hit = true; p.res = Math.max(0, p.res - 20);
      shoot(p.x, p.y, p.dir, 480, 30 * power, true, save.blade === 2 ? 1.1 : .6, BLADES[save.blade].color);
    }
    if (p.act === 'dodge') { speed = 0; p.x += p.dx*dt; p.y += p.dy*dt; }
    if (p.t <= 0) {
      if (p.act === 'heal') { p.hp = Math.min(maxHp(), p.hp + 55); p.flasks--; }
      p.act = null;
    }
  } else p.st = Math.min(maxSt(), p.st + dt * (p.tired > 0 ? 12 : 40));
  const {x, y} = m;
  const l = Math.max(1, Math.hypot(x,y));
  p.x = clamp(p.x + x/l*speed*dt, 20, WORLD-20);
  p.y = clamp(p.y + y/l*speed*dt, 40, H-20);
  const d = save.drop;
  if (d && dist(p,d) < 30) { save.embers += d.n; save.drop = null; store(); say('Embers reclaimed'); }
}

function bossStrike(f) {
  const rage = f.hp < f.max/2;
  if (f.move === 1) for (let i = 0; i < (rage?18:10); i++)
    shoot(f.x, f.y, i*Math.PI*2/(rage?18:10), 210, 18, false, 3, '#d9a5ff');
  else if (f.move === 2) { f.state = 'charge'; f.t = .7; f.dir = angle(f,p); f.hit = false; return; }
  else if (dist(f,p) < f.range + 30) hurtPlayer(f.dmg, f, true);
  f.state = 'recover'; f.t = rage ? .5 : 1;
}

function updateFoe(f, dt) {
  f.hurt -= dt; f.slow -= dt;
  if (f.burn > 0) { f.burn -= dt; f.hp -= 4*dt; }
  if (f.stagger > 0) { f.stagger -= dt; return; }
  const d = dist(f,p), k = (f.slow > 0 ? .55 : 1) * (p.form === 2 && d < 160 ? .7 : 1); // pressure aura
  f.t -= dt*k;
  if (f.state === 'idle') { if (d < (f.kind === 'tyrant' ? 320 : 280)) f.state = 'chase'; }
  else if (f.state === 'chase') {
    const reach = f.kind === 'tyrant' ? 260 : f.range;
    if (d > reach) { const a = angle(f,p); f.x += Math.cos(a)*f.spd*k*dt; f.y += Math.sin(a)*f.spd*k*dt; }
    else {
      f.state = 'wind'; f.t = f.wind; f.dir = angle(f,p);
      if (f.kind === 'tyrant') f.move = d < f.range ? (Math.random() < .7 ? 0 : 1) : (Math.random() < .5 ? 1 : 2);
    }
  } else if (f.state === 'wind' && f.t <= 0) {
    if (f.kind === 'tyrant') return bossStrike(f);
    if (f.kind === 'spitter') shoot(f.x, f.y, angle(f,p), 260, f.dmg, false, 2, '#c8f28a');
    else if (d < f.range + 20 && inArc(f, f.dir, p, 1.2)) hurtPlayer(f.dmg, f, f.kind !== 'brute');
    f.state = 'recover'; f.t = .8;
  } else if (f.state === 'charge') {
    f.x = clamp(f.x + Math.cos(f.dir)*520*dt, 2250, WORLD-40);
    f.y = clamp(f.y + Math.sin(f.dir)*520*dt, 60, H-40);
    if (!f.hit && dist(f,p) < f.r + p.r) { f.hit = true; hurtPlayer(f.dmg, f, false); }
    if (f.t <= 0) { f.state = 'recover'; f.t = 1; }
  } else if (f.state === 'recover' && f.t <= 0) f.state = 'chase';
}

function update(dt) {
  msgTime -= dt;
  if (dead) { dead -= dt; if (dead <= 0) { dead = 0; reset(); } return; }
  if (resting) return;
  updatePlayer(dt);
  foes.forEach(f => updateFoe(f, dt));
  for (const s of shots) {
    s.x += s.vx*dt; s.y += s.vy*dt; s.life -= dt;
    if (s.mine) { for (const f of foes) if (!s.seen.has(f) && dist(s,f) < f.r+16) { s.seen.add(f); hurtFoe(f, s.dmg, 25); } }
    else if (dist(s,p) < p.r+6) {
      if (p.inv <= 0) s.life = 0;
      hurtPlayer(s.dmg, null, true);
    }
  }
  shots = shots.filter(s => s.life > 0);
  for (const f of foes) if (f.hp <= 0) {
    save.embers += f.reward;
    if (f.kind === 'tyrant') { save.won = true; say('The Bell Tyrant falls silent', 8); }
    store();
  }
  foes = foes.filter(f => f.hp > 0);
}

// ---------- 3D scene ----------
const renderer = new THREE.WebGLRenderer({canvas: document.getElementById('v'), antialias: true});
renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, W/H, 1, 9000);
scene.fog = new THREE.Fog('#d9b79a', 350, 2200);
scene.add(new THREE.HemisphereLight('#bcd4ff', '#6a4a38', .75));
const sun = new THREE.DirectionalLight('#ffcf8f', 1.05); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.001;
Object.assign(sun.shadow.camera, {left:-350, right:350, top:350, bottom:-350, far:1500});
scene.add(sun, sun.target);

const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, fog: false, depthWrite: false, uniforms: {time: {value: 0}},
  vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform float time; varying vec3 d;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  void main(){ float y=max(d.y,0.); vec3 c=mix(vec3(.93,.72,.55),vec3(.16,.39,.74),pow(y,.45));
    vec2 p=d.xz/(y+.12)*vec2(1.2,3.)+time*.01;
    float k=n(p)*.55+n(p*2.3)*.3+n(p*5.)*.15;
    c=mix(c,vec3(1.,.91,.82),smoothstep(.5,.8,k)*smoothstep(0.,.15,y));
    float s=max(dot(d,normalize(vec3(1.,.22,.25))),0.);
    c+=vec3(1.,.75,.4)*(pow(s,900.)+pow(s,12.)*.3); gl_FragColor=vec4(c,1.); }`}));
scene.add(sky);

function tex(paint, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'); paint(x);
  for (let i = 0; i < 2500; i++) { x.fillStyle = Math.random() < .5 ? '#0001' : '#fff1'; x.fillRect(Math.random()*256, Math.random()*256, 3, 3); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry); t.anisotropy = 8; return t;
}
const fill = (x, c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a,b,w,h); };
const tiles = (base, dark, light) => x => {
  fill(x, base, 0,0,256,256);
  for (let i = 0; i < 8; i++) {
    fill(x, dark, i*32, 0, 7, 256); fill(x, light, i*32+14, 0, 7, 256);
    for (let j = 0; j < 8; j++) fill(x, dark, i*32, j*32 + (i%2)*4, 32, 3);
  }
};
const blocks = (grout, hue, sat, lum) => x => {
  fill(x, grout, 0,0,256,256);
  for (let row = 0; row < 6; row++) for (let i = -1; i < 4; i++)
    fill(x, `hsl(${hue},${sat}%,${lum + Math.random()*13}%)`, i*72 + (row%2)*36 + 2, row*43+2, 68 - Math.random()*5, 39);
};
const mats = {};
const textured = (name, map) => mats[name] = new THREE.MeshLambertMaterial({map});
textured('slate', tex(tiles('#3f5260','#222f3a','#6f8794')));
textured('gold', tex(tiles('#c48a2c','#7d4f18','#eab94f')));
textured('plaster', tex(x => { fill(x,'#e9e2d2',0,0,256,256);
  for (let i = 0; i < 60; i++) fill(x,'#7a654512', Math.random()*256, 150+Math.random()*100, 8+Math.random()*30, 60); }));
textured('stone', tex(blocks('#38332e', 30, 9, 38)));
textured('wood', tex(x => { fill(x,'#4a3124',0,0,256,256); for (let i = 0; i < 256; i += 9) fill(x,'#2c1b12',i,0,2,256); }));
const mat = c => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({color: c}));
function mesh(geo, color, x = 0, y = 0, z = 0, parent = scene) {
  const m = new THREE.Mesh(geo, mat(color)); m.position.set(x,y,z);
  m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
function box(w,h,d,c,x,y,z,par) {
  const geo = new THREE.BoxGeometry(w,h,d), uv = geo.attributes.uv;
  if (mats[c] && mats[c].map) [[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]].forEach(([a,b],f) => {
    for (let i = f*4; i < f*4+4; i++) uv.setXY(i, uv.getX(i)*a/70, uv.getY(i)*b/70);
  });
  return mesh(geo, c, x,y,z, par);
}
const cyl = (a,b,h,c,x,y,z,par,n=10) => mesh(new THREE.CylinderGeometry(a,b,h,n), c, x,y,z, par);
function roof(w, d, x, y, z, c) {   // two tiled slopes, ridge and eaves
  for (const s of [-1,1]) {
    box(w+16, 5, d*.62, c, x, y+d*.13, z+s*d*.26).rotation.x = s*.5;
    box(w+18, 4, 5, 'wood', x, y-d*.015, z+s*d*.53);
  }
  cyl(5,5,w+22,c, x, y+d*.29, z).rotation.z = Math.PI/2;
  for (const s of [-1,1]) box(8, 16, 12, c, x+s*(w/2+11), y+d*.31, z);
}

const ground = new THREE.Mesh(new THREE.PlaneGeometry(3600, 1400), new THREE.MeshLambertMaterial({map: tex(blocks('#2e2a26', 32, 10, 34), 26, 10)}));
ground.rotation.x = -Math.PI/2; ground.position.set(1400, 0, 270); ground.receiveShadow = true; scene.add(ground);
const glint = tex(x => { fill(x,'#8c6a58',0,0,256,256);
  for (let i = 0; i < 500; i++) fill(x, i%3 ? '#b98a68' : '#ffe2ae', Math.random()*256, Math.random()*256, 4+Math.random()*16, 2); }, 40, 40);
const sea = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.MeshBasicMaterial({map: glint}));
sea.rotation.x = -Math.PI/2; sea.position.set(1400, -25, 270); scene.add(sea);
for (let i = 0; i < 24; i++) {
  const a = i*2.4, r = 2100 + (i*397 % 1500), s = 50 + (i*83 % 130);
  mesh(new THREE.DodecahedronGeometry(s), '#7d6256', 1400+Math.cos(a)*r, 0, 270+Math.sin(a)*r).scale.y = 1.8;
}

for (const [z, side] of [[-12,-1], [552,1]]) {
  box(3000, 70, 16, 'plaster', 1400, 35, z);
  box(3000, 16, 20, 'stone', 1400, 8, z);
  roof(2984, 30, 1400, 72, z, 'slate');
  for (let x = 80; x < 2800; x += 190) {
    const h = 85 + (x*7 % 55), hz = z + side*95, c = x % 3 ? 'slate' : 'gold';
    box(120, h, 100, 'plaster', x, h/2, hz);
    for (const dx of [-59,0,59]) box(7, h, 104, 'wood', x+dx, h/2, hz);
    box(126, 7, 108, 'wood', x, h*.55, hz);
    roof(130, 130, x, h, hz, c);
    box(70, 45, 60, 'plaster', x+80, 22, hz+side*170); roof(80, 85, x+80, 45, hz+side*170, x % 4 ? 'gold' : 'slate');
  }
  for (let x = 250; x < 2250; x += 260) {
    const lz = z - side*20;
    cyl(2,2,55,'wood', x, 27, lz);
    cyl(8,8,18,'#c8452f', x, 58, lz).material = new THREE.MeshBasicMaterial({color:'#ffab55'});
    const h = 20 + x % 47;    // broken pillars and fallen stone
    cyl(11,13,h,'stone', x+120, h/2, z-side*24);
    for (let i = 0; i < 6; i++)
      mesh(new THREE.DodecahedronGeometry(3+i), '#80746a', x+90+i*13, 3, z-side*(32+(i*17+x)%30)).rotation.set(i, i*2, 0);
  }
  for (let x = 420; x < 2800; x += 560) {
    const tz = z - side*35;
    cyl(4,8,55,'wood', x, 27, tz);
    for (let i = 0; i < 9; i++)
      mesh(new THREE.IcosahedronGeometry(11+i%3*4), i%2 ? '#e79aab' : '#f4bcc4', x+Math.sin(i*2.1)*24, 58+i%4*7, tz+Math.cos(i*2.1)*20);
  }
}
for (const x of [380, 2250]) {
  for (const z of [60, 480]) { cyl(9,11,210,'#a8321f', x, 105, z); cyl(15,17,14,'stone', x, 7, z); }
  box(16, 14, 490, '#a8321f', x, 180, 270);
  box(26, 12, 540, '#2b2a2c', x, 212, 270);
}
box(150, 110, 220, 'stone', 3000, 55, 270);
for (let i = 0; i < 4; i++) {
  const s = 130 - i*24, y = 110 + i*70;
  box(s*.7, 50, s, 'plaster', 3000, y+25, 270); roof(s, s*1.5, 3000, y+52, 270, 'gold');
}
const lamp = new THREE.PointLight('#ffb347', 1.4, 220); lamp.position.set(LANTERN.x, 45, LANTERN.y); scene.add(lamp);
box(20,28,20,'stone', LANTERN.x, 14, LANTERN.y);
cyl(11,11,14,'#ffcf70', LANTERN.x, 35, LANTERN.y).material = new THREE.MeshBasicMaterial({color:'#ffd27a'});
mesh(new THREE.ConeGeometry(18, 12, 4), '#34404d', LANTERN.x, 48, LANTERN.y);

function figure(r, color, hero) {
  const g3 = new THREE.Group(), body = new THREE.Group(); body.position.y = r*1.4; g3.add(body);
  const limb = (y, z, len, w, c) => {
    const p = new THREE.Group(); p.position.set(0, y, z); body.add(p);
    cyl(w, w*.75, len, c, 0, -len/2, 0, p, 8); box(w*2.2, w*1.3, w*1.8, '#2a211c', w*.4, -len, 0, p);
    return p;
  };
  const legs = [-1,1].map(s => limb(0, s*r*.3, r*1.35, r*.2, '#2b2e36'));
  cyl(r*.5, r*.42, r*1.3, color, 0, r*.65, 0, body);
  cyl(r*.46, r*.7, r*.6, color, 0, -r*.15, 0, body);
  cyl(r*.47, r*.47, r*.2, '#7a2e28', 0, r*.15, 0, body);
  for (const s of [-1,1]) mesh(new THREE.SphereGeometry(r*.3, 10, 8), hero ? '#8d7a52' : '#3b3336', 0, r*1.2, s*r*.55, body);
  mesh(new THREE.SphereGeometry(r*.4, 14, 12), hero ? '#e0b18a' : color, 0, r*1.75, 0, body);
  if (hero) mesh(new THREE.ConeGeometry(r*.9, r*.45, 16), '#b8914f', 0, r*2.15, 0, body);
  else for (const s of [-1,1]) mesh(new THREE.ConeGeometry(r*.12, r*.7, 6), '#2a1a1a', 0, r*2.2, s*r*.28, body);
  const cape = new THREE.Group(); cape.position.set(-r*.45, r*1.25, 0); body.add(cape);
  if (hero) box(2, r*1.9, r*1.1, '#7a2e28', -1, -r*.95, 0, cape);
  const off = limb(r*1.15, -r*.72, r, r*.16, color), arm = limb(r*1.15, r*.72, r, r*.16, color);
  const blade = new THREE.Group(); blade.position.y = -r; arm.add(blade);
  box(r*2.4, 2.5, 1.5, '#e8eef5', r*1.35, 0, 0, blade); box(3, 9, 7, '#b8914f', r*.15, 0, 0, blade);
  const slash = new THREE.Mesh(new THREE.RingGeometry(r*1.8, r*3.5, 24, 1, -1.3, 2.6),
    new THREE.MeshBasicMaterial({side: THREE.DoubleSide, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false}));
  slash.rotation.x = -Math.PI/2; slash.position.y = r*2; g3.add(slash); slash.visible = false;
  const ring = new THREE.Mesh(new THREE.RingGeometry(r+6, r+11, 32), new THREE.MeshBasicMaterial({side: THREE.DoubleSide}));
  ring.rotation.x = -Math.PI/2; ring.position.y = 1; g3.add(ring);
  g3.userData = {r, body, legs, arm, off, cape, blade, slash, ring, phase: 0, x: null, z: 0, walk: 0}; scene.add(g3); return g3;
}
// Blend every joint toward a target pose, with a walk cycle from distance travelled
function animate(m, x, z, dt, pose) {
  const d = m.userData, moved = d.x === null ? 0 : Math.hypot(x-d.x, z-d.z);
  d.x = x; d.z = z; m.position.set(x, 0, z);
  d.phase += moved / d.r * 1.3;
  d.walk += ((moved > .2 ? 1 : 0) - d.walk) * Math.min(1, dt*10);
  const s = Math.sin(d.phase) * d.walk, breath = Math.sin(performance.now()/450);
  const k = Math.min(1, dt*20), to = (o, a, v) => o[a] += (v - o[a]) * k;
  d.legs[0].rotation.z = s*.8; d.legs[1].rotation.z = -s*.8;
  d.body.position.y = d.r*1.4 + Math.abs(Math.cos(d.phase))*d.walk*d.r*.14 + breath*.3;
  d.cape.rotation.z = -.15 - d.walk*.6 - Math.abs(s)*.15;
  to(d.arm.rotation, 'z', pose.az !== undefined ? pose.az : .35 - s*.3);
  to(d.arm.rotation, 'y', pose.ay || 0);
  to(d.off.rotation, 'z', pose.oz !== undefined ? pose.oz : s*.7);
  if (pose.roll !== undefined) d.body.rotation.z = -pose.roll*Math.PI*2;
  else { if (d.body.rotation.z < -3) d.body.rotation.z += Math.PI*2; to(d.body.rotation, 'z', pose.lean !== undefined ? pose.lean : -d.walk*.18); }
  to(d.body.rotation, 'y', pose.twist || 0);
}
const hero = figure(14, '#2d4a6b', true), models = new Map(), orbs = new Map(), corpses = [];
const drop = mesh(new THREE.OctahedronGeometry(9), '#ffd966');
const petalPos = new Float32Array(400*3);
for (let i = 0; i < petalPos.length; i++) petalPos[i] = i%3 === 1 ? Math.random()*160 : Math.random()*600-300;
const petalGeo = new THREE.BufferGeometry(); petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
const petals = new THREE.Points(petalGeo, new THREE.PointsMaterial({color:'#ffd0c8', size: 1.8}));
scene.add(petals);

function bar(x, y, w, v, color) {
  g.fillStyle = '#000a'; g.fillRect(x,y,w,9);
  g.fillStyle = color; g.fillRect(x,y,w*clamp(v,0,1),9);
}
function text(t, x, y, size = 16, color = '#f2e8d0', align = 'left') {
  g.fillStyle = color; g.font = size + 'px Georgia'; g.textAlign = align; g.fillText(t,x,y);
}

function draw(dt) {
  const b = BLADES[save.blade];
  if (lock) yaw += Math.atan2(Math.sin(angle(p,lock)-yaw), Math.cos(angle(p,lock)-yaw)) * Math.min(1, dt*8);
  const c = Math.cos(yaw), n = Math.sin(yaw), back = 150*Math.cos(pitch);
  camera.position.set(p.x - c*back - n*18, 40 + 150*Math.sin(pitch), clamp(p.y - n*back + c*18, 8, 532));
  camera.lookAt(p.x + c*60, 35, p.y + n*60);

  hero.rotation.y = -p.dir;
  const u = hero.userData, swing = p.act === 'light' || p.act === 'heavy', pose = {};
  if (swing) {
    const heavy = p.act === 'heavy', q = 1 - p.t/(heavy ? .7 : .32), hit = q > (heavy ? .62 : .35);
    if (heavy) Object.assign(pose, {az: hit ? .5 : 3, oz: hit ? .4 : 2.6, lean: hit ? -.55 : .3});
    else Object.assign(pose, {az: 1.5, ay: hit ? 1.5 : -1.7, twist: hit ? .6 : -.6, lean: -.2});
  } else if (p.act === 'parry') Object.assign(pose, {az: 2, ay: 1.2, oz: 1.3});
  else if (p.act === 'heal') Object.assign(pose, {oz: 2.3, lean: .15});
  else if (p.act === 'wave') Object.assign(pose, {az: p.hit ? .8 : 2.7, lean: p.hit ? -.4 : .2});
  else if (p.act === 'dodge') pose.roll = 1 - p.t/.38;
  if (dead) pose.lean = 1.5;
  animate(hero, p.x, p.y, dt, pose);
  u.blade.scale.setScalar(1 + p.form*.3);
  u.blade.children[0].material = mat(p.form ? b.color : '#e8eef5');
  u.slash.visible = swing && p.hit; u.slash.material.color.set(b.color);
  u.ring.visible = p.form > 0; u.ring.material.color.set(b.color);

  for (const [f,m] of models) if (!foes.includes(f)) {
    models.delete(f);
    if (f.hp <= 0) { m.userData.ring.visible = false; corpses.push({m, t: 0}); } else scene.remove(m);
  }
  for (let i = corpses.length-1; i >= 0; i--) {
    const c = corpses[i]; c.t += dt;
    c.m.userData.body.rotation.z = Math.min(1.55, c.t*3);
    c.m.userData.body.position.y = Math.max(c.m.userData.r*.4, c.m.userData.r*(1.4 - c.t*2));
    if (c.t > 1) c.m.position.y -= dt*30;
    if (c.t > 2.2) { scene.remove(c.m); corpses.splice(i,1); }
  }
  for (const f of foes) {
    if (!models.has(f)) models.set(f, figure(f.r, f.color));
    const m = models.get(f), d = m.userData, q = {};
    m.rotation.y = -(f.state === 'idle' ? Math.PI : angle(f,p));
    if (f.stagger > 0) Object.assign(q, {lean: .5, az: -.3, oz: -.3});
    else if (f.state === 'wind') Object.assign(q, {az: 2.9, oz: 1.5, lean: .25});
    else if (f.state === 'recover') Object.assign(q, {az: .6, lean: -.5});
    else if (f.state === 'charge') Object.assign(q, {az: 1.5, lean: -.7});
    if (f.hurt > 0) q.lean = .35;
    animate(m, f.x, f.y, dt, q);
    d.ring.visible = f.state === 'wind' || f.stagger > 0 || f === lock;
    d.ring.material.color.set(f.state !== 'wind' ? (f === lock ? '#ffffff' : '#ffe08a') : f.kind === 'brute' || f.move === 2 ? '#ff2233' : '#ffdd33');
  }
  
for (const [s,m] of orbs) if (!shots.includes(s)) { scene.remove(m); orbs.delete(s); }
  for (const s of shots) {
    if (!orbs.has(s)) orbs.set(s, mesh(new THREE.SphereGeometry(s.mine ? 12 : 6), s.color));
    orbs.get(s).position.set(s.x, 24, s.y);
  }
  drop.visible = !!save.drop; if (save.drop) drop.position.set(save.drop.x, 14, save.drop.y);
  sky.position.copy(camera.position); sky.material.uniforms.time.value = performance.now()/1000;
  sun.position.set(p.x+420, 330, p.y+130); sun.target.position.set(p.x, 0, p.y);
  glint.offset.x = performance.now()*.000004;
  petals.position.set(p.x, 0, p.y);
  for (let i = 0; i < petalPos.length; i += 3) {
    petalPos[i] += dt*14; petalPos[i+1] -= dt*11;
    if (petalPos[i+1] < 0) petalPos[i+1] = 160;
    if (petalPos[i] > 300) petalPos[i] = -300;
  }
  petalGeo.attributes.position.needsUpdate = true;
  renderer.render(scene, camera);

  g.clearRect(0,0,W,H);
  g.fillStyle = '#10161ecc'; g.beginPath(); g.arc(44,44,30,0,7); g.fill();
  text('灯', 44, 54, 30, b.color, 'center');
  bar(84,22,200+save.vig*20, p.hp/maxHp(), '#c23b3b');
  bar(84,36,200+save.end*15, p.st/maxSt(), '#7fbf6a');
  bar(84,50,200, p.res/100, b.color);
  text(`${b.name} blade (${FORMS[p.form].name})   Embers ${save.embers}`, 84, 76);
  [['□', `Heal ${p.flasks}`], ['△', 'Awaken'], ['L2', 'Wave'], ['L1', 'Parry']].forEach(([k,l],i) => {
    g.fillStyle = '#10161ecc'; g.fillRect(16+i*70, H-70, 62, 54);
    text(k, 47+i*70, H-45, 20, '#fff', 'center'); text(l, 47+i*70, H-24, 13, '#cdd', 'center');
  });
  const boss = foes.find(f => f.kind === 'tyrant' && f.state !== 'idle');
  if (boss) { text('The Bell Tyrant', 280, H-100, 18); bar(280, H-92, 400, boss.hp/boss.max, '#c23b3b'); }
  if (msgTime > 0) text(message, W/2, 110, 22, '#ffe08a', 'center');
  if (dist(p,LANTERN) < 60 && !resting) text('✕ or E to rest', W/2, H-30, 18, '#fff', 'center');
  if (resting) {
    g.fillStyle = '#000c'; g.fillRect(180,110,600,320);
    [['Lantern rest',30], [`Next level costs ${cost()} embers`,18],
     [`D-pad ← or 1: Vigor ${save.vig}`,20], [`D-pad ↑ or 2: Endurance ${save.end}`,20],
     [`D-pad → or 3: Edge ${save.str}`,20], [`D-pad ↓ or B: ${b.name} blade, ${b.info}`,20], ['✕ or E: rise',20]]
      .forEach(([t,s],i) => text(t, W/2, 160+i*40, s, '#f2e8d0', 'center'));
  }
  if (dead) { g.fillStyle = '#000b'; g.fillRect(0,0,W,H); text('Your flame gutters', W/2, H/2, 46, '#d0525f', 'center'); }
}

// ---------- input ----------
function toggleLock() {
  lock = lock ? null : foes.filter(f => dist(p,f) < 450).sort((a,b) => dist(p,a) - dist(p,b))[0] || null;
}
function command(k) {
  const move = {' ':'dodge', j:'light', k:'heavy', f:'parry', q:'wave', h:'heal'}[k];
  if (move) act(move);
  if (k === 'r') awaken();
  if (k === 't') toggleLock();
  if (k === 'e' && !dead) {
    if (resting) resting = false;
    else if (dist(p,LANTERN) < 60) { reset(); lock = null; resting = true; }
  }
  if (resting) {
    const stat = {1:'vig', 2:'end', 3:'str'}[k];
    if (stat && save.embers >= cost()) { save.embers -= cost(); save[stat]++; reset(); store(); }
    if (k === 'b') { save.blade = (save.blade+1) % 3; store(); }
  }
}
// DualSense, standard gamepad mapping: button index -> command
const PAD = {0:'e', 1:' ', 2:'h', 3:'r', 4:'f', 5:'j', 6:'q', 7:'k', 11:'t', 14:'1', 12:'2', 15:'3', 13:'b'};
function pollPad(dt) {
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(x => x && x.connected);
  if (!gp) { pad.x = pad.y = 0; pad.prev = []; return; }
  const dz = v => Math.abs(v || 0) < .18 ? 0 : v;
  pad.x = dz(gp.axes[0]); pad.y = dz(gp.axes[1]);
  yaw += dz(gp.axes[2])*3*dt; pitch = clamp(pitch + dz(gp.axes[3])*2*dt, .1, .8);
  gp.buttons.forEach((btn,i) => {
    if (btn.pressed && !pad.prev[i] && PAD[i]) command(PAD[i]);
    pad.prev[i] = btn.pressed;
  });
}
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); keys[k] = true;
  if (k === ' ') e.preventDefault();
  if (!e.repeat) command(k);
});
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('mousemove', e => {
  if (document.pointerLockElement !== cv) return;
  yaw += e.movementX*.003; pitch = clamp(pitch + e.movementY*.002, .1, .8);
});
cv.addEventListener('mousedown', e => {
  if (document.pointerLockElement !== cv) return cv.requestPointerLock();
  if (e.button === 1) toggleLock(); else act(e.button === 2 ? 'heavy' : 'light');
});
cv.addEventListener('contextmenu', e => e.preventDefault());

reset(); say('Follow the street. Silence the Bell Tyrant.', 5);
let last = performance.now();
requestAnimationFrame(function loop(now) {
  const dt = Math.min(.033, (now-last)/1000); last = now;
  pollPad(dt); update(dt); draw(dt);
  requestAnimationFrame(loop);
});
