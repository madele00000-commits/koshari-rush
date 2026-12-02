import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const INGREDIENTS = [
  { id:'rice',      name:'Rice',          ar:'أرز',        emoji:'🍚', color:0xf5f0e1, css:'#f5f0e1' },
  { id:'lentils',   name:'Lentils',       ar:'عدس',        emoji:'🟤', color:0x8b5e34, css:'#8b5e34' },
  { id:'pasta',     name:'Macaroni',      ar:'مكرونة',     emoji:'🍝', color:0xf0d264, css:'#f0d264' },
  { id:'chickpeas', name:'Chickpeas',     ar:'حمص',        emoji:'🫘', color:0xd9b380, css:'#d9b380' },
  { id:'sauce',     name:'Tomato sauce',  ar:'صلصة',       emoji:'🥫', color:0xc0392b, css:'#c0392b' },
  { id:'onions',    name:'Crispy onions', ar:'بصل مقرمش',  emoji:'🧅', color:0xe8a33d, css:'#e8a33d' },
  { id:'garlic',    name:'Garlic dakka',  ar:'دقة ثوم',    emoji:'🧄', color:0xefe6c8, css:'#efe6c8' },
  { id:'shatta',    name:'Shatta',        ar:'شطة',        emoji:'🌶️', color:0xe71d36, css:'#e71d36' }
];
const NAMES = ['Kamel','Mona','Uncle Saber','Nadia','Omar','Hajja Zeinab','Karim','Salma','Captain Hosny','Layla'];
const AR_NAMES = ['كامل','منى','عم صابر','نادية','عمر','الحجة زينب','كريم','سلمى','كابتن حسني','ليلى'];
const QUEUE_X = [-3.7, 0, 3.7];
const DAY_LENGTH = 70;

const $ = id => document.getElementById(id);
const rand = (a,b) => a + Math.random()*(b-a);
const pick = arr => arr[Math.floor(Math.random()*arr.length)];
const clamp01 = v => Math.max(0,Math.min(1,v));

const state = {
  running:false, started:false, score:0, day:1, lives:3, served:0, quota:6,
  customers:[], bowl:[], selected:0, spawnTimer:0, elapsed:0, cameraShake:0,
  combo:0, rushWarned:false, rushUntil:0,
  camYaw:0, camPitch:0, camZoom:1,
  mouse:{x:0,y:0}, cheatFrame:0
};

let renderer, scene, camera, composer, clock, raycaster, pointer, bloomPass;
let qualityLevel=2, frameCost=16, qualityTimer=0;
let cartGroup, bowlGroup, potGroups=[], serveBell, clearCrate, traffic=[], pedestrians=[], particles=[], textBursts=[], steamSources=[], departing=[], selectionRing, cartPointLight;
let cameraDragging=false,lastDragX=0,lastDragY=0;
let audioCtx=null, ambientGain=null;

function material(color, roughness=.55, metalness=0, emissive=0, intensity=0){
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity:intensity });
}
function physical(color, roughness=.35, metalness=.15, clearcoat=.6){
  return new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness:.2 });
}
function mesh(geo, mat, x=0,y=0,z=0, shadow=true){
  const m = new THREE.Mesh(geo,mat);
  m.position.set(x,y,z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
function canvasTexture(w,h,draw){
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  const ctx=c.getContext('2d'); draw(ctx,w,h);
  const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=8;
  return t;
}
function textPlane(text, opts={}){
  const {width=512,height=170,bg='#160d08',fg='#ffd57a',sub='',font='900 72px Cairo, Inter, sans-serif',subFont='700 34px Inter, sans-serif'}=opts;
  const tex=canvasTexture(width,height,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,w,h); g.addColorStop(0,bg); g.addColorStop(1,'#070912');
    ctx.fillStyle=g; ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='rgba(255,190,70,.55)'; ctx.lineWidth=8; ctx.strokeRect(5,5,w-10,h-10);
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.shadowColor=fg; ctx.shadowBlur=22;
    ctx.fillStyle=fg; ctx.font=font;
    ctx.fillText(text,w/2,sub?h*.38:h*.52);
    if(sub){ ctx.shadowBlur=12; ctx.fillStyle='#7ee7ff'; ctx.font=subFont; ctx.fillText(sub,w/2,h*.73); }
  });
  const m=new THREE.Mesh(new THREE.PlaneGeometry(opts.w||3.4,opts.h||1.1),new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide}));
  return m;
}
function radialSpriteTexture(){
  return canvasTexture(128,128,(ctx,w,h)=>{
    const g=ctx.createRadialGradient(w/2,h/2,2,w/2,h/2,w/2);
    g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.35,'rgba(255,220,160,.55)'); g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g; ctx.fillRect(0,0,w,h);
  });
}
let particleTexture, blobTexture, blobMaterial, streetCat;
function makeTextSprite(text,color='#ffe8b0'){
  const tex=canvasTexture(512,150,(ctx,w,h)=>{
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 58px Cairo, Inter, sans-serif';
    ctx.shadowColor='rgba(0,0,0,.75)';ctx.shadowBlur=14;ctx.fillStyle=color;ctx.fillText(text,w/2,h/2);
  });
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
  sp.scale.set(2.1,.62,1); sp.userData.life=1.6; sp.userData.vel=new THREE.Vector3(0,1.1,0);
  return sp;
}

function init(){
  clock=new THREE.Clock();
  raycaster=new THREE.Raycaster(); pointer=new THREE.Vector2();
  particleTexture=radialSpriteTexture();
  blobTexture=canvasTexture(128,128,(ctx,w,h)=>{
    const g=ctx.createRadialGradient(w/2,h/2,4,w/2,h/2,w/2);
    g.addColorStop(0,'rgba(0,0,0,.48)');g.addColorStop(.55,'rgba(0,0,0,.25)');g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  });
  blobMaterial=new THREE.MeshBasicMaterial({map:blobTexture,transparent:true,depthWrite:false});
  const canvas=$('scene');
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,innerWidth<900?1.1:1.25));
  renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.32;

  scene=new THREE.Scene();
  scene.background=new THREE.Color(0x07101f);
  scene.fog=new THREE.FogExp2(0x081120,.033);

  camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.1,150);
  camera.position.set(0,5.55,13.6);

  composer=new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene,camera));
  bloomPass=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.42,.62,.34);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  buildLights(); buildCity(); buildCart(); buildAmbientLife(); buildUI();
  selectionRing=new THREE.Mesh(new THREE.TorusGeometry(.48,.035,10,48),new THREE.MeshBasicMaterial({color:0x35f4ff,transparent:true,opacity:.82,blending:THREE.AdditiveBlending,depthWrite:false}));
  selectionRing.rotation.x=Math.PI/2;selectionRing.position.y=.045;selectionRing.visible=false;scene.add(selectionRing);
  addEvents();
  $('loading').style.opacity='0';
  setTimeout(()=>$('loading').remove(),550);
  animate();
}

function buildLights(){
  scene.add(new THREE.HemisphereLight(0x6f8dc4,0x251007,.72));
  const moon=new THREE.DirectionalLight(0x8fb7ff,1.28);
  moon.position.set(-7,13,6); moon.castShadow=true;
  moon.shadow.mapSize.set(2048,2048);
  moon.shadow.camera.left=-16; moon.shadow.camera.right=16; moon.shadow.camera.top=16; moon.shadow.camera.bottom=-16;
  scene.add(moon);
  const cartLight=new THREE.PointLight(0xffa33c,2.7,10,1.6);
  cartLight.position.set(0,3.1,1.1);
  scene.add(cartLight);cartPointLight=cartLight;
  const neonCyan=new THREE.PointLight(0x20c9ff,2.8,13,2); neonCyan.position.set(-5.5,3.8,-4); scene.add(neonCyan);
  const neonPink=new THREE.PointLight(0xff2f83,2.3,12,2); neonPink.position.set(5.7,3.2,-5); scene.add(neonPink);
  for(const x of [-8,8]){
    const pole=mesh(new THREE.CylinderGeometry(.06,.09,4.4,10),material(0x252b35,.65,.5),x,2.2,-3.6);
    const arm=mesh(new THREE.BoxGeometry(1.1,.07,.07),material(0x252b35,.65,.5),x+(x<0?.45:-.45),4.28,-3.6);
    const bulb=mesh(new THREE.SphereGeometry(.14,16,8),material(0xffc26a,.2,0,0xffaa42,3),x+(x<0?.9:-.9),4.15,-3.6,false);
    scene.add(pole,arm,bulb);
  }
}

function asphaltTexture(){
  return canvasTexture(512,512,(ctx,w,h)=>{
    ctx.fillStyle='#151923';ctx.fillRect(0,0,w,h);
    for(let i=0;i<9500;i++){const v=Math.floor(rand(14,58));ctx.fillStyle=`rgba(${v},${v+4},${v+9},${rand(.12,.4)})`;ctx.fillRect(Math.random()*w,Math.random()*h,1.4,1.4)}
    ctx.strokeStyle='rgba(255,255,255,.08)';for(let i=0;i<24;i++){ctx.beginPath();ctx.moveTo(Math.random()*w,Math.random()*h);ctx.lineTo(Math.random()*w,Math.random()*h);ctx.stroke()}
  });
}
function facadeTexture(base, lit){
  return canvasTexture(256,512,(ctx,w,h)=>{
    ctx.fillStyle=base;ctx.fillRect(0,0,w,h);
    ctx.fillStyle='rgba(0,0,0,.18)';for(let y=0;y<h;y+=64)ctx.fillRect(0,y,w,3);
    for(let y=28;y<h-40;y+=64)for(let x=24;x<w-26;x+=55){
      const on=Math.random()<lit;
      ctx.fillStyle=on?pick(['#ffd37a','#9ee8ff','#ff9fbe']):'#111722';
      ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=on?10:0;
      ctx.fillRect(x,y,27,34);ctx.shadowBlur=0;
      ctx.strokeStyle='rgba(255,255,255,.13)';ctx.strokeRect(x,y,27,34);
    }
    ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(0,h-56,w,56);
  });
}
function stripeTexture(){
  return canvasTexture(512,128,(ctx,w,h)=>{
    for(let x=0;x<w;x+=64){ctx.fillStyle=(x/64)%2?'#ffcf54':'#d7193f';ctx.fillRect(x,0,64,h)}
    ctx.fillStyle='rgba(255,255,255,.12)';ctx.fillRect(0,0,w,20);
  });
}

function buildCity(){
  const aTex=asphaltTexture(); aTex.wrapS=aTex.wrapT=THREE.RepeatWrapping; aTex.repeat.set(10,10);
  const ground=mesh(new THREE.PlaneGeometry(90,90),new THREE.MeshStandardMaterial({map:aTex,color:0x8fa0ba,roughness:.28,metalness:.32}),0,0,-8,false);
  ground.rotation.x=-Math.PI/2; scene.add(ground);

  const road=mesh(new THREE.PlaneGeometry(90,7.2),new THREE.MeshStandardMaterial({color:0x10141d,roughness:.2,metalness:.4}),0,.012,-7.3,false);
  road.rotation.x=-Math.PI/2; scene.add(road);
  for(let x=-38;x<40;x+=5){
    const stripe=mesh(new THREE.PlaneGeometry(2.2,.12),new THREE.MeshBasicMaterial({color:0xffd35b}),x,.025,-7.3,false);
    stripe.rotation.x=-Math.PI/2; scene.add(stripe);
  }
  const curbMat=material(0x38404e,.7);
  for(const z of [-3.45,-11.1]) scene.add(mesh(new THREE.BoxGeometry(90,.18,.24),curbMat,0,.09,z,false));
  for(let i=0;i<11;i++){
    const glowColor=pick([0xff8f35,0x22c9ff,0xff2f83,0xffd36e]);
    const puddle=new THREE.Mesh(new THREE.CircleGeometry(1,24),new THREE.MeshBasicMaterial({color:glowColor,transparent:true,opacity:rand(.045,.095),blending:THREE.AdditiveBlending,depthWrite:false}));
    puddle.rotation.x=-Math.PI/2;puddle.position.set(rand(-28,28),.032,pick([-5.25,-7.25,-9.15]));puddle.scale.set(rand(1.5,4.5),rand(.25,.65),1);
    scene.add(puddle);
  }

  const bases=['#3a3340','#493a32','#26394a','#4b3d50','#344237','#50392e'];
  for(let i=0;i<10;i++){
    const w=rand(5,8), h=rand(7,16), d=rand(3.5,5), x=-38+i*8+rand(-1,1), z=-15-rand(0,2);
    const tex=facadeTexture(pick(bases),.42); tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.repeat.set(Math.max(1,w/4),Math.max(1,h/8));
    const b=mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({map:tex,color:0xffffff,roughness:.78}),x,h/2,z);
    scene.add(b);
    if(i%2===0){
      const sign=textPlane(pick(['مقهى النيل','فرنشيسكو','كشري التحرير','عصير قصب','موبايل ستار','صيدلية النصر']),{sub:pick(['CAIRO NIGHTS','OPEN 24H','FRESH JUICE','SINCE 1962']),w:3.7,h:1.05,fg:pick(['#ffd36e','#6ee7ff','#ff73a8'])});
      sign.position.set(x,rand(2.4,3.7),z+d/2+.04); scene.add(sign);
    }
    const tank=mesh(new THREE.CylinderGeometry(.55,.55,1,12),material(0x555f68,.75,.3),x+rand(-w/3,w/3),h+.5,z+rand(-1,1));
    scene.add(tank);
  }
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const h=rand(6,13), w=rand(5,7), x=side*rand(12,19), z=-3+i*5-7;
      const tex=facadeTexture(pick(bases),.34); tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
      const b=mesh(new THREE.BoxGeometry(w,h,5),new THREE.MeshStandardMaterial({map:tex,roughness:.8}),x,h/2,z);
      b.rotation.y=side*-Math.PI/2*.06; scene.add(b);
    }
  }

  const bigSign=textPlane('كشري التحرير',{sub:'KOSHARI RUSH 3D',w:5.2,h:1.45,fg:'#ffbd4a',bg:'#210a08'});
  bigSign.position.set(0,5.25,-.85); scene.add(bigSign);
  const halo=new THREE.PointLight(0xff8f25,2.7,7,2); halo.position.set(0,4.8,-.2); scene.add(halo);

  const starGeo=new THREE.BufferGeometry(); const pts=[];
  for(let i=0;i<650;i++) pts.push(rand(-70,70),rand(18,65),rand(-75,15));
  starGeo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  scene.add(new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xcfe8ff,size:.06,transparent:true,opacity:.7})));
}

function buildCart(){
  cartGroup=new THREE.Group(); scene.add(cartGroup);
  const wood=material(0x5a2615,.55,.05);
  const steel=physical(0x9ca8ad,.24,.72,.75);
  const base=mesh(new THREE.BoxGeometry(6.2,1.15,2.25),wood,0,.88,0);
  const counter=mesh(new THREE.BoxGeometry(6.55,.18,2.55),steel,0,1.53,0);
  cartGroup.add(base,counter);
  const front=mesh(new THREE.BoxGeometry(6.0,.74,.06),material(0x7e1f22,.48),0,.98,1.16);
  cartGroup.add(front);
  for(const x of [-2.45,2.45])for(const z of [-.85,.85]){
    const wheel=mesh(new THREE.CylinderGeometry(.38,.38,.2,24),material(0x17191e,.62,.25),x,.34,z);
    wheel.rotation.z=Math.PI/2; cartGroup.add(wheel);
    const hub=mesh(new THREE.CylinderGeometry(.16,.16,.22,16),material(0xc9d1d3,.28,.7),x,.34,z); hub.rotation.z=Math.PI/2; cartGroup.add(hub);
  }
  for(const x of [-2.85,2.85])for(const z of [-.9,.9]) cartGroup.add(mesh(new THREE.CylinderGeometry(.045,.045,2.75,10),steel,x,2.8,z));
  const awnTex=stripeTexture(); awnTex.wrapS=THREE.RepeatWrapping; awnTex.repeat.set(3,1);
  const awning=mesh(new THREE.BoxGeometry(6.7,.16,2.9),new THREE.MeshStandardMaterial({map:awnTex,roughness:.5}),0,4.18,0);
  awning.rotation.x=.08; cartGroup.add(awning);
  for(const x of [-2.7,-1.35,0,1.35,2.7]){
    const bulb=mesh(new THREE.SphereGeometry(.07,10,8),material(0xffcf75,.1,0,0xffa22d,3.5),x,3.82,1.37,false);
    cartGroup.add(bulb);
  }
  const menu=textPlane('المنيو',{sub:'RICE • LENTILS • PASTA • SAUCE',w:2.2,h:.82,fg:'#6ee7ff',bg:'#07101a'});
  menu.position.set(-3.42,2.35,.25); menu.rotation.y=Math.PI/2*.82; cartGroup.add(menu);

  const positions=INGREDIENTS.map((_,i)=>[-3.08+i*.88,1.76,-.28]);
  INGREDIENTS.forEach((ing,i)=>{
    const g=new THREE.Group(); g.position.set(...positions[i]);
    const pot=mesh(new THREE.CylinderGeometry(.34,.29,.36,28),physical(0xb9c1c2,.2,.8,.9),0,0,0);
    const food=mesh(new THREE.CylinderGeometry(.285,.285,.045,28),material(ing.color,.75,0,ing.color,.08),0,.19,0);
    const rim=mesh(new THREE.TorusGeometry(.31,.026,8,28),physical(0xe2e6e5,.16,.85,.9),0,.19,0); rim.rotation.x=Math.PI/2;
    const handleL=mesh(new THREE.TorusGeometry(.105,.018,8,16),physical(0xd5dcdb,.2,.8,.8),-.34,.04,0); handleL.rotation.y=Math.PI/2;
    const handleR=handleL.clone(); handleR.position.x=.34;
    const label=makeSmallLabel(ing.ar);
    label.position.set(0,.53,.02);
    g.add(pot,food,rim,handleL,handleR,label);
    g.userData={type:'ingredient',ing};
    g.traverse(o=>o.userData.root=g);
    cartGroup.add(g); potGroups.push(g); steamSources.push({pos:new THREE.Vector3(positions[i][0],2.02,positions[i][2]),rate:Math.random()});
  });

  bowlGroup=new THREE.Group(); bowlGroup.position.set(0,1.67,1.02); cartGroup.add(bowlGroup);
  const plate=mesh(new THREE.CylinderGeometry(.57,.47,.12,42),physical(0xcfc6b3,.34,.08,.5),0,0,0);
  const inner=mesh(new THREE.CylinderGeometry(.48,.42,.12,42),material(0x9e927b,.48),0,.055,0);
  bowlGroup.add(plate,inner);

  serveBell=new THREE.Group(); serveBell.position.set(3.35,1.72,.86);
  const bell=mesh(new THREE.SphereGeometry(.23,28,14,0,Math.PI*2,0,Math.PI/2),physical(0xffcf5a,.16,.75,1),0,.05,0);
  const button=mesh(new THREE.SphereGeometry(.055,12,8),material(0x2c2020,.35,.3),0,.29,0);
  serveBell.add(bell,button); serveBell.userData={type:'serve'}; serveBell.traverse(o=>o.userData.root=serveBell); cartGroup.add(serveBell);
  const bellLabel=makeSmallLabel('قدّم'); bellLabel.position.set(0,.52,0); serveBell.add(bellLabel);

  clearCrate=new THREE.Group(); clearCrate.position.set(-3.35,1.7,.86);
  const crate=mesh(new THREE.BoxGeometry(.48,.34,.42),material(0x303844,.55,.2),0,0,0);
  clearCrate.add(crate); clearCrate.userData={type:'clear'}; clearCrate.traverse(o=>o.userData.root=clearCrate); cartGroup.add(clearCrate);
  const clearLabel=makeSmallLabel('امسح'); clearLabel.position.set(0,.46,0); clearCrate.add(clearLabel);

  const vendor=makePerson({shirt:0xf3f0df});
  vendor.position.set(-2.15,1.47,-.88);vendor.scale.setScalar(.86);vendor.rotation.y=.12;
  cartGroup.add(vendor);cartGroup.userData.vendor=vendor;
}
function makeSmallLabel(text){
  const tex=canvasTexture(256,86,(ctx,w,h)=>{
    ctx.fillStyle='rgba(6,8,15,.74)';roundRect(ctx,8,8,w-16,h-16,18);ctx.fill();
    ctx.strokeStyle='rgba(255,205,112,.5)';ctx.stroke();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 34px Cairo, Inter, sans-serif';ctx.fillStyle='#ffe3aa';ctx.fillText(text,w/2,h/2+2);
  });
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
  sp.scale.set(.58,.19,1); return sp;
}
function makeOrderBubble(order){
  const label=order.map(o=>o.ar).join(' ← ');
  const tex=canvasTexture(620,110,(ctx,w,h)=>{
    ctx.fillStyle='rgba(7,10,20,.84)';roundRect(ctx,8,8,w-16,h-16,28);ctx.fill();
    ctx.strokeStyle='rgba(255,184,77,.72)';ctx.lineWidth=4;ctx.stroke();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.direction='rtl';ctx.font='900 38px Cairo, Inter, sans-serif';ctx.fillStyle='#fff0c9';ctx.fillText(label,w/2,h/2+3);
  });
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
  sp.scale.set(1.55,.28,1);return sp;
}
function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}

function blobShadow(sx=1,sz=.55){
  const b=new THREE.Mesh(new THREE.PlaneGeometry(1,1),blobMaterial);
  b.rotation.x=-Math.PI/2;b.position.y=.018;b.scale.set(sx,sz,1);b.renderOrder=-1;return b;
}
function buildStreetProps(){
  const wood=material(0x6b351c,.72), plastic=physical(0xd7193f,.35,.05,.4), cardboard=material(0x9a6a38,.82);
  for(const [x,z] of [[-5.0,.75],[-5.35,1.15],[4.95,.85]]){
    const crate=mesh(new THREE.BoxGeometry(.55,.38,.45),wood,x,.19,z);
    const slat=mesh(new THREE.BoxGeometry(.59,.045,.48),material(0x3c1e10,.7),x,.31,z,false);
    scene.add(crate,slat);
  }
  for(const [x,z,c] of [[-4.55,1.42,0xd8c49c],[-4.28,1.18,0xb99b72],[4.55,1.32,0xd8c49c]]){
    const sack=mesh(new THREE.SphereGeometry(.34,16,10),material(c,.92),x,.25,z);
    sack.scale.y=.72;scene.add(sack);
  }
  for(const side of [-1,1]){
    const x=side*5.65,z=2.75;
    const table=mesh(new THREE.CylinderGeometry(.38,.34,.08,20),physical(0x2f9aa5,.28,.35,.5),x,.52,z);
    const leg=mesh(new THREE.CylinderGeometry(.035,.035,.48,8),material(0x333944,.5,.4),x,.27,z);
    scene.add(table,leg);
    for(const dx of [-.55,.55]){
      const chair=new THREE.Group();chair.position.set(x+dx,0,z+.28*side);
      chair.add(mesh(new THREE.BoxGeometry(.42,.07,.42),plastic,0,.34,0));
      chair.add(mesh(new THREE.BoxGeometry(.42,.48,.06),plastic,0,.66,-.18));
      for(const lx of [-.15,.15])for(const lz of [-.15,.15])chair.add(mesh(new THREE.CylinderGeometry(.018,.018,.34,6),material(0x27313a,.55,.3),lx,.17,lz));
      chair.rotation.y=side*.35;scene.add(chair);
    }
    for(let i=0;i<3;i++){
      const glass=mesh(new THREE.CylinderGeometry(.045,.035,.11,10),material(0xc46b2d,.16,.05,0xff7c24,.28),x+rand(-.18,.18),.61,z+rand(-.14,.14),false);
      scene.add(glass);
    }
  }
  const catGroup=new THREE.Group();catGroup.position.set(4.7,.02,3.85);catGroup.rotation.y=-.55;
  const catMat=material(0x18120f,.82);
  const catBody=mesh(new THREE.CapsuleGeometry(.11,.34,4,10),catMat,0,.18,0);catBody.rotation.z=Math.PI/2;
  const catHead=mesh(new THREE.SphereGeometry(.12,12,8),catMat,.25,.24,0);
  const earL=mesh(new THREE.ConeGeometry(.045,.1,4),catMat,.24,.36,.05);const earR=earL.clone();earR.position.z=-.05;
  const tail=mesh(new THREE.TorusGeometry(.18,.025,6,16,Math.PI*1.25),catMat,-.22,.28,0);tail.rotation.set(Math.PI/2,0,.6);
  catGroup.add(blobShadow(.55,.28),catBody,catHead,earL,earR,tail);catGroup.userData.tail=tail;scene.add(catGroup);streetCat=catGroup;
}
function buildAmbientLife(){
  for(let i=0;i<9;i++) traffic.push(makeCar(i));
  for(let i=0;i<3;i++) traffic.push(makeScooter(i));
  buildStreetProps();
  for(let i=0;i<7;i++){
    const p=makePerson({pedestrian:true});
    p.position.set(rand(-25,25),0,pick([-2.7,-10.4,3.8]));
    p.userData.speed=rand(.45,.9)*(Math.random()<.5?-1:1);
    p.userData.phase=Math.random()*10;
    scene.add(p); pedestrians.push(p);
  }
  const dustGeo=new THREE.BufferGeometry(); const pos=[];
  for(let i=0;i<420;i++) pos.push(rand(-25,25),rand(.1,5),rand(-12,8));
  dustGeo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xffc27a,size:.025,transparent:true,opacity:.22,depthWrite:false}));
  dust.userData.isDust=true; scene.add(dust); particles.push(dust);
}
function addLightTrail(g,dir,color,length=1.35,zs=[-.28,.28]){
  const mat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.16,blending:THREE.AdditiveBlending,depthWrite:false});
  zs.forEach(z=>{
    const trail=new THREE.Mesh(new THREE.BoxGeometry(length,.028,.055),mat);
    trail.position.set(-dir*(length*.72),.48,z);g.add(trail);
  });
}
function makeCar(i){
  const g=new THREE.Group();
  const color=pick([0xd94848,0x2d9cdb,0xf2c94c,0xeceff4,0x27ae60,0xbb6bd9,0x111827]);
  const body=mesh(new THREE.BoxGeometry(1.9,.48,.9),physical(color,.25,.45,.9),0,.45,0);
  const cabin=mesh(new THREE.BoxGeometry(1.05,.42,.78),physical(0x1d2736,.12,.25,.8),-.08,.87,0);
  const glass=mesh(new THREE.BoxGeometry(.9,.28,.8),material(0x75c7e8,.08,.1,0x123448,.2),-.08,.91,0,false);
  g.add(body,cabin,glass);
  for(const x of [-.62,.62])for(const z of [-.42,.42]){
    const wh=mesh(new THREE.CylinderGeometry(.18,.18,.12,18),material(0x090b0e,.6,.2),x,.25,z); wh.rotation.x=Math.PI/2; g.add(wh);
  }
  g.add(blobShadow(2.15,1.05));
  const dir=i%2?-1:1;
  const lightColor=dir>0?0xfff4bd:0xff3b42;
  for(const z of [-.28,.28]){
    const lamp=mesh(new THREE.SphereGeometry(.06,8,6),material(lightColor,.1,0,lightColor,4),dir*.98,.48,z,false); g.add(lamp);
  }
  addLightTrail(g,dir,lightColor,1.65,[-.28,.28]);
  g.position.set(rand(-36,36),0,dir>0?-5.35:-9.05);
  if(dir<0)g.rotation.y=Math.PI;
  g.userData={speed:rand(5.5,10)*dir,lane:dir>0?-5.35:-9.05,honk:Math.random()};
  scene.add(g); return g;
}
function makeScooter(i){
  const g=new THREE.Group();
  const dir=i%2?-1:1;
  const frame=mesh(new THREE.BoxGeometry(.75,.08,.12),material(0xd7193f,.35,.45),0,.38,0);
  const seat=mesh(new THREE.BoxGeometry(.36,.09,.2),material(0x17191e,.55),-.12,.52,0);
  const box=mesh(new THREE.BoxGeometry(.34,.34,.34),material(0xffcf54,.65),-.42,.68,0);
  const riderBody=mesh(new THREE.CapsuleGeometry(.14,.34,4,10),material(pick([0x2d9cdb,0x27ae60,0xf2994a]),.62),.08,.83,0);
  const riderHead=mesh(new THREE.SphereGeometry(.12,14,10),material(pick([0x8d5524,0xc68642,0xd9a066]),.58),.1,1.18,0);
  const helmet=mesh(new THREE.SphereGeometry(.125,14,8,0,Math.PI*2,0,Math.PI/2),material(0xeceff4,.32,.3),.1,1.21,0);
  g.add(blobShadow(1.05,.42),frame,seat,box,riderBody,riderHead,helmet);
  for(const x of [-.38,.42]){const wh=mesh(new THREE.CylinderGeometry(.14,.14,.07,14),material(0x090b0e,.6,.2),x,.22,0);wh.rotation.x=Math.PI/2;g.add(wh)}
  const lamp=mesh(new THREE.SphereGeometry(.045,8,6),material(dir>0?0xfff4bd:0xff3b42,.1,0,dir>0?0xfff4bd:0xff3b42,4),dir*.5,.42,0,false);g.add(lamp);
  addLightTrail(g,dir,dir>0?0xfff4bd:0xff3b42,.85,[0]);
  g.position.set(rand(-36,36),0,dir>0?-4.55:-8.55);if(dir<0)g.rotation.y=Math.PI;
  g.userData={speed:rand(8,13)*dir,lane:g.position.z,honk:rand(2,8)};
  scene.add(g);return g;
}
function makePerson(opts={}){
  const g=new THREE.Group();
  const skin=pick([0x8d5524,0xa06a35,0xc68642,0x6f4325,0xd9a066]);
  const shirt=opts.shirt ?? pick([0x2d9cdb,0xbb3e55,0x27ae60,0xf2994a,0x6c5ce7,0xe0e5ec,0x222b38]);
  const pants=pick([0x151c2a,0x28364d,0x4b382a,0x1d1d22]);
  const female=Math.random()<.42;
  const body=mesh(new THREE.CapsuleGeometry(.26,.62,6,14),material(shirt,.62),0,1.03,0);
  body.scale.x=female?.86:1;
  const head=mesh(new THREE.SphereGeometry(.22,20,14),material(skin,.58),0,1.72,0);
  const hair=mesh(new THREE.SphereGeometry(.225,18,10,0,Math.PI*2,0,Math.PI/2),material(female?pick([0x201510,0x3a2118,0x101010]):0x15100c,.7),0,1.76,0);
  if(female&&Math.random()<.55) hair.material=material(pick([0x5b2b68,0x9d2942,0x1f6773]),.62);
  const eyeMat=material(0x070707,.25);
  const eyeL=mesh(new THREE.SphereGeometry(.022,8,6),eyeMat,-.07,1.73,.2,false);
  const eyeR=mesh(new THREE.SphereGeometry(.022,8,6),eyeMat,.07,1.73,.2,false);
  const legL=mesh(new THREE.CapsuleGeometry(.075,.48,4,8),material(pants,.65),-.1,.43,0);
  const legR=legL.clone();legR.position.x=.1;
  const armL=mesh(new THREE.CapsuleGeometry(.055,.46,4,8),material(shirt,.65),-.32,1.08,0);
  const armR=armL.clone();armR.position.x=.32;
  armL.rotation.z=.18;armR.rotation.z=-.18;
  const handL=mesh(new THREE.SphereGeometry(.06,10,8),material(skin,.6),-.36,.78,0);
  const handR=handL.clone();handR.position.x=.36;
  g.add(blobShadow(.68,.36),body,head,hair,eyeL,eyeR,legL,legR,armL,armR,handL,handR);
  g.userData={armL,armR,legL,legR,head,phase:Math.random()*10};
  return g;
}

function buildUI(){
  const panel=$('ingredient-panel');
  INGREDIENTS.forEach((ing,i)=>{
    const b=document.createElement('button');b.className='ing';b.style.background=`linear-gradient(180deg,${ing.css}55,rgba(255,255,255,.04))`;
    b.innerHTML=`<span class="key">${i+1}</span><span class="emoji" style="--c:${ing.css}"></span><span class="label">${ing.ar}<br>${ing.name}</span>`;
    b.onclick=()=>addIngredient(ing);panel.appendChild(b);
  });
  $('serve').onclick=serveBowl; $('clear').onclick=clearBowl; $('start').onclick=startGame;
}
function addEvents(){
  addEventListener('resize',()=>{
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);
  });
  addEventListener('contextmenu',e=>{if(e.target===renderer.domElement)e.preventDefault()});
  addEventListener('pointermove',e=>{
    if(cameraDragging){
      state.camYaw=THREE.MathUtils.clamp(state.camYaw-(e.clientX-lastDragX)*.004,-1.05,1.05);
      state.camPitch=THREE.MathUtils.clamp(state.camPitch+(e.clientY-lastDragY)*.006,-.65,.8);
    }
    lastDragX=e.clientX;lastDragY=e.clientY;
    state.mouse.x=(e.clientX/innerWidth-.5)*2;state.mouse.y=(e.clientY/innerHeight-.5)*2;
  });
  addEventListener('pointerdown',e=>{
    if(!state.running||e.target!==renderer.domElement)return;
    pointer.x=(e.clientX/innerWidth)*2-1;pointer.y=-(e.clientY/innerHeight)*2+1;
    raycaster.setFromCamera(pointer,camera);
    const hits=raycaster.intersectObjects(scene.children,true);
    for(const hit of hits){
      const root=hit.object.userData.root;
      if(root?.userData.type==='ingredient'){addIngredient(root.userData.ing);return}
      if(root?.userData.type==='serve'){serveBowl();return}
      if(root?.userData.type==='clear'){clearBowl();return}
      if(root?.userData.type==='customer'){selectCustomer(root.userData.customerIndex);return}
    }
    cameraDragging=true;lastDragX=e.clientX;lastDragY=e.clientY;
  });
  addEventListener('pointerup',()=>cameraDragging=false);
  addEventListener('pointercancel',()=>cameraDragging=false);
  addEventListener('keydown',e=>{
    if(e.key>='1'&&e.key<='8') addIngredient(INGREDIENTS[Number(e.key)-1]);
    if(e.code==='Space'){e.preventDefault();serveBowl()}
    if(e.key==='Backspace'||e.key==='Delete') clearBowl();
    if(e.key.toLowerCase()==='q')selectCustomer(0);if(e.key.toLowerCase()==='w')selectCustomer(1);if(e.key.toLowerCase()==='e')selectCustomer(2);
    if(e.key==='ArrowLeft')state.camYaw=THREE.MathUtils.clamp(state.camYaw+.11,-1.05,1.05);
    if(e.key==='ArrowRight')state.camYaw=THREE.MathUtils.clamp(state.camYaw-.11,-1.05,1.05);
    if(e.key==='+'||e.key==='=')state.camZoom=THREE.MathUtils.clamp(state.camZoom-.06,.78,1.28);
    if(e.key==='-'||e.key==='_')state.camZoom=THREE.MathUtils.clamp(state.camZoom+.06,.78,1.28);
  });
}

function startGame(){
  initAudio(); $('overlay').classList.add('hidden'); $('hud').classList.remove('hidden');
  if(!state.started || state.lives<=0){
    state.score=0;state.day=1;state.lives=3;state.started=true;
  }
  state.running=true;
  startDay(); toast('يلا بينا — أول زبون جاي!', 'good');
}
function startDay(){
  state.served=0;state.quota=5+state.day*2;state.elapsed=0;state.spawnTimer=.3;state.bowl=[];state.combo=0;state.rushWarned=false;state.rushUntil=0;
  state.customers.forEach(c=>scene.remove(c.model));departing.forEach(c=>scene.remove(c.model));
  state.customers=[];departing=[];state.selected=0;updateBowl();updateHUD();renderOrders();
}
function makeOrder(){
  const base=['rice','lentils','pasta'];
  const extras=['chickpeas','sauce','onions','garlic','shatta'];
  const count=Math.min(6,3+Math.floor(Math.random()*(1+Math.min(3,state.day))));
  const order=base.slice();
  while(order.length<count)order.push(pick(extras));
  return order.map(id=>INGREDIENTS.find(i=>i.id===id));
}
function spawnCustomer(){
  const occupied=new Set(state.customers.map(c=>c.slot));
  const slot=[0,1,2].find(s=>!occupied.has(s));
  if(slot==null)return;
  const critic=Math.random()<Math.min(.18,.07+state.day*.015);
  const model=makePerson({shirt:critic?0xf2c94c:undefined}); model.position.set(8.5,0,4.5); model.rotation.y=Math.PI*.84;
  model.userData.type='customer'; model.traverse(o=>o.userData.root=model);
  const order=makeOrder();
  const bubble=makeOrderBubble(order);bubble.position.set(0,2.32,0);model.add(bubble);
  if(critic){
    const badge=mesh(new THREE.CylinderGeometry(.09,.09,.025,18),material(0xffd65a,.25,.55,0xffb600,.45),0,1.35,.25,false);badge.rotation.x=Math.PI/2;model.add(badge);
  }
  scene.add(model);
  const i=Math.floor(Math.random()*NAMES.length);
  const basePatience=Math.max(15,29-state.day*1.8)*1000;
  const c={model,slot,order,critic,name:critic?'Food Critic':NAMES[i],ar:critic?'الناقد':AR_NAMES[i],patience:basePatience*(critic?.78:1),born:performance.now(),status:'arriving',happy:false,index:state.customers.length};
  model.userData.customerIndex=state.customers.length;
  state.customers.push(c);
  if(state.selected==null)state.selected=0;
}
function selectCustomer(i){
  if(state.customers[i]){state.selected=i;state.cameraShake=Math.max(state.cameraShake,.05);renderOrders()}
}
function addIngredient(ing){
  if(!state.running)return;
  if(state.bowl.length>=6){toast('الطبق مليان — قدّم أو امسح!','bad');playTone(150,.08,'sawtooth',.08);return}
  state.bowl.push(ing);updateBowl();
  const pot=potGroups.find(p=>p.userData.ing.id===ing.id);
  const start=new THREE.Vector3();
  if(pot)pot.getWorldPosition(start);else start.set(0,1.8,-.2);
  start.y+=.28;
  spawnScoop(start,new THREE.Vector3(0,2.08,1.02),ing.color);
  spawnBurst(new THREE.Vector3(0,2.08,1.02),ing.color,10,.65);
  state.cameraShake=Math.max(state.cameraShake,.035);
  playTone(280+state.bowl.length*65,.07,'triangle',.07);
  potGroups.find(p=>p.userData.ing.id===ing.id)?.scale.setScalar(1.12);
  setTimeout(()=>potGroups.forEach(p=>p.scale.setScalar(1)),105);
}
function updateBowl(){
  [...bowlGroup.children].filter(o=>o.userData.layer).forEach(o=>bowlGroup.remove(o));
  state.bowl.forEach((ing,i)=>{
    const layer=mesh(new THREE.CylinderGeometry(.43-i*.012,.46-i*.012,.075,36),material(ing.color,.82,0,ing.color,.04),0,.12+i*.076,0);
    layer.userData.layer=true;bowlGroup.add(layer);
  });
  $('plate-layers').textContent=state.bowl.length?state.bowl.map(i=>i.ar).join(' ← '):'Click ingredients in the customer\'s exact order';
}
function clearBowl(){
  if(!state.running)return;state.bowl=[];updateBowl();playTone(150,.1,'square',.045);toast('اتمسح الطبق','bad');
}
function serveBowl(){
  if(!state.running||!state.customers.length||!state.bowl.length)return;
  const idx=Math.min(state.selected,state.customers.length-1);
  const c=state.customers[idx];
  const want=c.order.map(i=>i.id).join(','), got=state.bowl.map(i=>i.id).join(',');
  serveBell.scale.setScalar(1.2);setTimeout(()=>serveBell.scale.setScalar(1),130);
  if(want===got){
    const remain=clamp01(1-(performance.now()-c.born)/c.patience);
    state.combo++;
    const tip=Math.round(remain*25), comboBonus=Math.max(0,state.combo-1)*8;
    const pts=(60+tip+state.day*5+comboBonus)*(c.critic?2:1);
    state.score+=pts;state.served++;state.customers.splice(idx,1);
    leaveCustomer(c,true);state.selected=0;state.bowl=[];updateBowl();updateHUD();
    spawnText(`+${pts} جنيه`,c.model.position.clone().add(new THREE.Vector3(0,2.2,0)),'#6dffc8');
    spawnBurst(c.model.position.clone().add(new THREE.Vector3(0,1.5,0)),c.critic?0xffd65a:0x52ffb8,c.critic?44:30,c.critic?1.9:1.5);
    toast(c.critic?`الناقد انبهر! +${pts} — دبل`:`برفكت كشري! +${pts} — إكرامية ${tip}${state.combo>1?' — سلسلة '+state.combo:''}`,'good');successSound();
    if(state.served>=state.quota)endDay(true);
  }else{
    state.score=Math.max(0,state.score-12);state.combo=0;state.bowl=[];updateBowl();updateHUD();
    state.cameraShake=.24;spawnBurst(new THREE.Vector3(0,2.05,1.02),0xff3048,22,1.1);
    toast('الطلب غلط! الزبون زعلان','bad');playTone(92,.24,'sawtooth',.12);
  }
}
function leaveCustomer(c,happy){
  c.status=happy?'leavingHappy':'leavingAngry';c.happy=happy;c.leaveDir=happy?-1:1;departing.push(c);
  const anger=makeTextSprite(happy?'شكراً!':'مش معقول!',happy?'#6dffc8':'#ff7287');
  anger.position.copy(c.model.position).add(new THREE.Vector3(0,2.15,0));scene.add(anger);textBursts.push(anger);
}
function endDay(success){
  state.running=false;
  if(success){
    state.day++;
    showOverlay('Day Complete!','الحمد لله، اليوم خلص بربح '+state.score+' جنيه. Tomorrow the rush gets faster, the orders get longer, and Cairo gets louder.','Start Day '+state.day);
  }
}
function gameOver(){
  state.running=false;
  showOverlay('Rush Over!','Final score: '+state.score+' جنيه. The street is still hungry — one more run?','Restart the Rush');
}
function showOverlay(title,text,button){
  const card=document.querySelector('.hero-card');
  card.querySelector('h1').innerHTML=title;
  card.querySelector('.arabic').textContent='كشري راش — قلب القاهرة';
  card.querySelector('p').textContent=text;
  $('start').textContent=button;
  $('overlay').classList.remove('hidden');
}
function updateHUD(){
  $('score').textContent=state.score;$('day').textContent=state.day;$('served').textContent=state.served;$('quota').textContent=state.quota;
  $('lives').textContent='❤'.repeat(Math.max(0,state.lives))+'♡'.repeat(Math.max(0,3-state.lives));
  if($('combo'))$('combo').textContent=state.combo;
}
function renderOrders(){
  const el=$('orders');el.innerHTML='';
  state.customers.forEach((c,i)=>{
    const left=clamp01(1-(performance.now()-c.born)/c.patience);
    const d=document.createElement('div');d.className='order'+(i===state.selected?' selected':'')+(left<.28?' angry':'');
    d.innerHTML=`<div class="row"><span class="name">${c.critic?'CRITIC — ':''}${c.name}</span><span class="wait">${c.ar} مستني</span></div>
      <div class="items">${c.order.map(o=>`<span class="chip" style="border-color:${o.css}66"><i style="--c:${o.css}"></i>${o.ar}</span>`).join('')}</div>
      <div class="patience"><div style="transform:scaleX(${left})"></div></div>`;
    d.onclick=()=>selectCustomer(i);el.appendChild(d);
  });
}
let toastTimer;
function toast(text,cls=''){
  const t=$('toast');t.textContent=text;t.className='show '+cls;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.className='',2100);
}

function spawnScoop(start,end,color){
  const flight=.48;
  for(let i=0;i<9;i++){
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:particleTexture,color,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending}));
    sp.position.copy(start).add(new THREE.Vector3(rand(-.06,.06),rand(-.03,.05),rand(-.06,.06)));
    sp.scale.setScalar(rand(.065,.13));
    const vel=end.clone().sub(start).divideScalar(flight);
    vel.y+=4.9*flight;vel.x+=rand(-.22,.22);vel.z+=rand(-.12,.12);
    sp.userData={life:flight+rand(.02,.16),max:flight,vel,gravity:true};
    scene.add(sp);textBursts.push(sp);
  }
}
function spawnBurst(pos,color,count=12,power=1){
  for(let i=0;i<count;i++){
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:particleTexture,color,transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending}));
    sp.position.copy(pos);sp.scale.setScalar(rand(.08,.22)*power);
    sp.userData={life:rand(.45,1.1),max:1,vel:new THREE.Vector3(rand(-1,1),rand(.5,1.9),rand(-1,1)).multiplyScalar(power)};
    scene.add(sp);textBursts.push(sp);
  }
}
function spawnSteam(pos){
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:particleTexture,color:0xdceeff,transparent:true,opacity:.22,depthWrite:false}));
  sp.position.copy(pos).add(new THREE.Vector3(rand(-.08,.08),0,rand(-.08,.08)));sp.scale.setScalar(rand(.12,.25));
  sp.userData={life:rand(1,1.9),max:1.9,vel:new THREE.Vector3(rand(-.08,.08),rand(.45,.9),rand(-.08,.08)),steam:true};
  scene.add(sp);textBursts.push(sp);
}
function spawnText(text,pos,color){
  const sp=makeTextSprite(text,color);sp.position.copy(pos);scene.add(sp);textBursts.push(sp);
}

function initAudio(){
  if(audioCtx)return;
  audioCtx=new (window.AudioContext||window.webkitAudioContext)();
  const buffer=audioCtx.createBuffer(1,audioCtx.sampleRate*2,audioCtx.sampleRate);
  const data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.18;
  const noise=audioCtx.createBufferSource();noise.buffer=buffer;noise.loop=true;
  const filter=audioCtx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=420;
  ambientGain=audioCtx.createGain();ambientGain.gain.value=.045;
  noise.connect(filter).connect(ambientGain).connect(audioCtx.destination);noise.start();
}
function playTone(freq=440,dur=.1,type='sine',gain=.08){
  if(!audioCtx)return;const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type=type;o.frequency.value=freq;
  g.gain.setValueAtTime(gain,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+dur);
  o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+dur);
}
function successSound(){playTone(520,.11,'triangle',.09);setTimeout(()=>playTone(760,.12,'triangle',.08),90);setTimeout(()=>playTone(1040,.18,'triangle',.07),180)}
function honk(){
  if(!audioCtx||Math.random()>.2)return;const f=pick([260,310,390]);playTone(f,.12,'square',.025);setTimeout(()=>playTone(f*.82,.18,'square',.018),120)
}

function updateCustomers(dt,now){
  if(state.running){
    state.spawnTimer-=dt;
    if(!state.customers.length)state.spawnTimer=Math.min(state.spawnTimer,.12);
    if(state.spawnTimer<=0){
      spawnCustomer();
      const rushing=state.rushUntil>state.elapsed;
      state.spawnTimer=(rushing?Math.max(1.15,2.6-state.day*.16):Math.max(2.6,6.2-state.day*.45))+rand(0,rushing?.55:1.5);
    }
  }
  for(let i=state.customers.length-1;i>=0;i--){
    const c=state.customers[i];
    const target=new THREE.Vector3(QUEUE_X[c.slot],0,3.9);
    if(c.status==='arriving'){
      c.model.position.lerp(target,1-Math.pow(.025,dt));
      if(c.model.position.distanceTo(target)<.08)c.status='waiting';
    }
    if(c.status==='waiting'&&state.running){
      const left=1-(now-c.born)/c.patience;
      if(left<.28){c.model.rotation.y=Math.PI*(.72+Math.sin(now*.012)*.03);c.model.position.x+=Math.sin(now*.03)*.003}
      if(left<=0){
        state.customers.splice(i,1);leaveCustomer(c,false);state.lives--;state.combo=0;updateHUD();state.cameraShake=.28;
        toast('زبون مشي زعلان! -1 قلب','bad');playTone(80,.35,'sawtooth',.11);
        if(state.lives<=0)gameOver();
      }
    }
    if(c.status.startsWith('leaving')){
      c.model.position.x+=c.leaveDir*dt*2.3;c.model.position.z+=dt*.25;
      c.model.rotation.z=(c.happy?Math.sin(now*.02)*.05:0);
      if(Math.abs(c.model.position.x)>9.5){scene.remove(c.model);c.dead=true}
    }
    animatePerson(c.model,dt,c.status==='waiting'?1:2.2);
  }
  for(let i=departing.length-1;i>=0;i--){
    const c=departing[i];
    c.model.position.x+=c.leaveDir*dt*2.3;c.model.position.z+=dt*.25;
    if(c.happy)c.model.rotation.z=Math.sin(now*.02)*.05;
    animatePerson(c.model,dt,2.2);
    if(Math.abs(c.model.position.x)>9.5){scene.remove(c.model);departing.splice(i,1)}
  }
  state.customers.forEach((c,i)=>{c.index=i;c.model.userData.customerIndex=i});
  if(now-lastOrderRender>140){renderOrders();lastOrderRender=now}
}
function animatePerson(g,dt,walk=1){
  const u=g.userData;u.phase+=dt*5*walk;
  const s=Math.sin(u.phase);
  if(u.armL){u.armL.rotation.x=s*.42*walk;u.armR.rotation.x=-s*.42*walk;u.legL.rotation.x=-s*.35*walk;u.legR.rotation.x=s*.35*walk;u.head.rotation.y=Math.sin(u.phase*.31)*.08}
  g.position.y=Math.abs(Math.sin(u.phase))*.025*walk;
}
function updateTraffic(dt){
  traffic.forEach(car=>{
    car.position.x+=car.userData.speed*dt;
    if(car.userData.speed>0&&car.position.x>44)car.position.x=-44;
    if(car.userData.speed<0&&car.position.x<-44)car.position.x=44;
    car.children.forEach(o=>{if(o.geometry?.type==='CylinderGeometry')o.rotation.y+=dt*8});
    car.userData.honk-=dt;if(car.userData.honk<0){honk();car.userData.honk=rand(3,10)}
  });
  pedestrians.forEach(p=>{
    p.position.x+=p.userData.speed*dt;
    if(p.position.x>27)p.position.x=-27;if(p.position.x<-27)p.position.x=27;
    p.rotation.y=p.userData.speed>0?Math.PI/2:-Math.PI/2;
    animatePerson(p,dt,1.2);
  });
}
function updateParticles(dt){
  if(Math.random()<.24)spawnSteam(pick(steamSources).pos);
  for(let i=textBursts.length-1;i>=0;i--){
    const p=textBursts[i];p.userData.life-=dt;
    if(p.userData.vel){if(p.userData.gravity)p.userData.vel.y-=9.8*dt;p.position.addScaledVector(p.userData.vel,dt)}
    if(p.material){p.material.opacity=Math.max(0,p.userData.life/(p.userData.max||1.6))*(p.userData.steam?.22:1);p.scale.multiplyScalar(1+dt*(p.userData.steam?.65:.15))}
    if(p.userData.life<=0){scene.remove(p);textBursts.splice(i,1)}
  }
}
function applyQuality(){
  const ratio=qualityLevel===2?Math.min(window.devicePixelRatio,innerWidth<900?1.1:1.25):qualityLevel===1?.9:.62;
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth,innerHeight);
  composer.setSize(innerWidth,innerHeight);
  bloomPass.enabled=qualityLevel>0;
  bloomPass.strength=qualityLevel===2?.42:.24;
  renderer.shadowMap.enabled=qualityLevel>0;
}
function adaptQuality(dt){
  frameCost=frameCost*.94+dt*1000*.06;
  qualityTimer+=dt;
  if(qualityTimer>2.5){
    qualityTimer=0;
    if(frameCost>34&&qualityLevel>0){qualityLevel--;applyQuality();frameCost=16}
  }
}

function updateCamera(t,dt){
  const focus=state.customers[state.selected]?.model.position.x||0;
  const target=new THREE.Vector3(focus*.08,1.25,.15);
  if(!state.started){
    const a=t*.12;
    camera.position.set(Math.sin(a)*8.5,3.6+Math.sin(t*.5)*.25,Math.cos(a)*8.5);
  }else{
    const radius=13.6*state.camZoom;
    const yaw=state.camYaw+Math.sin(t*.17)*.018;
    const desiredX=Math.sin(yaw)*radius+focus*.07+state.mouse.x*.42;
    const desiredZ=Math.cos(yaw)*radius+Math.sin(t*.13)*.22;
    const desiredY=5.55+state.camPitch-state.mouse.y*.3+Math.sin(t*.23)*.08;
    camera.position.x+=(desiredX-camera.position.x)*dt*2.2;
    camera.position.y+=(desiredY-camera.position.y)*dt*2.2;
    camera.position.z+=(desiredZ-camera.position.z)*dt*2.2;
  }
  if(state.cameraShake>0){
    camera.position.x+=rand(-1,1)*state.cameraShake;camera.position.y+=rand(-1,1)*state.cameraShake*.55;
    state.cameraShake=Math.max(0,state.cameraShake-dt*.75);
  }
  camera.lookAt(target);
}

let lastOrderRender=0;
function animate(){
  requestAnimationFrame(animate);
  const rawDt=clock.getDelta(), dt=Math.min(.05,rawDt), now=performance.now(), t=clock.elapsedTime;
  if(state.running){
    state.elapsed+=dt;
    if(!state.rushWarned&&state.elapsed>DAY_LENGTH*.42){
      state.rushWarned=true;state.rushUntil=state.elapsed+14;state.cameraShake=Math.max(state.cameraShake,.12);
      spawnCustomer();spawnCustomer();toast('ساعة الذروة! زبائن كتير جايين','bad');playTone(240,.12,'square',.07);setTimeout(()=>playTone(310,.12,'square',.06),130);
    }
    $('clock').textContent=Math.max(0,Math.ceil(DAY_LENGTH-state.elapsed));
    if(state.elapsed>=DAY_LENGTH){
      if(state.served>=state.quota)endDay(true);else{
        state.elapsed=0;state.lives--;toast('اليوم خلص قبل ما تكمل الكوتا! -1 قلب','bad');updateHUD();
        if(state.lives<=0)gameOver();
      }
    }
  }
  updateCustomers(dt,now);updateTraffic(dt);updateParticles(dt);updateCamera(t,dt);
  cartGroup.position.y=Math.sin(t*1.4)*.012;
  if(cartGroup.userData.vendor)animatePerson(cartGroup.userData.vendor,dt,.55);
  if(cartPointLight)cartPointLight.intensity=2.7+Math.sin(t*7.3)*.12+(state.rushUntil>state.elapsed?Math.sin(t*24)*.25:0);
  const selectedCustomer=state.customers[state.selected];
  if(selectionRing){
    selectionRing.visible=!!selectedCustomer&&state.running;
    if(selectedCustomer){selectionRing.position.x=selectedCustomer.model.position.x;selectionRing.position.z=selectedCustomer.model.position.z;selectionRing.scale.setScalar(1+Math.sin(t*5)*.08)}
  }
  if(streetCat?.userData.tail){streetCat.userData.tail.rotation.z=.6+Math.sin(t*2.4)*.18;streetCat.position.y=.02+Math.sin(t*1.7)*.008}
  steamSources.forEach((s,i)=>{s.pos.y=2.02+Math.sin(t*2+i)*.015});
  adaptQuality(rawDt);
  if(qualityLevel===0)renderer.render(scene,camera);else composer.render();
}

window.__KOSHARI__={state,INGREDIENTS,get quality(){return qualityLevel},get frameCost(){return frameCost}};
document.fonts.ready.then(()=>init());
