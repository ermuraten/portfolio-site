import * as T from './vendor/three.module.min.js';

const pi=Math.PI,tau=2*pi,{clamp,lerp}=T.MathUtils;
const ease=n=>{n=clamp(n,0,1);return n*n*(3-2*n)};
const hour=i=>['XIII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][i];

// One continuous space. The lock is at the north end of the entry passage.
// The book, galleries, clock and open doorway stay in place during the reveal.
export function vault(bank,kind,opened){
  const scene=new T.Scene(),owned=new Set(),own=v=>{owned.add(v);return v};
  scene.background=new T.Color(0x040c16);
  scene.fog=new T.FogExp2(0x11283a,.041);
  const targets=[],actions=[];
  const solid=own(new T.BoxGeometry()),pane=own(new T.PlaneGeometry());
  const post=own(new T.CylinderGeometry(.5,.5,1,16)),round=own(new T.SphereGeometry(.5,20,12));
  const disk=own(new T.CircleGeometry(.5,96)),circles=new Map();
  function at(g,m,x=0,y=0,z=0,rot=0){
    m.position.set(x,y,z);m.rotation.y=rot;g.add(m);return m;
  }
  const group=(g,...args)=>at(g,new T.Group(),...args);
  const mat=(color,settings={})=>own(new T.MeshStandardMaterial({color,roughness:.72,...settings}));
  const flat=(color,settings={})=>own(new T.MeshBasicMaterial({color,...settings}));
  const bronze=mat(0xad713a,{metalness:.51,roughness:.41}),brass=mat(0xf6c783,{metalness:.4,roughness:.29});
  const black=mat(0x152026),wood=mat(0x542a1b),oak=mat(0x281718),teal=mat(0x114354);
  for(const finish of [bronze,brass,black,wood,oak,teal]){
    finish.onBeforeCompile=shader=>{
      shader.uniforms.patina={value:bank.stone};
      shader.vertexShader='varying vec3 grain;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n grain=(modelMatrix*\n#ifdef USE_INSTANCING\ninstanceMatrix*\n#endif\nvec4(position,1.)).xyz;');
      shader.fragmentShader='varying vec3 grain; uniform sampler2D patina;\n'+shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n vec2 uvGrain=vec2(grain.x+grain.z*.7,grain.y+grain.z*.34);float grainA=texture2D(patina,uvGrain*vec2(.35,.91)).r;float grainB=texture2D(patina,uvGrain*.15).g;diffuseColor.rgb*=clamp(.24+grainA*2.7+grainB*1.3,.33,1.15);');
    };
  }
  const gold=flat(0xffcb71),fire=flat(0xfff2c0),ice=flat(0xa6eeff);
  const stone=mat(0xaab8c6,{map:bank.stone,bumpMap:bank.stone,bumpScale:.035});
  const floor=mat(0x75939d,{map:bank.stone,bumpMap:bank.stone,bumpScale:.06,roughness:.39});
  let seed=127;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function paint(w,h,draw){
    const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
    const t=own(new T.CanvasTexture(c));t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
  }
  function obj(g,geo,m,x,y,z,w=1,h=1,d=1){
    const o=at(g,new T.Mesh(geo,m),x,y,z);o.scale.set(w,h,d);return o;
  }
  const box=(g,...args)=>obj(g,solid,...args);
  const panel=(g,...args)=>obj(g,pane,...args);
  const cylinder=(g,...args)=>obj(g,post,...args);
  const ball=(g,...args)=>obj(g,round,...args);
  function ring(g,m,x,y,z,r,thick,arc=tau){
    const key=[r,thick,arc].join();
    if(!circles.has(key))circles.set(key,own(new T.TorusGeometry(r,thick,8,Math.ceil(88*arc/tau),arc)));
    return obj(g,circles.get(key),m,x,y,z);
  }
  const light=(g,c,intensity,r,x,y,z)=>at(g,new T.PointLight(c,intensity,r,1.8),x,y,z);
  const aura=paint(128,128,c=>{
    const f=c.createRadialGradient(64,64,0,64,64,64);
    for(const [a,b] of [[0,1],[.06,.83],[.21,.38],[.52,.11],[1,0]])f.addColorStop(a,'rgba(255,255,255,'+b+')');
    c.fillStyle=f;c.fillRect(0,0,128,128);
  });
  const soft=(color,opacity)=>flat(color,{map:aura,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending});
  const amber=soft(0xff9f40,.81),warm=soft(0xff9135,.33),blue=soft(0x4abffa,.45);
  const shadow=flat(0x050307,{map:aura,transparent:true,opacity:.99,depthWrite:false});
  function pool(g,m,x,z,w,d,y=.012){return panel(g,m,x,y,z,w,d).rotateX(-pi/2)}
  function icon(c,x,y,r,n=8){
    c.beginPath();
    for(let i=0;i<2*n;i++){
      const a=i*pi/n,l=i%2?r*.22:r;
      c.lineTo(x+l*Math.sin(a),y+l*Math.cos(a));
    }
    c.closePath();c.fill();
  }
  function stroke(c,r,width,col){
    c.lineWidth=width;c.strokeStyle=col;c.beginPath();c.arc(0,0,r,0,tau);c.stroke();
  }
  function dial(seal){
    return paint(1024,1024,c=>{
      c.translate(512,512);
      const f=c.createRadialGradient(0,0,80,0,0,515);
      f.addColorStop(0,seal?'#162128':'#166183');f.addColorStop(.59,'#0e2939');f.addColorStop(.72,'#071522');
      f.addColorStop(.91,'#152233');f.addColorStop(1,'#573615');
      c.fillStyle=f;c.fillRect(-512,-512,1024,1024);
      for(let j=0;j<3200;j++){
        const a=tau*rand(),r=365*Math.sqrt(rand());
        c.fillStyle='rgba(180,232,255,'+rand()*.84+')';c.fillRect(r*Math.cos(a),r*Math.sin(a),rand()*3,rand()*3);
      }
      for(const r of [505,493,481,460,378,367,358,308,148,142,84])stroke(c,r,r%2?7:2,'#e5af60');
      for(let j=0;j<156;j++){
        c.rotate(tau/156);c.fillStyle=j%3?'#d7ad64':'#ffe6ad';
        c.fillRect(-1.6,462,3.2,j%3?9:17);
      }
      for(let j=0;j<13;j++){
        c.font='600 47px Cinzel, Georgia';c.fillStyle='#ffdc93';c.textAlign='center';c.textBaseline='middle';
        c.fillText(hour(j),0,-418);icon(c,0,-332,15,4);
        c.strokeStyle='#e2ac58b8';c.lineWidth=1.8;c.beginPath();c.ellipse(0,-153,65,155,0,0,tau);c.stroke();
        c.rotate(tau/26);icon(c,0,-418,9,4);c.rotate(tau/26);
      }
      c.fillStyle='#ffd071';icon(c,0,0,138,26);
      c.fillStyle='#101e29';c.beginPath();c.arc(0,0,67,0,tau);c.fill();
      if(seal){c.fillStyle='#ffe095';c.font='600 43px Cinzel';c.fillText('XIII',0,0)}
    });
  }
  // Old leather bindings. Alternating sets, missing volumes and worn gilt tooling.
  const bindings=paint(2048,1536,(c,w,h)=>{
    c.fillStyle='#080709';c.fillRect(0,0,w,h);
    const hues=['#793422','#966739','#61492f','#66392c','#873d2b','#426057','#484456','#a3582b','#5b2524','#254857'];
    for(let y=0;y<h;y+=192){
      let color,n=0,wide=30,high=155;
      for(let x=0;x<w;){
        if(--n<1){n=1+Math.floor(rand()*7);wide=19+Math.floor(36*rand());color=hues[Math.floor(rand()*hues.length)];high=124+61*rand()}
        const width=wide-2,height=high-rand()*6;
        c.save();c.translate(x,y+191);if(n===1&&rand()<.27){c.rotate(-.083);x+=14}
        c.fillStyle=color;c.fillRect(0,-height,width,height);
        const glaze=c.createLinearGradient(0,0,width,0);
        for(const [off,col] of [[0,'#000c'],[.11,'#facb9040'],[.38,'#ffe0a918'],[.78,'#1c0c0733'],[1,'#000c']])glaze.addColorStop(off,col);
        c.fillStyle=glaze;c.fillRect(0,-height,width,height);
        c.fillStyle='#1b0e0b93';c.fillRect(3,-height*.82,width-6,height*.24);
        for(const k of [.05,.11,.25,.57,.81,.9,.95]){
          const v=-height*k;c.fillStyle='#110902';c.fillRect(1,v+2,width-2,2);
          c.fillStyle='#f8c47eae';c.fillRect(2,v,width-4,2);
        }
        for(const k of [.66,.695,.73])c.fillRect(width*.2,-height*k,width*.6,1.7);
        icon(c,width/2,-height*.4,width*.21,4);
        c.restore();x+=wide;
        if(rand()<.03)x+=32;
      }
      const shade=c.createLinearGradient(0,y,0,y+192);
      shade.addColorStop(0,'#000e');shade.addColorStop(.45,'#0f030000');shade.addColorStop(.87,'#0d070011');shade.addColorStop(1,'#090400ca');
      c.fillStyle=shade;c.fillRect(0,y,w,192);
    }
    for(let i=0;i<50000;i++){c.fillStyle=rand()<.5?'#12090155':'#f3d9ac29';c.fillRect(rand()*w,rand()*h,2,2)}
  });
  const shelves=[0,1,2,3].map(i=>{
    const t=own(bindings.clone());t.wrapS=T.RepeatWrapping;t.offset.x=i*.249;t.needsUpdate=true;
    return mat(0xffe6ce,{map:t,emissive:0x552f1c,emissiveMap:t});
  });
  // All static architectural details are instanced by shape and surface.
  function batch(g){
    g.updateMatrixWorld(true);
    const buckets=new Map(),inv=g.matrixWorld.clone().invert();
    g.traverse(o=>{
      if(!o.isMesh)return;
      const key=o.geometry.id+'/'+o.material.id;
      if(!buckets.has(key))buckets.set(key,[]);
      buckets.get(key).push(o);
    });
    for(const list of buckets.values()){
      if(list.length<3)continue;
      const {geometry,material}=list[0],mesh=own(new T.InstancedMesh(geometry,material,list.length));
      list.forEach((o,i)=>{mesh.setMatrixAt(i,o.matrixWorld.premultiply(inv));o.removeFromParent()});
      g.add(mesh);
    }
    for(const child of [...g.children])if(child.isGroup&&!child.children.length)child.removeFromParent();
  }
  const shell=group(scene),radius=8.6,bays=16,unit=2*radius*Math.tan(pi/bays);
  const hemi=new T.HemisphereLight(0xc0e2ff,0xd39872,.74);scene.add(hemi);
  at(scene,new T.DirectionalLight(0xc2dbff,.7),-4,9,6);
  function lantern(g,x,y,z,s=1){
    const l=group(g,x,y,z);l.scale.setScalar(s);
    cylinder(l,fire,0,0,0,.158,.36,.158);
    for(const side of [-1,1]){
      cylinder(l,bronze,0,.19*side,0,.24,.055,.24);
      ball(l,brass,0,.241*side,0,.161,.117,.161);
      box(l,black,.084*side,0,.041,.016,.37,.017);
    }
    panel(l,amber,0,0,.13,1.5,1.68);
    panel(l,warm,0,0,.11,3.6,3.6);
  }
  // A tall drum with three storeys, recessed books and overhanging galleries.
  const floorY=3.68;
  const leather=[mat(0x751e14),mat(0x113b3a),mat(0x633225),mat(0x26263b)];
  const paper=mat(0xb1936a);
  function stack(shelf,x,z,count){
    const stack=group(shelf,x,0,z);
    pool(stack,shadow,0,0,1.56,1.25);
    let h=0;
    for(let i=0;i<count;i++){
      const height=.071+.059*rand(),width=.41+rand()*.19;
      const volume=group(stack,.045*Math.sin(i),h,0,.54*rand()-.27);
      const cloth=leather[Math.floor(4*rand())];
      box(volume,paper,0,height/2,0,width-.026,height-.014,.373);
      for(const y of [.006,height-.006])box(volume,cloth,0,y,0,width,.012,.394);
      box(volume,cloth,0,height/2,.189,width,height,.024);
      for(const side of [-1,1])box(volume,bronze,width*.39*side,height/2,.205,.013,height,.007);
      box(volume,brass,0,height/2,.204,.137,.011,.006);
      h+=height;
    }
  }
  for(let i=0;i<bays;i++){
    const a=i*tau/bays,g=group(shell,-Math.sin(a)*radius,0,-Math.cos(a)*radius,a);
    for(let tier=0;tier<3;tier++){
      const bottom=tier*floorY,y=bottom+1.84;
      if(i===bays/2&&tier===0)continue;
      panel(g,shelves[(i+tier*3)%4],0,y,-.04,unit+.05,3.6);
      for(let j=0;j<=8;j++){
        box(g,wood,0,bottom+.04+j*.45,.09,unit+.05,.047,.33);
        box(g,bronze,0,bottom+.047+j*.45,.266,unit+.04,.013,.012);
      }
      box(g,wood,0,y,.07,.068,3.6,.33);
      for(const [dy,h,d,m] of [[.135,.24,.42,oak],[.23,.04,.47,brass],[3.52,.29,.49,wood],[3.37,.04,.48,bronze]]){
        box(g,m,0,bottom+dy,d/2-.06,unit+.06,h,d);
      }
      const end=unit/2;
      for(const side of [-1,1]){
        const x=(end-.086)*side;
        cylinder(g,teal,x,y,.26,.245,3.46,.245);
        for(const dy of [.31,.45,3.12,3.25])cylinder(g,bronze,x,bottom+dy,.26,.305,.078,.305);
      }
      ring(g,wood,0,bottom+1.8,.29,1.55,.085,pi);
      ring(g,bronze,0,bottom+1.8,.362,1.52,.019,pi);
      if(tier===0){
        lantern(g,end-.148,2.14,.6,1.12);
        pool(g,warm,end-.22,.92,3.18,3.45);
      }else{
        const ledge=unit*.936;
        for(const [dy,h,d,m] of [[-.115,.2,1.15,oak],[.006,.082,1.17,bronze],[.072,.053,1.11,wood]]){
          box(g,m,0,bottom+dy,d*.5,ledge,h,d);
        }
        for(const dy of [.23,.83])box(g,bronze,0,bottom+dy,1.12,unit*.884,.047,.07);
        for(let j=-5;j<=5;j++){
          box(g,black,j*.271,bottom+.475,1.12,.033,.79,.035);
          box(g,brass,j*.271,bottom+.53,1.12,.085,.085,.049).rotation.z=pi/4;
        }
        if((tier+i)%2===0)lantern(g,0,bottom+.35,1.21,.85);
      }
      panel(g,warm,0,bottom+1.68,.321,unit,4.35);
    }
    box(g,teal,0,11.38,.05,unit+.1,.78,.62);
    if([2,5,10,13,15].includes(i)){
      const ladder=group(g,i%2?-.84:.67,0,.96);ladder.rotation.x=-.142;
      for(const x of [-.322,.322]){
        box(ladder,wood,x,1.73,0,.086,3.54,.103);
        for(const y of [.091,3.28,3.48])box(ladder,brass,x,y,0,.104,.085,.118);
      }
      for(let j=0;j<12;j++)box(ladder,bronze,0,.218+.277*j,0,.57,.047,.107);
      pool(g,shadow,ladder.position.x,.9,1.71,.78);
    }
    if(i!==8){
      stack(g,i%2?.74:-.66,.72,3+(7*i)%6);
      if(i%3===0)stack(g,i%2?.18:-.14,.77,3);
    }
    for(const y of [11.08,11.58])box(g,brass,0,y,.42,unit+.05,.076,.114);
    // Vault ribs converge on the oculus.
    const rib=group(g,0,11.66,0);
    for(let n=0;n<12;n++){
      const p=n/12,q=(n+1)/12;
      const h=t=>3.6*Math.sin(t*pi*.5),d=t=>.28+t*6.28;
      box(rib,bronze,0,(h(p)+h(q))/2,(d(p)+d(q))/2,.147,.162,Math.hypot(h(q)-h(p),d(q)-d(p))+.027).rotation.x=-Math.atan2(h(q)-h(p),d(q)-d(p));
    }
  }
  const domeMat=mat(0x20435a,{side:T.BackSide});
  obj(shell,own(new T.SphereGeometry(1,64,28,0,tau,0,pi/2)),domeMat,0,11.4,0,9.25,4.28,9.25);
  for(const r of [2.4,2.61,4.42,6.52])ring(shell,bronze,0,11.43+4.05*Math.sqrt(1-(r/8.9)**2),0,r,.067).rotation.x=pi/2;
  obj(shell,disk,ice,0,15.08,0,4.86,4.86).rotation.x=pi/2;
  for(let i=-2;i<=2;i++)box(shell,black,0,15,.74*i,4.73,.12,.068);
  light(scene,0x68cfff,97,14,0,9.1,1);
  light(scene,0xffbb60,56,10,0,4.3,-1.7);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++)pool(shell,floor,(i-1.5)*4.5,(j-1.5)*4.5,4.5,4.5,0);
  for(const r of [1.48,1.57,2.36,2.44,4.1,6.42,6.55]){
    ring(shell,bronze,0,.009,0,r,.021).rotation.x=pi/2;
  }
  for(let j=0;j<52;j++){
    const u=group(shell,0,0,0,tau*j/52);
    box(u,bronze,0,.015,2.26,.034,.02,j%4?.13:.28);
    if(!(j%4)){
      box(u,bronze,0,.013,3.25,.25,.015,.25).rotation.y=pi/4;
      box(u,teal,0,.022,3.25,.17,.011,.17).rotation.y=pi/4;
    }
  }
  pool(shell,blue,0,-1.3,12,12);
  pool(shell,shadow,0,0,5.1,4.4,.022);

  // A freestanding astronomical clock, with thirteen divisions instead of twelve.
  const dialFace=flat(0xffffff,{map:dial(false)});
  const clock=group(shell,0,4.96,-5.45);
  panel(clock,blue,0,0,-.54,12,12);
  cylinder(clock,oak,0,0,-.25,5.63,.43,5.63).rotation.x=pi/2;
  obj(clock,disk,dialFace,0,0,0,5.42,5.42);
  for(const [r,s,m] of [[2.74,.083,bronze],[2.65,.022,gold],[2.38,.037,brass],[1.94,.04,brass],[1.87,.016,gold],[.791,.034,brass]]){
    ring(clock,m,0,0,.041,r,s);
  }
  for(const x of [-1.9,1.9]){
    cylinder(clock,bronze,x,4.71,-.18,.042,6.12,.042);
    for(let i=0;i<34;i++)ring(clock,brass,x,2.1+i*.154,-.187,.09,.015).rotation.y=(i%2)*pi/2;
    cylinder(clock,brass,x,-3.39,-.17,.071,3.16,.071);
    ball(clock,brass,x,-3.72,-.17,.27,.68,.27);
  }
  for(let i=0;i<52;i++){
    const a=i/52*tau;
    box(clock,i%4?bronze:brass,2.831*Math.sin(a),2.831*Math.cos(a),-.19,.18,i%4?.17:.31,.27).rotation.z=-a;
    if(i%4===0)ball(clock,gold,2.755*Math.sin(a),2.755*Math.cos(a),.106,.102,.102,.102);
  }
  const pivots=[];
  function hand(len,z,base,rate){
    const arm=group(scene,0,4.96,-5.45+z);
    box(arm,brass,0,len*.42,0,.066,len+.38,.044);
    box(arm,gold,0,len*.44,.027,.017,len,.018);
    box(arm,gold,0,len-.12,.022,.21,.21,.045).rotation.z=pi/4;
    ring(arm,brass,0,-.38,0,.135,.034);
    pivots.push({arm,base,rate});
  }
  hand(1.43,.14,1.04,-.006);hand(1.91,.222,-.89,-.091);
  ball(clock,brass,0,0,.28,.385,.385,.275);
  ball(clock,ice,0,0,.41,.178,.178,.1);
  panel(clock,blue,0,0,.5,1.4,1.4);
  const orbit=group(scene,0,4.96,-5.08);
  ring(orbit,bronze,0,0,0,1.26,.019);
  ball(orbit,fire,1.26,0,0,.23,.23,.23);
  panel(orbit,amber,1.26,0,.13,.91,.91);
  pivots.push({arm:orbit,base:3.98,rate:.16});
  // Embroidered standards, rippled on the loom and cut to a point.
  const fabric=paint(320,1024,(c,w,h)=>{
    c.fillStyle='#09445a';c.fillRect(0,0,w,h);c.fillStyle='#e6b45e';
    for(const x of [10,23,294,307])c.fillRect(x,0,3,h);
    c.translate(160,414);stroke(c,112,4,'#ffd57f');stroke(c,105,1,'#ffd57f');
    icon(c,0,0,94,12);
    c.fillStyle='#103145';c.beginPath();c.arc(0,0,34,0,tau);c.fill();
    c.fillStyle='#ffe292';c.font='600 66px Cinzel';c.textAlign='center';c.fillText('XIII',0,225);
    icon(c,0,-236,30,4);icon(c,0,356,24,4);
    for(let i=0;i<28;i++)icon(c,rand()*220-110,-rand()*260-142,rand()*7+1,4);
  });
  const silk=mat(0xffffff,{map:fabric,side:T.DoubleSide});
  const flag=own(new T.PlaneGeometry(1.46,5.4,30,18)),vert=flag.attributes.position;
  for(let i=0;i<vert.count;i++){
    const x=vert.getX(i),y=vert.getY(i);
    vert.setY(i,y-Math.max(0,-y-2)*(.72-Math.abs(x)));
    vert.setZ(i,.064*Math.sin(16*x+y*.34)+.09*Math.cos(4*x));
  }
  flag.computeVertexNormals();
  for(const side of [-1,1]){
    const x=3.98*side;
    obj(shell,flag,silk,x,5.6,-4.76).rotation.y=-side*.31;
    cylinder(shell,brass,x,8.35,-4.76,.071,1.93,.071).rotation.z=pi/2;
    for(const j of [-1,1]){
      cylinder(shell,bronze,x+.65*j,10.41,-4.76,.03,4.14,.03);
      ball(shell,brass,x+.94*j,8.35,-4.76,.137,.137,.137);
    }
    light(scene,0xffac55,22,6,x,2.62,-3.69);
    light(scene,0x6abfff,28,8,side*4.83,6.72,.87);
    for(let j=0;j<4;j++){
      const cord=group(shell,0,0,0,side*(.91+j*.53));
      const y=4.09+(j%3)*1.48;
      cylinder(cord,bronze,0,(y+12)/2,-5.46,.027,12-y,.027);
      lantern(cord,0,y,-5.46,1.5);
    }
  }
  // An illuminated manuscript. Both leaves curl towards a sewn central spine.
  const pageMap=paint(1024,704,(c,w,h)=>{
    for(let i=0;i<2;i++){
      c.save();c.translate(i*512,0);
      const gradient=c.createLinearGradient(0,0,512,0);
      for(const [x,col] of [[0,'#885931'],[.11,'#ebc982'],[.5,'#fffada'],[.9,'#f5d894'],[1,'#975128']])gradient.addColorStop(x,col);
      c.fillStyle=gradient;c.fillRect(0,0,512,h);
      for(let j=0;j<11000;j++){c.fillStyle='#51260813';c.fillRect(rand()*512,rand()*h,rand()*3,rand()*4)}
      c.strokeStyle='#784125';c.lineWidth=4;c.strokeRect(38,42,436,620);c.lineWidth=1;c.strokeRect(47,51,418,602);
      c.fillStyle='#824224';for(const x of [44,468])for(const y of [48,656])icon(c,x,y,23);
      c.textAlign='center';c.font='600 60px Cinzel';c.fillText(i?'✦':'XIII',256,155);
      c.translate(256,351);stroke(c,130,3,'#894626');stroke(c,113,1,'#894626');
      for(let n=0;n<13;n++){c.rotate(tau/13);icon(c,0,100,10,4)}
      if(!i){icon(c,0,0,92,13);c.fillStyle='#ffc673';icon(c,0,0,38,7)}
      else{stroke(c,66,2,'#894626');icon(c,0,0,45,4)}
      c.fillStyle='#632a16';c.font='italic 38px Georgia';c.fillText(i?'Die Stadt':'Der Uhrmacher',0,199);
      for(let j=0;j<7;j++)icon(c,(j-3)*22,239,j===3?12:5,4);
      c.restore();
    }
  });
  const book=group(scene,0,0,.35);
  for(const [y,d,h,m] of [[.06,2.32,.11,black],[.14,2.12,.07,bronze],[.195,2.04,.05,brass],[.31,1.38,.21,oak],[.46,1.16,.11,bronze],[.79,.93,.6,teal],[.53,1.02,.04,brass],[1.06,1.02,.035,brass],[1.15,1.18,.13,bronze],[1.22,1.64,.073,oak],[1.271,1.68,.034,brass]]){
    cylinder(book,m,0,y,0,d,h,d);
  }
  for(let i=0;i<16;i++){
    const stand=group(book,0,0,0,i*tau/16);
    cylinder(stand,bronze,0,.799,.465,.06,.47,.06);
  }
  const textBlock=group(book,0,1.45,0);textBlock.rotation.x=-1.24;
  const parchment=mat(0xd0a76e),ink=flat(0xfff0d9,{map:pageMap}),covers=[];
  for(const s of [-1,1]){
    const cover=group(textBlock,0,0,.142);covers.push(cover);
    const side=group(cover,0,0,-.142);
    const page=own(new T.PlaneGeometry(.77,1.014,24,8)),v=page.attributes.position,uv=page.attributes.uv;
    for(let j=0;j<v.count;j++){
      const x=v.getX(j)+s*.385,u=Math.abs(x)/.77;
      v.setX(j,x);v.setZ(j,.132+.065*Math.sin(u*pi*.97)+.008*Math.sin(v.getY(j)*4)*u);
      uv.setX(j,.5+x/1.54);
    }
    page.computeVertexNormals();obj(side,page,ink,0,0,0);
    box(side,wood,.404*s,0,0,.81,1.09,.075);
    box(side,parchment,.395*s,0,.08,.75,1.015,.095);
    for(let j=0;j<3;j++)box(side,bronze,.398*s,-.512,.05+j*.031,.741,.005,.004);
    box(side,brass,.411*s,-.534,.04,.792,.023,.02);
    for(const dy of [-.47,.47])box(side,brass,.738*s,dy,-.042,.125,.125,.02);
    if(s===1)box(side,mat(0x9d1c1c),.055,-.426,.179,.043,.6,.008);
  }
  box(textBlock,wood,0,0,0,.11,1.084,.111);
  const kindle=soft(0xffb03d,0);
  panel(book,kindle,0,1.83,.07,2.1,2.9);
  const halo=flat(0xffdb8b,{transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
  const wave=ring(scene,halo,0,.049,0,1,.005);wave.rotation.x=pi/2;
  function unfold(amount){
    covers[0].rotation.y=(1-amount)*1.31;covers[1].rotation.y=-covers[0].rotation.y;
    kindle.opacity=.7*Math.sin(pi*amount);
    wave.scale.setScalar(1.4+amount*4.8);halo.opacity=.75*Math.sin(pi*amount);
  }
  unfold(0);
  const wax=mat(0xffdfa1);
  function candles(x,y,z,n){
    const root=group(shell,x,y,z);
    for(let i=0;i<n;i++){
      const dx=(i-(n-1)/2)*.138,h=.11+.36*rand(),dz=rand()*.21;
      cylinder(root,wax,dx,h*.5,dz,.085,h,.085);
      ball(root,fire,dx,h+.056,dz,.047,.122,.047);
      panel(root,amber,dx,h+.072,dz+.033,.67,.67);
    }
    pool(root,warm,0,.17,2.08,1.41,.03);
  }
  for(const s of [-1,1]){
    candles(s*.776,.221,.597,2);candles(s*.428,.221,.882,3);
    candles(s*1.72,0,-3.93,6);
    for(let j=0;j<4;j++)candles(s*(5.72+rand()*.6),0,j*1.81-2.84,4);
  }
  light(scene,0xff993d,3.6,4,.34,.85,1.68);
  light(scene,0xffd48d,.8,3,-.67,2.23,.74);
  panel(shell,warm,0,1.68,-.24,3.42,2.51);
  // A straight masonry approach with raised voussoirs around the barrel vault.
  const back=20.8;
  const tube=own(new T.CylinderGeometry(1.77,1.77,back-radius,36,1,true,pi/2,pi));
  const inside=mat(0x8597a8,{side:T.DoubleSide,map:bank.stone});
  const vaultRoof=obj(shell,tube,inside,0,1.93,(back+radius)/2);vaultRoof.rotation.x=pi/2;
  for(let j=0;j<4;j++){
    const z=radius+(j+.5)*3.05;
    pool(shell,floor,0,z,3.55,3.05,.004);
    for(const s of [-1,1]){
      box(shell,stone,s*1.83,.96,z,.16,1.96,3.06);
      box(shell,black,s*1.69,.13,z,.16,.26,3.05);
      box(shell,bronze,s*1.64,.273,z,.095,.028,3.05);
      lantern(shell,s*1.47,1.46,z,1.05);
      light(scene,0xff9a41,3.9,3.8,s*1.29,1.5,z);
      pool(shell,warm,s*1.47,z,1.95,2.84);
    }
  }
  for(let j=0;j<=4;j++){
    const z=radius+.21+j*2.965;
    for(const side of [-1,1]){
      box(shell,stone,side*1.647,.968,z,.292,1.936,.42);
      for(const y of [.14,1.81,1.97])box(shell,black,side*1.643,y,z,.389,.132,.53);
      box(shell,bronze,side*1.643,1.921,z,.397,.05,.534);
    }
    for(let k=0;k<23;k++){
      const a=pi*(k+.5)/23;
      box(shell,stone,1.655*Math.cos(a),1.928+1.655*Math.sin(a),z,.357,.22,.395).rotation.z=a;
    }
    ring(shell,bronze,0,1.94,z+.208,1.51,.028,pi);
    ring(shell,black,0,1.94,z,1.52,.07,pi);
  }
  box(shell,stone,0,1.93,back,3.66,3.86,.19);
  for(const s of [-1,1]){
    box(shell,stone,s*1.432,1.846,radius,.677,3.7,.76);
    box(shell,bronze,s*1.084,1.57,radius+.4,.106,3.14,.083);
    box(shell,black,s*1.074,1.79,radius-.4,.125,3.68,.084);
    candles(s*1.18,0,radius+.79,3);
  }
  box(shell,stone,0,3.423,radius,2.22,.517,.76);
  box(shell,brass,0,3.14,radius+.41,2.2,.06,.12);
  box(shell,black,0,.018,radius,2.25,.04,1.03);
  // Doors withdraw into the flanking piers. The rotating seal travels with the right leaf.
  const doors=[];
  for(const side of [-1,1]){
    const g=group(scene,0,0,radius);doors.push(g);
    box(g,teal,.558*side,1.6,0,1.115,3.2,.19);
    for(const x of [.045,.946,1.019])box(g,bronze,x*side,1.6,.121,.047,3.2,.05);
    for(const y of [.168,.281,1.69,2.96,3.06])box(g,bronze,.56*side,y,.12,1.11,.043,.05);
    for(let j=0;j<12;j++)ball(g,brass,.995*side,.289+j*.233,.141,.064,.064,.053);
    for(const y of [.73,2.63]){
      box(g,brass,.501*side,y,.13,.448,.448,.033).rotation.z=pi/4;
      box(g,teal,.501*side,y,.15,.4,.4,.024).rotation.z=pi/4;
      ball(g,bronze,.501*side,y,.173,.19,.19,.054);
    }
    batch(g);
  }
  const seal=group(doors[1],0,1.68,.258);
  cylinder(seal,bronze,0,0,-.044,1.33,.092,1.33).rotation.x=pi/2;
  obj(seal,disk,flat(0xffffff,{map:dial(true)}),0,0,.015,1.28,1.28);
  ring(seal,brass,0,0,.008,.648,.047);
  const traced=flat(0x9e7238);
  ring(seal,traced,0,0,.066,.619,.012);
  for(let i=0;i<26;i++){
    const a=i*tau/26;
    box(seal,bronze,.7*Math.sin(a),.7*Math.cos(a),-.049,.084,.093,.083).rotation.z=-a;
  }
  const veil=soft(0x80eaff,0);
  panel(shell,veil,0,1.67,radius+.55,4.71,5.02);
  const spill=light(scene,0x62d9ff,0,5.3,0,1.32,radius+1.14);
  light(scene,0xffbe6e,3.22,4,-.14,2.4,radius+1.92);
  batch(shell);batch(seal);

  // Backlit motes are suspended in the cold shaft above the reading desk.
  const dustPos=[],dustColors=[];
  for(let i=0;i<1050;i++){
    const r=rand()**.67*7,a=tau*rand();
    dustPos.push(Math.cos(a)*r,rand()*12,Math.sin(a)*r);
    const c=new T.Color(rand()<.48?0xffba57:0xb1faff).multiplyScalar(rand()*.97+.08);
    dustColors.push(c.r,c.g,c.b);
  }
  const particles=own(new T.BufferGeometry());
  particles.setAttribute('position',new T.Float32BufferAttribute(dustPos,3));
  particles.setAttribute('color',new T.Float32BufferAttribute(dustColors,3));
  const flecks=at(scene,new T.Points(particles,own(new T.PointsMaterial({map:aura,vertexColors:true,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,size:.064,sizeAttenuation:true}))));
  const beam=own(new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 coord;
    void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 coord;
    void main(){
      float x=(coord.x-.5)*2.,y=coord.y;
      float v=pow(max(0.,1.-x*x),4.)*smoothstep(.0,.6,y);
      float stripe=sin(x*42.)*.08+sin(x*20.)*.11;
      gl_FragColor=vec4(.22,.62,1.,v*(.135+stripe*.4));
    }`}));
  for(let j=0;j<4;j++){
    const b=panel(scene,beam,1.4,7.35,-1.31,4.6,15.2);b.rotation.order='ZXY';b.rotation.z=.19;b.rotation.y=j*pi/4;
  }
  const bookPin={action:'use',x:1.16,y:1.34,z:.36};
  const doorPin={action:'use',x:0,y:.9,z:radius+.3};
  book.userData.action='use';
  for(const leaf of doors)leaf.userData.action='use';
  const startTunnel={x:0,y:1.64,z:16.28,yaw:0,pitch:.014};
  const startVault={x:0,y:1.79,z:4.48,yaw:0,pitch:.145};
  let flight=null;
  function gate(opening,turn){
    doors[0].position.x=-1.21*opening;
    doors[1].position.x=1.84*opening;
    seal.rotation.z=-turn*tau*3/13;seal.position.z=.258-.038*turn;
    for(const leaf of doors)leaf.visible=opening<1;
    traced.color.set(0x9e7238).lerp(new T.Color(0x9bffff),turn);
    veil.opacity=Math.sin(opening*pi)*.48;
    spill.intensity=opening*4+Math.sin(pi*opening)*6;
  }
  function arrive(){
    area.kind='archive';area.title='MuratOS · Archiv der Stunden';area.label='Die letzte Seite';
    area.start=startVault;targets.splice(0,targets.length,book);actions[0]=bookPin;
    gate(1,1);unfold(1);
  }
  const area={kind,scene,targets,actions,market:false,vault:true,
    setEntrance(destination,solved){
      flight=null;
      if(destination==='archive'){arrive();return}
      area.kind='tunnel';area.title='Unter den Arkaden';
      area.label=solved?'Geheimgang öffnen':'Schloss untersuchen';area.start=startTunnel;
      targets.splice(0,targets.length,...doors);actions[0]=doorPin;
      gate(0,0);unfold(0);
    },
    begin(pos,track){
      const offset=pos.yaw%tau;
      flight={t:0,from:{...pos,yaw:offset>pi?offset-tau:offset< -pi?offset+tau:offset},track};
      track.mechanism('lock');
    },
    advance(pos,dt,skip){
      const old=flight.t,t=flight.t=skip?7:Math.min(7,flight.t+dt);
      const from=flight.from,focus=ease(t/2.09),opening=ease((t-1.42)/2.11);
      const walk=ease((t-2.45)/4.3);
      if(!skip&&old<1.42&&t>=1.42)flight.track.mechanism('stone');
      if(!skip&&old<4.4&&t>=4.4)flight.track.bell(0);
      gate(opening,ease((t-.18)/1.32));
      unfold(ease((t-4.1)/2.1));
      const aim=lerp(from.z,11.67,focus);
      pos.yaw=from.yaw*(1-focus);
      pos.x=from.x*(1-focus);
      pos.y=lerp(lerp(from.y,1.67,focus),startVault.y,walk);
      pos.pitch=lerp(lerp(from.pitch,0,focus),startVault.pitch,walk)+.071*Math.sin(walk*pi);
      pos.z=lerp(aim,startVault.z,walk);
      if(t===7){
        arrive();flight=null;Object.assign(pos,startVault);return true;
      }
      return false;
    },
    animate(t){
      for(const {arm,base,rate} of pivots)arm.rotation.z=base+t*rate;
      flecks.rotation.y=t*.034;flecks.position.y=Math.sin(t*.61)*.19;
      amber.opacity=.8+.054*Math.sin(t*7)+.031*Math.sin(t*17);
    },
    constrain(pos,x,z){
      const locked=area.kind==='tunnel';
      if(locked){
        pos.x=clamp(x,-1.21,1.21);pos.z=clamp(z,radius+1.04,back-.5);return;
      }
      // The revealed tunnel remains walkable. Slide along the stone jambs.
      const limit=radius-1.02;
      if(pos.z>limit||z>limit){
        if(pos.z<=limit&&Math.abs(x)>.78)z=limit;
        else{
          x=clamp(x,pos.z>radius+.82?-1.21:-.78,pos.z>radius+.82?1.21:.78);
          if(pos.z>radius+.82&&Math.abs(x)>.78)z=Math.max(z,radius+.82);
          pos.x=x;pos.z=Math.min(z,back-.5);return;
        }
      }
      const r=Math.hypot(x,z);
      if(r>limit){x*=limit/r;z*=limit/r}
      // Keep the visitor outside the plinth and the pendulums.
      if(Math.hypot(x,z-.35)<1.33){
        const scale=1.33/Math.max(.001,Math.hypot(x,z-.35));x*=scale;z=.35+(z-.35)*scale;
      }
      for(const dx of [-1.9,1.9]){
        const d=Math.hypot(x-dx,z+5.62);
        if(d<.53){x=dx+(x-dx)*.53/Math.max(.001,d);z=-5.62+(z+5.62)*.53/Math.max(.001,d)}
      }
      pos.x=x;pos.z=z;
    },
    dispose(){for(const o of owned)o.dispose();owned.clear()}
  };
  area.setEntrance(kind,opened);
  return area;
}
