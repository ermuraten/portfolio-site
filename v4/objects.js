import * as T from './vendor/three.module.min.js';

// Shared world-space rain rings for the paving, the carriageway and the basins.
export const rainRipples=`
  vec2 hash22(vec2 p){
    vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.xx+p3.yz)*p3.zy);
  }
  vec2 shower(vec2 p){
    vec2 grid=p*2.61;
    vec2 h=hash22(floor(grid));
    vec2 d=fract(grid)-(.24+.52*h);
    float r=length(d),a=fract(seconds*1.52+h.x*23.);
    float x=(r-.27*a);
    return normalize(d+vec2(.0001))*sin(137.*x)*exp(-1250.*x*x)*(1.-a);
  }
`;
export const W=7.68, GAP=6.4, WIDTH=10.6;
export const position=n=>n*W+Math.floor(n/5)*GAP;
export const textureNames=['tailor','music','botany','books','clock'];
const loader=new T.TextureLoader();
export async function textures(){
  const bank={};
  await Promise.all([...textureNames,'stone','lane','brick','gilt','opposite','panel','inlay','gallery','masonry','skyline'].map(async name=>{
    const tex=await loader.loadAsync('world/'+name+'.webp');
    tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=4;
    if(name==='stone')tex.wrapS=tex.wrapT=T.RepeatWrapping;
    bank[name]=tex;
  }));
  return bank;
}
const unit=new T.PlaneGeometry(), cube=new T.BoxGeometry();
const basic=options=>new T.MeshBasicMaterial(options);
function place(parent,geo,mat,x,y,z,w=1,h=1,d=1){
  const obj=new T.Mesh(geo,mat);
  obj.scale.set(w,h,d); obj.position.set(x,y,z);parent.add(obj);return obj;
}
function sheet(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}
function lettering(ctx,label,w,h,size,spacing=4){
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='600 '+size+'px Cinzel, Georgia';ctx.letterSpacing=spacing+'px';
  const g=ctx.createLinearGradient(0,h*.12,0,h*.88);
  ['#cf9e52','#fff1b7','#e3b362','#ffdf98'].forEach((col,i)=>g.addColorStop(i/3,col));
  ctx.fillStyle=g;ctx.shadowColor='#080504';ctx.shadowOffsetY=3;ctx.shadowBlur=6;
  ctx.fillText(label,w/2,h*.54,w*.96);
}
export function display(p,bank,group){
  const screen=sheet(1056,686,(ctx,w,h)=>{
    ctx.drawImage(bank.gilt.image,0,0,w,h);
    ctx.fillStyle='#151619';ctx.fillRect(73,80,910,526);
    ctx.fillStyle='#c19758';ctx.font='500 24px "DM Sans"';ctx.textAlign='center';
    ctx.fillText(p.kategorie_label.toUpperCase(),528,221);
    ctx.save();ctx.translate(98,265);lettering(ctx,p.anzeigename,860,140,68);ctx.restore();
    ctx.fillText(p.tags.slice(0,3).join('   ·   '),528,480,800);
  });
  const image=p.bilder[0];
  if(image){
    const pic=new Image();
    pic.onload=()=>{
      if(!group.parent)return;
      const ctx=screen.image.getContext('2d');
      ctx.fillStyle='#100e0b';ctx.fillRect(73,80,910,526);
      const s=Math.min(910/pic.width,526/pic.height);
      ctx.drawImage(pic,528-pic.width*s/2,343-pic.height*s/2,pic.width*s,pic.height*s);
      screen.needsUpdate=true;group.userData.dirty=true;
    };
    pic.src='../'+image.src;
  }
  return screen;
}

// Each architectural section keeps its own UV rectangle and real depth.
// The reveals and ledges meet even when the visitor looks along the building.
function relief(boxes){
  const verts=[],uv=[],colors=[];
  function face(a,b,c,d,rect,brightness){
    const [l,t,r,f]=rect;
    verts.push(...a,...b,...c,...a,...c,...d);
    uv.push(l,f,r,f,r,t,l,f,r,t,l,t);
    for(let i=0;i<6;i++)colors.push(brightness,brightness,brightness);
  }
  for(const [x,y,x2,y2,front,back=-.42,light=1] of boxes){
    const l=x*.005-3.3,r=x2*.005-3.3,t=(1024-y)*.005,b=(1024-y2)*.005;
    const u=x/1536,v=1-y/1024,U=x2/1536,V=1-y2/1024;
    const a=[l,b,front],c=[r,t,front],d=[l,t,front],e=[r,b,front];
    const A=[l,b,back],C=[r,t,back],D=[l,t,back],E=[r,b,back];
    face(a,e,c,d,[u,v,U,V],light);
    if(front<=back)continue;
    face(A,a,d,D,[u,v,Math.min(u+.006,U),V],.58);
    face(e,E,C,c,[Math.max(U-.006,u),v,U,V],.55);
    face(d,c,C,D,[u,v,U,v-.004],.84);
    face(A,E,e,a,[u,V+.005,U,V],.22);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeBoundingSphere();return geo;
}
const facade=relief([
  [0,127,1536,166,.31],[0,166,1536,222,.2],[0,222,1536,328,.125],
  [0,328,1536,354,.235],[0,354,89,1024,.135],
  [89,354,1117,824,-.39,-.39,.92],
  [89,824,1117,853,.22],[89,853,1117,990,.08],[89,990,1117,1024,.17],
  [1117,354,1203,1024,.15],[1203,354,1448,452,-.03],[1448,354,1536,1024,.15],
  [1203,995,1448,1024,.1],[1203,452,1448,995,-.415,-.415,.34],
  ...[0,1117,1448].flatMap((x,i)=>[[x,354,[89,1203,1536][i],387,.19,.12],[x,793,[89,1203,1536][i],853,.205,.12],[x,986,[89,1203,1536][i],1024,.21,.12]])
]);
function section(u,width){
  const plane=new T.PlaneGeometry();
  const uv=plane.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setX(i,u+width*uv.getX(i));
  return plane;
}
const sections=Array.from({length:6},(_,i)=>section(i/6,1/6));
const inside=section(.29,.156);
const leaf=relief([[1203,452,1448,995,.02,-.042]]);
leaf.translate(-3.94,0,0);
const trim=new T.MeshStandardMaterial({color:0x6d4023,roughness:.36,metalness:.2});
const iron=new T.MeshStandardMaterial({color:0x2d3536,roughness:.36,metalness:.55});
const brass=new T.MeshStandardMaterial({color:0xbb8041,roughness:.33,metalness:.42});

const glowMap=sheet(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64);
  for(const [r,a] of [[0,1],[.08,.72],[.24,.32],[.55,.083],[1,0]])g.addColorStop(r,'rgba(255,154,59,'+a+')');
  c.fillStyle=g;c.fillRect(0,0,128,128);
});
const glowMat=new T.SpriteMaterial({map:glowMap,blending:T.AdditiveBlending,depthWrite:false,opacity:.76});
export function glow(g,x,y,z,d){
  const flare=new T.Sprite(glowMat);flare.position.set(x,y,z);flare.scale.setScalar(d);g.add(flare);
}
const lathe=profile=>new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),24);
const post=lathe([[.17,0],[.17,.08],[.14,.11],[.14,.15],[.155,.17],[.13,.22],[.1,.42],[.125,.48],[.125,.51],[.072,.55],[.05,.72],[.058,.75],[.043,.8],[.039,2.52],[.057,2.54],[.06,2.58],[.043,2.61],[.06,2.66],[.115,2.72],[.085,2.75]]);
const top=lathe([[.111,3.31],[.067,3.38],[.036,3.395],[.052,3.42],[.04,3.45],[.016,3.46],[.004,3.55]]);
const lid=new T.CylinderGeometry(.112,.318,.142,4);
const glass=new T.CylinderGeometry(.25,.147,.46,4);
const lit=basic({map:sheet(128,128,c=>{
  const g=c.createLinearGradient(0,0,0,128);
  ['#cc712d','#fff4ba','#fffef2','#ffa94d'].forEach((col,i)=>g.addColorStop(i/3,col));
  c.fillStyle=g;c.fillRect(0,0,128,128);
})});
const rim=new T.CylinderGeometry(1,1,1,24);
const finial=new T.SphereGeometry(.062,16,12);
export function lamp(g,x,z){
  const obj=new T.Group();obj.position.set(x,0,z);g.add(obj);
  place(obj,post,iron,0,0,0);place(obj,top,iron,0,0,0);
  place(obj,lid,iron,0,3.285,0);place(obj,glass,lit,0,2.981,0);
  for(const [y,r,h] of [[.142,.146,.019],[.455,.12,.021],[.724,.057,.024],[2.55,.061,.022],[2.707,.1,.036],[3.395,.05,.02]])
    place(obj,rim,brass,0,y,0,r,h,r);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    const bar=place(obj,cube,iron,.2*Math.sin(a),2.98,.2*Math.cos(a),.024,.49,.024);
    bar.rotation.order='YXZ';bar.rotation.y=a;bar.rotation.x=.22;
  }
  for(const [y,w] of [[2.74,.22],[3.202,.392],[3.229,.437]]){
    const edge=place(obj,cube,iron,0,y,0,w,.028,w);edge.rotation.y=.7854;
  }
  glow(obj,0,2.99,.186,2.25);glow(obj,0,3,-.17,1.9);
  return obj;
}
export function block(n,p,id,bank){
  const group=new T.Group();group.position.x=position(n);
  const type=textureNames[id%5], map=bank[type];
  const mat=basic({map,vertexColors:true});
  place(group,facade,mat,0,0,0);
  const door=place(group,leaf,mat,3.94,0,0);
  place(door,finial,brass,-1.075,1.48,.065,.75,1,.8);
  const entry=basic({map,color:0xdfc3a9});
  place(group,inside,entry,3.325,1.505,-.40,1.23,2.77);
  const own=[mat,entry];
  const art=(tex,x,y,z,w,h,transparent=false,color=0xffffff)=>{
    const m=basic({map:tex,color,transparent,depthWrite:!transparent});
    own.push(m);return place(group,unit,m,x,y,z,w,h);
  };
  const title=sheet(2048,108,(c,w,h)=>lettering(c,p.anzeigename.toUpperCase(),w,h,78,10));
  const plate=sheet(256,80,(c,w,h)=>{
    c.textAlign='center';c.textBaseline='middle';c.fillStyle='#37230f';c.font='600 55px Cinzel';c.fillText('Nº '+String(id+1).padStart(2,'0'),w/2,44);
  });
  art(title,.54,3.74,.129,5.74,.305,true);
  art(plate,3.3,3.12,-.024,.865,.27,true);
  const picture=display(p,bank,group);
  art(picture,0,2.012,-.11,2.34,1.43,false,0xf5e2c6);
  place(group,cube,trim,0,2.012,-.158,2.34,1.43,.09);
  for(const sign of [-1,1]){
    const leg=place(group,cube,trim,sign*.55,1.18,-.21,.062,.5,.067);
    leg.rotation.z=sign*.25;
  }
  place(group,cube,brass,0,1.288,-.132,1.55,.034,.15);
  const reflection=art(bank.lane,-.285,2.18,.025,5.13,2.33,true,0xb7d3f0);
  reflection.material.opacity=.068;reflection.material.blending=T.AdditiveBlending;
  for(const x of [2.54,4.164])glow(group,x,2.73,.26,1.36);
  art(bank.brick,.54,7.035,-.05,W,5.12,false,0x939eaf);
  if(id%3===0)art(bank.brick,.54,12.15,-.05,W,5.12,false,0x737e90);
  for(const y of [4.625,7.19,9.7])place(group,cube,iron,.54,y,.038,W,.06,.24);
  // Opposite block has no interactive displays.
  const row=basic({map:bank.opposite,color:0x9baac0});own.push(row);
  function houses(cx,span,offset){
    for(let i=0;i<2;i++){
      const sectionX=cx+(i-.5)*span/2;
      place(group,sections[(offset+i)%6],row,sectionX,4.32,WIDTH,span/2+.006,8.65).rotation.y=Math.PI;
      glow(group,sectionX-span*.151,2.43,WIDTH-.11,1.48);
    }
    place(group,cube,iron,cx,8.67,WIDTH,span,.17,.34);
    const roof=place(group,cube,iron,cx,9.23,WIDTH+.66,span,.16,2.35);
    roof.rotation.x=-.58;
  }
  houses(.54,W,id*2);
  if(id%5===0)houses(-3.3-GAP/2,GAP,id*2+2);
  let light=null;
  if(id%2===0)light=lamp(group,-1.57,2.45);
  Object.assign(group.userData,{id,door,light,reflection,dispose(){
    for(const x of [...own,title,plate,picture])x.dispose();
  }});
  return group;
}

export function ground(scene,bank,mirror){
  // Raster sharing a local origin keeps light positions stable over many laps.
  const pools=new Float32Array(10).fill(1000),headlamps=new T.Vector2(1000,1000);
  const clock={value:0},rain={value:1};
  const surface=new T.ShaderMaterial({
    uniforms:{reflectedVP:{value:mirror.vp},origin:{value:scene.position},seconds:clock,rain,headlamps:{value:headlamps},pools:{value:pools},slate:{value:bank.stone},mirror:{value:mirror.texture}},
    vertexShader:`
    uniform mat4 reflectedVP;
    uniform vec3 origin;
    varying vec3 pos;
    varying vec4 clip;
    void main(){
      vec4 world=modelMatrix*vec4(position,1.);
      pos=world.xyz-origin;
      clip=reflectedVP*world;
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    fragmentShader:`
    uniform vec3 origin;
    uniform float seconds,rain;
    ${rainRipples}
    uniform sampler2D slate,mirror;
    uniform float pools[10];
    uniform vec2 headlamps;
    varying vec3 pos;
    varying vec4 clip;
    void main(){
      float side=min(pos.z,10.6-pos.z);
      float road=smoothstep(2.78,2.81,side);
      vec2 uv=pos.xz/(3.5-1.6*road);
      vec3 rock=texture2D(slate,uv).rgb;
      float v=dot(rock,vec3(.3,.5,.2));
      float ripple=texture2D(slate,uv*2.7).g;
      vec2 offset=(vec2(v,ripple)-.1)*mix(vec2(.09,.36),vec2(.043,.152),road);
      float range=1.-smoothstep(5.,14.,distance(cameraPosition-origin,pos));
      float runoff=texture2D(slate,pos.xz*.114).r;
      float puddle=rain*range*smoothstep(.062,.193,runoff+.42*v)*smoothstep(.021,.088,v);
      vec2 rings=shower(pos.xz)+.67*shower(pos.zx*.783+.17).yx;
      float wake=0.;
      for(int i=0;i<2;i++){
        float dx=pos.x-headlamps[i]-1.32;
        float dz=abs(pos.z-6.53)-.75;
        float fade=smoothstep(-.11,.16,dx)*(1.-smoothstep(.1,2.38,dx));
        float outside=abs(dz)-.055*dx;
        wake+=fade*exp(-164.*outside*outside)*sin(72.*outside-12.*dx+1.47*ripple);
      }
      offset=mix(offset,offset*.28+vec2(.009,.039)*rings+.019*wake,puddle);
      vec2 tc=clip.xy/clip.w*.5+.5;
      vec3 refl=texture2D(mirror,clamp(tc+offset,0.,1.)).rgb;
      float w=clamp(1.0-abs(normalize(cameraPosition-origin-pos).y),0.,1.);
      float wet=mix(smoothstep(.018,.19,v),.27+.73*smoothstep(.014,.136,v),rain*road);
      vec3 col=rock*vec3(.56,.59,.65)*(1.-road*.53)+refl*(.16+.54*w+.134*rain*road)*wet;
      col=mix(col,refl*(.29+.52*w)+rock*.192,.5*puddle);
      col+=puddle*(.11*abs(wake)+.123*max(0.,rings.x+.48*rings.y))*vec3(.71,.875,.98);
      col+=vec3(.22,.098,.023)*exp(-abs(side)*1.75)*(.45+wet);
      float pool=0.;
      for(int i=0; i<10; i++){
        vec2 off=(pos.xz-vec2(pools[i],2.45))*vec2(.65,.55);
        pool+=exp(-dot(off,off)*1.25);
      }
      col+=pool*vec3(.23,.105,.032)*(wet*.76+.22);
      for(int i=0;i<2;i++){
        float forward=headlamps[i]-pos.x-1.92;
        float offset=abs(pos.z-6.53)-.63;
        float spread=.14+.17*max(0.,forward);
        float beam=smoothstep(.04,1.17,forward)*(1.-smoothstep(1.55,6.1,forward));
        col+=vec3(.69,.406,.128)*beam*exp(-offset*offset/(spread*spread))*(wet*.52+.06)*(rock.r+.202);
      }
      float haze=smoothstep(14.,42.,distance(cameraPosition-origin,pos));
      gl_FragColor=vec4(mix(col,vec3(.064,.112,.165),haze),1.);
      #include <colorspace_fragment>
    }`
  });
  const ground=new T.Group();scene.add(ground);
  for(const [z,y,d] of [[1.395,0,2.79],[5.3,-.12,5.03],[10.28,0,4.94]]){
    const floor=place(ground,unit,surface,0,y,z,202,d);floor.rotation.x=-Math.PI/2;
  }
  for(const z of [2.76,7.84])place(ground,cube,iron,0,-.061,z,202,.13,.098);
  ground.userData={pools,headlamps,clock,rain};return ground;
}
