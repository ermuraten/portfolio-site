import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {glow} from './objects.js';

const {PI,sin,cos,atan2,hypot,acos}=Math,turn=2*PI;
const {clamp,euclideanModulo:mod}=T.MathUtils;
const wrap=(x,ref,span)=>ref+mod(x-ref+span/2,span)-span/2;
function joint(parent,x=0,y=0,z=0){
  const node=new T.Group();node.position.set(x,y,z);parent.add(node);return node;
}
// Reflections are projected from the local shopfronts. The virtual street
// on each side moves with the chassis, including at the wheel rims.
function polish(mat,bank,strength){
  mat.customProgramCacheKey=()=>String(strength);
  mat.onBeforeCompile=shader=>{
    shader.uniforms.fronts={value:bank.tailor};
    shader.uniforms.houses={value:bank.opposite};
    shader.uniforms.shine={value:strength};
    shader.vertexShader='varying vec3 site;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n site=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='varying vec3 site; uniform sampler2D fronts,houses; uniform float shine;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        vec3 n=normalize(inverseTransformDirection(normal,viewMatrix));
        vec3 v=normalize(site-cameraPosition),r=reflect(v,n);
        float fresnel=pow(1.-clamp(dot(n,-v),0.,1.),3.);
        vec3 hit=site+r*((r.z>0.?10.6-site.z:site.z)/max(.08,abs(r.z)));
        float u=fract(hit.x/7.68);
        vec3 low=texture2D(fronts,vec2(u,clamp(hit.y/3.8,.01,.99))).rgb;
        vec3 high=texture2D(houses,vec2(u,clamp((hit.y-3.8)/10.,.02,.98))).rgb;
        vec3 env=mix(low,high,smoothstep(3.55,3.98,hit.y));
        env=mix(vec3(.048,.04,.034),env,smoothstep(-.4,.25,hit.y));
        env=mix(env,vec3(.39,.55,.72),smoothstep(10.,16.,hit.y));
        env=mix(vec3(.19,.228,.31),env,smoothstep(.04,.21,abs(r.z)));
        env+=vec3(.98,.6,.23)*pow(max(0.,1.-length(vec2((u-.16)*8.,hit.y-3.1))*.54),5.)*2.;
        outgoingLight+=shine*(.4+fresnel)*env;
        #include <opaque_fragment>
      `);
  };
}
export async function promenade(bank){
  const [{scene},pelt]=await Promise.all([new GLTFLoader().loadAsync('world/promenade.glb'),new T.TextureLoader().loadAsync('world/pelts.webp')]);
  pelt.flipY=false;pelt.anisotropy=4;pelt.colorSpace=T.SRGBColorSpace;
  const std=(roughness,metalness=0,extra={})=>new T.MeshStandardMaterial({roughness,metalness,vertexColors:true,side:T.DoubleSide,...extra});
  const materials={
    Metal:std(.215,.66),Trim:std(.63),Tyre:std(.85),Leather:std(.59),Enamel:std(.21,.32,{color:0x101923}),
    Satin:std(.46),Glass:std(.15,.19,{transparent:true,opacity:.37,depthWrite:false,forceSinglePass:true,color:0x475c71}),
    Lights:new T.MeshBasicMaterial({vertexColors:true}),Fur:std(.91,0,{map:pelt,emissiveMap:pelt,emissive:0xffffff,emissiveIntensity:.13}),
    Feather:std(.77,.04,{map:pelt,emissiveMap:pelt,emissive:0xffffff,emissiveIntensity:.12})
  };
  // Use the Blender mask's second UV set for the bridge, eyes and muzzle.
  // Fade into the first coat projection at the temples, chin and forehead.
  materials.Face=std(.81,0,{map:pelt,vertexColors:false});
  materials.Face.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 projection; varying vec3 maskCoord; varying vec2 muzzleUV;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nmaskCoord=position; muzzleUV=projection;');
    shader.fragmentShader='varying vec3 maskCoord; varying vec2 muzzleUV;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      float amount=(1.-smoothstep(.040,.055,abs(maskCoord.x)))*smoothstep(.23,.257,maskCoord.z)
        *(1.-smoothstep(.348,.365,maskCoord.y))*smoothstep(.257,.275,maskCoord.y);
      vec3 coat=texture2D(map,vMapUv).rgb;
      vec3 face=texture2D(map,muzzleUV).rgb;
      diffuseColor.rgb*=mix(coat,face,amount);
      totalEmissiveRadiance+=diffuseColor.rgb*.116;
    `);
  };
  polish(materials.Metal,bank,1.56);polish(materials.Enamel,bank,.31);polish(materials.Glass,bank,1.23);
  const library={};
  for(const item of scene.children){
    const [part,surface]=item.name.split('_');
    (library[part]??=[]).push([item.geometry,surface]);
  }
  function mount(node,name,paint,offset){
    for(const [geo,surface] of library[name]){
      if(surface==='Face'){
        if(!geo.attributes.uv1)throw Error('Missing muzzle UV');
        geo.setAttribute('projection',geo.attributes.uv1);
      }
      const o=new T.Mesh(geo,surface==='Paint'?paint:materials[surface]);o.name=name;
      if(offset)o.position.copy(offset).negate();
      node.add(o);
    }
    return node;
  }
  function limb(parent,name,...pivot){
    const point=new T.Vector3(...pivot);
    const pos=point.clone().sub(parent.userData.pivot||new T.Vector3());
    const node=joint(parent,pos.x,pos.y,pos.z);node.userData.pivot=point;
    return mount(node,name,null,point);
  }
  function plates(car,text){
    const c=document.createElement('canvas');c.width=512;c.height=124;
    const ctx=c.getContext('2d');ctx.fillStyle='#14171a';ctx.fillRect(0,0,512,124);
    ctx.strokeStyle='#c9b991';ctx.lineWidth=6;ctx.strokeRect(5,5,502,114);
    ctx.font='600 88px "DM Sans", sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#f6ead0';ctx.fillText(text,256,64);
    for(const x of [26,486]){ctx.beginPath();ctx.arc(x,62,7,0,turn);ctx.fill()}
    const plate=new T.CanvasTexture(c);plate.colorSpace=T.SRGBColorSpace;plate.anisotropy=4;
    const enamel=std(.37,.15,{map:plate,vertexColors:false});
    for(const s of [-1,1]){
      const tag=new T.Mesh(new T.BoxGeometry(.534,.129,.015),enamel);
      tag.position.set(2.175*s,.406,0);tag.rotation.y=s*PI/2;car.add(tag);
    }
  }
  function car(root,open,shade,resident){
    const paint=std(.214,.28,{color:open?0x711425:0x084235});polish(paint,bank,.29);
    const motor=joint(root,0,-.12,6.53);motor.rotation.y=PI;
    const chassis=joint(motor);mount(chassis,'Body',paint);mount(chassis,open?'Landau':'Saloon',paint);
    const driver=resident(chassis,1,-.389,.287,PI/2,true);
    driver.man.name='Chauffeur';plates(chassis,open?'ME · 1931':'ME · 1928');
    shade(motor,0,0,6.05,2.52,.012);
    const wheels=[];
    for(const s of [-1,1]){
      glow(chassis,1.989,.884,s*.631,1.26);
      glow(chassis,-2.066,.716,s*.466,.35);
      for(const x of [-1.36,1.36]){
        const hub=joint(motor,x,.392,s*.75);
        if(s<0)hub.rotation.y=PI;
        const rim=mount(joint(hub),'Wheel');
        wheels.push({s,rim});
        shade(motor,x,s*.75,.76,.44,.009);
      }
    }
    return {motor,wheels,drive(t,distance,x){
      motor.position.x=x;driver.drive(t+(open?1.32:2.06));
      chassis.position.y=.006*sin(6.7*t)+.0023*sin(16.6*t+.6);
      chassis.rotation.z=.0035*sin(t*4.28);
      for(const {rim,s} of wheels)rim.rotation.z=-s*distance/.392;
    }};
  }
  function tabby(root,shade){
    const cat=joint(root),body=joint(cat);
    mount(body,'Tabby');shade(cat,0,-.014,.343,.76,.008);
    const head=limb(body,'Mask',0,.28,.155);mount(head,'Muzzle',null,head.userData.pivot);
    const legs=[];
    const shades=joint(cat);
    for(const type of ['Fore','Hind'])for(const s of [-1,1]){
      const fore=type==='Fore',name=type+(s<0?'L':'R'),z=fore?.127:-.15,x=.045*s,dz=fore?-.029:.043;
      const arm=limb(body,name,x,.219,z),shin=limb(arm,name+'Shin',x,.12,z+dz);
      const paw=limb(shin,name+'Paw',x,.018,z);
      // Blend the upper leg into the torso instead of exposing a joint seam
      // when the shoulder advances or the haunch folds up.
      const geo=arm.children[0].geometry=arm.children[0].geometry.clone();
      const p=geo.attributes.position,rest=p.clone();
      p.setUsage(T.DynamicDrawUsage);
      function shoulder(slide){
        const c=cos(arm.rotation.x),s=sin(arm.rotation.x);
        for(let i=0;i<rest.count;i++){
          const y=rest.getY(i)-.219,depth=rest.getZ(i)-z-slide;
          const weight=T.MathUtils.smoothstep(y,-.074,.023);
          p.setY(i,rest.getY(i)+weight*((c-1)*y+s*depth));
          p.setZ(i,rest.getZ(i)+weight*(c*depth-s*y+z-rest.getZ(i)));
        }
        p.needsUpdate=true;geo.computeVertexNormals();
      }
      const pad=joint(shades);shade(pad,0,.012,.102,.136,.004);
      legs.push({arm,shin,paw,dz,s,fore,pad,x,z,shoulder});
    }
    // Preserve the tail's arc length by moving the cross sections along a bending spine.
    const tail=mount(joint(body),'Tail').children[0];
    tail.geometry=tail.geometry.clone();
    const points=tail.geometry.attributes.position,rest=points.clone();
    points.setUsage(T.DynamicDrawUsage);tail.frustumCulled=false;
    const path=Array.from({length:29},()=>new T.Vector3());
    function curl(t){
      path[0].set(0,.24,-.202);
      for(let j=1;j<=28;j++){
        const a=.27+1.23*sin(j*.069)+.76*(j/28)**5+.145*sin(t*2-j*.11);
        const b=.43*sin(t*1.72-j*.083);
        path[j].set(sin(b),cos(b)*sin(a),-cos(b)*cos(a)).multiplyScalar(.0125).add(path[j-1]);
      }
      const forward=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3();
      let prev=-1;
      for(let k=0;k<points.count;k++){
        const j=clamp(Math.round((-rest.getZ(k)-.202)/.0125),0,28);
        if(prev!==j){
          forward.subVectors(path[Math.min(28,j+1)],path[Math.max(0,j-1)]).normalize();
          up.set(1,0,0).cross(forward).normalize();right.crossVectors(forward,up);prev=j;
        }
        const u=rest.getX(k),v=rest.getY(k)-.24,center=path[j];
        points.setXYZ(k,center.x+right.x*u+up.x*v,center.y+right.y*u+up.y*v,center.z+right.z*u+up.z*v);
      }
      points.needsUpdate=true;tail.geometry.computeVertexNormals();
    }
    // Integrate distance along a narrow oval in front of the shops.
    const pathLength=[0],radius=3.44,width=.37;
    for(let i=0;i<512;i++){
      const a=turn*(i+.5)/512;
      pathLength.push(pathLength[i]+hypot(radius*cos(a),width*sin(a))*turn/512);
    }
    const circuit=pathLength[512];
    return {cat,legs,walk(t,x,observed=false){
      const seconds=t%29,local=Math.min(25,seconds),s=local/25;
      const distance=circuit*(s-.066*sin(4*PI*s));
      let i=0;while(i<511&&pathLength[i+1]<distance)i++;
      const a=(i+(distance-pathLength[i])/(pathLength[i+1]-pathLength[i]))*turn/512;
      cat.position.set(wrap(.34+radius*sin(a),x,31),0,1.27+width*cos(a));
      cat.rotation.y=atan2(radius*cos(a),-width*sin(a));
      const gait=distance/circuit*39,weight=clamp((25-local)*4,0,1)*clamp(local*4,0,1);
      const bob=-.006+.0025*cos(gait*turn*2)*weight;
      body.position.set(.004*sin(gait*turn)*weight,bob,0);
      head.rotation.y=(observed?-.37:-.09)*cos(a)+.11*sin(t*1.9)-.35*(1-weight);
      head.rotation.x=(observed?-.153:-.031)+.062*sin(t*2.7)+.033*sin(gait*turn*2);
      head.rotation.z=.065*sin(1.63*t);
      for(const {arm,shin,paw,dz,s,fore,pad,x,z,shoulder} of legs){
        const phase=mod(gait+(s<0?.5:0)+(fore?.75:0),1),support=.62;
        const stance=phase<support,q=stance?phase/support:(phase-support)/(1-support);
        const step=(stance?.5-q:-.5*cos(PI*q))*support*circuit/37*weight;
        const rise=stance?0:.052*sin(q*PI)**1.4*weight;
        // The shoulder blades slide along the ribs, keeping the paw planted
        // through the long support phase of a feline stride.
        const slide=(fore?.46:.28)*step;
        arm.position.z=z+slide;
        const y=.201+bob-rise,d=hypot(y,step-slide);
        pad.position.set(x+body.position.x,0,z+step);pad.visible=rise<.024;
        const l=hypot(.099,dz),r=hypot(.102,dz);
        const bend=(fore?1:-1)*acos(clamp((d*d-l*l-r*r)/(2*l*r),-1,1));
        const first=-atan2(step-slide,y)+atan2(r*sin(bend),l+r*cos(bend));
        arm.rotation.x=first+atan2(dz,.099);shoulder(slide);
        shin.rotation.x=first-bend-atan2(dz,.102)-arm.rotation.x;
        paw.rotation.x=-arm.rotation.x-shin.rotation.x+(stance?0:.33*sin(q*turn)*weight);
      }
      curl(t);
    }};
  }
  function flock(root,shade){
    const birds=Array.from({length:6},(_,i)=>{
      const b=joint(root),body=joint(b);
      b.scale.setScalar([1,.875,1.09,.92,.84,1.02][i]);
      mount(body,'Dove');shade(b,0,0,.285,.48,.005);
      const neck=limb(body,'Neck',0,.136,.049);mount(neck,'Beak',null,neck.userData.pivot);
      const wings=['L','R'].map((k,n)=>limb(body,'Wing'+k,n?.047:-.047,.17,.036));
      const toes=['L','R'].map((k,n)=>limb(b,'Claw'+k,n?.021:-.021,.091,0));
      return {b,body,neck,wings,toes};
    });
    function update(t){
      birds.forEach(({b,body,neck,wings,toes},i)=>{
        const h=t*(.73+i*.033)+i*4.3;
        const phase=h*.54;
        b.position.set(-2.87-i*.498+.193*sin(phase),0,3.6+cos(i*2.5)*.546+.168*cos(phase));
        b.rotation.y=atan2(.193*cos(phase),-.168*sin(phase));
        const gait=phase*6,peck=Math.max(0,cos(h*2.47))**10;
        body.position.y=.0034*sin(gait*2)-.009*peck;
        body.rotation.x=.029*sin(gait)+.414*peck;
        neck.rotation.set(.052*sin(gait*2)+.84*peck,.45*sin(1.8*h),.107*cos(1.49*h));
        neck.position.z=.049+.013*sin(gait*2)+.013*peck;
        if(peck>.62){
          // Adjust the last degrees of the dip, holding the bill just above the paving.
          const bill=new T.Vector3(0,.082,.111).applyEuler(neck.rotation).add(neck.position);
          const aim=Math.atan2(bill.y,bill.z)-Math.asin((.0035-body.position.y)/hypot(bill.y,bill.z));
          body.rotation.x=T.MathUtils.lerp(body.rotation.x,aim,T.MathUtils.smoothstep(peck,.62,.97));
        }
        for(let j=0;j<2;j++){
          const side=j?1:-1,swing=side*sin(gait);
          toes[j].position.z=.033*swing;
          toes[j].position.y=.091+.017*Math.max(0,-side*cos(gait));
          wings[j].rotation.y=-side*(.04+.36*Math.max(0,cos(h*.81))**16);
        }
      });
    }
    return {birds,update};
  }
  function street(root,shade,resident){
    const motors=[car(root,false,shade,resident),car(root,true,shade,resident)];
    const feline=tabby(root,shade);
    const update=(t,x,subject)=>{
      motors.forEach(({drive},i)=>{
        const distance=3.18*t+1.08*sin(.66*t);
        drive(t,distance,wrap(14+i*32-distance,x,64));
      });
      feline.walk(t,x,subject==='cat');
    };
    return {update,motors,feline};
  }
  return {street,flock};
}

