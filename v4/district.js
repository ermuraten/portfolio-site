import * as T from './vendor/three.module.min.js';
import {GAP,W,glow} from './objects.js';

// All distances are in metres. The centre of the square is the origin of the map.
export const span=5*W+GAP,front=48,offset=3.3+GAP/2;
const {sin,cos,PI,abs,round,min,max,hypot}=Math;
const half=GAP/2,free=half-.6,limit=11.39;
export const lane=X=>round(X/span)*span;
export const road=Z=>Z< -12?-24:Z<13?0:26;
export function open(x,z){
  return z>=-24-free&&(z>=front+.54||abs(x-lane(x))<=free||
    abs(z-road(z))<=free||max(abs(x),abs(z))<=limit);
}
export function walk(pos,x,z){
  const n=Math.ceil(hypot(x-pos.x,z-pos.z)/.132)||1;
  const dx=(x-pos.x)/n,dz=(z-pos.z)/n;
  for(let i=0;i<n;i++){
    if(open(pos.x+dx,pos.z))pos.x+=dx;
    if(open(pos.x,pos.z+dz))pos.z+=dz;
  }
}
export function address(x,z){
  if(max(abs(x),abs(z))<12.15)return '';
  if(abs(z-road(z))<3.2)return road(z)===0?'Laternengasse':road(z)>0?'Rosenstraße':'Am Nordwall';
  if(!lane(x))return z>0?'Uhrmachergasse':'Nordbogen';
  return 'Passage '+String(T.MathUtils.euclideanModulo(round(x/span),13)+1).padStart(2,'0');
}

// A mesh per surface type per block. Side faces make the windowsills, porches
// and balconies stand out at grazing angles. Shares positions across triangles.
function batch(parent,materials){
  const parts=new Map(),swatches=new Map();
  let X=0,Z=0,c=1,s=0;
  function origin(x,z,a){X=x;Z=z;c=cos(a);s=sin(a)}
  function at(x,y,z){return [X+c*x+s*z,y,Z-s*x+c*z]}
  function quad(k,a,b,d,e,color,light,uv){
    let part=parts.get(k);
    if(!part)parts.set(k,part={v:[],uv:[],color:[],ix:[]});
    const v=part.v.length/3;
    part.v.push(...a,...b,...d,...e);part.ix.push(v,v+1,v+2,v,v+2,v+3);
    const [left,bottom,right,top]=uv||[0,0,1,1];
    part.uv.push(left,bottom,right,bottom,right,top,left,top);
    if(!swatches.has(color))swatches.set(color,new T.Color(color));
    const col=swatches.get(color);
    for(let i=0;i<4;i++){
      const factor=light*(i<2?.885:1);
      part.color.push(col.r*factor,col.g*factor,col.b*factor);
    }
  }
  function panel(x,y,z,w,h,k='trim',color=0xffffff,uv,light=1){
    const l=x-w/2,r=x+w/2,t=y+h/2,b=y-h/2;
    quad(k,at(l,b,z),at(r,b,z),at(r,t,z),at(l,t,z),color,light,uv);
  }
  function box(x,y,z,w,h,d,color,cap=true){
    const l=x-w/2,r=x+w/2,t=y+h/2,b=y-h/2,f=z+d/2,a=z-d/2;
    const A=at(l,b,f),B=at(r,b,f),C=at(r,t,f),D=at(l,t,f);
    const E=at(l,b,a),F=at(r,b,a),G=at(r,t,a),H=at(l,t,a);
    quad('trim',A,B,C,D,color,1);quad('trim',E,A,D,H,color,.55);quad('trim',B,F,G,C,color,.75);
    if(cap)quad('trim',F,E,H,G,color,.65);
    quad('trim',D,C,G,H,color,1.26);quad('trim',E,F,B,A,color,.31);
  }
  function finish(){
    for(const [k,p] of parts){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p.v,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(p.uv,2));
      g.setAttribute('color',new T.Float32BufferAttribute(p.color,3));
      g.setIndex(p.ix);g.computeBoundingSphere();parent.add(new T.Mesh(g,materials[k]));
    }
  }
  return {at,origin,quad,panel,box,finish};
}
const dark=0x202426,gilt=0xc38f4f,iron=0x242729;
const brick=[0,.003,1,.997],windowUV=[.008,.008,.492,.492],doorUV=[.506,.508,.997,.996];
const dormer=[.507,.01,.995,.489],slate=[.509,.017,.577,.481];
const fronts=[0xa9b8c5,0xa6968c,0xa9aaac,0x939fae,0xadb5bd,0x90979b];
const rails=[0x21342f,0x3e201b,0x292c3f,0x48282a,0x1d2c32,0x493630];
function buildRow(b,width,seed,low=false){
  const {panel,box,quad,at}=b;
  const count=max(1,round(width/4.83)),step=width/count;
  for(let j=0;j<count;j++){
    const id=(seed*31+j*19+(seed+j)%5)%113;
    const x=(j+.5)*step-width/2,v=id%6,paint=rails[v],tone=fronts[v];
    const off=low?0:((id%3)-1)*.067;
    const H=8.75+(id%4)*.43+(v===3?1.66:0),shop=(id%5===1||id%5===3);
    const section=[v/6+.003,.005,(v+1)/6-.003,.997];
    const eave=shop?3.58:H*.43;
    box(x,H*.5,-.57,step-.002,H,.474,0x4c3b39,false);
    if(shop){
      panel(x,(H+eave)/2,off,step+.01,H-eave,'brick',tone,brick,.87);
      panel(x,eave/2,off-.128,step-.12,eave,'masonry',0xffe6ca,id%3===0?doorUV:windowUV,1.06);
      box(x,eave-.15,off+.105,step,.31,.33,paint,false);
      box(x,eave-.01,off+.216,step,.055,.16,gilt,false);
      box(x,.143,off+.111,step,.28,.37,paint,false);
      for(const sign of [-1,1]){
        box(x+sign*(step/2-.117),eave*.5,off+.018,.239,eave,.41,paint,false);
        box(x+sign*(step/2-.159),eave*.5,off+.23,.021,eave-.44,.035,gilt,false);
      }
    }else{
      panel(x,H/2,off,step+.012,H,'opposite',tone,section,1.08);
      const door=x+.227*step;
      for(const sign of [-1,1])box(door+sign*step*.164,eave*.388,off+.064,.089,eave*.776,.189,0x817264,false);
      box(door,eave*.763,off+.103,step*.39,.117,.273,0xb6a48d,false);
      box(door,.08,off+.136,step*.42,.16,.339,0x696363,false);
      box(door,.22,off+.041,step*.353,.124,.236,0x83766b,false);
      box(x-.24*step,.22,off+.075,.48*step,.43,.211,0x4d4848,false);
      box(x-.24*step,.46,off+.14,.48*step,.079,.28,0x7d7a71,false);
    }
    const ledge=shop?0x695b4a:0x797265;
    box(x,eave+.041,off+.048,step,.106,.23,ledge,false);
    box(x,H,off+.041,step,.184,.269,dark,false);
    box(x,H+.13,off+.137,step,.092,.331,ledge,false);
    const ridge=H+2.42;
    const L=x-step*.502,R=x+step*.502;
    quad('masonry',at(L,H+.16,off),at(R,H+.16,off),at(R,ridge,-1.34),at(L,ridge,-1.34),0x808996,.98,slate);
    box(x,ridge,-1.45,step,.158,.45,dark);
    if(id%3!==1){
      box(x+.33*step,H+1.45,-1.11,.586,3.54,.56,0x583f35);
      box(x+.33*step,H+3.16,-1.11,.707,.16,.667,0x897460);
    }
    panel(x,H+.887,off+.02,1.6,1.56,'masonry',0xc3bbaf,dormer);
    for(const sign of [-1,1])box(x+sign*.794,H+.885,off-.43,.049,1.57,.96,dark);
    if(low)continue;
    if(!shop){
      // Slim iron fencing in front of the flower boxes.
      for(let k=0;k<11;k++)box(x+step*(-.471+.046*k),.611,.261,.021,.602,.025,iron);
      box(x-step*.24,.872,.266,.496*step,.045,.052,0x2b2e2f);
    }
    box(x-step*.484,eave*.5+H*.26,off+.085,.086,H-.173,.097,0x35312d,false);
    for(const y of [eave+.16,(eave+H)/2+.093])
      for(const dx of [-.25,.25])box(x+step*dx,y,off+.084,step*.312,.071,.172,0xa19182,false);
    if(id%3===1){
      const y=eave+.135;
      box(x,y,.277,step*.879,.115,.761,iron);
      box(x,y+.828,.61,step*.876,.055,.058,0x544335);
      for(let k=0;k<=14;k++)box(x+(k/14-.5)*step*.864,y+.428,.605,.031,.781,.036,iron);
      for(const sign of [-1,1])box(x+sign*.433*step,y+.82,.312,.058,.052,.628,iron);
    }
    if(shop&&id%2){
      const style=id%3===0?0x831f20:0x305343;
      for(let k=0;k<11;k++){
        const a=x-step/2+step*k/11,c=a+step/11;
        const color=k%2?style:0xbf9965;
        quad('trim',at(a,2.957,.969),at(c,2.957,.969),at(c,3.38,.175),at(a,3.38,.175),color,.93);
        panel((a+c)/2,2.884,.97,c-a+.002,.151,'trim',color,undefined,.79);
      }
    }
  }
}

// Masonry vaults with a curved intrados. You can see the next junction,
// the clock tower or the shops through each opening from either direction.
function bridge(b,depth,raised){
  const {quad,box,panel,at}=b;
  const h=raised?4.25:3.88,run=2.92,d=.5*depth;
  for(let i=0;i<24;i++){
    const a=PI*i/24,A=PI*(i+1)/24;
    const edge=(t,r,z)=>at(cos(t)*(run+r),h+sin(t)*(1.165+r),z);
    const stone=[0x827062,0x927966,0xa48a74,0x80695d][i%4];
    for(const z of [-d,d]){
      const f=1.061*z;
      quad('trim',edge(a,0,f),edge(A,0,f),edge(A,.275,f),edge(a,.275,f),stone,.92);
      quad('brick',edge(a,.267,z),edge(A,.267,z),at(cos(A)*3.19,h+1.75,z),at(cos(a)*3.19,h+1.75,z),0xae9f96,.75,[i/24,.005,(i+1)/24,.203]);
      quad('trim',edge(a,.273,z),edge(a,.273,f),edge(A,.273,f),edge(A,.273,z),stone,.7);
    }
    quad('trim',edge(a,0,-1.061*d),edge(a,0,1.061*d),edge(A,0,1.061*d),edge(A,0,-1.061*d),stone,.38);
  }
  for(const s of [-1,1]){
    box(s*3.085,h/2,0,.33,h,depth,0x63544a);
    for(let i=0;i<12;i++)box(s*3.086,h*(i+.5)/12,0,.35,h/12-.014,depth+.025,i%2?0x97806a:0x877363);
    for(const y of [.137,.37,h-.24,h-.078])box(s*3.037,y,0,.448,.135,depth+.151,0x76604d);
  }
  for(const z of [-d,d]){
    panel(0,h+2.9,z,6.41,2.38,'brick',0xadaaab,[.003,.484,.995,.99]);
    box(0,h+1.727,z,6.52,.146,.295,0x846957);
    box(0,h+1.86,z,6.49,.065,.311,0xc0a37c);
    box(0,h+4.14,z,6.53,.174,.26,0x383232);
    box(0,h+4.23,z,6.56,.078,.297,0x866952);
  }
  box(0,h+4.254,0,6.52,.176,depth,0x423e3e);
  for(let j=0;j<=16;j++)box((j-8)*.397,h+4.62,d,.061,.649,.068,iron);
  box(0,h+4.99,d,6.55,.069,.103,iron);
}
function lamp(b,x,y,z,drop){
  const {box}=b;
  box(x,y+drop/2+.24,z,.038,drop,.039,dark);
  box(x,y+.24,z,.444,.066,.421,dark);
  box(x,y+.299,z,.253,.077,.251,dark);
  box(x,y+.348,z,.113,.044,.116,gilt);
  box(x,y,z,.281,.395,.281,0xffedb5);
  for(const s of [-1,1])for(const u of [-1,1])box(x+s*.15,y,z+u*.15,.028,.436,.028,iron);
  box(x,y-.221,z,.362,.053,.364,iron);
  box(x,y-.285,z,.188,.095,.193,gilt);
}
// Sign lettering is rendered once and shared by every matching street.
function plaque(title){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=148;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#10231e';ctx.fillRect(0,0,768,148);
  ctx.strokeStyle='#c19a5c';ctx.lineWidth=7;ctx.strokeRect(4,4,760,140);
  ctx.lineWidth=2;ctx.strokeRect(14,14,740,120);
  ctx.fillStyle='#ffe2a6';ctx.font='600 64px Cinzel, Georgia';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(title,384,80,687);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=6;
  return new T.MeshBasicMaterial({map:texture});
}
const signs=new Map(),table=new T.PlaneGeometry(2.42,.466);
function sign(group,text,x,y,z,yaw=0){
  if(!signs.has(text))signs.set(text,plaque(text));
  const tag=new T.Mesh(table,signs.get(text));tag.position.set(x,y,z);tag.rotation.y=yaw;group.add(tag);
}
function festive(b,width){
  const {box,at,quad}=b;
  const y=u=>4.64+u*u*.086;
  for(let i=0;i<18;i++){
    const x=(i/18-.5)*width,k=x+width/18;
    quad('trim',at(x,y(x),0),at(k,y(k),0),at(k,y(k)+.016,0),at(x,y(x)+.016,0),dark,1);
    box(x,y(x)-.049,0,.064,.089,.065,0xffe399);
  }
}

function makeLot(materials,j,style,west,east){
  const z0=[29.2,3.2,-20.8,-27.2][j],z1=[front,22.8,-3.2,-27.2][j];
  const corner=j===1||j===2,cut=12-half;
  const group=new T.Group(),b=batch(group,materials);
  const seed=17*j+style*7;
  const side=(x,z,a,w,i,low=false)=>{b.origin(x,z,a);buildRow(b,w,seed+i,low)};
  if(j===3)side(span/2,z0,0,span,12,true);
  else{
    const notchL=corner&&west?cut:0,notchR=corner&&east?cut:0;
    const inner=span-GAP-notchL-notchR;
    side(span/2+(j===1?(notchL-notchR)/2:0),z0,PI,j===1?inner:span-GAP,1);
    if(j!==0)side(span/2+(j===2?(notchL-notchR)/2:0),z1,0,j===2?inner:span-GAP,4);
    for(const s of [-1,1]){
      const trim=s<0?notchL:notchR;
      const len=z1-z0-trim,mid=(z0+z1)/2+(j===1?trim:-trim)/2;
      const x=s<0?half:span-half;
      side(x,mid,s*PI/2,len,8+s);
      for(const q of [-1,1]){
        const z=mid+q*(len*.5-.98);
        b.origin(x,z,s*PI/2);
        b.box(0,3.15,.297,.073,.064,.683,iron);
        lamp(b,0,2.746,.58,.164);
        glow(group,x+.968*s,2.748,z,2.09);
        glow(group,x+.257*s,2.751,z,2.8);
      }
    }
    if(j===0){
      b.origin(0,35,0);bridge(b,2.13,false);
      lamp(b,0,4.021,0,.746);
      glow(group,0,4.01,35.27,2.83);glow(group,0,4.01,34.73,2.46);
      b.box(0,5.804,1.144,2.52,.539,.186,dark);
      b.box(0,5.804,-1.144,2.52,.539,.186,dark);
      sign(group,west?'Uhrmarkt':'Rosenstraße',0,5.804,36.264);
      sign(group,'Projektpassage',0,5.804,33.736,PI);
      b.origin(0,44.7,0);festive(b,6.43);
      for(const k of [-2,-1,0,1,2])glow(group,k*.716,4.59+k*k*.044,44.72,.47);
    }else if(j===1){
      b.origin(0,18.3,0);festive(b,6.4);
      b.origin(span/2,26,PI*.5);bridge(b,3.18,true);
      lamp(b,0,4.11,0,1.01);for(const d of [-.25,.25])glow(group,span/2+d,4.08,26,2.61);
      sign(group,'Rosenstraße',span/2+1.756,6.18,26,PI/2);
      sign(group,'Rosenstraße',span/2-1.756,6.18,26,-PI/2);
    }else{
      b.origin(0,-16,0);festive(b,6.43);
      b.origin(span/2,0,PI/2);festive(b,6.4);
      b.origin(span/2,-24,PI/2);festive(b,6.4);
    }
  }
  b.finish();return group;
}


export function district(world,bank){
  const materials={};
  for(const name of ['opposite','brick','masonry','trim'])
    materials[name]=new T.MeshBasicMaterial({map:bank[name]||null,vertexColors:true,side:T.DoubleSide});
  // Bind a single repeating patina texture to the stone and metalwork.
  materials.trim.onBeforeCompile=shader=>{
    shader.uniforms.patina={value:bank.stone};
    shader.vertexShader='varying vec3 stonePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nstonePos=position;');
    shader.fragmentShader='uniform sampler2D patina; varying vec3 stonePos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 uvStone=vec2(stonePos.x+stonePos.z,stonePos.y+.36*stonePos.z);
      float grain=texture2D(patina,uvStone*.63).r;
      float fleck=texture2D(patina,uvStone*3.1).b;
      float affected=1.-smoothstep(.42,.82,diffuseColor.r);
      diffuseColor.rgb*=mix(1.,clamp(.29+2.86*grain+1.33*fleck,.27,1.18),affected);
    `);
  };
  const templates=new Map(),lots=[];
  // A repeat of the shopping street is 13 blocks. The last two on either
  // side extend beyond the wrap point so that the view across it is continuous.
  for(let k=-9;k<=8;k++)for(let row=0;row<4;row++){
    const block=T.MathUtils.euclideanModulo(k,13),style=block%3;
    const west=block===0,east=block===12;
    const key=[row,style,west,east].join();
    if(!templates.has(key))templates.set(key,makeLot(materials,row,style,west,east));
    const obj=templates.get(key).clone();obj.position.x=k*span;world.add(obj);
    lots.push({obj,x:(k+.5)*span,z:[38,13,-12,-27][row]});
  }
  function distant(street){
    const row=new T.Group(),b=batch(row,materials);
    b.origin(0,0,0);buildRow(b,W,2,true);
    b.origin(0,10.6,PI);buildRow(b,W,8,true);
    b.finish();
    const filler=new T.Group(),f=batch(filler,materials);f.origin(0,10.6,PI);buildRow(f,GAP,5,true);f.finish();
    const units=[];
    const position=n=>n*W+Math.floor(n/5)*GAP;
    for(const dir of [-1,1])for(let n=1;n<=7;n++){
      const obj=row.clone(),other=filler.clone();street.add(obj,other);
      units.push({obj,other,dn:n*dir});
    }
    return (center,radius)=>{
      for(const {obj,other,dn} of units){
        const index=center+dn+Math.sign(dn)*radius;
        obj.position.x=position(index)+.54;
        other.visible=index%5===0;other.position.x=position(index)-offset;
      }
    };
  }
  function update(x,z){
    for(const lot of lots)lot.obj.visible=hypot(max(0,abs(x-lot.x)-span*.5),max(0,abs(z-lot.z)-14))<80;
  }
  return {distant,update};
}


// North stays at the top. The clock marks the square, the gold arrow is the
// current heading. This view has the same street dimensions as the walk mesh.
export function compass(canvas){
  const ctx=canvas.getContext('2d'),size=144,scale=1.073;
  canvas.width=canvas.height=size*2;
  const circle=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,PI*2)};
  const line=(x,y,x2,y2)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()};
  const stroke=(color,w)=>{ctx.strokeStyle=color;ctx.lineWidth=w};
  let last='';
  return (x,z,a)=>{
    const key=[round(x*3),round(z*3),round(a*70)].join();
    if(key===last)return;last=key;
    ctx.setTransform(2,0,0,2,size,size);ctx.clearRect(-72,-72,size,size);
    ctx.save();circle(0,0,70);ctx.clip();ctx.fillStyle='#0c191bdc';ctx.fill();
    ctx.save();ctx.scale(scale,scale);ctx.translate(-x,-z);
    for(const [w,color] of [[7.35,'#c7a670'],[6.22,'#61513a']]){
      stroke(color,w);
      for(let k=round(x/span)-2;k<=round(x/span)+2;k++)line(k*span,-24,k*span,53.35);
      for(const row of [-24,0,26,53.35])line(x-76,row,x+76,row);
      stroke(color,w+4.25);line(x-76,53.35,x+76,53.35);
      ctx.fillStyle=color;ctx.fillRect(-8.8-w/2,-8.8-w/2,17.6+w,17.6+w);
    }
    ctx.restore();
    // The marker follows the edge when the clock is beyond the map.
    const k=min(scale,53/max(.1,hypot(x,z))),cx=-x*k,cy=-z*k;
    circle(cx,cy,7.2);ctx.fillStyle='#f4d395';ctx.fill();stroke('#4c2914',1.25);ctx.stroke();
    line(cx,cy,cx-3,cy-2);line(cx,cy,cx+2,cy-4);
    ctx.rotate(-a);
    const cone=ctx.createRadialGradient(0,0,6,0,0,43);
    cone.addColorStop(0,'#ffecb381');cone.addColorStop(1,'#ffecb300');
    ctx.fillStyle=cone;ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,43,-2.16,-.98);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(7,7);ctx.lineTo(0,4);ctx.lineTo(-7,7);ctx.closePath();
    ctx.fillStyle='#fff3c9';stroke('#2d1608',1.6);ctx.stroke();ctx.fill();
    ctx.restore();
    stroke('#d8b576',1.2);circle(0,0,70);ctx.stroke();
    stroke('#987845',.8);circle(0,0,67);ctx.stroke();
    ctx.save();
    for(let i=0;i<48;i++){line(0,67,0,i%6===0?62:65);ctx.rotate(PI/24)}
    ctx.restore();
    ctx.font='600 11px Cinzel, Georgia';ctx.textAlign='center';ctx.fillStyle='#fff0c1';
    ctx.fillText('N',0,-55);
  };
}

