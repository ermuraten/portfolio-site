import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {glow,rainRipples} from './objects.js';

const {sin,cos,PI,sqrt}=Math,tau=2*PI,level=.545;

const tiers=[
  {count:8,angle:PI/8,start:.972,end:1.482,y:1.697,floor:level,speed:.38,width:.212},
  {count:6,angle:0,start:.51,end:.798,y:2.182,floor:1.68,speed:.28,width:.133},
  {count:4,angle:0,start:.515,end:1.177,y:.971,floor:level,speed:1.23,width:.047,round:true}
];
let source;
function load(){
  if(!source)source=Promise.all([
    new GLTFLoader().loadAsync('world/brunnen.glb'),
    new T.TextureLoader().loadAsync('world/brunnen.webp')
  ]).then(([{scene},map])=>{
    map.colorSpace=T.SRGBColorSpace;map.flipY=false;map.anisotropy=6;
    return {scene,map};
  }).catch(e=>{source=null;throw e});
  return source;
}
export function prepareFountain(){
  const warm=()=>load().catch(()=>{});
  if('requestIdleCallback' in window)requestIdleCallback(warm,{timeout:3500});
  else setTimeout(warm,1800);
}

// A mirrored camera, clipped exactly at the waterline, prevents the underside of
// the pavement and the near parapet from appearing in the basin reflection.
function mirror(own,level,maxWidth){
  const target=own(new T.WebGLRenderTarget(1,1,{depthBuffer:true})),lens=new T.PerspectiveCamera();
  const plane=new T.Plane(),clip=new T.Vector4(),q=new T.Vector4(),vp=new T.Matrix4();
  const up=new T.Vector3(0,1,0);
  let frame=0,last=new T.Matrix4(),lastFov=-1,lastAspect=0,width=maxWidth;
  function refresh(renderer,scene,camera,hidden,period,height=level){
    camera.updateMatrixWorld();
    if(++frame%period&&camera.matrixWorld.equals(last)&&lastFov===camera.fov&&lastAspect===camera.aspect)return;
    const h=Math.round(Math.min(width,width/camera.aspect));
    const w=Math.round(h*camera.aspect);
    target.setSize(Math.max(1,w),Math.max(1,h));
    last.copy(camera.matrixWorld);lastFov=camera.fov;lastAspect=camera.aspect;
    lens.copy(camera,false);
    lens.position.y=2*height-camera.position.y;
    lens.rotation.set(-camera.rotation.x,camera.rotation.y,-camera.rotation.z,'YXZ');
    lens.updateMatrixWorld();
    plane.set(up,-height+.004).applyMatrix4(lens.matrixWorldInverse);
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    const p=lens.projectionMatrix.elements;
    q.set((Math.sign(clip.x)+p[8])/p[0],(Math.sign(clip.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
    clip.multiplyScalar(2/clip.dot(q));
    p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1;p[14]=clip.w;
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
    vp.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse);
    const old=renderer.getRenderTarget();
    try{
      hidden.visible=false;renderer.setRenderTarget(target);renderer.render(scene,lens);
    }finally{renderer.setRenderTarget(old);hidden.visible=true}
  }
  return {vp,texture:target.texture,refresh,
    quality(scale){width=Math.round(maxWidth*scale);lastFov=-1}
  };
}
const surfaceVertex=`
  uniform float seconds;
  uniform mat4 reflectedVP;
  varying vec4 projected;
  varying vec3 world;
  void main(){
    vec3 p=position;
    #ifdef BASIN
      p.y+=.0023*sin(16.*p.x+seconds*3.2)*cos(14.*p.z-seconds*2.7)+.0015*sin(p.z*31.+4.4*seconds);
    #endif
    world=(modelMatrix*vec4(p,1.)).xyz;
    projected=reflectedVP*vec4(world,1.);
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;
const common=`
  uniform float seconds,wet,luminosity;
  uniform sampler2D grain;
  varying vec3 world;
  float noise(vec2 p){return texture2D(grain,p/128.).r;}
  float sq(float x){return x*x;}
  vec3 finish(vec3 c){
    float fog=smoothstep(9.,31.,length(cameraPosition-world));
    return mix(c,vec3(.08,.14,.21),fog*.74);
  }
  vec3 spec(vec3 norm,vec3 eye,vec3 light,vec3 color,float width){
    vec3 halfdir=normalize(normalize(light-world)+eye);
    return color*pow(max(0.,dot(norm,halfdir)),width*2.35);
  }
  ${rainRipples}
`;
const surfaceFragment=common+`
  uniform sampler2D reflected,atlas;
  uniform vec3 touches[4];
  uniform float radius;
  varying vec4 projected;

  // Fold a sample into a single sector around the nearest falling stream.
  vec2 sourceAt(vec2 p,float count,float phase,float distance){
    float a=floor((atan(p.x,p.y)-phase)*count/6.2831853+.5)*6.2831853/count+phase;
    return p-distance*vec2(sin(a),cos(a));
  }
  vec2 swell(vec2 d,float t,float f){
    float r=length(d);
    float a=r*f-t+sin(d.x*14.+seconds)*.38;
    return d/max(.025,r)*(.67*cos(a)+.33*cos(a*1.831))*exp(-r*3.7);
  }
  void main(){
    vec2 p=world.xz-vec2(0.,1.);
    float t=seconds, r=length(p);
    vec3 eye=normalize(cameraPosition-world);
    vec2 wind=vec2(.31,-.27)*t;
    vec2 small=texture2D(grain,(p*23.+wind*4.)/128.).xy-.5;
    vec2 wide=texture2D(grain,(p*6.-wind*2.)/128.).yz-.5;
    vec2 g=.025*vec2(sin(p.x*19.+t*2.+3.*p.y),cos(p.y*23.-t*3.+4.*p.x))+.074*wide+.033*small;
    vec2 hit1=sourceAt(p,8.,.3926991,1.482);
    vec2 hit2=sourceAt(p,4.,0.,1.177);
    if(radius<1.1){hit1=sourceAt(p,6.,0.,.798);hit2=vec2(8.);}
    if(radius<.6)hit1=vec2(10.);
    vec2 flow=length(hit1)<length(hit2)?hit1:hit2;
    float dist=length(flow);
    g+=.205*swell(hit1,t*9.,49.)+.145*swell(hit2,t*10.,55.);
    g+=wet*.063*(shower(p)+shower(p.yx+1.317).yx);
    float ring=0.;
    for(int i=0;i<4;i++){
      vec2 d=p-touches[i].xy;
      float age=t-touches[i].z,rr=length(d);
      float front=rr-.82*age;
      float pulse=exp(-34.*sq(front)-age*1.24);
      g+=.56*pulse*cos(front*48.)*d/max(rr,.006);
      ring+=pulse;
    }
    vec3 N=normalize(vec3(g.x,1.,g.y));
    float face=clamp(dot(N,eye),0.,1.);
    float fresnel=.065+.86*pow(1.-face,3.8);
    vec3 ray=refract(-eye,N,.7519);
    vec2 floorPos=p+ray.xz*(radius>1.1?.377:.108)/max(.21,-ray.y);
    float depth=length(floorPos);
    vec2 mosaicUV=.25*vec2(1.,3.)+.246*floorPos/max(1.918,depth);
    vec3 mosaic=texture2D(atlas,mosaicUV).rgb;
    float light=sin(floorPos.x*17.+t*.73+2.7*sin(floorPos.y*13.+t*1.35));
    light+=cos(floorPos.y*14.-t*1.15+1.7*sin(floorPos.x*11.+t*.77));
    float caustic=.26*exp(-7.*abs(light));
    float pool=.46+.64*smoothstep(.57,1.68,r);
    vec3 bed=(mosaic*vec3(.50,.79,.78)+vec3(.005,.111,.137))*(.63+caustic);
    bed*=1.-.84*smoothstep(1.77,1.93,depth);
    if(radius<1.1)bed=vec3(.015,.113,.11);
    vec2 screen=projected.xy/projected.w*.5+.5;
    vec3 reflection=texture2D(reflected,clamp(screen+g*vec2(.087,.151),.002,.998)).rgb;
    if(radius<1.1)reflection=mix(reflection,mix(vec3(.035,.12,.17),vec3(.77,.54,.22),.55+.45*sin(g.x*22.+p.y*8.)),.49);
    vec3 color=mix(bed*pool*luminosity,reflection*1.32+.018,fresnel);
    vec3 shine=spec(N,eye,vec3(-1.6,2.53,-2.),vec3(2.4,1.31,.45),186.);
    shine+=spec(N,eye,vec3(2.6,2.68,3.94),vec3(2.,1.45,.64),140.);
    shine+=spec(N,eye,vec3(0.,2.746,1.),vec3(3.21,1.36,.37),284.);
    shine+=spec(N,eye,vec3(-6.,6.,-9.),vec3(.64,.91,1.),56.);
    color+=(shine/(1.+shine))*(.4+1.22*smoothstep(.35,.68,.51+small.y*.39+wide.x*.52));
    if(radius>1.1){
      float foot=smoothstep(.551,.767,r);
      color*=.37+.63*foot;
      color+=vec3(.054,.16,.17)*exp(-125.*abs(r-.576));
    }
    float rim=exp(-102.*abs(radius-r));
    color+=vec3(.21,.614,.68)*(.09+rim*.43+ring*.24);
    float fine=noise(p*185.+small*3.+wind*14.);
    vec2 eddy=flow+small*.034+wide*.056;
    float plume=exp(-sq(length(eddy)*mix(7.,10.,step(1.09,radius)*step(r,1.30))));
    float foam=smoothstep(.26,.86,plume*(.37+fine*.94+small.x*.61));
    color=mix(color,vec3(.85,.96,1.)*(.74+.5*fine),foam*.83);
    color+=plume*vec3(.23,.48,.56)*max(.0,sin(107.*dist-19.*t)+small.x);
    float crest=exp(-sq((length(eddy)-.105)*23.));
    color+=vec3(.39,.73,.75)*crest*smoothstep(.56,.85,fine);
    color+=.084*vec3(.9,1.,1.)*ring*(1.+cos(50.*length(flow)));
    gl_FragColor=vec4(finish(color),1.);
    #include <colorspace_fragment>
  }`;

// Reuse a low-resolution reflected view for the damp stone around the fountain.
const pavementFragment=common+`
  varying vec4 projected;
  uniform sampler2D reflected,stone;
  void main(){
    vec2 p=world.xz;
    float r=length(p-vec2(0.,1.));
    vec3 v=normalize(cameraPosition-world);
    float lane=abs(mod(p.x+22.4,44.8)-22.4);
    float crossStreet=min(abs(p.y-26.),min(abs(p.y),abs(p.y+24.)));
    float edge=min(lane,crossStreet);
    float outside=smoothstep(11.,13.,max(abs(p.x),abs(p.y)));
    float walk=outside*smoothstep(1.81,1.86,edge);
    vec3 slate=texture2D(stone,p*mix(.391,.275,max(walk,1.-outside))).rgb;
    slate*=1.-.39*outside*(1.-walk);
    vec3 bump=texture2D(stone,p*.87).rgb;
    float damp=max(.52*wet,.98*(1.-smoothstep(2.18,3.5,r+.36*noise(p*6.))));
    float gloss=(.55+.45*smoothstep(.011,.19,slate.g))*damp;
    vec2 d=vec2(slate.g-.09,bump.r-.1)*vec2(.076,.29);
    vec3 sky=texture2D(reflected,clamp(.5+.5*projected.xy/projected.w+d+shower(p)*wet*.012,.001,.999)).rgb;
    vec3 ground=slate*vec3(.53,.533,.59)*luminosity;
    float sheen=gloss*(.344+.68*pow(1.-abs(v.y),3.));
    vec3 col=mix(ground,sky,sheen);
    col+=vec3(.24,.112,.031)*exp(-sq((r-2.27)*1.48))*(.035+1.11*slate.g);
    col*=.115+.885*smoothstep(2.21,2.61,r);
    float curb=exp(-sq((edge-1.865)*61.));
    col+=outside*(vec3(.095,.076,.048)*curb+vec3(.15,.077,.022)*exp(-sq((lane-2.51)*1.13)-sq((crossStreet-4.1)*.52)));
    col*=1.-outside*(.47*smoothstep(2.33,3.3,edge)+.68*exp(-sq((edge-1.80)*30.)));
    gl_FragColor=vec4(finish(col),1.);
    #include <colorspace_fragment>
  }`;


// Parameterise the sheets by time of flight, not by height. The lower edge
// accelerates and narrows as the water leaves each weir.
function cascades(root,own,shared,random){
  const pos=[],data=[],index=[],hits=[],seeds=[],speed=[],splats=[];
  for(const tier of tiers){
    const {count,angle,start,end,y,floor,width,round}=tier;
    const flight=(tier.speed+sqrt(tier.speed**2+19.62*(y-floor)))/9.81;
    const cols=round?12:16,rows=32;
    for(let i=0;i<count;i++){
      const a=i*tau/count+angle,s=sin(a),c=cos(a),first=pos.length/3,phase=random()*49;
      for(let j=0;j<=rows;j++){
        const q=j/rows*1.013,t=q*flight,r=start+(end-start)*q;
        const h=y+t*tier.speed-4.905*t*t;
        const w=width/sqrt(1+q*q*(round?2.45:3.72));
        for(let k=0;k<=cols;k++){
          const u=k/cols,lateral=round?.5*w*cos(tau*u):w*(u-.5);
          const normal=round?.5*w*sin(tau*u):.004*sin(17*u+phase);
          const slope=Math.atan2(tier.speed-9.81*t,(end-start)/flight);
          const depth=r-normal*sin(slope);
          pos.push(s*depth+c*lateral,h+normal*cos(slope),c*depth-s*lateral);
          data.push(u,t,phase,round?1:0);
          if(k<cols&&j<rows){
            const b=first+j*(cols+1)+k;
            index.push(b,b+1,b+cols+1,b+1,b+cols+2,b+cols+1);
          }
        }
      }
      for(let j=0;j<(round?72:124);j++){
        const theta=random()*tau,dist=random()*.053;
        hits.push(s*end+dist*cos(theta),floor-.002,c*end+dist*sin(theta));
        const scatter=.095+random()*.68;
        const vy=(.32+random()**2*1.58)*(floor>1?.75:1);
        speed.push(cos(theta)*scatter+s*.21,vy,sin(theta)*scatter+c*.21);
        seeds.push(random(),.004+random()**2*.012,random());
      }
    }
  }
  const geo=own(new T.BufferGeometry());
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('stream',new T.Float32BufferAttribute(data,4));geo.setIndex(index);
  const waterfalls=own(new T.ShaderMaterial({
    transparent:true,depthWrite:false,forceSinglePass:true,side:T.DoubleSide,uniforms:shared,
    vertexShader:`
      attribute vec4 stream;
      varying vec4 flow;
      varying vec3 world;
      uniform float seconds;
      void main(){
        flow=stream;
        float t=stream.y-seconds;
        float a=t*30.+stream.z+stream.x*4.;
        vec3 p=position;
        float bend=stream.y*(.47+stream.y);
        p.xz+=bend*(vec2(.028*sin(a),.024*cos(a*.71))+.012*sin(a*2.7+stream.x*15.));
        world=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:common+`
      varying vec4 flow;
      void main(){
        float u=flow.x,t=flow.y-seconds;
        float strand=noise(vec2(16.*u+flow.z,t*11.));
        float lace=noise(vec2(53.*u+flow.z+.32*strand,t*43.));
        float shimmer=noise(vec2(u*4.+flow.z,t*62.));
        float edge=pow(abs(u*2.-1.),6.);
        vec3 eye=normalize(cameraPosition-world);
        vec3 norm=normalize(cross(dFdx(world),dFdy(world)));
        float glancing=pow(1.-abs(dot(eye,norm)),2.);
        float foam=smoothstep(.62,.95,lace*.72+strand*.28);
        float light=smoothstep(.58,.98,.42*strand+.58*shimmer);
        float warm=.5+.5*sin(world.x*3.+world.z*8.+shimmer*5.);
        vec3 tint=mix(vec3(.12,.308,.39),vec3(.76,.57,.34),warm*light);
        vec3 c=tint*(.58+.59*strand)*luminosity;
        c+=vec3(.71,.91,1.)*(foam*.83+light+glancing*.44+edge*.43);
        c+=vec3(1.,.86,.6)*pow(shimmer,7.)*1.8;
        float alpha=.175+.25*strand+.121*flow.w+.56*foam+.42*light+.23*edge+.29*glancing;
        c+=vec3(.93,.88,.79)*smoothstep(.72,.93,.49*lace+.51*shimmer)*.86;
        float broken=smoothstep(.19,.445,lace*.63+strand*.37);
        alpha*=mix(1.,broken,smoothstep(.09,.428,flow.y));
        gl_FragColor=vec4(finish(c),min(alpha,.96));
        #include <colorspace_fragment>
      }`
  }));
  const drop=new T.Mesh(geo,waterfalls);drop.renderOrder=3;root.add(drop);
  const mist=own(new T.BufferGeometry());
  for(const [name,arr] of [['position',hits],['velocity',speed],['seed',seeds]])
    mist.setAttribute(name,new T.Float32BufferAttribute(arr,3));
  const drops=own(new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:shared,
    vertexShader:`
      uniform float seconds,viewport;
      attribute vec3 velocity,seed;
      varying vec2 sparkle;
      void main(){
        float life=velocity.y/4.905;
        float q=fract(seconds/(life+.038)+seed.x);
        float t=q*life;
        vec3 p=position+velocity*t-vec3(0.,4.905*t*t,0.);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        float pixels=seed.y*.5*viewport*projectionMatrix[1][1]/max(.16,-mv.z);
        gl_PointSize=clamp(pixels,1.,9.);
        sparkle=vec2(seed.z,min(pixels,1.)*(1.-q*q));
      }`,
    fragmentShader:`
      varying vec2 sparkle;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float alpha=(1.-smoothstep(.049,.247,dot(p,p)))*sparkle.y;
        vec3 c=mix(vec3(.35,.76,.98),vec3(1.,.94,.76),sparkle.x);
        gl_FragColor=vec4(c,alpha);
        #include <colorspace_fragment>
      }`
  }));
  const spray=new T.Points(mist,drops);spray.renderOrder=4;root.add(spray);
}

export function createFountain(scene,bank,own){
  const root=new T.Group(),flat=new T.Group(),sculpture=new T.Group();
  scene.add(root,flat);root.position.z=1;root.add(sculpture);
  let seed=80741;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pixels=Uint8Array.from({length:128*128*4},()=>random()*256);
  const noise=own(new T.DataTexture(pixels,128,128));
  noise.wrapS=noise.wrapT=T.RepeatWrapping;
  noise.magFilter=noise.minFilter=T.LinearFilter;noise.needsUpdate=true;
  const shared={seconds:{value:0},wet:{value:1},luminosity:{value:1},grain:{value:noise},viewport:{value:800}};
  const ripples=()=>Array.from({length:4},()=>new T.Vector3(0,0,-10));
  const pool=mirror(own,level,736),square=mirror(own,0,820),atlas={value:null};
  let ready=false,disposed=false,cursor=0;
  own({dispose(){disposed=true}});
  function surface(geometry,y,z,reflection,values,basin){
    const material=own(new T.ShaderMaterial({
      uniforms:{...shared,...values,reflected:{value:reflection.texture},reflectedVP:{value:reflection.vp}},
      defines:basin?{BASIN:1}:{},vertexShader:surfaceVertex,
      fragmentShader:basin?surfaceFragment:pavementFragment
    }));
    const item=new T.Mesh(own(geometry.rotateX(-PI/2)),material);
    item.position.set(0,y,z);flat.add(item);
    return item;
  }
  surface(new T.PlaneGeometry(810,84),0,6,square,{stone:{value:bank.stone}},false);
  const rings=[[.535,1.92,level],[.29,.98,1.68],[.14,.522,2.172]].map(([inner,radius,h])=>
    surface(new T.RingGeometry(inner,radius,144,24),h,1,pool,{radius:{value:radius},touches:{value:ripples()},atlas},true));
  root.visible=false;rings.forEach(m=>m.visible=false);
  cascades(root,own,shared,random);
  glow(root,0,2.746,0,1.66);
  const lamp=new T.PointLight(0xffbf57,1.65,2.16);lamp.position.set(0,2.746,0);root.add(lamp);
  load().then(({scene:model,map})=>{
    if(disposed)return;
    atlas.value=map;
    model.traverse(o=>{
      if(!o.isMesh)return;
      const brass=o.name==='Brass',sun=o.name==='Sun',bronze=o.name==='Inlay'||o.name==='Lions';
      const material=own(new T.MeshStandardMaterial({
        map:brass||sun?null:map,vertexColors:true,side:T.DoubleSide,
        roughness:brass?.28:bronze?.42:.72,metalness:brass?.53:bronze?.32:.015,
        emissive:sun?0xffb52a:brass?0x9c5e19:0xffffff,
        emissiveMap:brass||sun?null:map,emissiveIntensity:sun?1.86:brass?.29:bronze?.27:.055
      }));
      // Raking light from the moving water washes over the pedestal and bronze.
      if(!sun)material.onBeforeCompile=shader=>{
        shader.uniforms.seconds=shared.seconds;
        shader.vertexShader='varying vec3 local;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nlocal=position;');
        shader.fragmentShader='uniform float seconds;varying vec3 local;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          float y=local.y, r=length(local.xz);
          float caustic=sin(local.z*17.+y*14.+2.7*sin(local.x*13.+seconds*1.35)+seconds*.73);
          caustic+=cos(local.x*16.-seconds*1.15+1.7*sin(local.z*11.+y*25.+seconds*.77));
          float mask=(1.-smoothstep(.62,1.56,y))*(1.-smoothstep(1.91,1.971,r))*smoothstep(.19,.53,y);
          outgoingLight*=1.-.26*mask;
          outgoingLight*=.45+.55*smoothstep(.0,.115,y);
          outgoingLight+=mask*(.013+.113*exp(-6.*abs(caustic)))*vec3(.36,.86,.92);
          #include <opaque_fragment>`);
      };
      const part=new T.Mesh(o.geometry,material);
      part.name=o.name;part.applyMatrix4(o.matrixWorld);sculpture.add(part);
    });
    root.visible=ready=true;rings.forEach(m=>m.visible=true);
  }).catch(e=>console.warn('Uhrbrunnen',e));
  const heading=new T.Vector3(),toCenter=new T.Vector3();
  return {
    root,square,
    update(t,weather){
      shared.seconds.value=t;shared.wet.value=weather==='rain'?1:0;
      shared.luminosity.value=({day:1.26,night:.76,snow:1.13})[weather]||1;
    },
    reflect(renderer,camera){
      shared.viewport.value=renderer.domElement.height;
      camera.getWorldDirection(heading);
      toCenter.set(0,level,1).sub(camera.position);
      if(camera.position.y>level&&toCenter.dot(heading)>-2&&toCenter.lengthSq()<441)
        pool.refresh(renderer,scene,camera,flat,ready?4:1);
      // Traffic may move during every displayed frame, even with a still camera.
      const street=T.MathUtils.smoothstep(camera.position.z,42,49);
      square.refresh(renderer,scene,camera,flat,1,-.12*street);
    },
    touch(ray,limit,animate){
      if(!ready)return;
      const hit=ray.intersectObjects(rings,false)[0];
      const stone=ray.intersectObject(sculpture,true)[0];
      if(stone&&stone.distance<limit&&(!hit||stone.distance<hit.distance))return 'fountain';
      if(!hit||hit.distance>=limit||!animate)return;
      const touches=hit.object.material.uniforms.touches.value;
      touches[cursor].set(hit.point.x,hit.point.z-1,shared.seconds.value);
      cursor=(cursor+1)%touches.length;
      return 'water';
    }
  };
}
