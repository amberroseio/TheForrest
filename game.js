import * as T from './three.webgpu.js';
const $=id=>document.getElementById(id), game=$('game'), mobile=matchMedia('(pointer:coarse)').matches; if(mobile){document.body.classList.add('mobile');$('keys').innerHTML='<b>Left thumb</b> Move · <b>Drag right</b> Look<br>Use the on-screen buttons to run, crouch, rescue and light.'}
const scene=new T.Scene(), camera=new T.PerspectiveCamera(68,innerWidth/innerHeight,.08,120), cineCam=new T.PerspectiveCamera(53,innerWidth/innerHeight,.08,120);
scene.background=new T.Color(0x071018);scene.fog=new T.FogExp2(0x172c38,.056);
let renderer, gpu=false;const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), rand=(a,b)=>a+Math.random()*(b-a), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
// Coherent wind field in instanced forest/world coordinates. All adjacent branch ends stay connected.
const {positionLocal,uniform,vec3:nodeVec3,sin:nsin,cos:ncos,max:nmax,clamp:nclamp,pow:npow}=T.TSL;
const windClock=uniform(0),windGust=uniform(.55),windMaterials=new Map();
function windMaterial(params,kind){
 const m=kind==='tree'?new T.MeshStandardNodeMaterial(params):new T.MeshLambertNodeMaterial({color:params.color,vertexColors:params.vertexColors,side:params.side}),p=positionLocal,t=windClock;
 const gy=nsin(p.x.mul(.12)).mul(ncos(p.z.mul(.14))).mul(.42).add(nsin(p.x.mul(.31).add(p.z.mul(.21))).mul(.22)).add(nsin(p.z.mul(.56).add(p.x.mul(.35))).mul(.09));
 const h=nmax(p.y.sub(gy),0),phase=p.x.mul(.17).add(p.z.mul(.11)).sub(t.mul(.85));
 const wave=nsin(phase).mul(.48).add(nsin(phase.mul(.47).add(t.mul(.28))).mul(.52));
 const tall=kind==='tree'||kind==='canopy',bend=npow(nclamp(h.sub(tall?.35:0).div(tall?13:1),0,1.5),tall?1.7:1.6);
 const sway=wave.mul(bend).mul(windGust).mul(tall?.42:.19);
 const flutter=nsin(p.x.mul(5.3).add(p.z.mul(4.8)).add(t.mul(tall?4.8:7.6))).mul(bend).mul(kind==='tree'?0:tall?.011:.019);
 m.positionNode=p.add(nodeVec3(sway.add(flutter),sway.mul(-.035),sway.mul(.46).add(flutter.mul(.3))));
 windMaterials.set(m,params);return m;
}
function updateWind(dt){windClock.value+=dt;let t=windClock.value;windGust.value=.48+.37*(.5+.5*Math.sin(t*.36+.9))+.23*Math.pow(.5+.5*Math.sin(t*.77-.4),3)}
let windFallback=false;
function disableWindShaders(){if(windFallback)return false;windFallback=true;const replacements=new Map();for(const [m,params] of windMaterials){const fallback=new T.MeshStandardMaterial(params);for(const key of ['map','bumpMap','bumpScale','roughness','metalness','vertexColors','side'])if(m[key]!==undefined)fallback[key]=m[key];fallback.color.copy(m.color);replacements.set(m,fallback)}scene.traverse(o=>{if(o.isMesh&&replacements.has(o.material))o.material=replacements.get(o.material)});return true}
const QUALITY_PROFILES=[
 {name:'Performance',pixel:.60,fernNear:4,fernMid:9,fernFar:19,canopyNear:0,canopyMid:0,canopyFar:29,branchNear:0,branchFar:31,grass:12,litter:12,shadowRate:.5},
 {name:'Balanced',pixel:.86,fernNear:8,fernMid:17,fernFar:29,canopyNear:8,canopyMid:20,canopyFar:44,branchNear:19,branchFar:44,grass:23,litter:22,shadowRate:.20},
 {name:'High',pixel:1.15,fernNear:12,fernMid:23,fernFar:36,canopyNear:13,canopyMid:26,canopyFar:52,branchNear:24,branchFar:53,grass:28,litter:28,shadowRate:.12}
];
let quality=0,fpsTime=0,fpsFrames=0,frameRate=0,renderScale=0,resolutionLimit=.60,slowWindows=0;
const safeMode=new URLSearchParams(globalThis.location?.search||'').get('safe')==='1';
if(safeMode)resolutionLimit=.45;else if(mobile)resolutionLimit=.52;
function samplePerformance(realDt){if(document.hidden||realDt<=0)return;fpsTime+=Math.min(1,realDt);fpsFrames++;if(fpsTime<2)return;frameRate=Math.round(fpsFrames/fpsTime);fpsTime=0;fpsFrames=0;
 if(frameRate<28){if(++slowWindows>=2){slowWindows=0;resolutionLimit=Math.max(.42,resolutionLimit-.08);applyRenderScale()}}else slowWindows=0;
 $('version').textContent='ALPHA / 21 · '+(gpu?'WEBGPU':'WEBGL')+' · '+(safeMode?'SAFE MODE':'PERFORMANCE')+' · '+frameRate+' FPS';$('fpsReadout').textContent=frameRate+' FPS';
}
function applyQualityLighting(){if(!renderer)return;const shadows=quality>=1;renderer.shadowMap.enabled=shadows;moonLight.castShadow=shadows;if(shadows)moonLight.shadow.needsUpdate=true}
function applyRenderScale(){if(!renderer)return;const maxRatio=resolutionLimit,ratio=Math.max(.42,Math.min(devicePixelRatio,maxRatio,innerWidth>2000?maxRatio*.9:maxRatio));if(Math.abs(ratio-renderScale)>.03){renderScale=ratio;renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight)}}
const mat=(c,rough=1)=>new T.MeshStandardMaterial({color:c,roughness:rough});const bark=windMaterial({color:0x343732,roughness:1},'tree'), bark2=windMaterial({color:0x4b4338,roughness:1},'tree'), leaf=mat(0x253a30), leaf2=mat(0x33433b), rockMat=mat(0x46514c), wood=mat(0x6a5038), twigMat=mat(0x95765a), catMat=mat(0x0c1114,.72), innerEar=mat(0x393033), eyeMat=new T.MeshBasicMaterial({color:0xe8d88f}), skin=mat(0x8a655c,.86), skin2=mat(0x71534d,.88), skinDark=mat(0x3b2826), hair=mat(0x5e473a), greyHair=mat(0x9b9a8c), blackEye=new T.MeshStandardMaterial({color:0x010101,roughness:.12}), teeth=mat(0xc4bca1), tongueMat=mat(0x5d3838,.55), ink=mat(0x020205,.25);
const barkTex=makeCanvasTexture(256,512,(c,w,h)=>{c.fillStyle='#817666';c.fillRect(0,0,w,h);for(let i=0;i<1750;i++){let x=rand(0,w),y=rand(0,h),n=rand(28,130);c.strokeStyle='rgba('+n+','+(n*.85)+','+(n*.7)+','+rand(.25,.8)+')';c.lineWidth=rand(.5,5);c.beginPath();c.moveTo(x,y);let l=rand(14,100);c.bezierCurveTo(x+rand(-8,8),y+l*.25,x+rand(-6,6),y+l*.75,x+rand(-5,5),y+l);c.stroke()}for(let i=0;i<130;i++){let x=rand(0,w),y=rand(0,h);c.fillStyle='#69735744';c.fillRect(x,y,rand(2,9),rand(2,16))}});barkTex.wrapS=barkTex.wrapT=T.RepeatWrapping;barkTex.repeat.set(2,3);bark.map=barkTex;bark.color.set(0xa6a99b);bark2.map=barkTex;bark2.color.set(0x9b8c75);
const rockTex=makeCanvasTexture(128,128,(c,w,h)=>{c.fillStyle='#849084';c.fillRect(0,0,w,h);for(let i=0;i<2500;i++){let n=rand(55,150);c.fillStyle='rgba('+n+','+(n+6)+','+(n-5)+',.35)';c.fillRect(rand(0,w),rand(0,h),rand(1,5),rand(1,5))}});rockMat.map=rockTex;rockMat.color.set(0x879189);
const skinTex=makeCanvasTexture(256,256,(c,w,h)=>{c.fillStyle='#aa8376';c.fillRect(0,0,w,h);for(let i=0;i<4300;i++){let x=rand(0,w),y=rand(0,h),r=rand(.4,3);c.fillStyle=i%3?'rgba(64,44,50,.12)':'rgba(210,172,146,.16)';c.beginPath();c.ellipse(x,y,r,r*.6,rand(0,3),0,Math.PI*2);c.fill()}});skin.map=skinTex;skin.color.set(0xc4ada3);skin2.map=skinTex;skin2.color.set(0xa18a83);
const sphere=new T.SphereGeometry(1,22,16), lowSphere=new T.IcosahedronGeometry(1,1), cyl=new T.CylinderGeometry(1,1,1,8), cone=new T.ConeGeometry(1,1,9), box=new T.BoxGeometry(1,1,1);
function mesh(g,m,p,x=0,y=0,z=0,sx=1,sy=1,sz=1){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);p.add(o);return o}
function ell(p,m,x,y,z,sx,sy,sz){return mesh(sphere,m,p,x,y,z,sx,sy,sz)}
function segment(p,m,a,b,r1,r2=r1){const g=new T.CylinderGeometry(r2,r1,1,8);const o=mesh(g,m,p);setSeg(o,a,b);return o}
function setSeg(o,a,b){let d=b.clone().sub(a);o.position.copy(a).addScaledVector(d,.5);o.scale.y=d.length();o.quaternion.setFromUnitVectors(vec(0,1,0),d.normalize())}
const hemi=new T.HemisphereLight(0xa3c3e3,0x30291f,1.15);scene.add(hemi);
const moonLight=new T.DirectionalLight(0xb6d6fd,3.0);moonLight.position.set(-18,32,-30);scene.add(moonLight,moonLight.target);moonLight.castShadow=true;moonLight.shadow.mapSize.set(1024,1024);moonLight.shadow.autoUpdate=false;moonLight.shadow.needsUpdate=true;moonLight.shadow.camera.left=-25;moonLight.shadow.camera.right=25;moonLight.shadow.camera.top=25;moonLight.shadow.camera.bottom=-25;moonLight.shadow.bias=-.0004;
const moon=mesh(sphere,new T.MeshBasicMaterial({color:0xd4e1e7,fog:false}),scene,-42,48,-72,4.5,4.5,4.5);
function makeCanvasTexture(w,h,paint){let canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;paint(canvas.getContext('2d'),w,h);let t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;return t}
// Spatial fog is evaluated on actual geometry. No transparent rectangular mist or cloud sprites.
const skyClouds=Array.from({length:5},(_,i)=>({x:-88+i*32,y:47+(i%3)*3,phase:i*1.8}));
let moonCover=0,skyTime=0;function updateSky(dt){
 skyTime+=dt;let cover=0;
 for(let c of skyClouds){let x=-95+((c.x+95+skyTime*1.4)%175),y=c.y+Math.sin(skyTime*.075+c.phase)*3.2;let d=Math.hypot((x+42)/22,(y-48)/8);cover=Math.max(cover,1-clamp(d,0,1))}
 moonCover+=(cover-moonCover)*Math.min(1,dt*.85);moonLight.intensity=1.75-1.5*moonCover;hemi.intensity=.72-.43*moonCover;moon.material.color.setRGB(.72-.48*moonCover,.83-.55*moonCover,.9-.6*moonCover);
 scene.fog.color.setRGB(.017+.019*(1-moonCover),.035+.035*(1-moonCover),.055+.04*(1-moonCover));
 scene.background.copy(scene.fog.color);scene.fog.density+=(.055+(2-quality)*.005+moonCover*.006-scene.fog.density)*Math.min(1,dt*1.5);
}
const groundCanvas=document.createElement('canvas');groundCanvas.width=groundCanvas.height=512;let gc=groundCanvas.getContext('2d');gc.fillStyle='#32372d';gc.fillRect(0,0,512,512);for(let i=0;i<30000;i++){let n=rand(18,55);gc.fillStyle='rgba('+n+','+(n+rand(2,15))+','+(n*.65)+','+rand(.13,.6)+')';gc.fillRect(rand(0,512),rand(0,512),rand(1,5),rand(1,3))}for(let i=0;i<3500;i++){gc.strokeStyle=['#79644a66','#342a2166','#5b654855'][i%3];gc.beginPath();let x=rand(0,512),y=rand(0,512);gc.moveTo(x,y);gc.lineTo(x+rand(-6,6),y+rand(-4,4));gc.stroke()}let tex=new T.CanvasTexture(groundCanvas);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(27,27);tex.colorSpace=T.SRGBColorSpace;function terrainHeight(x,z){return .42*Math.sin(x*.12)*Math.cos(z*.14)+.22*Math.sin(x*.31+z*.21)+.09*Math.sin(z*.56+x*.35)}
const groundGeo=new T.PlaneGeometry(120,120,120,120);let gp=groundGeo.attributes.position;for(let i=0;i<gp.count;i++)gp.setZ(i,terrainHeight(gp.getX(i),-gp.getY(i)));groundGeo.computeVertexNormals();const ground=mesh(groundGeo,new T.MeshStandardMaterial({map:tex,roughness:1,color:0xb4ae94}),scene);ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;
async function environmentMaterials(){
 try{const img=new Image();img.src='./forest-atlas.png';await img.decode();
 const tile=(x,y,rx,ry)=>{let c=document.createElement('canvas');c.width=768;c.height=384;let ctx=c.getContext('2d');ctx.drawImage(img,x*img.width/2+2,y*img.height/2+2,img.width/2-4,img.height/2-4,0,0,c.width,c.height);let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;return t};
 const apply=(m,t,c,r,b)=>{m.map=t;m.color.set(c);m.roughness=r;m.bumpMap=t;m.bumpScale=b;m.needsUpdate=true};
 apply(ground.material,tile(0,0,37,55),0xc3c1ac,.83,.12);
 apply(bark,tile(1,0,2,5),0xa9aaa0,.89,.08);apply(bark2,tile(1,0,1,2),0x99988c,.91,.055);
 apply(rockMat,tile(0,1,1,2),0xc1c8bd,.8,.13);apply(leaf,tile(1,1,2,3),0x678075,.97,.035);
 apply(leaf2,tile(1,1,1,2),0x7b8b71,.97,.04);apply(wood,tile(1,0,1,1),0x98836c,.92,.06);
 }catch(e){console.warn('Fallback forest textures',e)}
}
function organic(g,amount=.18){let p=g.attributes.position;for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=1+amount*(Math.sin(x*21+y*12+z*9)+.5*Math.cos(z*18-y*9));p.setXYZ(i,x*f,y*(.95+.08*Math.sin(z*11+x*14)),z*f)}g.computeVertexNormals();return g}

const treeSpots=[],twigSpots=[],hideSpots=[],catSpots=[[-13,22],[20,12],[-25,-7],[22,-18],[-8,-33]],startPos=vec(0,0,37),exitPos=vec(0,0,-42);
const tmp=new T.Object3D();let treeData=[],crownData=[],branchData=[],pineData=[],rootData=[],boughData=[];
function inst(g,m,data){let im=new T.InstancedMesh(g,m,data.length);for(let i=0;i<data.length;i++){const d=data[i];tmp.position.set(d.p[0],d.p[1]+(d.ground??terrainHeight(d.p[0],d.p[2])),d.p[2]);if(d.q)tmp.quaternion.copy(d.q);else tmp.rotation.set(...(d.r||[0,0,0]));tmp.scale.set(...d.s);tmp.updateMatrix();im.setMatrixAt(i,tmp.matrix);if(d.c)im.setColorAt(i,new T.Color().setRGB(...d.c))}if(im.instanceColor)im.instanceColor.needsUpdate=true;im.updateMatrix();im.updateMatrixWorld(true);im.matrixAutoUpdate=false;im.matrixWorldAutoUpdate=false;scene.add(im);im.receiveShadow=m===bark||m===bark2||m===rockMat||m===wood;if(m===bark)im.castShadow=true;return im}
const groundSectors=[];
function batchedCells(g,m,data,size=12,group='static'){
 const cells=new Map();for(const d of data){let x=Math.floor(d.p[0]/size),z=Math.floor(d.p[2]/size),k=x+','+z;if(!cells.has(k))cells.set(k,{x:(x+.5)*size,z:(z+.5)*size,items:[]});cells.get(k).items.push(d)}
 for(const c of cells.values()){let mesh=inst(g,m,c.items);mesh.computeBoundingSphere();groundSectors.push({x:c.x,z:c.z,mesh,group,r:size*.71})}
}
function nearReserved(x,z,r=3){return dist({x,z},startPos)<r+2||dist({x,z},exitPos)<r+2||catSpots.some(([cx,cz])=>Math.hypot(cx-x,cz-z)<r)}
function limbInstance(a,b,r1,r2=r1){let d=b.clone().sub(a);return {p:a.clone().addScaledVector(d,.5).toArray(),s:[r1,d.length(),r2],q:new T.Quaternion().setFromUnitVectors(vec(0,1,0),d.normalize())}}
// Woodland structure: irregular tapered trunks, exposed roots and fine branching,
// with actual needle and broadleaf geometry in place of solid cones or spheres.
function trunkGeometry(){const g=new T.CylinderGeometry(.19,1,1,12,8),p=g.attributes.position;for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i),t=y+.5,a=Math.atan2(z,x),ridge=1+.065*Math.sin(a*7+t*8)+.038*Math.sin(a*11-t*10);p.setXYZ(i,x*ridge+.27*Math.sin(t*2.7)*t,y,z*ridge-.23*Math.sin(t*3.2)*t)}g.computeVertexNormals();return g}
function canopyInstance(a,b,width,depth,ground,variant){
 let delta=b.clone().sub(a),n=delta.length();if(n<.05)return null;let q=new T.Quaternion().setFromUnitVectors(vec(0,0,1),delta.clone().normalize());q.multiply(new T.Quaternion().setFromAxisAngle(vec(0,0,1),rand(-.32,.32)));
 let f=rand(.72,1.1);return {p:a.clone().addScaledVector(delta,.5).toArray(),s:[width,depth,n],q,ground,c:[f*rand(.87,1.05),f,f*rand(.75,1.13)],variant}
}
function addWood(a,b,r,ground,root=false){if(a.distanceTo(b)<.04)return;const d=limbInstance(a,b,r,r);d.ground=ground;(root?rootData:branchData).push(d)}
const canopySectors=[];
for(let i=0;i<560;i++){
 let x=rand(-50,50),z=rand(-50,50);if(nearReserved(x,z,2.1)||treeSpots.some(p=>Math.hypot(p.x-x,p.z-z)<1.68))continue;
 let sapling=Math.random()<.13,h=sapling?rand(5.8,9.8):rand(9,21),r=sapling?rand(.13,.22):rand(.20,.56),pine=Math.random()<.75,dead=Math.random()<.08,groundY=terrainHeight(x,z),yaw=rand(0,6.28);
 treeSpots.push({x,z,r:r+.16});treeData.push({p:[x,h*.49,z],s:[r,h,r],r:[0,yaw,0],ground:groundY});
 const center=f=>vec(x+.27*r*Math.sin(f*2.7)*f,h*f,z-.23*r*Math.sin(f*3.2)*f);
 for(let j=0;j<5;j++){let a=j*1.256+rand(-.35,.35),l=r*rand(1.6,3.1),b=vec(x+Math.sin(a)*l,.03,z+Math.cos(a)*l);addWood(vec(x,.10,z),b,r*.22,groundY,true)}
 if(pine){
  let tiers=mobile?6:8;
  for(let k=0;k<tiers;k++){
   let f=.32+k/(tiers-1)*.62,base=center(f),len=h*.177*Math.pow(1-k/(tiers+.8),.72),branchCount=mobile?3:4;
   for(let j=0;j<branchCount;j++){
    let a=j*6.283/branchCount+k*2.399+rand(-.34,.34),dir=vec(Math.sin(a),0,Math.cos(a)),side=vec(dir.z,0,-dir.x),l=len*rand(.69,1.14),
       mid=base.clone().addScaledVector(dir,l*.53).add(vec(0,-l*.07,0)),tip=base.clone().addScaledVector(dir,l).add(vec(0,l*rand(-.07,.20),0)),
       thick=Math.max(.012,r*(.27-.11*f)*rand(.7,1.05));
    addWood(base,mid,thick,groundY);addWood(mid,tip,thick*.48,groundY);
    // Narrow lateral twigs fan out from the bough. Foliage follows the branch,
    // creating an open, feathery outline rather than a solid cone.
    for(let q=0;q<2;q++){
     let sg=q?-1:1,root=mid.clone().lerp(tip,.10+q*.27),end=root.clone().addScaledVector(dir,l*rand(.26,.43)).addScaledVector(side,sg*l*rand(.22,.37)).add(vec(0,l*rand(.02,.13),0));
     addWood(root,end,thick*.22,groundY);
     if(!dead){let spray=canopyInstance(root.clone().lerp(end,.10),end.clone().addScaledVector(dir,l*.12),l*.44,l*.36,groundY,0);if(spray)boughData.push(spray)}
    }
    if(!dead){let spray=canopyInstance(mid.clone().lerp(tip,.03),tip.clone().addScaledVector(dir,l*.17),l*.58,l*.42,groundY,0);if(spray)boughData.push(spray)}
   }
  }
 }else{
  // Deciduous woodland trees: several ascending forks with progressively finer offshoots.
  for(let k=0;k<(mobile?5:7);k++){
   let f=rand(.48,.79),a=k*2.399+rand(-.32,.32),dir=vec(Math.sin(a),0,Math.cos(a)),side=vec(dir.z,0,-dir.x),base=center(f),l=h*rand(.11,.22),mid=base.clone().addScaledVector(dir,l*.58).add(vec(0,l*.34,0)),tip=mid.clone().addScaledVector(dir,l*.53).add(vec(0,l*rand(.30,.64),0)),thick=r*rand(.18,.29);
   addWood(base,mid,thick,groundY);addWood(mid,tip,thick*.47,groundY);
   for(let j=0;j<3;j++){
    let root=mid.clone().lerp(tip,j*.36),s=j%2?1:-1,twig=root.clone().addScaledVector(dir,l*rand(.28,.48)).addScaledVector(side,s*l*rand(.27,.47)).add(vec(0,l*rand(.20,.42),0));
    addWood(root,twig,thick*.20,groundY);
    if(!dead){const spray=canopyInstance(root,twig.clone().add(vec(0,.22,0)),l*.64,l*.72,groundY,1);if(spray)crownData.push(spray)}
    let twigTip=twig.clone().addScaledVector(dir,l*.25).addScaledVector(side,s*l*.12).add(vec(0,l*.14,0));addWood(twig,twigTip,thick*.085,groundY);
    if(!dead&&j%2===0){let spray=canopyInstance(twig,twigTip.clone().addScaledVector(dir,l*.20),l*.52,l*.57,groundY,1);if(spray)crownData.push(spray)}
   }
  }
 }
 // A few bare low branches with delicate branching tips in flashlight range.
 for(let j=0;j<3;j++){
  let f=rand(.18,.37),a=rand(0,6.28),dir=vec(Math.sin(a),0,Math.cos(a)),side=vec(dir.z,0,-dir.x),base=center(f),l=rand(.80,2.3),m=base.clone().addScaledVector(dir,l*.52).add(vec(0,l*.08,0)),tip=m.clone().addScaledVector(dir,l*.48).add(vec(0,l*rand(.04,.23),0)),r0=r*rand(.13,.21);
  addWood(base,m,r0,groundY);addWood(m,tip,r0*.44,groundY);for(let k=0;k<2;k++){let from=m.clone().lerp(tip,k*.35),end=from.clone().addScaledVector(side,(k?1:-1)*l*.27).addScaledVector(dir,l*.22).add(vec(0,l*.18,0));addWood(from,end,r0*.14,groundY)}
 }
}
batchedCells(trunkGeometry(),bark,treeData,16,"trunk");batchedCells(new T.CylinderGeometry(.22,1,1,5),bark2,rootData,12,"roots");
// Chunk branches too: thin twig meshes outside the visible fog do not need to be drawn.
const branchSectors=[],branchGeo=new T.CylinderGeometry(.18,1,1,mobile?5:7),branchCells=new Map();
for(const d of branchData){let x=Math.floor(d.p[0]/15),z=Math.floor(d.p[2]/15),k=x+','+z;if(!branchCells.has(k))branchCells.set(k,{x:(x+.5)*15,z:(z+.5)*15,items:[]});branchCells.get(k).items.push(d)}
for(const c of branchCells.values()){let m=inst(branchGeo,bark2,c.items),major=inst(new T.CylinderGeometry(.22,1,1,3),bark2,c.items.filter(d=>d.s[0]>.035));m.computeBoundingSphere();major.computeBoundingSphere();branchSectors.push({x:c.x,z:c.z,mesh:m,major})}
// Needles and leaves are thin triangulated blades, arranged around little stems.
const canopyMat=windMaterial({color:0xffffff,vertexColors:true,roughness:.84,side:T.DoubleSide},'canopy');const distantFoliageMat=new T.MeshLambertMaterial({color:0xffffff,vertexColors:true,side:T.DoubleSide});
function canopyGeo(fine,deciduous=false,far=false){
 const p=[],c=[],idx=[];
 const blade=(root,tip,width,color,fold=.01)=>{let dir=tip.clone().sub(root).normalize(),side=vec(dir.z,rand(-.16,.16),-dir.x).normalize().multiplyScalar(width),mid=root.clone().lerp(tip,.47),i=p.length/3;
 if(!deciduous){for(const pt of [root,mid.clone().add(side),tip,mid.clone().sub(side)])p.push(...pt.toArray());for(const f of [.72,.89,1.08,.82])c.push(color[0]*f,color[1]*f,color[2]*f);idx.push(i,i+1,i+2,i,i+2,i+3)}
 else{for(const pt of [root,mid.clone().add(side),tip,mid.clone().sub(side),mid.clone().add(vec(0,fold,0))])p.push(...pt.toArray());for(const f of [.70,.86,1.08,.80,1.0])c.push(color[0]*f,color[1]*f,color[2]*f);idx.push(i,i+1,i+4,i+1,i+2,i+4,i+2,i+3,i+4,i+3,i,i+4)}
 }
 if(deciduous){
  let n=far?5:fine?29:11;for(let i=0;i<n;i++){let t=(i+.5)/n,a=i*2.399,scale=Math.sin(Math.PI*t)**.62,root=vec(Math.cos(a)*.30*scale,Math.sin(a)*.25*scale,t-.5),tip=root.clone().add(vec(Math.cos(a)*rand(.09,.20),rand(-.035,.085),rand(.09,.16))),f=rand(.74,1.3);blade(root,tip,rand(.027,.060),[.070*f,.177*f,.046*f],.012);}
 }else{
  let sprays=far?2:fine?7:4,needles=far?1:fine?6:3;
  for(let i=0;i<sprays;i++)for(let d of [-1,1]){let t=(i+.72)/sprays,span=.46*Math.sin(Math.PI*t)**.65,root=vec(0,0,t-.5),end=vec(d*span,.035*Math.sin(i*1.8),t-.5+.20*(1-t)),dir=end.clone().sub(root),length=dir.length();dir.normalize();let normal=vec(dir.z,0,-dir.x);
   for(let j=0;j<needles;j++)for(let side of [-1,1]){let u=(j+.5)/needles,base=root.clone().lerp(end,u),tip=base.clone().addScaledVector(normal,side*(.08+.035*Math.sin(j*2.4))*Math.sin(Math.PI*(.13+.70*u))).addScaledVector(dir,.075).add(vec(0,(j%2?.035:-.024),0));let f=rand(.82,1.15);blade(base,tip,fine?.009:.016,[.041*f,.123*f,.052*f],.005)}
  }
  for(let j=0;j<(far?3:fine?15:7);j++){let t=j/(far?3:fine?15:7),a=j*2.399,root=vec(0,0,t-.5),end=vec(.10*Math.cos(a),.08*Math.sin(a),t-.5+.10);blade(root,end,fine?.008:.015,[.055,.145,.059],.004)}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();return g
}
const canopyHigh=[canopyGeo(true,false),canopyGeo(true,true)],canopyLow=[canopyGeo(false,false),canopyGeo(false,true)],canopyFar=[canopyGeo(false,false,true),canopyGeo(false,true,true)];
function makeCanopySectors(data){let map=new Map(),sz=12;for(const d of data){let x=Math.floor(d.p[0]/sz),z=Math.floor(d.p[2]/sz),key=x+','+z+','+d.variant;if(!map.has(key))map.set(key,{x:(x+.5)*sz,z:(z+.5)*sz,kind:d.variant,items:[]});map.get(key).items.push(d)}for(const c of map.values()){let high=inst(canopyHigh[c.kind],canopyMat,c.items),low=inst(canopyLow[c.kind],canopyMat,c.items),far=inst(canopyFar[c.kind],distantFoliageMat,c.items.filter((d,i)=>i%2===0).map(d=>({...d,s:[d.s[0]*1.23,d.s[1]*1.18,d.s[2]]})));for(const m of [high,low,far]){m.visible=false;m.computeBoundingSphere()}canopySectors.push({x:c.x,z:c.z,y:c.items.reduce((n,d)=>n+d.p[1]+(d.ground||0),0)/c.items.length,high,low,far,count:c.items.length})}}
makeCanopySectors([...boughData,...crownData]);
let rocks=[],shrubs=[];for(let i=0;i<200;i++){let x=rand(-46,46),z=rand(-46,46);if(nearReserved(x,z,1.5))continue;let r=rand(.35,1.2);if(Math.random()<.28){rocks.push({p:[x,r*.45,z],s:[r,r*.6,r*.8],r:[0,rand(0,6),0]});if(r>.85)hideSpots.push({x,z,r:r+.65})}else{shrubs.push({p:[x,.45,z],s:[r,r*.7,r],r:[0,rand(0,6),0]});if(r>.75)hideSpots.push({x,z,r:r+.5})}}batchedCells(organic(new T.IcosahedronGeometry(1,2),.20),rockMat,rocks,12,"rocks");// Replace solid green shrub blobs with open, branchy undergrowth.
function shrubGeo(){let p=[],c=[],ix=[];let leaf=(root,tip,w)=>{let dir=tip.clone().sub(root).normalize(),side=vec(dir.z,0,-dir.x).normalize().multiplyScalar(w),mid=root.clone().lerp(tip,.47),base=p.length/3;for(const q of [root,mid.clone().add(side),tip,mid.clone().sub(side),mid.clone().add(vec(0,.028,0))])p.push(...q.toArray());c.push(.055,.12,.034,.05,.13,.036,.10,.20,.06,.05,.13,.036,.11,.20,.055);ix.push(base,base+1,base+4,base+1,base+2,base+4,base+2,base+3,base+4,base+3,base,base+4)};for(let k=0;k<14;k++){let a=k*2.399,dir=vec(Math.sin(a),0,Math.cos(a)),side=vec(dir.z,0,-dir.x),len=rand(.45,.90),h=rand(.3,.65);for(let j=0;j<7;j++){let t=(j+1)/8,root=dir.clone().multiplyScalar(len*t).add(vec(0,-.40+h*t,0));for(let d of [-1,1]){let tip=root.clone().addScaledVector(side,d*rand(.12,.23)).addScaledVector(dir,.14).add(vec(0,rand(.06,.15),0));leaf(root,tip,rand(.043,.076))}}}let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);g.computeVertexNormals();return g}
const shrubMat=windMaterial({color:0xffffff,vertexColors:true,side:T.DoubleSide,roughness:.78},'shrub');
batchedCells(shrubGeo(),shrubMat,shrubs,12,"shrubs");
for(let i=0;i<156;i++){let x=i===0?0:rand(-42,42),z=i===0?33.7:rand(-42,42);if(i!==0&&(nearReserved(x,z,1.3)||treeSpots.some(p=>Math.hypot(p.x-x,p.z-z)<p.r+.2)))continue;let a=rand(0,6.28),l=rand(.6,1.35);let g=new T.Group();g.position.set(x,terrainHeight(x,z)+.06,z);g.rotation.y=a;scene.add(g);segment(g,twigMat,vec(-l/2,0,0),vec(l/2,.02,.04),.044,.025);segment(g,twigMat,vec(.08,.02,0),vec(.36,.02,.26),.035,.018);segment(g,twigMat,vec(-.15,.01,0),vec(-.36,.02,-.18),.025,.013);twigSpots.push({x,z,r:l*.55,used:false,obj:g})}
// Ground detail is batched, so dense foliage stays playable on mobile.
const fernMat=windMaterial({color:0xffffff,vertexColors:true,roughness:.72,side:T.DoubleSide},'fern'),grassMat=windMaterial({color:0xffffff,vertexColors:true,roughness:.91,side:T.DoubleSide},'grass'),litterMat=new T.MeshStandardMaterial({color:0x785c42,roughness:1,side:T.DoubleSide}),mossMat=mat(0x586e4d),fungusMat=mat(0xad8962),stemMat=mat(0xaab19a);
// Feathered, fully meshed woodland fern fronds. Individual curved pinnae have a
// raised central vein, serrated blade edges and subtle tip/underside colour.
function foliageGeo(detail=true,variant=0,far=false){
 const pos=[],colors=[],idx=[];
 const add=(p,c)=>{let n=pos.length/3;pos.push(...p.toArray());colors.push(...c);return n};
 const shade=(x,g=.145,b=.055)=>[x,g,b];
 const fronds=far?5:variant?7:8,pairs=far?3:detail?(mobile?12:17):6,rows=detail?4:2;
 for(let k=0;k<fronds;k++){
  let a=k*2.399+Math.sin(k*1.7)*.21+variant*.41,dir=vec(Math.sin(a),0,Math.cos(a)),side=vec(dir.z,0,-dir.x),
  reach=(variant?1.08:1.16)*(.76+.23*Math.sin(k*2.2+variant+1)),height=(variant?.84:.70)*(.72+.27*Math.cos(k*1.7+.7)),
  sway=.11*Math.sin(k*2.9+variant);
  const point=t=>dir.clone().multiplyScalar(reach*Math.pow(t,1.25)).addScaledVector(side,sway*Math.sin(Math.PI*t)).add(vec(0,.015+height*Math.sin(t*2.26)*(.90+.10*t),0));
  // Slender spine ribbon, pale central rachis visible under the flashlight.
  for(let j=0;j<pairs+1;j++){let t=j/(pairs+1),t2=(j+1)/(pairs+1),c=point(t),d=point(t2),w=.010*(1-.82*t),w2=.010*(1-.82*t2),col=shade(.165,.23,.074);let v=add(c.clone().addScaledVector(side,w),col);add(c.clone().addScaledVector(side,-w),col);add(d.clone().addScaledVector(side,w2),col);add(d.clone().addScaledVector(side,-w2),col);idx.push(v,v+1,v+2,v+2,v+1,v+3)}
  for(let j=0;j<pairs;j++)for(let sign of [-1,1]){
   let t=.12+.83*(j+(sign>0?.22:0))/pairs;
   let root=point(t),maxWidth=(variant?.30:.255)*Math.pow(Math.sin(Math.PI*t),.78)*(1-.25*t),span=maxWidth*(.85+.15*Math.sin(j*5.6+k));
   let wing=side.clone().multiplyScalar(sign*span).addScaledVector(dir,span*(variant?.43:.57));
   let along=wing.clone().normalize(),across=vec(-along.z,0,along.x);
   let leafLength=wing.length(),baseWidth=span*(variant?.23:.18);
   const vv=[];
   for(let q=0;q<=rows;q++){
    let u=q/rows,swell=Math.pow(Math.sin(Math.PI*u),.83),edge=detail?(q%2===0?.77:1):1;
    let mid=root.clone().addScaledVector(wing,u).add(vec(0,.033*Math.sin(Math.PI*u)-.041*u*u,0));let w=baseWidth*swell*edge;
    let light=.87+.20*u+.09*Math.sin(k*4+j*.61),m=shade(.087*light,.235*light,.057*light),outer=shade(.045*light,.134*light,.036*light);
    let center=add(mid.clone().add(vec(0,.010*swell,0)),m),left=add(mid.clone().addScaledVector(across,w).add(vec(0,-.009*swell,0)),outer),right=add(mid.clone().addScaledVector(across,-w).add(vec(0,-.009*swell,0)),outer);vv.push([center,left,right])
   }
   for(let q=0;q<rows;q++){let [a,b,c]=vv[q],[d,e,f]=vv[q+1];idx.push(a,b,d,b,e,d,a,d,c,c,d,f)}
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();return g
}
function grassGeo(){
 const pos=[],colors=[],idx=[],bladeCount=mobile?8:11;
 for(let k=0;k<bladeCount;k++){let a=k*2.4,dir=vec(Math.sin(a),0,Math.cos(a)),side=vec(dir.z,0,-dir.x),h=rand(.26,.70),bend=rand(.12,.30),w=rand(.008,.024),start=dir.clone().multiplyScalar(rand(.015,.12)),base=pos.length/3;
  for(let i=0;i<=4;i++){let t=i/4,p=start.clone().addScaledVector(dir,bend*t*t).add(vec(0,h*t,0)),ww=w*(1-t*.96);for(let sign of [-1,1]){pos.push(...p.clone().addScaledVector(side,sign*ww).toArray());let f=.65+.55*t;colors.push(.099*f,.16*f,.049*f)}if(i<4){let j=base+i*2;idx.push(j,j+1,j+2,j+1,j+3,j+2)}}}
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();return g
}
// Chunked high/low detail fern beds keep fine leaflet geometry local to the player.
const fernSectors=[],fernHigh=[foliageGeo(true,0),foliageGeo(true,1)],fernLow=[foliageGeo(false,0),foliageGeo(false,1)],fernFar=[foliageGeo(false,0,true),foliageGeo(false,1,true)];
function makeFernBeds(data){let cells=new Map(),size=9;for(const d of data){let ix=Math.floor(d.p[0]/size),iz=Math.floor(d.p[2]/size),v=d.variant||0,key=ix+','+iz+','+v;if(!cells.has(key))cells.set(key,{x:(ix+.5)*size,z:(iz+.5)*size,v,data:[]});cells.get(key).data.push(d)}for(const c of cells.values()){let high=inst(fernHigh[c.v],fernMat,c.data),low=inst(fernLow[c.v],fernMat,c.data),far=inst(fernFar[c.v],distantFoliageMat,c.data);for(const m of [high,low,far]){m.visible=false;m.computeBoundingSphere()}fernSectors.push({x:c.x,z:c.z,high,low,far,count:c.data.length})}}
let foliageTimer=0;
function updateFoliage(dt,view){
 foliageTimer-=dt;if(foliageTimer>0)return;foliageTimer=.15;
 const q=QUALITY_PROFILES[quality],x=view.position.x,z=view.position.z;
 const d=c=>Math.hypot(x-c.x,z-c.z);
 const choose=(c,near,mid,far,isCanopy=false)=>{let r=isCanopy?Math.hypot(d(c),c.y-view.position.y):d(c);c.high.visible=r<near;c.low.visible=r>=near&&r<mid;c.far.visible=r>=mid&&r<far};
 for(const c of fernSectors)choose(c,q.fernNear,q.fernMid,q.fernFar);
 for(const c of canopySectors)choose(c,q.canopyNear,q.canopyMid,q.canopyFar,true);
 for(const c of branchSectors){let r=d(c);c.mesh.visible=r<q.branchNear;c.major.visible=r>=q.branchNear&&r<q.branchFar}
 for(const c of groundSectors){let r=d(c),lim=c.group==='trunk'?(quality===0?35:quality===1?43:55):c.group==='roots'?(quality===0?20:30):c.group==='grass'?q.grass:c.group==='litter'?q.litter:33;c.mesh.visible=r<lim+c.r}
 for(const t of twigSpots)t.obj.visible=!t.used&&d(t)<(quality===0?16:24);
 for(const h of herbSpots)h.g.visible=!h.taken&&d(h)<(quality===0?16:24);
 for(const k of kittens)k.g.visible=!k.rescued&&state!=='dead'&&d(k)<30;

 // Swapping visible meshes costs less than rendering every fern and needle in the fog.
}
let shadowClock=0,shadowX=Infinity,shadowZ=Infinity;
function updateShadow(dt,view){if(quality===0)return;shadowClock-=dt;const q=QUALITY_PROFILES[quality];if(shadowClock>0)return;shadowClock=q.shadowRate;let x=Math.round(view.position.x/7)*7,z=Math.round(view.position.z/7)*7;if(x!==shadowX||z!==shadowZ){shadowX=x;shadowZ=z;moonLight.position.set(x-18,32,z-30);moonLight.target.position.set(x,0,z);moonLight.target.updateMatrixWorld()}moonLight.shadow.needsUpdate=true}
let fern=[],grass=[],litter=[],logs=[],logEnds=[],moss=[],caps=[],stems=[];
function putFern(x,z,scale=rand(.48,1.15),variant=Math.random()<.46?1:0){
 if(Math.abs(x)>48||Math.abs(z)>48||nearReserved(x,z,.85)||treeSpots.some(t=>dist(t,{x,z})<t.r+.12))return;
 if(fern.some(f=>Math.hypot(f.p[0]-x,f.p[2]-z)<.28))return;
 const tint=rand(.75,1.1);fern.push({p:[x,.025,z],s:[scale,scale*rand(.85,1.2),scale],r:[0,rand(0,6.28),0],c:[tint*rand(.95,1.13),tint,tint*rand(.76,.96)],variant});
 if(scale>.89)hideSpots.push({x,z,r:scale+.20})
}
for(let i=0;i<570;i++)putFern(rand(-47,47),rand(-47,47));
for(let i=0;i<250;i++){
 let t=treeSpots[(i*13+9)%treeSpots.length],a=rand(0,6.28),r=t.r+rand(.35,1.3);
 let x=t.x+Math.sin(a)*r,z=t.z+Math.cos(a)*r;
 for(let j=0;j<3;j++)putFern(x+rand(-.62,.62),z+rand(-.62,.62),rand(.58,1.15))
}
for(const rock of rocks){let x=rock.p[0],z=rock.p[2],r=rock.s[0];for(let i=0;i<3;i++){let a=rand(0,6.28);putFern(x+Math.sin(a)*(r+.45),z+Math.cos(a)*(r+.35),rand(.65,1.32),1)}}
// Frame the first woodland trail with recognisable fern beds, without blocking spawn.
for(let j=0;j<12;j++)for(let side of [-1,1])putFern(side*rand(2.6,4.8),32-j*1.1,rand(.75,1.28),j%2);
for(let i=0;i<3400;i++){let x=rand(-48,48),z=rand(-48,48);if(nearReserved(x,z,.6))continue;let r=rand(.42,1.1);grass.push({p:[x,.01,z],s:[r,r,r],r:[0,rand(0,6.28),0]})}
for(let i=0;i<7200;i++){let x=rand(-48,48),z=rand(-48,48),r=rand(.055,.19);litter.push({p:[x,.024,z],s:[r,r*rand(.4,.8),1],r:[-Math.PI/2,0,rand(0,6.28)]})}
for(let i=0;i<80;i++){let x=rand(-43,43),z=rand(-43,43);if(nearReserved(x,z,2))continue;let a=rand(0,6.28),l=rand(1.4,4.5),r=rand(.16,.36),p=vec(x-Math.sin(a)*l/2,r,z-Math.cos(a)*l/2),q=vec(x+Math.sin(a)*l/2,r*.85,z+Math.cos(a)*l/2);logs.push(limbInstance(p,q,r,r));logEnds.push({p:p.toArray(),s:[r*.87,r*.035,r*.87],q:new T.Quaternion().setFromUnitVectors(vec(0,1,0),q.clone().sub(p).normalize())});logEnds.push({p:q.toArray(),s:[r*.87,r*.035,r*.87],q:new T.Quaternion().setFromUnitVectors(vec(0,1,0),q.clone().sub(p).normalize())});for(let k=0;k<4;k++){let f=rand(0,1),mp=p.clone().lerp(q,f);mp.y+=r*.7;moss.push({p:mp.toArray(),s:[r*.95,r*.25,r*.9],r:[0,a,0]})}}
for(let i=0;i<180;i++){let x=rand(-43,43),z=rand(-43,43);if(nearReserved(x,z,.9))continue;for(let j=0;j<3;j++){let xx=x+rand(-.3,.3),zz=z+rand(-.3,.3),h=rand(.09,.29),r=rand(.065,.14);stems.push({p:[xx,h/2,zz],s:[.026,h,.026]});caps.push({p:[xx,h,zz],s:[r,r*.38,r]})}}
for(const l of logs){let x=l.p[0],z=l.p[2];for(let i=0;i<3;i++)putFern(x+rand(-1.3,1.3),z+rand(-1.3,1.3),rand(.52,1.0));}
makeFernBeds(fern);batchedCells(grassGeo(),grassMat,grass,12,"grass");batchedCells(new T.CircleGeometry(1,5),litterMat,litter,12,"litter");batchedCells(cyl,bark2,logs,12,"logs");batchedCells(cyl,wood,logEnds,12,"logs");batchedCells(lowSphere,mossMat,moss,12,"litter");batchedCells(cyl,stemMat,stems,10,"litter");batchedCells(new T.SphereGeometry(1,9,5),fungusMat,caps,10,"litter");
// Weathered woodland boundary: slanted posts, broken rails and lichen.
for(let j=0;j<11;j++){let x=6.6+Math.sin(j*.65)*1.1,z=28-j*2.16,y=terrainHeight(x,z);let post=mesh(box,bark2,scene,x,y+.62,z,.15,1.35,.17);post.rotation.z=Math.sin(j*2.9)*.14;post.rotation.x=Math.cos(j*2)*.09;post.castShadow=true;if(j<10&&j%4!==2){let nz=z-2.16,nx=6.6+Math.sin((j+1)*.65)*1.1;let rail=segment(scene,wood,vec(x,y+.81,z),vec(nx,terrainHeight(nx,nz)+.62,nz),.062,.05);rail.castShadow=true}}
for(let j=0;j<16;j++){let x=rand(-43,43),z=rand(-43,43);if(nearReserved(x,z,3))continue;for(let k=0;k<3;k++){let xx=x+rand(-1.1,1.1),zz=z+rand(-1.1,1.1),r=rand(.6,1.5),b=mesh(lowSphere,rockMat,scene,xx,terrainHeight(xx,zz)+r*.34,zz,r,r*.60,r*.87);b.rotation.y=rand(0,6);b.castShadow=true;b.receiveShadow=true}}
function buildKitten(x,z,index){let g=new T.Group();g.position.set(x,terrainHeight(x,z)+.05,z);scene.add(g);ell(g,catMat,0,.29,0,.21,.25,.34);ell(g,catMat,0,.49,.24,.23,.22,.20);for(let side of [-1,1]){let e=mesh(cone,catMat,g,side*.14,.72,.23,.11,.24,.095);e.rotation.z=-side*.13;let ie=mesh(cone,innerEar,g,side*.14,.72,.285,.055,.12,.04);ie.rotation.z=-side*.13;ell(g,eyeMat,side*.088,.52,.407,.042,.044,.02);ell(g,blackEye,side*.088,.52,.424,.013,.027,.01);ell(g,catMat,side*.12,.12,.16,.085,.16,.085);ell(g,catMat,side*.12,.11,-.19,.09,.14,.11)}ell(g,innerEar,0,.45,.432,.045,.027,.02);let tail=segment(g,catMat,vec(0,.24,-.27),vec(0,.45,-.6),.075,.035);let marker=mesh(new T.RingGeometry(.33,.36,24),new T.MeshBasicMaterial({color:0xdbd7a0,transparent:true,opacity:.35,side:T.DoubleSide}),g,0,.005,0);marker.rotation.x=-Math.PI/2;g.rotation.y=rand(0,6.28);return {g,x,z,rescued:false,index,tail,marker}}
const kittens=catSpots.map(([x,z],i)=>buildKitten(x,z,i));const kittenGlow=new T.PointLight(0xc6bd8e,0,3.4,2);scene.add(kittenGlow);function updateKittenGlow(view){let closest=null,d=Infinity;for(const k of kittens){if(k.rescued)continue;let r=dist(k,view.position);if(r<d){closest=k;d=r}}kittenGlow.intensity=closest&&d<12?.45:0;if(closest)kittenGlow.position.copy(closest.g.position).add(vec(0,.7,.2))}
// Original escape gate and safe lantern.
const gate=new T.Group();gate.position.copy(exitPos);gate.position.y=terrainHeight(exitPos.x,exitPos.z);scene.add(gate);for(let side of [-1,1]){mesh(box,wood,gate,side*2,1.8,0,.26,3.6,.27);mesh(box,wood,gate,side*2,3.62,0,.38,.28,.38);let lamp=mesh(box,new T.MeshBasicMaterial({color:0xd8b569}),gate,side*1.98,2.72,0,.30,.36,.3);}mesh(box,wood,gate,0,3.36,0,4.2,.25,.27);for(let i=-2;i<=2;i++)mesh(box,wood,gate,i*.8,1,0,.09,2,.11);
const safeLight=new T.PointLight(0xbca77b,8,8);safeLight.position.set(0,1.6+terrainHeight(0,37),37);scene.add(safeLight);function updateLocalLantern(view){let exit=dist(view.position,exitPos)<dist(view.position,startPos);safeLight.position.set(0,(exit?2.7:1.6)+terrainHeight(0,exit?-42:37),exit?-41:37);safeLight.intensity=exit?20:8;safeLight.color.set(exit?0xdfad58:0xbca77b)}mesh(box,wood,scene,1.3,.3,37,.7,.6,.6);mesh(box,new T.MeshBasicMaterial({color:0xc7bd85}),scene,1.3,.85,37,.22,.4,.22);
// Articulated original creature. A pelvis pivot carries a low, forward-pitched mass.
const enemy=new T.Group(), hips=new T.Group(), torso=new T.Group(), head=new T.Group();enemy.add(hips);enemy.add(torso);torso.add(head);scene.add(enemy);const EILEEN_SCALE=.72;enemy.scale.setScalar(EILEEN_SCALE);enemy.position.set(0,0,-15);
function foldedBodyGeometry(){
 let verts=[],uvs=[],ids=[],rings=64,steps=72;
 // Continuous silhouette: the underside hangs in thick irregular folds, rather than separate balls.
 for(let i=0;i<=rings;i++){let u=i/rings,y=-.40+u*2.05;
  let base=Math.pow(Math.max(.0001,Math.sin(Math.PI*u)),.56),rx=base*(1.04+.20*Math.sin(u*Math.PI*.85)),rz=base*(.97+.13*Math.sin(u*Math.PI));
  for(let j=0;j<=steps;j++){let t=j/steps*Math.PI*2,x=Math.cos(t),z=Math.sin(t),front=Math.max(0,z),side=Math.abs(x);
   let fold=.064*Math.sin(y*25+2.6*Math.sin(t*2)+Math.cos(t)*.75)*Math.pow(Math.max(0,1-u),.5)*(.55+.45*front);
   let wave=.028*Math.sin(t*5+u*11)+.012*Math.sin(t*13-u*24);
   let sag=.13*Math.pow(Math.max(0,z),3)*Math.sin(u*Math.PI);
   verts.push(x*(rx+fold+wave)*(.98+.06*Math.sin(t+u*5)),y-sag,z*(rz+fold+wave)+.09*Math.sin(u*Math.PI));uvs.push(j/steps,u);
  }
 }
 for(let i=0;i<rings;i++)for(let j=0;j<steps;j++){let a=i*(steps+1)+j,b=a+steps+1;ids.push(a,b,a+1,a+1,b,b+1)}
 // outward normals: reverse winding if necessary
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));g.setIndex(ids);g.computeVertexNormals();return g;
}
const bodyMass=mesh(foldedBodyGeometry(),skin,torso);
const backFold=ell(torso,skin2,0,.58,-.76,.84,.49,.28);backFold.rotation.x=-.10;
for(let d of [-1,1]){let mound=ell(torso,skin,d*.54,.94,.56,.59,.45,.55);mound.rotation.z=d*.22;ell(torso,skin,d*.75,1.28,-.05,.39,.38,.42)}
// Unbroken neck joins the low head to the shoulder mass.
ell(torso,skin,.02,1.42,.41,.45,.51,.43);
skin.roughness=.69;skin2.roughness=.75;
head.position.set(.04,1.91,.34);ell(head,skin,0,.18,.04,.51,.66,.53);ell(head,skin,0,.07,.39,.38,.44,.19);ell(head,skin,.03,-.19,.46,.36,.20,.17);ell(head,skinDark,.03,-.16,.58,.30,.18,.065);ell(head,tongueMat,.04,-.26,.67,.105,.06,.23);for(let i=0;i<7;i++){let x=(i-3)*.067;let t=mesh(cone,teeth,head,x,-.06,.62,.028,.105,.027);t.rotation.z=Math.PI;mesh(cone,teeth,head,x,-.30,.63,.026,.08,.027)}for(let side of [-1,1]){ell(head,skin2,side*.20,.27,.45,.18,.12,.09);ell(head,blackEye,side*.18,.245,.52,.092,.067,.06);ell(head,skin,side*.49,.13,.01,.09,.17,.07);ell(head,skin,side*.27,.02,.34,.19,.23,.16)}ell(head,skin,.015,.10,.56,.10,.10,.17);const cap=mesh(new T.SphereGeometry(1,35,20,0,Math.PI*2,0,Math.PI*.43),hair,head,0,.31,-.035,.49,.59,.48);cap.rotation.x=-.08;
for(let i=0;i<19;i++){let a=i/19*Math.PI*2,rr=rand(.84,1);let tuft=ell(head,i%5===0?greyHair:hair,Math.cos(a)*.42*rr,.49+Math.sin(a*2)*.04,Math.sin(a)*.42*rr,.065,.11,.12);tuft.rotation.z=Math.sin(a)*.5}

const legacyBodyDetails=torso.children.filter(o=>o.isMesh&&o!==bodyMass);
function limbParts(parent,r1,r2,skinM){const upper=mesh(new T.CylinderGeometry(r2,r1,1,9),skinM,parent);const lower=mesh(new T.CylinderGeometry(r2*.72,r2,1,9),skinM,parent);const joint=ell(parent,skinM,0,0,0,r2,r2,r2);const hand=ell(parent,skinM,0,0,0,r2*.88,r2*.64,r2*1.6);return {upper,lower,joint,hand, fingers:[]}}
function fleshSegment(parent,radiusA,radiusB,material){
 let path=[];for(let i=0;i<=18;i++){let u=i/18,rr=(radiusA*(1-u)+radiusB*u)*(.70+.34*Math.sin(Math.PI*u))*(1+.035*Math.sin(u*21));path.push(new T.Vector2(rr,u-.5))}
 return mesh(new T.LatheGeometry(path,24),material,parent)
}
function creatureLimb(parent,r1,r2,material){let upper=fleshSegment(parent,r1,r2,material),lower=fleshSegment(parent,r2,r2*.65,material),joint=ell(parent,material,0,0,0,r2*.91,r2*.93,r2*.9),hand=ell(parent,material,0,0,0,r2*.95,r2*.63,r2*1.55);return {upper,lower,joint,hand,fingers:[]}}
const arms=[creatureLimb(torso,.26,.19,skin),creatureLimb(torso,.28,.18,skin)],legs=[creatureLimb(hips,.41,.29,skin2),creatureLimb(hips,.43,.29,skin2)];enemy.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
for(const a of arms)for(let i=0;i<4;i++)a.fingers.push(mesh(new T.CylinderGeometry(.024,.039,1,6),skin2,torso));
function poseLimb(o,a,b,c,foot=false){setSeg(o.upper,a,b);setSeg(o.lower,b,c);o.joint.position.copy(b);o.hand.position.copy(c);o.hand.rotation.x=foot?0:.5; if(foot)o.hand.scale.set(.25,.15,.40);else for(let i=0;i<o.fingers.length;i++){let p=c.clone().add(vec((i-1.5)*.05,0,.01));setSeg(o.fingers[i],p,p.clone().add(vec(.01,-.15,-.09)))}} 
let originalSkinColors=null,continuousSkin=null,continuousDrivers=[],continuousPose=[],continuousRest=[],continuousNormals=[],restPosition,restNormal,skinIndex,skinWeight,skinClock=1;
const inverseEnemyMatrix=new T.Matrix4();
function driverFor(name){
 if(name==='body')return bodyMass;if(name==='head')return head;
 const m=/^(arm|leg)([01])(upper|lower|hand|finger([0-3]))$/.exec(name);if(!m)return null;
 let limb=(m[1]==='arm'?arms:legs)[Number(m[2])];return m[3].startsWith('finger')?limb.fingers[Number(m[4])]:limb[m[3]];
}
let unifiedJawWeights=null,unifiedJawStart=0,unifiedJawSide=0,unifiedJawDelta=vec();
async function bindContinuousSkin(flesh,faceMaterial){
 const res=await fetch('./eileen-unified.bin?v=unified1');if(!res.ok)throw Error('Continuous shell unavailable');
 const buffer=await res.arrayBuffer(),length=new DataView(buffer).getUint32(0,true),header=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length))),start=4+length;
 const get=name=>{const f=header.fields[name],t=f.type==='H'?Uint16Array:f.type==='I'?Uint32Array:Float32Array;return new t(buffer,start+f.offset,f.length)};
 restPosition=get('position');restNormal=get('normal');skinIndex=get('skinIndex');skinWeight=get('skinWeight');unifiedJawWeights=get('jawWeight');
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(new Float32Array(restPosition),3).setUsage(T.DynamicDrawUsage));geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(restNormal),3).setUsage(T.DynamicDrawUsage));geo.setAttribute('color',new T.BufferAttribute(get('color'),3));geo.setIndex(new T.BufferAttribute(get('index'),1));geo.setAttribute('uv',new T.BufferAttribute(get('uv'),2));geo.addGroup(0,header.faceStart,0);geo.addGroup(header.faceStart,geo.index.count-header.faceStart,1);geo.userData.texturedStart=header.faceStart;originalSkinColors=new Float32Array(geo.attributes.color.array);geo.computeBoundingSphere();
 continuousDrivers=header.drivers.map(d=>driverFor(d.name));if(continuousDrivers.some(d=>!d))throw Error('Missing shell pose driver');
 continuousRest=header.drivers.map(d=>new T.Matrix4().fromArray(d.matrix).invert());continuousPose=header.drivers.map(()=>new T.Matrix4());continuousNormals=header.drivers.map(()=>new T.Matrix3());
 const shell=new T.Mesh(geo,[flesh,faceMaterial]);shell.name='Eileen unified continuous skin';shell.castShadow=false;shell.receiveShadow=false;shell.frustumCulled=false;enemy.add(shell);continuousSkin=shell;
 bodyMass.visible=false;
 for(const a of [...arms,...legs])for(const m of [a.upper,a.lower,a.joint,a.hand,...a.fingers])m.visible=false;
 enemy.userData.continuousSkin=true;enemy.userData.cpuSkin=true;syncContinuousRig(1);
}
function syncContinuousRig(dt=1,near=false){
 if(!continuousSkin)return;skinClock+=dt;if((mobile&&skinClock<1/24)||(!near&&skinClock<1/30))return;skinClock=0;
 enemy.updateMatrixWorld(true);inverseEnemyMatrix.copy(enemy.matrixWorld).invert();
 for(let i=0;i<continuousDrivers.length;i++){
  continuousPose[i].multiplyMatrices(inverseEnemyMatrix,continuousDrivers[i].matrixWorld).multiply(continuousRest[i]);
  continuousNormals[i].getNormalMatrix(continuousPose[i]);
 }
 unifiedJawDelta.set(unifiedJawSide,-.060*unifiedJawStart,.016*unifiedJawStart);unifiedJawDelta.applyMatrix3(new T.Matrix3().setFromMatrix4(inverseEnemyMatrix.clone().multiply(continuousDrivers[1].matrixWorld)));
 const pa=continuousSkin.geometry.attributes.position,na=continuousSkin.geometry.attributes.normal,p=pa.array,n=na.array;
 for(let i=0,j=0;i<p.length;i+=3,j+=4){
  const x=restPosition[i],y=restPosition[i+1],z=restPosition[i+2],nx=restNormal[i],ny=restNormal[i+1],nz=restNormal[i+2];
  let a=0,b=0,c=0,d=0,e=0,f=0,total=0;
  for(let k=j;k<j+4;k++){const w=skinWeight[k];if(w<=0)continue;const q=continuousPose[skinIndex[k]].elements,r=continuousNormals[skinIndex[k]].elements;
   a+=w*(q[0]*x+q[4]*y+q[8]*z+q[12]);b+=w*(q[1]*x+q[5]*y+q[9]*z+q[13]);c+=w*(q[2]*x+q[6]*y+q[10]*z+q[14]);
   d+=w*(r[0]*nx+r[3]*ny+r[6]*nz);e+=w*(r[1]*nx+r[4]*ny+r[7]*nz);f+=w*(r[2]*nx+r[5]*ny+r[8]*nz);total+=w;
  }
  const inv=1/(total||1),len=1/(Math.sqrt(d*d+e*e+f*f)||1);const jaw=unifiedJawWeights?.[i/3]||0;p[i]=(total?a*inv:x)+jaw*unifiedJawDelta.x;p[i+1]=(total?b*inv:y)+jaw*unifiedJawDelta.y;p[i+2]=(total?c*inv:z)+jaw*unifiedJawDelta.z;n[i]=d*len;n[i+1]=e*len;n[i+2]=f*len;
 }
 // The snag is a local deformation of the same rendered skin, not a second floating ribbon.
 if(snagEffect)deformSnagPatch(p,n);
 pa.needsUpdate=true;na.needsUpdate=true;
}
// Alpha 20: original replacement art. No vertices from the previous shell or head are loaded.
let newFace=null,jawBase=null,jawWeights=null,jawTick=0;
function animateNewJaw(dt,t,chase){
 unifiedJawStart=chase?.5+.5*Math.sin(t*33+1.4*Math.sin(t*7)):.12;unifiedJawSide=.012*Math.sin(t*21);if(!newFace||!jawBase)return;jawTick+=dt;if(jawTick<1/30)return;jawTick=0;
 const a=newFace.geometry.attributes.position,p=a.array,gnash=chase?.5+.5*Math.sin(t*33+1.4*Math.sin(t*7)):.12,side=.012*Math.sin(t*21);
 for(let i=0;i<a.count;i++){const w=jawWeights[i];if(w<=0)continue;const j=i*3;p[j]=jawBase[j]+w*side;p[j+1]=jawBase[j+1]-w*.060*gnash;p[j+2]=jawBase[j+2]+w*.016*gnash}a.needsUpdate=true;
}
async function sculptEileen(){
 const res=await fetch('./elieen-v20-head.json?v=unified1');if(!res.ok)throw Error('Replacement face unavailable');
 const parts=await res.json(),geo=(part)=>{let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(part.position,3));g.setAttribute('normal',new T.Float32BufferAttribute(part.normal,3));g.setAttribute('color',new T.Float32BufferAttribute(part.color,3));if(part.uv)g.setAttribute('uv',new T.Float32BufferAttribute(part.uv,2));g.setIndex(part.index);g.computeBoundingSphere();return g};
 const ramp=new T.DataTexture(new Uint8Array([3,7,19,43,82,133,196,255]),8,1,T.RedFormat);ramp.minFilter=T.NearestFilter;ramp.magFilter=T.NearestFilter;ramp.generateMipmaps=false;ramp.needsUpdate=true;
 const faceRamp=new T.DataTexture(new Uint8Array([12,32,57,89,130,176,226,255]),8,1,T.RedFormat);faceRamp.minFilter=T.NearestFilter;faceRamp.magFilter=T.NearestFilter;faceRamp.generateMipmaps=false;faceRamp.needsUpdate=true;
 const flesh=new T.MeshToonMaterial({color:0xf3e9d8,vertexColors:true,gradientMap:ramp});
 const faceMat=new T.MeshToonMaterial({color:0xffffff,vertexColors:true,gradientMap:faceRamp});
 const hairMat=new T.MeshToonMaterial({color:0xffffff,vertexColors:true,gradientMap:faceRamp,side:T.DoubleSide});
 let faceGeo=geo(parts.face),faceMaterials=faceMat;
 if(!globalThis.__EILEEN_TEST&&parts.face.uv){
  try{const tex=await new T.TextureLoader().loadAsync('./elieen-v20-face.png?v=unified1');tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2;const texMat=new T.MeshToonMaterial({color:0xffffff,map:tex,gradientMap:faceRamp});faceMaterials=texMat}catch(e){console.warn('Head uses baked vertex paint',e)}
 }
 head.clear();newFace=new T.Mesh(faceGeo,faceMaterials);newFace.name='Eileen rebuilt facial sculpt';newFace.geometry.userData.texturedStart=parts.face.texturedStart;newFace.geometry.attributes.position.setUsage(T.DynamicDrawUsage);newFace.castShadow=false;head.add(newFace);newFace.visible=false;
 jawBase=new Float32Array(newFace.geometry.attributes.position.array);jawWeights=new Float32Array(jawBase.length/3);for(let i=0;i<jawWeights.length;i++){let y=jawBase[i*3+1],z=jawBase[i*3+2];jawWeights[i]=clamp((-y-.16)/.27,0,1)*clamp((z+.07)/.30,0,1)*clamp((y+.75)/.18,0,1)}
 const hairs=new T.Mesh(geo(parts.hair),hairMat);hairs.name='Eileen sparse copper grey strands';head.add(hairs);
 head.scale.set(1.02,1.045,1.00);for(const o of legacyBodyDetails)o.visible=false;
 await bindContinuousSkin(flesh,faceMaterials);enemy.userData.inkShaded=true;enemy.userData.sculpted=true;enemy.userData.meshGeneration=20;
}
const particles=Array.from({length:100},()=>({p:vec(),v:vec(),life:0,size:0}));
const fluidMesh=new T.InstancedMesh(lowSphere,new T.MeshStandardMaterial({color:0x020204,roughness:.24,metalness:.08}),particles.length);
fluidMesh.count=0;fluidMesh.frustumCulled=false;scene.add(fluidMesh);
const fluidDummy=new T.Object3D(),upAxis=vec(0,1,0);
const chunkGeometry=new T.IcosahedronGeometry(1,1);
const chunkPos=chunkGeometry.attributes.position;
for(let i=0;i<chunkPos.count;i++){
 const x=chunkPos.getX(i),y=chunkPos.getY(i),z=chunkPos.getZ(i),r=.78+.19*Math.sin(x*9+y*7+z*11)+.12*Math.sin(x*20-y*12);
 chunkPos.setXYZ(i,x*r,y*r,z*r);
}
chunkGeometry.computeVertexNormals();
const chunkMaterial=new T.MeshToonMaterial({color:0x765247});
const chunks=Array.from({length:24},()=>({p:vec(),v:vec(),spin:vec(),rot:vec(),life:0,max:0,size:0,stuck:false}));
const chunkMesh=new T.InstancedMesh(chunkGeometry,chunkMaterial,chunks.length);chunkMesh.count=0;chunkMesh.frustumCulled=false;scene.add(chunkMesh);
function flyChunks(at,dir){
 for(let i=0;i<5;i++){let o=chunks.find(c=>c.life<=0);if(!o)break;o.life=o.max=rand(.65,1.45);o.size=rand(.045,.095)*(i===0?1.25:1);o.p.copy(at).add(vec(rand(-.04,.04),rand(-.045,.045),rand(-.04,.04)));o.v.set(rand(-1.4,1.4),rand(.3,2.0),rand(-1.4,1.4)).addScaledVector(dir,rand(.9,3.1));o.spin.set(rand(-12,12),rand(-9,9),rand(-13,13));o.rot.set(rand(-3,3),rand(-3,3),rand(-3,3));o.stuck=i===0;if(o.stuck){o.v.set(0,0,0);o.life=o.max=1.0}}
}
function updateChunks(dt){let count=0;for(const o of chunks){if(o.life<=0)continue;o.life-=dt;if(o.life<=0)continue;if(!o.stuck){o.v.y-=7.9*dt;o.p.addScaledVector(o.v,dt);o.rot.addScaledVector(o.spin,dt);const floor=terrainHeight(o.p.x,o.p.z)+o.size*.55;if(o.p.y<floor){o.p.y=floor;o.v.y=Math.abs(o.v.y)*.16;o.v.x*=.62;o.v.z*=.62;o.spin.multiplyScalar(.7)}}fluidDummy.position.copy(o.p);fluidDummy.rotation.set(o.rot.x,o.rot.y,o.rot.z);const k=o.size*Math.min(1,o.life/.20);fluidDummy.scale.set(k*1.2,k*.58,k*.83);fluidDummy.updateMatrix();chunkMesh.setMatrixAt(count++,fluidDummy.matrix)}chunkMesh.count=count;chunkMesh.instanceMatrix.needsUpdate=true}

function spray(at=enemy.position.clone().add(vec(0,.9,0)),direction=vec(0,0,0)){
 for(let i=0;i<23;i++){let p=particles.find(v=>v.life<=0);if(!p)break;
  p.life=rand(.25,.78);p.p.copy(at).add(vec(rand(-.10,.10),rand(-.10,.10),rand(-.10,.10)));
  p.v.set(rand(-3.5,3.5),rand(.4,3.4),rand(-3.5,3.5)).addScaledVector(direction,2.1);p.size=rand(.021,.072);
 }
}
function updateFluid(dt){let count=0;for(const p of particles)if(p.life>0){p.life-=dt;p.v.y-=8*dt;p.p.addScaledVector(p.v,dt);if(p.life<=0||p.p.y<terrainHeight(p.p.x,p.p.z)){p.life=0;continue}
 fluidDummy.position.copy(p.p);fluidDummy.quaternion.setFromUnitVectors(upAxis,p.v.clone().normalize());fluidDummy.scale.set(p.size,p.size*(1.3+Math.min(4,p.v.length()*.46)),p.size);fluidDummy.updateMatrix();fluidMesh.setMatrixAt(count++,fluidDummy.matrix)}
 fluidMesh.count=count;fluidMesh.instanceMatrix.needsUpdate=true;updateChunks(dt);
}
// Spatial index of physical low boughs. Used for actual contact, not generic distance-to-trunk.
const snagCells=new Map(),snagCellSize=5;
for(const d of branchData){let y=d.p[1]+(d.ground||0);if(y>3.0||y<.55)continue;
 const center=vec(d.p[0],y,d.p[2]),axis=vec(0,1,0).applyQuaternion(d.q).multiplyScalar(d.s[1]*.5),a=center.clone().sub(axis),b=center.clone().add(axis);
 if(Math.min(a.y,b.y)>2.2)continue;let minX=Math.floor((Math.min(a.x,b.x)-1)/snagCellSize),maxX=Math.floor((Math.max(a.x,b.x)+1)/snagCellSize),minZ=Math.floor((Math.min(a.z,b.z)-1)/snagCellSize),maxZ=Math.floor((Math.max(a.z,b.z)+1)/snagCellSize);
 const seg={a,b};for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){let key=x+','+z;if(!snagCells.has(key))snagCells.set(key,[]);snagCells.get(key).push(seg)}
}
const strandGeo=new T.BufferGeometry();strandGeo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(30),3));strandGeo.setIndex([0,1,2,1,3,2,2,3,4,3,5,4,4,5,6,5,7,6,6,7,8,7,9,8]);strandGeo.computeVertexNormals();
const strand=new T.Mesh(strandGeo,new T.MeshToonMaterial({color:0x382a28,side:T.DoubleSide}));strand.frustumCulled=false;strand.visible=false;scene.add(strand);
const blotMat=new T.MeshBasicMaterial({color:0x09080b,side:T.DoubleSide});const scars=[];
for(let i=0;i<7;i++){let g=new T.BufferGeometry(),p=[0,0,0],idx=[];for(let k=0;k<9;k++){let a=k*Math.PI*2/9,r=rand(.045,.12);p.push(Math.cos(a)*r*1.5,Math.sin(a)*r,rand(-.003,.003));idx.push(0,k+1,(k+1)%9+1)}g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);let o=new T.Mesh(g,blotMat);o.visible=false;torso.add(o);scars.push(o)}
const stagedBranch=new T.Group();scene.add(stagedBranch);stagedBranch.visible=false;
const stagedBough=segment(stagedBranch,bark2,vec(),vec(0,1,0),.058,.029),stagedTip=segment(stagedBranch,bark2,vec(),vec(0,1,0),.029,.006);
let snagEffect=null,scarCursor=0;
// Arm anchors follow real animated upper and forearm sections. Side/body remains a secondary contact.
function armAnchors(side){
 const a=arms[side===-1?0:1],u=a.upper,l=a.lower;
 return [{side,part:'upper',object:u,local:vec(side*.17,-.05,0)},{side,part:'lower',object:l,local:vec(side*.11,.02,0)},{side,part:'torso',object:torso,local:vec(side*.74,.75,-.05)}];
}
function anchorWorld(a){return a.object.localToWorld(a.local.clone())}
function sideAnchor(side){return anchorWorld(armAnchors(side)[0])}
function cinematicBough(){
 let tree=null,best=4.8;for(const t of treeSpots){let d=dist(t,enemy.position);if(d<best&&d>t.r+.3){tree=t;best=d}}
 if(!tree)return null;
 let left=sideAnchor(-1),right=sideAnchor(1),tp=vec(tree.x,0,tree.z),side=dist(left,tp)<dist(right,tp)?-1:1,anchor=armAnchors(side)[0],hit=anchorWorld(anchor);
 let root=vec(tree.x,hit.y+.29,tree.z),mid=root.clone().lerp(hit,.68).add(vec(0,.09,0));
 setSeg(stagedBough,root,mid);setSeg(stagedTip,mid,hit);stagedTip.visible=true;stagedBranch.visible=true;return{side,anchor,hit,d:0,staged:true};
}
function detectSnag(dt,force=false){
 blackTimer=Math.max(0,blackTimer-dt);if(snagEffect||blackTimer>0)return;
 enemy.updateMatrixWorld(true);
 const near=snagCells.get(Math.floor(enemy.position.x/snagCellSize)+','+Math.floor(enemy.position.z/snagCellSize))||[];let closest=null;
 for(let side of [-1,1])for(const anchor of armAnchors(side)){const p=anchorWorld(anchor);for(const b of near){let v=b.b.clone().sub(b.a),u=clamp(p.clone().sub(b.a).dot(v)/Math.max(.001,v.lengthSq()),0,1),hit=b.a.clone().addScaledVector(v,u),d=p.distanceTo(hit);if(d<.34&&(!closest||d<closest.d))closest={side,anchor,hit,d};}}
 if(!closest&&force)closest=cinematicBough();if(!closest)return false;
 snagEffect={side:closest.side,anchor:closest.anchor,hit:closest.hit,t:0,staged:closest.staged,patch:null,center:-1};
 strand.visible=!continuousSkin;snag=.25;blackTimer=.85;crack();return true;
}
function buildSnagPatch(e,p){
 // Find skin nearest the actual contact, preferring the struck animated arm's weights.
 const center=anchorWorld(e.anchor).applyMatrix4(inverseEnemyMatrix),key=e.anchor.part==='torso'?0:(e.side===-1?2:9)+(e.anchor.part==='lower'?1:0);
 let iBest=-1,best=Infinity;
 for(let i=0;i<p.length/3;i++){let influence=0;for(let k=i*4;k<i*4+4;k++)if(skinIndex[k]===key)influence+=skinWeight[k];if(influence<.10)continue;let j=i*3,d=(p[j]-center.x)**2+(p[j+1]-center.y)**2+(p[j+2]-center.z)**2+.04*(1-influence);if(d<best){best=d;iBest=i}}
 if(iBest<0)return false;const j=iBest*3,x=p[j],y=p[j+1],z=p[j+2],radius=e.anchor.part==='torso'?.36:.28;
 e.center=iBest;e.patch=[];
 for(let i=0;i<p.length/3;i++){let j=i*3,d=Math.hypot(p[j]-x,p[j+1]-y,p[j+2]-z);if(d<radius){let w=1-d/radius;w=w*w*(3-2*w);e.patch.push([i,w])}}
 return e.patch.length>0;
}
function deformSnagPatch(p,n){
 const e=snagEffect;if(!e)return;if(!e.patch&&!buildSnagPatch(e,p))return;
 const j=e.center*3,target=e.hit.clone().applyMatrix4(inverseEnemyMatrix),dx=target.x-p[j],dy=target.y-p[j+1],dz=target.z-p[j+2],distance=Math.hypot(dx,dy,dz),gain=Math.min(1,1.45/Math.max(.01,distance));
 // Surface tapers naturally into the hook point; the center is held against the branch as the arm moves.
 for(const [i,w] of e.patch){const k=i*3,weight=w*gain;p[k]+=dx*weight;p[k+1]+=dy*weight;p[k+2]+=dz*weight;if(w>.12){const t=.3*w;n[k]=n[k]*(1-t)+dx/Math.max(.01,distance)*t;n[k+1]=n[k+1]*(1-t)+dy/Math.max(.01,distance)*t;n[k+2]=n[k+2]*(1-t)+dz/Math.max(.01,distance)*t}}
}
function stainSnagPatch(e){
 if(!continuousSkin||!e.patch)return;const colors=continuousSkin.geometry.attributes.color,a=colors.array;
 // Small dark stylized impact mark, baked onto the same skin vertices so it moves with the arm.
 for(const [i,w] of e.patch){if(w<.32)continue;const k=i*3,m=1-.89*w;a[k]*=m;a[k+1]*=m;a[k+2]*=m}colors.needsUpdate=true;
}
function updateSnag(dt){
 snag=Math.max(0,snag-dt);if(!snagEffect)return;
 let e=snagEffect;e.t+=dt;enemy.updateMatrixWorld(true);let a=anchorWorld(e.anchor),b=e.hit,v=b.clone().sub(a),d=v.length(),n=vec(v.z,0,-v.x).normalize();
 if(!continuousSkin){const pos=strand.geometry.attributes.position;for(let j=0;j<5;j++){let t=j/4,m=a.clone().lerp(b,t),w=(1-t)*(.11+.012*Math.sin(j*13))+.008;m.y-=Math.sin(Math.PI*t)*.07;pos.setXYZ(j*2,m.x+n.x*w,m.y,m.z+n.z*w);pos.setXYZ(j*2+1,m.x-n.x*w,m.y-.022,m.z-n.z*w)}pos.needsUpdate=true;strand.geometry.computeVertexNormals()}
 if((d>1.08&&e.t>.14)||e.t>.42){snag=.38;let dir=a.clone().sub(b).normalize();spray(b,dir);spray(a,dir);flyChunks(b,dir);stainSnagPatch(e);crack();tone(80,.11,.13,'triangle',31);
  if(e.staged)stagedTip.visible=false;snagEffect=null;strand.visible=false;skinClock=1;
 }
}
function resetMonsterEffects(){blackTimer=0;snag=0;snagEffect=null;strand.visible=false;stagedBranch.visible=false;scarCursor=0;for(const s of scars)s.visible=false;for(const p of particles)p.life=0;for(const o of chunks)o.life=0;fluidMesh.count=0;chunkMesh.count=0;if(continuousSkin&&originalSkinColors){const c=continuousSkin.geometry.attributes.color;c.array.set(originalSkinColors);c.needsUpdate=true}}
const cineLight=new T.SpotLight(0xdfc5a7,0,16,.49,.44,1.6),cineRim=new T.PointLight(0x8eaed4,0,9,1.8);scene.add(cineLight,cineLight.target,cineRim);
function clearCineLights(){cineLight.intensity=0;cineRim.intensity=0}
function cineGrowl(volume=.16){
 if(!audioCtx||muted)return;const ctx=audioCtx,n=Math.floor(ctx.sampleRate*.57),buf=ctx.createBuffer(1,n,ctx.sampleRate),a=buf.getChannelData(0);let smooth=0;for(let i=0;i<n;i++){let t=i/ctx.sampleRate;smooth=.87*smooth+.13*(Math.random()*2-1);let throat=Math.sin(t*2*Math.PI*(42+12*Math.sin(t*9)))+.43*Math.sin(t*2*Math.PI*83);a[i]=(smooth*.68+throat*.21)*Math.sin(Math.PI*i/n)**.7*(.6+.4*Math.sin(t*31)**2)}let src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();src.buffer=buf;f.type='bandpass';f.frequency.value=260;f.Q.value=.9;g.gain.value=volume;src.connect(f).connect(g).connect(ctx.destination);src.start();
}const flash=new T.SpotLight(0xe4e7d1,24,36,.26,.72,1.5);camera.add(flash);camera.add(flash.target);flash.target.position.set(0,-.14,-6);flash.castShadow=false;flash.shadow.mapSize.set(1024,1024);flash.shadow.bias=-.0003;scene.add(camera);
const torch=new T.Group();camera.add(torch);torch.position.set(.36,-.32,-.53);torch.rotation.x=-Math.PI/2;
const torchMetal=mat(0x161a1c,.48);mesh(cyl,torchMetal,torch,0,0,0,.075,.38,.075);mesh(cyl,torchMetal,torch,0,.2,0,.112,.13,.112);mesh(cyl,mat(0x525c58,.35),torch,0,.266,0,.105,.025,.105);

// Fictional flora only: abstract crafting, without real-world oil recipes.
const herbSpots=[],oilTraps=[];
const herbLeaf=mat(0x56704a),herbFlower=mat(0xb5a391),trapMat=mat(0x413c2c);
for(let i=0;i<24;i++){let x=i===0?2.0:rand(-39,39),z=i===0?34.6:rand(-39,39);if(i>0&&(nearReserved(x,z,1.0)||treeSpots.some(t=>dist(t,{x,z})<t.r+.35)))continue;let g=new T.Group();g.position.set(x,terrainHeight(x,z),z);scene.add(g);for(let j=0;j<5;j++){let a=j*2.4,xx=Math.sin(a)*.15,zz=Math.cos(a)*.15,h=rand(.30,.55);segment(g,herbLeaf,vec(xx,0,zz),vec(xx,h,zz),.018,.011);ell(g,herbLeaf,xx+.08,h*.6,zz,.13,.032,.06);ell(g,herbFlower,xx,h,zz,.054,.065,.047)}herbSpots.push({x,z,g,taken:false})}
let herbs=0,oils=0,repelTime=0,inventoryOpen=false,escapeRun=null,kittenThreat=0,threatKitten=null;
function nearbyHerb(){let best=null;for(const h of herbSpots)if(!h.taken&&dist(player.pos,h)<2.1&&(!best||dist(player.pos,h)<dist(player.pos,best)))best=h;return best}
function inventoryUI(){$('herbCount').textContent=herbs;$('oilCount').textContent=oils;$('craftOil').disabled=herbs<2;$('deployOil').disabled=oils<1;$('inventory').classList.toggle('open',inventoryOpen);$('inventoryToggle').textContent='Inventory (I) · '+herbs+' / '+oils;$('recipeCount').textContent=herbs>=2?Math.floor(herbs/2)+' ready to craft':'Need '+(2-herbs)+' more Wraithleaf'}
function toggleInventory(){if(state!=='play'||escapeRun)return;inventoryOpen=!inventoryOpen;inventoryUI()}
function craftOil(){if(state!=='play'||escapeRun||herbs<2)return;herbs-=2;oils++;inventoryUI();notify('Wraithleaf oil crafted.')}
// A real, small environmental prop: a dark apothecary vial lying in an irregular oil spill.
const vialGlass=new T.MeshStandardMaterial({color:0x332517,roughness:.21,metalness:.19});
const vialCork=mat(0x746044,.96),vialLabel=mat(0xa49b7b,.93),vialRim=mat(0x3b3023,.35);
const vialProfile=[[0,-.105],[.043,-.105],[.053,-.095],[.055,-.068],[.054,.018],[.051,.033],[.036,.056],[.024,.064],[.023,.094],[.028,.097],[.028,.106],[.020,.11]].map(p=>new T.Vector2(...p));
const vialGeo=new T.LatheGeometry(vialProfile,32);
function oilSpill(x,z){
 const vertices=[0,.012,0],indices=[],n=48,phase=rand(0,6.28),base=terrainHeight(x,z);
 for(let i=0;i<=n;i++){let a=i/n*Math.PI*2,r=.31+.055*Math.sin(a*3+phase)+.028*Math.cos(a*7-phase)+.014*Math.sin(a*13);let xx=Math.cos(a)*r,zz=Math.sin(a)*r*.68;vertices.push(xx,terrainHeight(x+xx,z+zz)-base+.012,zz);if(i<n)indices.push(0,i+2,i+1)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return new T.Mesh(g,new T.MeshStandardMaterial({color:0x171b0c,roughness:.24,metalness:.17,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
}
function deployOil(){
 if(state!=='play'||oils<1)return;const x=player.pos.x,z=player.pos.z,g=new T.Group();g.position.set(x,terrainHeight(x,z)+.024,z);scene.add(g);
 let spill=oilSpill(x,z);g.add(spill);
 let bottle=new T.Group();g.add(bottle);bottle.position.set(-.05,.060,.02);bottle.rotation.set(Math.PI/2,rand(-.1,.1),rand(-Math.PI,Math.PI));
 mesh(vialGeo,vialGlass,bottle);mesh(new T.CylinderGeometry(.0552,.0552,.065,32,1,true),vialLabel,bottle,0,-.037,0);
 mesh(new T.CylinderGeometry(.032,.031,.020,24,1,true),vialRim,bottle,0,.101,0);
 mesh(new T.CylinderGeometry(.022,.026,.025,12),vialCork,bottle,0,.13,0);
 // Fine label seams and a little dried sprig distinguish it from random debris.
 let knot=mesh(new T.TorusGeometry(.024,.003,6,25),vialRim,bottle,0,.077,0);knot.rotation.x=Math.PI/2;
 let sprig=new T.Group();sprig.position.set(.14,.018,.07);sprig.rotation.y=.9;g.add(sprig);
 segment(sprig,herbLeaf,vec(-.09,0,0),vec(.10,.015,.01),.008,.005);
 for(let i=0;i<4;i++){let xx=-.06+i*.04;let l=ell(sprig,herbLeaf,xx,.017,(i%2?-.025:.025),.037,.008,.014);l.rotation.y=(i%2?-.6:.6)}
 oilTraps.push({x,z,g,spill,spent:false});oils--;inventoryUI();notify('Wraithleaf oil trap placed.');
}
function updateTraps(dt){repelTime=Math.max(0,repelTime-dt);for(const t of oilTraps)if(!t.spent&&dist(enemy.position,t)<2){t.spent=true;t.spill.visible=false;repelTime=5;notify('Eileen recoils from the oil.');tone(110,.45,.11,'sawtooth',45)}}
function resetInventory(){herbs=oils=0;repelTime=0;inventoryOpen=false;escapeRun=null;kittenThreat=0;threatKitten=null;for(const h of herbSpots){h.taken=false;h.g.visible=true}for(const t of oilTraps)scene.remove(t.g);oilTraps.length=0;inventoryUI()}
const player={pos:startPos.clone(),yaw:0,pitch:0,stamina:1,crouch:false,run:false,lantern:true,moving:false,jumpHeight:0,jumpVelocity:0,landing:0};let state='menu',enemyState='roam',target=vec(-8,0,-7),alert=0,lost=0,lastSound=vec(),lastTime=0,stopTimer=0,kittenCount=0,blackTimer=0,snag=0,noise=0,lastFoot=0,elapsed=0,noticeTimer=0,keys={},touchMove={x:0,y:0},touchRun=false,shoulderTime=0,muted=false,audioCtx=null,wind=null,cinema=null,cinemaCooldown=0,grace=0;
// The Watchers: non-hostile figures, barely distinguishable from the trees.
const watcher=new T.Group();scene.add(watcher);watcher.visible=false;
const watcherSkin=mat(0x252a28,.87),watcherDark=mat(0x111517,.93),watcherEyes=new T.MeshBasicMaterial({color:0x53615b});
const wBody=new T.Group();watcher.add(wBody);
ell(wBody,watcherDark,0,1.85,0,.23,.57,.17);
ell(wBody,watcherSkin,0,2.45,.045,.145,.245,.13);
ell(wBody,watcherDark,0,2.22,.02,.08,.18,.08);
for(const d of [-1,1])ell(wBody,watcherEyes,d*.052,2.48,.15,.018,.012,.008);
const wLimbs=[-1,1].map(d=>({d,arm:limbParts(wBody,.065,.046,watcherDark),leg:limbParts(wBody,.085,.052,watcherDark)}));
let watchEvent=null,watchDelay=5.5;
function resetWatchers(){watchEvent=null;watchDelay=rand(4.5,7.5);watcher.visible=false}
function watcherAngle(p){let a=Math.atan2(p.x-player.pos.x,-(p.z-player.pos.z))+player.yaw;return Math.atan2(Math.sin(a),Math.cos(a))}
function watcherClear(p){let dx=p.x-player.pos.x,dz=p.z-player.pos.z,den=dx*dx+dz*dz;return !treeSpots.some(t=>{let q=((t.x-player.pos.x)*dx+(t.z-player.pos.z)*dz)/den;return q>.08&&q<.96&&Math.hypot(player.pos.x+q*dx-t.x,player.pos.z+q*dz-t.z)<t.r*.9})}
function spawnWatcher(){
 const fov=Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect),maxAngle=Math.max(.22,fov*.89),candidates=[];
 for(const t of treeSpots){let d=dist(player.pos,t),a=watcherAngle(t);if(d<9||d>23||Math.abs(a)<maxAngle*.46||Math.abs(a)>maxAngle)continue;
 let dx=(t.x-player.pos.x)/d,dz=(t.z-player.pos.z)/d,side=Math.sign(a)||1;
 let p=vec(t.x+dz*side*(t.r+.48)-dx*.18,0,t.z-dx*side*(t.r+.48)-dz*.18);
 if(watcherClear(p))candidates.push({p,t,side,dx,dz});}
 if(!candidates.length)return false;
 let c=candidates[Math.floor(Math.random()*candidates.length)];let far=vec(c.t.x+c.dx*2.7-c.dz*c.side*3.5,0,c.t.z+c.dz*2.7+c.dx*c.side*3.5);
 watchEvent={p:c.p,end:far,t:0,phase:Math.random()<.48?'stare':'dart',hold:rand(.8,2.0),lastStep:-1,side:c.side};watcher.position.copy(c.p);watcher.position.y=terrainHeight(c.p.x,c.p.z);watcher.visible=true;return true
}
function watcherRustle(pan){if(!audioCtx||muted)return;const n=Math.floor(audioCtx.sampleRate*.45),b=audioCtx.createBuffer(1,n,audioCtx.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/n)*(.35+.65*Math.pow(Math.sin(i/n*21),2));const src=audioCtx.createBufferSource(),f=audioCtx.createBiquadFilter(),g=audioCtx.createGain();src.buffer=b;f.type='bandpass';f.frequency.value=920;f.Q.value=.45;g.gain.value=.055;src.connect(f).connect(g);const stereo=audioCtx.createStereoPanner?.();if(stereo){stereo.pan.value=clamp(pan,-1,1);g.connect(stereo).connect(audioCtx.destination)}else g.connect(audioCtx.destination);src.start()}
function updateWatchers(dt){
 if(!watchEvent){watchDelay-=dt;if(watchDelay<=0){if(!spawnWatcher())watchDelay=1.2}return}
 let w=watchEvent;w.t+=dt;let a=watcherAngle(watcher.position),p=watcher.position;
 if(w.phase==='stare'){watcher.rotation.y=Math.atan2(player.pos.x-p.x,player.pos.z-p.z);wBody.rotation.set(.06,0,.075*Math.sin(w.t*2));
 if(w.t>w.hold||(Math.abs(a)<.17&&w.t>.22)||dist(player.pos,p)<5.5){w.phase='dart';w.t=0;watcherRustle(Math.sin(a))}}
 if(w.phase==='dart'){let u=clamp(w.t/.67,0,1);p.lerpVectors(w.p,w.end,u);watcher.rotation.y=Math.atan2(w.end.x-w.p.x,w.end.z-w.p.z);wBody.rotation.set(.43,0,Math.sin(w.t*28)*.12);if(w.lastStep===-1){watcherRustle(Math.sin(a));w.lastStep=0}if(u>=1){watcher.visible=false;watchEvent=null;watchDelay=rand(9,21);return}}
 p.y=terrainHeight(p.x,p.z)+(w.phase==='dart'?Math.abs(Math.sin(w.t*25))*.09:0);
 const q=w.phase==='dart'?w.t*26:0;
 for(const l of wLimbs){let d=l.d,phase=q+(d<0?Math.PI:0),swing=w.phase==='dart'?Math.sin(phase):0;
 poseLimb(l.arm,vec(d*.2,2.1,0),vec(d*.27,1.62,-.2+swing*.25),vec(d*.33,1.14,-.19+swing*.45));
 poseLimb(l.leg,vec(d*.11,1.42,0),vec(d*.13,.73,swing*.36),vec(d*.16,.12,-swing*.6),true);l.leg.hand.scale.set(.072,.045,.12);}
}
const audio=()=>{if(audioCtx)return;try{audioCtx=new(window.AudioContext||window.webkitAudioContext)();const len=audioCtx.sampleRate*2,buf=audioCtx.createBuffer(1,len,audioCtx.sampleRate),data=buf.getChannelData(0);let v=0;for(let i=0;i<len;i++){v=.985*v+(Math.random()*2-1)*.015;data[i]=v}let src=audioCtx.createBufferSource(),filter=audioCtx.createBiquadFilter();src.buffer=buf;src.loop=true;filter.type='lowpass';filter.frequency.value=440;wind=audioCtx.createGain();wind.gain.value=.15;src.connect(filter).connect(wind).connect(audioCtx.destination);src.start()}catch{}};
function tone(f,dur=.2,vol=.1,type='sine',f2=f,pan=0){if(!audioCtx||muted)return;let t=audioCtx.currentTime,osc=audioCtx.createOscillator(),g=audioCtx.createGain();osc.type=type;osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(Math.max(1,f2),t+dur);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+dur);let p=audioCtx.createStereoPanner?.();if(p){p.pan.value=clamp(pan,-1,1);osc.connect(g).connect(p).connect(audioCtx.destination)}else osc.connect(g).connect(audioCtx.destination);osc.start(t);osc.stop(t+dur+.02)}
function crack(){if(!audioCtx||muted)return;let n=audioCtx.sampleRate*.13,b=audioCtx.createBuffer(1,n,audioCtx.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/n*7);let s=audioCtx.createBufferSource(),g=audioCtx.createGain(),f=audioCtx.createBiquadFilter();s.buffer=b;g.gain.value=.32;f.type='highpass';f.frequency.value=1100;s.connect(f).connect(g).connect(audioCtx.destination);s.start()}
function notify(t){$('notice').textContent=t;$('notice').classList.add('show');noticeTimer=2.7}
function nearestCat(){let best=null;for(const k of kittens)if(!k.rescued&&(!best||dist(player.pos,k)<dist(player.pos,best)))best=k;return best}
function rescue(){if(state!=='play')return;let k=nearestCat();if(k&&dist(player.pos,k)<2.3){k.rescued=true;k.g.visible=false;kittenCount++;tone(640,.32,.09,'sine',880);notify(kittenCount===5?'All five are safe. Find the gate.':'A kitten is safe.');$('goal').textContent=kittenCount===5?'Reach the lantern gate.':'Find '+(5-kittenCount)+' more kitten'+(kittenCount===4?'':'s')+'.';renderCats();noise=Math.max(noise,.25)}else if(kittenCount===5&&dist(player.pos,exitPos)<3)finish(true);else{let h=nearbyHerb();if(h){h.taken=true;h.g.visible=false;herbs++;inventoryUI();notify('Wraithleaf collected.')}else notify('Nothing nearby to collect.')}}
function renderCats(){$('cats').innerHTML=kittens.map(k=>'<i class="cat '+(k.rescued?'saved':'')+'"></i>').join('')}
function reset(){resetMonsterEffects();player.pos.copy(startPos);player.yaw=0;player.pitch=0;player.stamina=1;player.jumpHeight=0;player.jumpVelocity=0;player.landing=0;player.crouch=false;player.lantern=true;keys={};touchMove={x:0,y:0};enemy.position.set(-12,terrainHeight(-12,11),11);resetEnemyNav();enemyState='roam';cinema=null;cinemaCooldown=0;grace=0;clearCineLights();$('cinema').classList.remove('show');target.set(4,0,-18);alert=lost=0;noise=0;kittenCount=0;elapsed=0;stopTimer=0;resetWatchers();resetInventory();for(const k of kittens){k.rescued=false;k.g.visible=true}for(const t of twigSpots){t.used=false;t.obj.visible=true}renderCats();$('goal').textContent='Find the five kittens.';$('state').textContent='UNSEEN';$('blackout').classList.remove('on');$('hud').classList.add('live');$('controls').classList.add('active');$('menu').classList.add('hidden');state='play';notify('Do not let Eileen hear you.')}
function begin(){audio();audioCtx?.resume();reset();if(!mobile){try{renderer.domElement.requestPointerLock?.()?.catch?.(()=>{})}catch{}}}
function finish(won){watcher.visible=false;escapeRun=null;inventoryOpen=false;inventoryUI();state=won?'won':'dead';if(document.pointerLockElement)document.exitPointerLock();$('controls').classList.remove('active');$('hud').classList.remove('live');$('blackout').classList.add('on');$('title').textContent=won?'Daybreak':'Eileen heard you';$('lede').textContent=won?'All five kittens are safe. You found the way out.':'The forest has taken you. '+kittenCount+' of 5 kittens found. Try again, and listen closely.';$('start').textContent=won?'Play again':'Try again';$('menu').classList.remove('hidden');if(!won)tone(48,.6,.19,'sawtooth',24)}
$('start').onclick=begin;$('mute').onclick=()=>{muted=!muted;if(wind)wind.gain.value=muted?0:.15;$('mute').textContent=muted?'Sound off':'Sound on'};
addEventListener('keydown',e=>{if(['Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys[e.code]=true;if(e.repeat)return;if(e.code==='KeyC')player.crouch=player.jumpHeight>0?false:!player.crouch;if(e.code==='KeyF')player.lantern=!player.lantern;if(e.code==='KeyE')rescue();if(e.code==='KeyI')toggleInventory();if(e.code==='KeyQ')craftOil();if(e.code==='KeyG')deployOil();if(e.code==='Space'&&state==='play')jump();if(e.code==='KeyB'&&escapeRun)escapeRun.manualGlance=.8;if(e.code==='KeyR'&&state==='play')reset();if((e.code==='Space'||e.code==='Escape')&&state==='cinematic')endCinema()});addEventListener('keyup',e=>keys[e.code]=false);addEventListener('blur',()=>{keys={};touchMove={x:0,y:0};touchRun=false});
let dragging=false,lastX=0,lastY=0,lookPointer=null;
const LOOK={mouse:.0046,drag:.009,touch:.0135,keys:3.05,chase:3.4};
function registerSteer(){if(escapeRun){escapeRun.steerRecent=.65;escapeRun.manualGlance=0;escapeRun.look=0}}
function applyLook(dx,dy,mode){if(state!=='play'||inventoryOpen)return;let sens=LOOK[mode]||LOOK.drag;if(mode==='touch')sens*=Math.max(.8,Math.min(1.3,390/Math.min(innerWidth,innerHeight)));player.yaw-=dx*sens;if(!escapeRun)player.pitch=clamp(player.pitch-dy*sens*.76,-1.2,1.2);if(Math.abs(dx)>.2)registerSteer()}
function endLook(e){if(e.pointerId===lookPointer){lookPointer=null;dragging=false}}
document.addEventListener('pointermove',e=>{
 if(state!=='play'||inventoryOpen)return;
 if(renderer&&document.pointerLockElement===renderer.domElement){applyLook(e.movementX||0,e.movementY||0,'mouse');return}
 if(!dragging||e.pointerId!==lookPointer)return;
 applyLook(e.clientX-lastX,e.clientY-lastY,e.pointerType==='touch'?'touch':'drag');lastX=e.clientX;lastY=e.clientY;
});
document.addEventListener('pointerup',endLook);document.addEventListener('pointercancel',endLook);addEventListener('blur',()=>{lookPointer=null;dragging=false})
$('inventoryToggle').onclick=toggleInventory;$('closeInventory').onclick=toggleInventory;$('craftOil').onclick=craftOil;$('deployOil').onclick=deployOil;$('touchUse').onclick=rescue;$('touchJump').onpointerdown=e=>{e.preventDefault();jump()};$('touchLight').onclick=()=>{player.lantern=!player.lantern;$('touchLight').classList.toggle('active',player.lantern)};$('touchCrouch').onclick=()=>{player.crouch=player.jumpHeight>0?false:!player.crouch;$('touchCrouch').classList.toggle('active',player.crouch)};$('touchRun').onpointerdown=e=>{e.preventDefault();if(escapeRun){escapeRun.manualGlance=.8;return}touchRun=true;$('touchRun').setPointerCapture(e.pointerId)};$('touchRun').onpointerup=$('touchRun').onpointercancel=()=>touchRun=false;
let stick=$('stick'),stickId=null;function stickUpdate(e){let r=stick.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),n=Math.max(1,Math.hypot(dx,dy)/40);touchMove.x=dx/n/40;touchMove.y=dy/n/40;stick.firstElementChild.style.transform='translate(calc(-50% + '+(dx/n)+'px),calc(-50% + '+(dy/n)+'px))'}stick.onpointerdown=e=>{stickId=e.pointerId;stick.setPointerCapture(e.pointerId);stickUpdate(e)};stick.onpointermove=e=>{if(e.pointerId===stickId)stickUpdate(e)};stick.onpointerup=stick.onpointercancel=()=>{stickId=null;touchMove={x:0,y:0};stick.firstElementChild.style.transform='translate(-50%,-50%)'};
function jump(){if(state!=='play'||inventoryOpen||player.jumpHeight>0||player.jumpVelocity>0)return false;player.crouch=false;player.jumpVelocity=5.1;player.landing=0;return true}
function updateJump(dt){let wasAirborne=player.jumpHeight>0||player.jumpVelocity>0;if(wasAirborne){player.jumpVelocity-=13.2*dt;player.jumpHeight+=player.jumpVelocity*dt;if(player.jumpHeight<=0){player.jumpHeight=0;player.jumpVelocity=0;player.landing=.16;lastFoot=0;tone(48,.10,.045,'triangle',32);hear(.36,player.pos.x,player.pos.z)}}player.landing=Math.max(0,player.landing-dt)}
function blocked(p){return treeSpots.some(t=>Math.hypot(t.x-p.x,t.z-p.z)<t.r+.27)}
const ENEMY_CLEARANCE=.20,NAV_STEP=.85,NAV_MIN=-46.75,NAV_N=111;
let navMask=null,navRoute=[],navGoal=null,navRefresh=0,navDir=vec(0,0,1);
function enemyBlocked(p){return Math.abs(p.x)>46||Math.abs(p.z)>46||treeSpots.some(t=>dist(t,p)<t.r+ENEMY_CLEARANCE)}
function enemyLineClear(a,b){let dx=b.x-a.x,dz=b.z-a.z,den=dx*dx+dz*dz;if(den<.0001)return true;return !treeSpots.some(t=>{let q=clamp(((t.x-a.x)*dx+(t.z-a.z)*dz)/den,0,1);return Math.hypot(a.x+q*dx-t.x,a.z+q*dz-t.z)<t.r+ENEMY_CLEARANCE})}
function navBuild(){if(navMask)return;navMask=new Uint8Array(NAV_N*NAV_N);for(const t of treeSpots){let r=t.r+ENEMY_CLEARANCE,ix=Math.round((t.x-NAV_MIN)/NAV_STEP),iz=Math.round((t.z-NAV_MIN)/NAV_STEP),b=Math.ceil(r/NAV_STEP)+1;for(let x=Math.max(0,ix-b);x<=Math.min(NAV_N-1,ix+b);x++)for(let z=Math.max(0,iz-b);z<=Math.min(NAV_N-1,iz+b);z++)if(Math.hypot(NAV_MIN+x*NAV_STEP-t.x,NAV_MIN+z*NAV_STEP-t.z)<r)navMask[z*NAV_N+x]=1}}
function navWorld(i){return vec(NAV_MIN+(i%NAV_N)*NAV_STEP,0,NAV_MIN+Math.floor(i/NAV_N)*NAV_STEP)}
function navNearest(p){navBuild();let x=clamp(Math.round((p.x-NAV_MIN)/NAV_STEP),0,NAV_N-1),z=clamp(Math.round((p.z-NAV_MIN)/NAV_STEP),0,NAV_N-1),best=-1,dd=Infinity;for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){let a=x+i,b=z+j;if(a<0||b<0||a>=NAV_N||b>=NAV_N)continue;let d=b*NAV_N+a;if(navMask[d])continue;let q=navWorld(d),v=dist(p,q);if(v<dd){best=d;dd=v}}return best}
function navPlan(from,to){
 let start=navNearest(from),end=navNearest(to);if(start<0||end<0||start===end)return [];
 let n=NAV_N*NAV_N,g=new Float32Array(n);g.fill(Infinity);let parent=new Int32Array(n);parent.fill(-1);let visited=new Uint8Array(n),heap=[],finish=false;
 const h=i=>Math.hypot(i%NAV_N-end%NAV_N,Math.floor(i/NAV_N)-Math.floor(end/NAV_N));
 function push(i,p){heap.push({i,p});let k=heap.length-1;while(k>0){let b=(k-1)>>1;if(heap[b].p<=p)break;heap[k]=heap[b];k=b}heap[k]={i,p}}
 function pop(){let root=heap[0],last=heap.pop();if(heap.length){let k=0;while(k*2+1<heap.length){let j=k*2+1;if(j+1<heap.length&&heap[j+1].p<heap[j].p)j++;if(heap[j].p>=last.p)break;heap[k]=heap[j];k=j}heap[k]=last}return root.i}
 g[start]=0;push(start,h(start));let count=0;
 while(heap.length&&count<9000){let i=pop();if(visited[i])continue;visited[i]=1;count++;if(i===end){finish=true;break}let x=i%NAV_N,z=Math.floor(i/NAV_N);
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){if(!dx&&!dz)continue;let X=x+dx,Z=z+dz;if(X<0||Z<0||X>=NAV_N||Z>=NAV_N)continue;let j=Z*NAV_N+X;if(navMask[j]||visited[j])continue;if(dx&&dz&&(navMask[z*NAV_N+X]||navMask[Z*NAV_N+x]))continue;
   let d=g[i]+(dx&&dz?1.414:1);if(d<g[j]){g[j]=d;parent[j]=i;push(j,d+h(j))}}
 }
 if(!finish)return [];let route=[];for(let i=end;i!==start&&i>=0;i=parent[i])route.push(navWorld(i));route.reverse();return route
}
function resetEnemyNav(){navRoute=[];navGoal=null;navRefresh=0;navDir.set(0,0,1);if(enemyBlocked(enemy.position)){let i=navNearest(enemy.position);if(i>=0){enemy.position.copy(navWorld(i));enemy.position.y=terrainHeight(enemy.position.x,enemy.position.z)}}}
function enemyAdvance(goal,speed,dt){
 const p=enemy.position;navRefresh-=dt;let destination=goal;
 if(enemyBlocked(p)){let i=navNearest(p);if(i>=0){let q=navWorld(i),d=q.clone().sub(p);d.y=0;if(d.length()>.01){d.normalize();p.addScaledVector(d,speed*dt);return d}}}
 if(enemyLineClear(p,goal)){navRoute=[];}
 else{
  if(navRefresh<=0||!navGoal||dist(navGoal,goal)>2.2){navRoute=navPlan(p,goal);navGoal=goal.clone();navRefresh=.55;}
  while(navRoute.length&&dist(p,navRoute[0])<.37)navRoute.shift();
  // Smooth out the grid route: run to the furthest unobstructed upcoming waypoint.
  for(let i=Math.min(navRoute.length-1,8);i>0;i--)if(enemyLineClear(p,navRoute[i])){navRoute.splice(0,i);break}
  if(navRoute.length)destination=navRoute[0];
 }
 let desired=destination.clone().sub(p);desired.y=0;if(desired.length()<.05)return navDir.clone();desired.normalize();
 let step=speed*dt,chosen=null,best=-Infinity;
 for(const angle of [0,.30,-.30,.65,-.65,1.05,-1.05,1.55,-1.55,2.2,-2.2,Math.PI]){let d=vec(desired.x*Math.cos(angle)-desired.z*Math.sin(angle),0,desired.x*Math.sin(angle)+desired.z*Math.cos(angle));let next=p.clone().addScaledVector(d,step);if(enemyBlocked(next))continue;let score=d.dot(desired)*1.8+d.dot(navDir)*.42; if(enemyBlocked(p.clone().addScaledVector(d,Math.min(1.1,step*3+.35))))score-=.7;if(score>best){best=score;chosen=d}}
 if(chosen){p.addScaledVector(chosen,step);navDir.copy(chosen);return chosen}
 return navDir.clone()
}
function logObstacle(x,z){for(const l of logs){const a=vec(0,1,0).applyQuaternion(l.q),half=l.s[1]*.5,px=x-l.p[0],pz=z-l.p[2],q=clamp((px*a.x+pz*a.z)/(a.x*a.x+a.z*a.z||1),-half,half);if(Math.hypot(px-q*a.x,pz-q*a.z)<l.s[0]+.16)return l}return null}
function move(p,dx,dz){let nx=clamp(p.x+dx,-46,46),nz=clamp(p.z+dz,-46,46);const can=(x,z)=>{if(blocked({x,z}))return false;let l=logObstacle(x,z);return !l||l===logObstacle(p.x,p.z)||player.jumpHeight>l.s[0]*1.75};if(can(nx,p.z))p.x=nx;if(can(p.x,nz))p.z=nz}
// Motion rhythm deliberately avoids a steady running cycle: hesitation, whip, burst, drag.
function dartPulse(t){
 const phase=((t%1.58)+1.58)%1.58;
 const ease=(a,b,x)=>{let u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)};
 return .26+1.43*ease(.19,.32,phase)*(1-ease(.73,.98,phase))+.73*ease(1.03,1.10,phase)*(1-ease(1.34,1.53,phase));
}
function animateEnemy(dt,chase,listen=false){
 const t=state==='cinematic'?(cinema?.t||0):elapsed,dart=chase?dartPulse(t):.55;
 shoulderTime+=dt*(chase?3.7+9.9*dart:3.3);const q=shoulderTime,amp=chase?1:.37;
 // Head and shoulder snaps are out of phase: she looks first, the body follows.
 let jitter=Math.tanh(6*Math.sin(t*7.5+.35)),headSnap=Math.tanh(11*Math.sin(t*4.6+.5)),hold=chase?1-clamp(dart,0,1):.3;
 // Roll and lurch around the hips; the head remains level as the shoulders appear to dislocate in succession.
 let stride=Math.sin(q),impact=Math.pow(Math.abs(Math.sin(q+.18)),5),offset=Math.sin(q*.54+.9);
 let pitch=chase?.53+.11*stride+.10*offset+.10*dart:.29+.07*stride;
 let twist=chase?-.17+Math.sin(q)*.31+.19*Math.sin(q*2.03)+jitter*.17:.12*Math.sin(q);
 let recoil=chase?Math.tanh(Math.sin(q+.36)*6):Math.sin(q);let roll=(.30*recoil+.14*Math.sin(q*2.03+.8)+jitter*.07)*amp;
 torso.rotation.set(pitch-snag*.61,twist+snag*.62,roll-snag*.34,'YXZ');
 torso.position.set(.075*Math.sin(q)*amp,1.68-.11*impact*amp+.037*Math.sin(q*2)*amp-.10*hold,.26+Math.sin(q+.4)*.11*amp);
 bodyMass.scale.set(1+.028*Math.sin(q+.8)*amp,1+.035*Math.sin(q)*amp,1-.032*Math.sin(q)*amp);
 backFold.scale.y=.49*(1+.06*Math.sin(q-1.4)*amp);
 head.rotation.set(-torso.rotation.x+.08+.09*Math.sin(q-.7)*amp,-twist*.56+Math.sin(q*.7)*.10+headSnap*.27*amp,-roll*.32-.16*Math.tanh(Math.sin(q-.3)*5)*amp,'YXZ');
 head.position.set(.04+.055*Math.sin(q*.7)*amp,1.91,.34);
 let inv=torso.quaternion.clone().invert();
 for(let i=0;i<2;i++){
   let s=i?1:-1,ph=q+i*Math.PI,asym=i?1:.74,shoulder=vec(s*.76,1.49+Math.sin(ph+.35)*.19*amp,-.04);
   // Arms trail behind the advancing body instead of swinging forward like a human runner.
   const whip=chase?Math.tanh(2.6*Math.sin(q*.67+i*1.7+.4)):0,lag=Math.sin(q*.67+i*1.7-1.0);
   let upperWorld=i?vec(s*(.37+.13*Math.sin(ph)),.44+whip*.45*amp,-.55+.18*Math.cos(ph)):vec(s*(.32+.07*Math.sin(ph)),-.52+whip*.20*amp,-.17+.12*Math.cos(ph)),
       lowerWorld=i?vec(s*.14,-.49+lag*.45*amp,-.45+.15*Math.sin(ph-1.1)):vec(s*.16,-.51+lag*.22*amp,-.06+.16*Math.sin(ph-1.1));
   let elbow=shoulder.clone().add(upperWorld.applyQuaternion(inv)),hand=elbow.clone().add(lowerWorld.applyQuaternion(inv));
   poseLimb(arms[i],shoulder,elbow,hand);
   for(let j=0;j<arms[i].fingers.length;j++){let base=hand.clone().add(vec((j-1.5)*.063,0,.012)).add(vec(0,-.075,-.025).applyQuaternion(inv)),delta=vec(s*.015,-(.17+.035*Math.sin((j+.5)*Math.PI/4)),-.06).applyQuaternion(inv);setSeg(arms[i].fingers[j],base,base.clone().add(delta))}
   // Alternating long, irregular planted steps and high trailing recovery. Both feet are not floating together.
   let phase=((q/(Math.PI*2)+i*.53)%1+1)%1,stance=phase<.49,t=stance?phase/.49:(phase-.49)/.51;
   let step=chase?(1.03+.23*clamp(dart,0,1)):.31,footZ=stance?step*(1-2*t):step*(-1+2*t),lift=stance?0:Math.sin(Math.PI*t)*(chase?.55:.17);
   let foot=vec(s*(.60+.08*Math.sin(ph+.6)),.14+lift,footZ-.09);
   let hip=vec(s*.42,1.60,.06),knee=vec(s*(.48+.08*Math.sin(ph)),.94+lift*.45,footZ*.48+(stance?.16:.12));
   poseLimb(legs[i],hip,knee,foot,true);legs[i].hand.rotation.x=stance?.05:-.6*Math.sin(Math.PI*t);legs[i].hand.scale.set(.24,.15,.37);
 }
 if(listen){torso.rotation.set(.21,-.17,.18);torso.position.set(0,1.65,.12);head.rotation.set(-.16,-.32,.21)}
 animateNewJaw(dt,t,chase);

}
function startCinema(){if(state!=='play'||cinemaCooldown>0)return false;let delta=player.pos.clone().sub(enemy.position);delta.y=0;if(delta.length()<.1)delta.set(0,0,1);delta.normalize();cinema={t:0,dir:delta,lastBeat:-1};navRoute=[];navGoal=null;navRefresh=0;watcher.visible=false;watchEvent=null;watchDelay=rand(8,16);state='cinematic';enemyState='chase';target.copy(player.pos);lost=-4;cinemaCooldown=14;$('cinema').classList.add('show');$('hud').classList.remove('live');$('controls').classList.remove('active');$('veil').classList.add('danger');flash.intensity=0;tone(55,.65,.17,'triangle',28);updateCinema(0);return true}
function endCinema(){if(state!=='cinematic')return;state='play';cinema=null;grace=1.35;clearCineLights();if(snagEffect?.staged)updateSnag(.25);stagedBranch.visible=false;$('cinema').classList.remove('show');$('hud').classList.add('live');$('controls').classList.add('active');beginEscape();notify('RUN FROM EILEEN');target.copy(player.pos);lost=-4;}
// In-engine film sequence: the exact same articulated sculpt used in pursuit.
function cineSight(origin,aim){let vx=aim.x-origin.x,vz=aim.z-origin.z,l=vx*vx+vz*vz;if(l<.1)return true;for(const t of treeSpots){let u=clamp(((t.x-origin.x)*vx+(t.z-origin.z)*vz)/l,0,1);if(u>0&&u<1&&Math.hypot(origin.x+vx*u-t.x,origin.z+vz*u-t.z)<t.r+.16)return false}return true}
function cineShot(dir,distance,angle,height,aim,fov,t,shake=0){
 const side=vec(dir.z,0,-dir.x),base=enemy.position.clone(),desired=base.clone().addScaledVector(dir,distance*Math.cos(angle)).addScaledVector(side,distance*Math.sin(angle));desired.y=base.y+height;
 // Select an unobstructed view, without placing the lens inside a trunk.
 for(const offset of [0,.22,-.22,.42,-.42,.66,-.66]){let p=base.clone().addScaledVector(dir,distance*Math.cos(angle+offset)).addScaledVector(side,distance*Math.sin(angle+offset));p.y=base.y+height;if(!treeSpots.some(o=>dist(o,p)<o.r+.22)&&cineSight(p,aim)){desired.copy(p);break}}
 desired.y=Math.max(desired.y,terrainHeight(desired.x,desired.z)+.45);desired.y+=shake*Math.sin(t*23);desired.addScaledVector(side,shake*.7*Math.sin(t*17));
 cineCam.position.copy(desired);cineCam.fov=fov;cineCam.lookAt(aim);cineCam.rotateZ(shake*.18*Math.sin(t*14));cineCam.updateProjectionMatrix();
 cineLight.position.copy(desired).addScaledVector(side,2.15).add(vec(0,.72,0));cineLight.target.position.copy(aim);
 cineRim.position.copy(base).addScaledVector(dir,-1.8).addScaledVector(side,-2).add(vec(0,2.5,0));
}
function updateCinema(dt){
 let c=cinema;if(!c){endCinema();return}c.t+=dt;let t=c.t,dir=c.dir;
 let goal=Math.atan2(dir.x,dir.z),da=Math.atan2(Math.sin(goal-enemy.rotation.y),Math.cos(goal-enemy.rotation.y));enemy.rotation.y+=da*Math.min(1,dt*15);
 if(t<.59){
   animateEnemy(dt*.25,false,true);
   // A silent close-up, then a twitch of recognition.
   head.rotation.z=.21-.13*Math.sin(t*8);head.rotation.y=-.32+.43*clamp(t/.45,0,1);
   enemy.updateMatrixWorld(true);let face=head.getWorldPosition(vec()).add(vec(0,.18,0));
   cineShot(dir,2.25-.46*t,.30,face.y-enemy.position.y-.02,face.clone().addScaledVector(dir,.25),43,t,.013);
   cineLight.intensity=5+5*clamp(t/.59,0,1);cineRim.intensity=21;
   if(c.lastBeat===-1){c.lastBeat=0;cineGrowl(.24)}
 }else{
   let runTime=t-.59,v=2.0+4.25*dartPulse(runTime+.20);
   let cineGoal=player.pos;
   if(dist(player.pos,enemy.position)<4.4){let radial=enemy.position.clone().sub(player.pos);radial.y=0;if(radial.length()<.1)radial.set(0,0,1);radial.normalize().applyAxisAngle(vec(0,1,0),.55);cineGoal=player.pos.clone().addScaledVector(radial,4.8)}
   let d=enemyAdvance(cineGoal,v,dt);c.dir.lerp(d,.29).normalize();enemy.rotation.y=Math.atan2(d.x,d.z);
   enemy.position.y=terrainHeight(enemy.position.x,enemy.position.z);
   animateEnemy(dt*1.26,true);enemy.updateMatrixWorld(true);
   if(detectSnag(dt,runTime>.75&&!c.branchShown)){c.branchShown=true;c.snagSide=snagEffect.side;c.snagAt=t}
   let face=head.getWorldPosition(vec()).add(vec(0,.13,0));
   if(t<1.85||(c.snagAt!==undefined&&t-c.snagAt<.48&&t<2.3)){
     // Running tracking shot establishes the unbalanced hunched silhouette and trailing arms.
     let f=clamp(runTime/1.16,0,1),mid=enemy.position.clone().add(vec(0,1.05,0)).addScaledVector(dir,.45),sign=c.snagSide||1;
     if(snagEffect)mid.lerp(anchorWorld(snagEffect.anchor),.30);
     cineShot(dir,4.85-.50*f,sign*(1.17-.29*f),.89,mid,51,t,.045);
     cineLight.intensity=12;cineRim.intensity=30;
   }else{
     // The lens retreats while she rapidly fills the frame, as if she is bearing down on us.
     let f=clamp((t-1.75)/1.77,0,1),d=5.2-3.3*Math.pow(f,.9),aim=face.clone().lerp(enemy.position.clone().add(vec(0,1.09,0)).addScaledVector(dir,.4),.38*(1-f));
     cineShot(dir,d,.095+.055*Math.sin(t*8),.97+.23*f,aim,58+8*f,t,.043+.025*f);
     cineLight.intensity=12-3*f;cineRim.intensity=28;
   }
   let beat=1+Math.floor(runTime*5.1);if(beat!==c.lastBeat){c.lastBeat=beat;tone(48,.19,.23,'triangle',24);if(beat%2===0)cineGrowl(.22);if(beat%3===1)crack()}
 }
 updateSnag(dt);updateFluid(dt);if(t>3.52)endCinema()
}
$('skipCinema').onclick=endCinema;
function hear(s,x,z){noise=Math.max(noise,s);let d=dist(enemy.position,{x,z});if(d<8+s*24){lastSound.set(x,0,z);target.copy(lastSound);if(enemyState!=='chase'){if(s>=.45&&startCinema())return;enemyState='investigate'}alert=2.2}}
function beginEscape(){let away=player.pos.clone().sub(enemy.position);away.y=0;if(away.length()<.1)away.set(0,0,-1);away.normalize();let best=-Infinity,heading=Math.atan2(-away.x,-away.z);for(let i=-4;i<=4;i++){let a=heading+i*.30,dx=-Math.sin(a),dz=-Math.cos(a),score=away.x*dx+away.z*dz;for(let d=1;d<=10;d++){let q={x:player.pos.x+dx*d,z:player.pos.z+dz*d};if(Math.abs(q.x)>45.5||Math.abs(q.z)>45.5||blocked(q)){score-= (11-d)*.18;break}score+=.14}if(score>best){best=score;player.yaw=a}}player.pitch=0;player.crouch=false;player.lantern=true;inventoryOpen=false;inventoryUI();escapeRun={t:0,manualGlance:0,look:0,steerRecent:0};}
let hudClock=0;function update(dt){elapsed+=dt;cinemaCooldown=Math.max(0,cinemaCooldown-dt);grace=Math.max(0,grace-dt);let f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-touchMove.y,r=(keys.KeyD?1:0)-(keys.KeyA?1:0)+touchMove.x;let arrow=(keys.ArrowLeft?1:0)-(keys.ArrowRight?1:0);if(escapeRun){escapeRun.t+=dt;escapeRun.manualGlance=Math.max(0,escapeRun.manualGlance-dt);escapeRun.steerRecent=Math.max(0,(escapeRun.steerRecent||0)-dt);let steer=clamp(arrow-r,-1,1);player.yaw+=steer*dt*LOOK.chase;if(Math.abs(steer)>.08)registerSteer();f=1;r=0;player.crouch=false;}else player.yaw+=arrow*dt*LOOK.keys;let n=Math.hypot(f,r);if(n>1){f/=n;r/=n}player.moving=n>.12;player.run=!!escapeRun||((keys.ShiftLeft||keys.ShiftRight||touchRun)&&!player.crouch&&player.stamina>.035&&player.moving);let speed=escapeRun?6.7:player.crouch?2.0:player.run?6.3:3.85;player.stamina=clamp(player.stamina+dt*(player.run?-.17:.105),0,1);if(escapeRun&&(Math.abs(player.pos.x)>44.8||Math.abs(player.pos.z)>44.8)){let into=Math.atan2(player.pos.x,player.pos.z);let a=Math.atan2(Math.sin(into-player.yaw),Math.cos(into-player.yaw));player.yaw+=a*Math.min(1,dt*2.5)}let dx=(-Math.sin(player.yaw)*f+Math.cos(player.yaw)*r)*speed*dt,dz=(-Math.cos(player.yaw)*f-Math.sin(player.yaw)*r)*speed*dt;move(player.pos,dx,dz);updateJump(dt);let footRate=player.run?.27:player.crouch?.69:.48;lastFoot+=dt;if(player.moving&&player.jumpHeight<=0&&lastFoot>footRate){lastFoot=0;tone(player.run?55:42,.09,player.crouch?.012:.045,'triangle',28);hear(player.run?.75:player.crouch?.08:.23,player.pos.x,player.pos.z)}
if(state==='cinematic')return;if(!escapeRun)updateWatchers(dt);updateTraps(dt);let twigNear=false;for(const t of twigSpots){let d=dist(player.pos,t);if(!t.used&&d<1.7)twigNear=true;if(!t.used&&player.moving&&player.jumpHeight<.13&&d<t.r+.13){t.used=true;t.obj.visible=false;crack();hear(1,player.pos.x,player.pos.z);if(state!=='cinematic')notify('A twig snapped.');break}}if(state==='cinematic')return;
let hidden=player.crouch&&player.jumpHeight<=0&&!player.lantern&&hideSpots.some(p=>dist(player.pos,p)<p.r);
let eDist=dist(enemy.position,player.pos),line=true;if(escapeRun&&escapeRun.t>12){escapeRun=null;notify(eDist>10?'You have a head start. Hide.':'Keep running.');}let vulnerable=kittens.find(k=>!k.rescued&&dist(enemy.position,k)<3.3);if(vulnerable){if(threatKitten!==vulnerable){threatKitten=vulnerable;kittenThreat=0;notify('Eileen is near a kitten. Distract her!')}if(repelTime<=0&&!escapeRun)kittenThreat+=dt;if(kittenThreat>7){vulnerable.g.visible=false;finish(false);$('title').textContent='A kitten was lost';$('lede').textContent='Eileen reached a kitten before you could save it.';return}}else{threatKitten=null;kittenThreat=0;}for(const t of treeSpots){let ux=player.pos.x-enemy.position.x,uz=player.pos.z-enemy.position.z,den=ux*ux+uz*uz,q=clamp(((t.x-enemy.position.x)*ux+(t.z-enemy.position.z)*uz)/(den||1),0,1);if(q>.1&&q<.9&&Math.hypot(enemy.position.x+q*ux-t.x,enemy.position.z+q*uz-t.z)<t.r+.16){line=false;break}}
let sees=line&&!hidden&&eDist<(player.lantern?12.5:player.crouch?4.2:7.5)*(player.lantern?1:1-moonCover*.40);
if(eDist<1.55&&!hidden&&grace<=0&&repelTime<=0){finish(false);return}if(sees){if(enemyState!=='chase'){if(startCinema())return;notify('RUN.');tone(86,.45,.19,'sawtooth',39)}enemyState='chase';lost=0;target.copy(player.pos)}if(enemyState==='chase'){if(sees||eDist<5){target.copy(player.pos);lost=0}else{lost+=dt;if(lost>4.1&&!escapeRun){enemyState='investigate';alert=3;notify('You lost Eileen. Stay quiet.')}}}else if(enemyState==='investigate'){alert-=dt;if(alert<0&&dist(enemy.position,target)<3){enemyState='roam';target.set(rand(-32,32),0,rand(-35,30))}}else if(dist(enemy.position,target)<1.6||Math.random()<dt*.018){target.set(rand(-35,35),0,rand(-37,28))}
let chase=enemyState==='chase';let es=repelTime>0?.65:chase?1.55+3.98*dartPulse(elapsed):enemyState==='investigate'?2.65:1.4;let goal=target.clone();if(repelTime>0)goal=enemy.position.clone().add(enemy.position.clone().sub(target).normalize().multiplyScalar(5));let motion=enemyAdvance(goal,es,dt),stepx=motion.x,stepz=motion.z;
enemy.position.y=terrainHeight(enemy.position.x,enemy.position.z);if(chase)detectSnag(dt);else blackTimer=Math.max(0,blackTimer-dt);updateSnag(dt)
let angle=Math.atan2(stepx,stepz);let da=Math.atan2(Math.sin(angle-enemy.rotation.y),Math.cos(angle-enemy.rotation.y));enemy.rotation.y+=da*Math.min(1,dt*(chase?10:5));animateEnemy(dt,chase);
if(eDist<15&&Math.floor(elapsed*(chase?2.7:1.15))!==Math.floor((elapsed-dt)*(chase?2.7:1.15))){let pan=Math.sin(Math.atan2(enemy.position.x-player.pos.x,-(enemy.position.z-player.pos.z))+player.yaw);tone(chase?48:63,.4,clamp((16-eDist)*.012,.015,.17),'triangle',chase?33:41,pan)}
updateFluid(dt);
noise=Math.max(0,noise-dt*.72);let k=nearestCat(), kd=k?dist(player.pos,k):dist(player.pos,exitPos);for(const a of kittens)if(!a.rescued){a.g.position.y=terrainHeight(a.x,a.z)+.05+Math.sin(elapsed*2+a.index)*.022;a.marker.material.opacity=.18+(.5+.5*Math.sin(elapsed*2.5))* .18}
if(k&&kd<14&&Math.floor(elapsed/4.3)!==Math.floor((elapsed-dt)/4.3)){let pan=Math.sin(Math.atan2(k.x-player.pos.x,-(k.z-player.pos.z))+player.yaw);tone(640,.23,.07*(1-kd/18),'sine',390,pan);setTimeout(()=>tone(700,.15,.04,'sine',450,pan),150)}
hudClock-=dt;if(hudClock<=0){hudClock=.10;let aim=k?vec(k.x,0,k.z):exitPos;let bearing=Math.atan2(aim.x-player.pos.x,-(aim.z-player.pos.z))+player.yaw;$('bearing').style.transform='rotate('+bearing+'rad)';$('hintDistance').textContent=kittenCount===5?'Lantern gate':kd<3?'Kitten is here':kd<12?'Kitten nearby':'Nearest kitten';$('stamina').style.width=(player.stamina*100)+'%';$('terrain').textContent=twigNear?'⚠ Twigs nearby':hidden?'Hidden in cover':player.jumpHeight>.05?'Airborne':player.crouch?'Crouching':moonCover>.60?'Moon obscured':'Soft ground';$('noise').textContent=noise>.72?'LOUD':noise>.23?'Footsteps':'Quiet';$('state').textContent=chase?'HUNTED BY EILEEN':enemyState==='investigate'?'EILEEN IS LISTENING':hidden?'HIDDEN':'UNSEEN';$('state').classList.toggle('danger',chase||enemyState==='investigate');$('veil').classList.toggle('danger',chase);$('prompt').textContent=k&&kd<2.3?(mobile?'Tap Rescue':'[ E ] Rescue kitten'):kittenCount===5&&kd<3?(mobile?'Tap Rescue to escape':'[ E ] Escape'):escapeRun?'EILEEN IS BEHIND YOU':nearbyHerb()?(mobile?'Tap Rescue to collect Wraithleaf':'[ E ] Collect Wraithleaf'):chase?'Break line of sight. Run.':'';$('tip').textContent=escapeRun?(mobile?'Drag to steer · Run to look back':'Mouse or A / D to steer · Space jump · B look back'):chase?'Dodge the trees. Turn off your lantern and hide.':player.crouch?'Crouched footsteps are quieter. Avoid twigs.':'Crouch to move quietly. Watch the ground.';}
if(noticeTimer>0){noticeTimer-=dt;if(noticeTimer<=0)$('notice').classList.remove('show')}
camera.position.set(player.pos.x,terrainHeight(player.pos.x,player.pos.z)+player.jumpHeight-Math.sin(player.landing/.16*Math.PI)*.055+(player.crouch?.96:1.64+(player.moving&&player.jumpHeight<=0?Math.sin(elapsed*(player.run?14:9))*.035:0)),player.pos.z);camera.rotation.order='YXZ';let viewYaw=player.yaw,viewPitch=player.pitch,roll=0;if(escapeRun){let a=escapeRun.t,auto=escapeRun.steerRecent<=0&&((a>2.6&&a<3.7)||(a>7.2&&a<8.3)),look=auto||escapeRun.manualGlance>0;escapeRun.look+=(Number(look)-escapeRun.look)*Math.min(1,dt*11);let back=Math.atan2(player.pos.x-enemy.position.x,player.pos.z-enemy.position.z),turn=Math.atan2(Math.sin(back-player.yaw),Math.cos(back-player.yaw));viewYaw=player.yaw+turn*escapeRun.look;viewPitch=-.06;roll=Math.sin(a*15)*.027*(1-escapeRun.look);camera.position.y+=Math.sin(a*16)*.065;}camera.rotation.set(viewPitch,viewYaw,roll);flash.intensity=player.lantern?42+Math.sin(elapsed*11)*.35:0;torch.visible=player.lantern;torch.position.y=-.32+(player.moving?Math.sin(elapsed*9)*.009:0);
}
// Isolated inspection view: the identical mesh and animated rig used in the chase.
const characterScene=new T.Scene();characterScene.background=new T.Color(0x111619);
const characterHemi=new T.HemisphereLight(0xb6c5e3,0x493327,1.65);characterScene.add(characterHemi);
const characterKey=new T.DirectionalLight(0xffdbbc,2.15);characterKey.position.set(3,6,4);characterScene.add(characterKey);
const characterRim=new T.DirectionalLight(0x809abc,2.7);characterRim.position.set(-4,3,-3);characterScene.add(characterRim);
const previewFloor=new T.Mesh(new T.CircleGeometry(5,48),new T.MeshStandardMaterial({color:0x1b2022,roughness:1}));previewFloor.rotation.x=-Math.PI/2;previewFloor.position.y=-.035;characterScene.add(previewFloor);
let characterAngle=.53,characterPlaying=true,characterSaved=null;
function openCharacter(){
 if(state!=='menu'||!continuousSkin)return;characterSaved={position:enemy.position.clone(),rotation:enemy.rotation.clone(),elapsed,shoulderTime};state='character';characterPlaying=true;characterAngle=.53;
 characterScene.add(enemy);enemy.position.set(0,0,0);enemy.rotation.set(0,0,0);enemy.visible=true;resetMonsterEffects();
 $('menu').classList.add('modelHidden');$('modelPreview').classList.add('show');$('previewMotion').textContent='Pause motion';elapsed=0;shoulderTime=.9;
}
function closeCharacter(){
 if(state!=='character')return;scene.add(enemy);enemy.position.copy(characterSaved.position);enemy.rotation.copy(characterSaved.rotation);elapsed=characterSaved.elapsed;shoulderTime=characterSaved.shoulderTime;characterSaved=null;state='menu';$('modelPreview').classList.remove('show');$('menu').classList.remove('modelHidden');animateEnemy(0,false);skinClock=1;
}
$('previewCharacter').onclick=openCharacter;$('previewBack').onclick=closeCharacter;
$('previewMotion').onclick=()=>{characterPlaying=!characterPlaying;$('previewMotion').textContent=characterPlaying?'Pause motion':'Play motion'};
$('previewLeft').onclick=()=>{characterAngle-=Math.PI/4};$('previewRight').onclick=()=>{characterAngle+=Math.PI/4};
function renderCharacter(dt){
 if(characterPlaying){elapsed+=dt;animateEnemy(dt,true);syncContinuousRig(dt,true)}
 
 cineCam.fov=45;cineCam.aspect=innerWidth/innerHeight;cineCam.updateProjectionMatrix();
 const aspect=innerWidth/innerHeight,r=Math.max(5.1,3.6/Math.min(1,aspect));cineCam.position.set(Math.sin(characterAngle)*r,1.80,Math.cos(characterAngle)*r+.60);cineCam.lookAt(0,1.30,.60);renderer.render(characterScene,cineCam)
}
let recoveryShown=false;
function showRecovery(message){if(recoveryShown)return;recoveryShown=true;try{renderer?.setAnimationLoop(null)}catch{}try{document.exitPointerLock?.()}catch{}$('recoverReason').textContent=message;$('recovery').classList.add('show')}
$('restartSafe').onclick=()=>{const u=new URL(location.href);u.searchParams.set('safe','1');location.replace(u.href)};
async function init(){try{renderer=new T.WebGPURenderer({antialias:false,alpha:false,forceWebGL:mobile||safeMode||!navigator.gpu});applyRenderScale();applyQualityLighting();renderer.shadowMap.type=T.PCFShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;game.prepend(renderer.domElement);await renderer.init();renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();showRecovery('The graphics context was lost. Restart in safe mode.')});renderer.backend?.device?.lost?.then(info=>showRecovery('The graphics device stopped. Restart in safe mode.'));await environmentMaterials();await sculptEileen();if(safeMode)disableWindShaders();gpu=renderer.backend?.isWebGPUBackend===true;$('version').textContent='ALPHA / 21 · '+(gpu?'WEBGPU':'WEBGL FALLBACK');camera.position.set(0,5.5,39);camera.lookAt(0,1.5,-12);renderer.domElement.addEventListener('pointerdown',e=>{if(state!=='play'||inventoryOpen)return;let touch=e.pointerType==='touch'||mobile;if(touch&&e.clientX<innerWidth*.40)return;if(lookPointer!==null&&lookPointer!==e.pointerId)return;dragging=true;lookPointer=e.pointerId;lastX=e.clientX;lastY=e.clientY;try{renderer.domElement.setPointerCapture(e.pointerId)}catch{}if(!touch){try{renderer.domElement.requestPointerLock?.()?.catch?.(()=>{})}catch{}}});renderer.domElement.addEventListener('lostpointercapture',endLook);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();cineCam.aspect=innerWidth/innerHeight;cineCam.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});renderer.setAnimationLoop(ms=>{let realDt=Math.max(0,(ms-lastTime)/1000),dt=clamp(realDt,0,.10);lastTime=ms;try{samplePerformance(realDt);if(state==='character'){renderCharacter(dt);return}updateSky(dt);updateWind(dt);if(state==='play'){let steps=Math.max(1,Math.ceil(dt/.033)),h=dt/steps;for(let i=0;i<steps&&state==='play';i++)update(h)}else if(state==='cinematic')updateCinema(dt);else if(state==='menu'){camera.position.x=Math.sin(ms*.00012)*2;camera.lookAt(0,1.3,-12)}const view=state==='cinematic'?cineCam:camera;updateFoliage(dt,view);updateShadow(dt,view);updateKittenGlow(view);updateLocalLantern(view);const enemyDistance=dist(enemy.position,view.position);enemy.visible=enemyDistance<30||state==='cinematic';if(enemy.visible)syncContinuousRig(dt,enemyDistance<12||state==='cinematic');else skinClock=1;renderer.render(scene,view)}catch(e){if(disableWindShaders()){console.warn('Retrying without wind shaders',e);return}console.error(e);showRecovery('Rendering stopped. Restart in safe mode.')}});$('start').disabled=false;$('previewCharacter').disabled=false;$('start').textContent='Enter the forest'}catch(err){console.error(err);$('start').textContent='Unable to start';$('error').textContent='Your browser could not initialise 3D graphics. Try a current Safari, Chrome or Edge browser.';showRecovery('3D graphics could not initialise. Restart in safe mode.')}}
animateEnemy(.01,false);init();
