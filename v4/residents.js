import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';

const {sin,cos,PI,atan2,hypot,acos}=Math,TAU=PI*2;
const group=(root,x=0,y=0,z=0)=>{
  const o=new T.Group();root.add(o);o.position.set(x,y,z);return o;
};
const clamp=T.MathUtils.clamp;
export async function residents(){
  const loader=new T.TextureLoader();
  const [{scene},...maps]=await Promise.all([
    new GLTFLoader().loadAsync('world/cast.glb'),
    ...['visages','tailoring','haberdashery'].map(async name=>{
      const tex=await loader.loadAsync('world/'+name+'.webp');
      tex.flipY=false;tex.anisotropy=4;tex.colorSpace=T.SRGBColorSpace;return tex;
    })
  ]);
  const parts=[{},{},{}];
  const materials={};
  for(const [surface,map,roughness,metalness] of [['Skin',maps[0],.78,0],['Coat',maps[1],.86,0],['Trim',maps[2],.76,.04],['Metal',null,.32,.5]]){
    const material=new T.MeshStandardMaterial({map,roughness,metalness,vertexColors:true,side:T.DoubleSide});
    if(map){
      material.emissiveMap=map;material.emissive.set(0xffffff);
      material.emissiveIntensity=surface==='Skin'?.19:surface==='Coat'?.15:.012;
      if(surface==='Skin'){
        material.roughness=.91;
        material.color.set(0xf1edeb);
        material.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec2 p=vMapUv*vec2(2172.,724.);
            vec2 eye=p.x<724.?vec2(393.,278.):p.x<1448.?vec2(1093.,260.):vec2(1827.,276.);
            vec2 d=vec2(abs(p.x-eye.x)-96.,p.y-eye.y);
            float pupil=1.-smoothstep(5.,9.,length(d));
            float iris=1.-smoothstep(13.,19.,length(d));
            float glint=1.-smoothstep(.72,2.52,length(d-vec2(p.x<eye.x?4.:-4.,-6.)));
            outgoingLight=mix(outgoingLight,outgoingLight*vec3(.39,.55,.65),iris);
            outgoingLight=mix(outgoingLight,vec3(.006,.004,.003),pupil)+vec3(.89,.84,.68)*glint;
            #include <opaque_fragment>
          `);
        };
      }
    }
    materials[surface]=material;
  }
  for(const o of scene.children){
    const [actor,piece,mat]=o.name.split('_');
    parts[+actor][piece]={geometry:o.geometry,material:materials[mat]};
  }
  // Separate expression controls lift the cheeks and corners of the mouth
  // and raise the brow. Shape changes are in metres and stay on the face.
  for(const [index,partsOfActor] of parts.entries()){
    const geometry=partsOfActor.Face.geometry,base=geometry.attributes.position;
    const smile=base.clone(),brow=base.clone();
    const lipHeight=index===1?1.487:1.496;
    for(let i=0;i<base.count;i++){
      const x=base.getX(i),y=base.getY(i),z=base.getZ(i);
      if(z<.073)continue;
      const front=clamp((z-.073)/.024,0,1);
      const weight=(cx,cy,w,h)=>front*Math.exp(-(((Math.abs(x)-cx)/w)**2+((y-cy)/h)**2));
      const lip=weight(.024,lipHeight,.013,.012);
      const cheek=weight(.038,1.53,.022,.023);
      const arch=weight(.029,1.579,.024,.009);
      smile.setXYZ(i,x+Math.sign(x)*.00165*lip,y+.0036*lip+.0019*cheek,z+.0017*cheek-.0015*lip);
      brow.setY(i,y+arch*(x>0?.0032:.0024));
    }
    geometry.morphAttributes.position=[smile,brow];
  }
  const lidsByActor=[];
  function eyelids(head,actor){
    if(!lidsByActor[actor]){
      const shells=[];
      // A curved lid sweeps over the cornea. Its lower edge carries the lash line.
      for(const sign of [-1,1]){
        const geometry=new T.PlaneGeometry(1,1,22,12),base=geometry.attributes.position;
        const closed=base.clone(),color=[];
        const tint=new T.Color([0x856158,0x684338,0x603e30][actor]);
        const uv=geometry.attributes.uv;
        for(let i=0;i<base.count;i++){
          const u=base.getX(i)*2,v=base.getY(i)+.5;
          const border=Math.sqrt(Math.max(0,1-u*u));
          const edge=.007*border+.0009;
          const lower=-.0042*border;
          for(const [attribute,end] of [[base,edge],[closed,lower]]){
            const dy=end+(.0105-end)*v;
            const dz=Math.sqrt(Math.max(.000028,.0193**2-(u*.015)**2-dy*dy));
            attribute.setXYZ(i,sign*.0304+u*.015,1.5602+dy,.094+dz);
          }
          uv.setXY(i,([393,1093,1827][actor]+sign*129+u*41)/2172,
            ([278,260,276][actor]+75-v*31)/724);
          color.push(...tint.clone().multiplyScalar(v<=.085?.033:1.75*(1.-.56*v)).toArray());
        }
        geometry.morphAttributes.position=[closed];geometry.computeVertexNormals();
        geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
        const material=new T.MeshStandardMaterial({map:maps[0],vertexColors:true,side:T.DoubleSide,roughness:.89});
        shells.push({geometry,material});
      }
      lidsByActor[actor]=shells;
    }
    const lids=lidsByActor[actor].map(({geometry,material})=>{
      const lid=new T.Mesh(geometry,material);head.add(lid);lid.position.copy(head.userData.pivot).negate();return lid;
    });
    return blink=>{for(const lid of lids){lid.visible=blink>.05;lid.morphTargetInfluences[0]=blink}};
  }
  function create(parent,actor,x,z,yaw,seated=false){
    const man=group(parent,x,0,z);man.rotation.y=yaw;
    const scale=[1,1.078,.968][actor],model=group(man);
    model.scale.setScalar(scale);
    const joint=(p,point)=>{
      const center=new T.Vector3(...point),offset=center.clone().sub(p.userData.pivot||new T.Vector3());
      const g=group(p,...offset.toArray());g.userData.pivot=center;return g;
    };
    const part=(p,key)=>{
      const m=parts[actor][key];if(!m)return;
      const obj=new T.Mesh(m.geometry,m.material);
      if(p.userData.pivot)obj.position.copy(p.userData.pivot).negate();
      obj.name=key;p.add(obj);return obj;
    };
    const hips=joint(model,[0,.883,0]),chest=joint(hips,[0,1.019,0]),head=joint(chest,[0,1.426,.009]);
    head.position.y+=.014;
    const skirt=joint(hips,[0,.875,0]);
    const face=part(head,'Face');
    for(const piece of ['Hair','Hat','Ear','Comb'])part(head,piece);
    const eyes=['EyeL','EyeR'].map(name=>{
      const g=parts[actor][name].geometry;g.computeBoundingBox();
      const p=joint(head,g.boundingBox.getCenter(new T.Vector3()).toArray());
      part(p,name);return p;
    });
    for(const piece of ['Jacket','Jewels','Collar'])part(chest,piece);
    const cloth=part(skirt,'Skirt')||part(skirt,'Tails');
    const shade=group(model);
    part(shade,'Canopy');part(shade,'Ribs');
    const sides=[-1,1].map(s=>{
      const l=s<0?'L':'R';
      const upper=joint(chest,[s*.182,1.317,0]),fore=joint(upper,[s*.245,1.055,.012]);
      part(upper,'Arm'+l);part(fore,'Cuff'+l);
      if(s>0)part(fore,'Scroll');
      const thigh=joint(hips,[s*.088,.883,0]),knee=joint(thigh,[s*.088,.473,0]),foot=joint(knee,[s*.088,.101,0]);
      part(thigh,'Thigh'+l);part(knee,'Shin'+l);part(foot,'Shoe'+l);
      return {upper,fore,thigh,knee,foot,s};
    });
    const grip=new T.Vector3(),inverse=new T.Matrix4();
    const lids=eyelids(head,actor);
    let nextBlink=2.22+actor*.624, blinkAt=-1;
    let greeting=null;
    function expression(t,looking,blink){
      if(!looking)greeting=null;
      else if(greeting===null)greeting=t;
      const time=greeting===null?0:t-greeting;
      const pulse=(at,width)=>Math.exp(-(((time-at)/width)**2));
      const welcome=pulse(1.02,.87);
      const glance=pulse(3.64,.34)+pulse(9.8,.46);
      const attention=looking?clamp(time*3,0,1):0;
      face.morphTargetInfluences[0]=attention*(.26+.54*welcome+.095*sin(time*1.52));
      face.morphTargetInfluences[1]=attention*(.69*pulse(.51,.42)+.45*glance);
      head.rotation.x+=attention*(.036*pulse(1.28,.25)-.018*pulse(1.65,.32));
      // Keep gaze near the visitor as the head moves. Short saccades are
      // smaller than a degree, with a longer glance toward the market.
      const dart=.014*Math.tanh(15*sin(t*2.7+actor))+.011*Math.tanh(12*cos(t*1.58));
      const yaw=looking?-.02-head.rotation.y-chest.rotation.y-hips.rotation.y+.117*glance:sin(.83*t+actor)*.059;
      const pitch=looking?.025-head.rotation.x-.057*glance:.041;
      for(const eye of eyes){
        eye.rotation.y=yaw+dart-Math.sign(eye.position.x)*.02;
        eye.rotation.x=pitch+.009*sin(2.26*t)+blink*.058;
      }
    }
    function stride(leg,phase,bob){
      const {thigh,knee,foot}=leg;
      // The supporting foot moves back exactly as fast as the body travels.
      // During swing the heel lifts, the knee folds and the toe follows.
      const support=.585,move=phase<support;
      const q=move?phase/support:(phase-support)/(1-support);
      const travel=move?.5-q:(.5-.5*cos(q*PI))-.5;
      const step=travel*support*1.10;
      const height=move?0:.104*sin(PI*q)**1.25;
      const pitch=move?-.14*Math.max(0,1-q*7)+.21*Math.max(0,(q-.8)*5):
        .21*cos(q*PI)+.37*sin(q*PI);
      const dy=.782+bob-height-(pitch>0?.16:.06)*Math.abs(sin(pitch));
      const d=clamp(hypot(step,dy),.1,.7819),a=.41,b=.372;
      const bend=acos(clamp((d*d-a*a-b*b)/(2*a*b),-1,1));
      thigh.rotation.x=-atan2(step,dy)-atan2(b*sin(bend),a+b*cos(bend));
      knee.rotation.x=bend;
      foot.rotation.x=pitch-bend-thigh.rotation.x;
    }
    function pose(t,distance=0,looking=false,weather='rain'){
      const walking=actor!==0;
      if(t>=nextBlink){blinkAt=t;nextBlink=t+2.6+Math.random()*3.32}
      const phaseBlink=(t-blinkAt)/.155;
      const blink=phaseBlink>=0&&phaseBlink<1?sin(PI*phaseBlink):0;
      lids(blink);
      const umbrella=actor!==2&&(weather==='rain'||weather==='snow');
      const phase=(distance/scale/1.10)%1,a=phase*TAU;
      const breath=sin(t*1.78+actor),beat=sin(t*1.05+actor*1.4);
      const bob=walking?-.048-.029*cos(2*a):-.014+.0012*breath;
      // The leather sole starts 9 mm above the local model origin.
      hips.position.y=.883+bob-(walking?.008:.009);
      hips.position.x=walking?.019*sin(a):.005*beat;
      hips.rotation.y=walking?.069*cos(a):-.045;
      chest.rotation.y=walking?-.145*cos(a):.055+.022*sin(t*.71);
      chest.rotation.x=walking?.052+.012*sin(2*a):.01+.008*breath;
      chest.rotation.z=walking?.021*sin(a):-.026+.012*beat;
      chest.scale.y=1+.0038*breath;
      head.rotation.set((looking?.001:.04)+.024*beat+(walking?.013*cos(2*a):0),
        (walking?.067*cos(a):looking?-.055:.035)+(looking?.034:.064)*sin(t*.69),.022*sin(t*.73)-.018);
      expression(t,looking,blink);
      skirt.rotation.set(walking?-.029+.035*sin(2*a):0,walking?-.075*sin(a):.011*beat,walking?.023*sin(a):.006*beat);
      cloth.scale.z=actor===1?1.004+.042*Math.abs(cos(a)):walking?1.044+.107*Math.abs(cos(a)):.851;
      for(const leg of sides){
        const {upper,fore,s}=leg;
        if(walking)stride(leg,(phase+(s>0?.5:0))%1,bob);
        else{
          leg.thigh.rotation.x=s*.108-.16;leg.knee.rotation.x=.32;
          leg.foot.rotation.x=-s*.108-.16;
        }
        const raised=s<0&&umbrella;
        upper.rotation.x=raised?-.12+.012*breath:walking?-.025-s*.287*cos(a-.18):-.038+.025*beat;
        upper.rotation.z=raised?-.021:s*(walking?.081:.046);
        fore.rotation.x=raised?-1.495+.017*beat:walking?-.162-s*.10*sin(a):s>0?-.44-.028*beat:-.21;
        fore.rotation.z=raised?.04:-s*.09;
      }
      shade.visible=umbrella;
      if(umbrella){
        model.updateMatrixWorld(true);
        inverse.copy(model.matrixWorld).invert();
        grip.set(.014,-.345,.088).applyMatrix4(sides[0].fore.matrixWorld).applyMatrix4(inverse);
        shade.rotation.set(.037+.016*beat,.028*sin(t*.81),-.039+.016*beat);
        shade.position.set(0,-1.036,0).applyQuaternion(shade.quaternion).add(grip);
      }
    }
    pose(0);
    if(seated){
      model.scale.setScalar(.92);man.position.y=-.065;
      hips.rotation.set(0,0,0);hips.position.set(0,.883,0);
      chest.rotation.set(.053,0,0);head.rotation.set(-.03,0,0);
      shade.visible=false;skirt.visible=false;
      for(const {upper,fore,thigh,s} of sides){
        thigh.visible=false;
        upper.rotation.set(-.15,0,-s*.215);
        fore.rotation.set(-1.86,0,-s*.044);
      }
    }
    return {man,pose,drive(t){
      head.rotation.set(-.036+.012*sin(t*2),.052*sin(t*.71),.012*cos(t*1.35));
      lids(Math.max(0,cos(t*1.48))**235);
    }};
  }
  return create;
}
