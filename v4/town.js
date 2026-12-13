import * as T from './vendor/three.module.min.js';
import {walk,span} from './district.js';
import {prepareFountain,createFountain} from './fountain.js';
import {promenade} from './promenade.js';
import {residents} from './residents.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {display, glow, lamp} from './objects.js';

const clamp=T.MathUtils.clamp, pi=Math.PI;
const tile=new T.PlaneGeometry(),box=new T.BoxGeometry();
const wood=new T.MeshStandardMaterial({color:0x532c1a,roughness:.48});
const gold=new T.MeshStandardMaterial({color:0xd5994b,roughness:.35,metalness:.35});
const dark=new T.MeshStandardMaterial({color:0x281a14});
const prop=new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.14});
function put(root,o,x,y,z,yaw=0){
  o.position.set(x,y,z);o.rotation.y=yaw;root.add(o);return o;
}
function mesh(g,geo,mat,x,y,z,w,h,d=1,yaw=0){
  const m=put(g,new T.Mesh(geo,mat),x,y,z,yaw);m.scale.set(w,h,d);return m;
}
function group(g,x,y,z,r=0){return put(g,new T.Group(),x,y,z,r)}
function spot(){
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,5,64,64,64);
  g.addColorStop(0,'#000d');g.addColorStop(.52,'#0007');g.addColorStop(1,'#0000');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  return new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false});
}
const contact=spot();
function shade(g,x,z,w,d,y=.019){mesh(g,tile,contact,x,y,z,w,d).rotation.x=-pi/2}
function dial(){
  const c=document.createElement('canvas');c.width=c.height=512;
  const cx=c.getContext('2d');cx.translate(256,256);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  function paint(){
    const d=new Date();
    for(const [r,color] of [[255,'#36291d'],[248,'#ebac50'],[244,'#292321'],[228,'#ffd991'],[182,'#d59b56'],[176,'#ffe2a6']]){
      cx.beginPath();cx.arc(0,0,r,0,2*pi);cx.fillStyle=color;cx.fill();
    }
    cx.fillStyle='#37221b';cx.textAlign='center';cx.font='bold 34px Georgia';
    for(let i=0;i<60;i++){
      cx.rotate(pi/30);cx.fillRect(-2,-222,4,8);
      if(i%5===4)cx.fillText(['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][Math.floor(i/5)],0,-183);
    }
    for(const [angle,w,h] of [[(d.getHours()+d.getMinutes()/60)*pi/6,14,119],[d.getMinutes()*pi/30,8,168]]){
      cx.save();cx.rotate(angle);cx.fillRect(-w/2,-h,w,h+25);cx.restore();
    }
    texture.needsUpdate=true;
  }
  paint();return {texture,paint};
}
const themes={
  studio:[2,'Tonstudio','Mikrofon testen','Ribbon'],music:[1,'Musiksalon','Klavier spielen','Piano'],
  optics:[3,'Optisches Kabinett','Linse drehen','Scope'],library:[0,'Bibliothek','Buch aufschlagen','Books'],
  arcade:[4,'Spielhalle','Automat starten','Arcade'],office:[5,'Murats Büro','Zur Person','Books'],
  workshop:[7,'Uhrmacherwerkstatt','Zweiten Brief lesen','Books'],
  market:[0,'Uhrmarkt','Mit Ada sprechen',null]
};
export function theme(p){
  return ({mrwhisper:'studio',speechvalet:'studio',musizion:'music',okvyn:'optics',vocabuel:'library'})[p.slug]||
    ({spiele:'arcade',sim:'arcade',ki:'library',web:'optics',tv:'music'})[p.kategorie]||'office';
}
export async function town(bank){
  prepareFountain();
  const [{scene:models},resident,life]=await Promise.all([new GLTFLoader().loadAsync('world/town.glb'),residents(),promenade(bank)]);
  const geo=Object.fromEntries(models.children.map(o=>[o.name,o.geometry]));
  function model(g,name,x,y,z,r=0,scale=1){return mesh(g,geo[name],prop,x,y,z,scale,scale,scale,r)}
  // Use world-space grain on the Blender meshes, including the turned pieces.
  for(const mat of [prop,wood,dark,gold]){
    mat.onBeforeCompile=shader=>{
      shader.uniforms.patina={value:bank.stone};
      shader.vertexShader='varying vec3 localPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nlocalPos=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));');
      shader.fragmentShader='uniform sampler2D patina; varying vec3 localPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\nvec2 st=vec2(localPos.x+.38*localPos.z,localPos.y+localPos.z*.63); float grain=texture2D(patina,st*vec2(.38,2.4)).r; float tarnish=texture2D(patina,st*.83).b; diffuseColor.rgb*=clamp(.34+grain*2.35+tarnish*1.52,.38,1.35);');
    };
  }
  const skyGeo=new T.SphereGeometry(95,48,30);
  const clouds=bank.skyline;clouds.wrapS=T.MirroredRepeatWrapping;
  clouds.repeat.set(3,1.55);clouds.offset.y=-.795;
  const skyMat=new T.MeshBasicMaterial({map:clouds,side:T.BackSide,depthWrite:false,fog:false});
  function horizon(scene){
    const sky=put(scene,new T.Mesh(skyGeo,skyMat),0,0,0);sky.renderOrder=-5;
    skyMat.onBeforeCompile=shader=>{
      shader.uniforms.horizonTint={value:scene.background};
      shader.vertexShader='varying float altitude;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\naltitude=position.y;');
      shader.fragmentShader='varying float altitude; uniform vec3 horizonTint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight=mix(horizonTint,outgoingLight,smoothstep(2.,21.,altitude));\n#include <opaque_fragment>');
    };
    return sky;
  }
  function roof(g,x,y,z,yaw,scale=1){
    const shell=model(g,'Roof',x,y,z,yaw,scale);
    for(const u of [-2.4,0,2.4])mesh(shell,tile,surface(15),u,.765,.386,1.5,1.62);
  }
  function architecture(g,id){
    const high=id%3===0;
    roof(g,.54,high?14.71:9.59,-.085,0);
    roof(g,.54,8.74,10.7,pi);
    if(id%4!==1)model(g,'Gallery',.54,id%2?7.22:4.65,.015);
    if(id%5===2)model(g,'Canopy',.55,3.54,.12);
    if(id%2)model(g,'Gallery',.54,4.27,10.55,pi);
    if(id%5===0){
      const tree=model(g,'PlaneTree',-4.34,0,8.77);g.userData.tree=tree;
      shade(g,-4.34,8.77,3,2);
    }
  }
  function walker(g,id,x,z,a){
    const who=resident(g,id,x,z,a);
    shade(who.man,0,0,.81,.62);
    shade(who.man,-.18,-.34,1.15,1.53);
    return who;
  }
  function traffic(scene){
    const vapour=new T.SpriteMaterial({map:contact.map,color:0xbbc5d3,transparent:true,opacity:.08,depthWrite:false,blending:T.AdditiveBlending});
    vapour.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a*=texture2D(map,vMapUv).a;')};
    const steam=Array.from({length:14},()=>put(scene,new T.Sprite(vapour),0,0,0));
    const people=[walker(scene,1,0,8.21,pi/2),walker(scene,2,0,9.59,-pi/2)];
    const streetLife=life.street(scene,shade,resident);
    scene.userData.subjects={cat:streetLife.feline.cat,saloon:streetLife.motors[0].motor,landau:streetLife.motors[1].motor};
    const wrap=(v,x)=>x+T.MathUtils.euclideanModulo(v-x+25,50)-25;
    return (t,x,weather,subject)=>{
      steam.forEach((v,i)=>{
        const age=(i/14+t*.29)%1;
        v.position.set(wrap(6,x)+Math.sin(i+age*2.9)*.3*age-age*.54,age*1.63,7.63+i*.02);
        v.scale.setScalar(.23+Math.sin(age*pi)*.93);
      });
      people.forEach(({man,pose},i)=>{
        const distance=t*(i?1.029:1.174);
        man.position.x=wrap((i?-1:1)*(8+distance),x);
        pose(t,distance,false,weather);
      });
      streetLife.update(t,x,subject);
    };
  }
  // Walk the perimeter of a real block. Four quarter circles join the straight
  // paths, so the distance used for the gait stays equal to the route length.
  function neighbours(world){
    const people=[walker(world,1,1.8,31,0),walker(world,2,-1.8,31,0)];
    const radius=1.35,arc=radius*pi/2,w=span-6.4,h=18.8;
    const total=2*(w+h)+4*arc;
    return (t,x,z,weather)=>{
      people.forEach(({man,pose},i)=>{
        const travel=t*(i?1.12:.964),s=i?-1:1;
        let d=(travel+(i?7.4:total-8.3))%total;
        let u=3.2,v=48+radius,theta=0;
        for(let leg=0;leg<4;leg++){
          const length=leg%2?h:w,step=Math.min(length,d);
          u+=Math.cos(theta)*step;v-=Math.sin(theta)*step;
          if((d-=step)<=0)break;
          const turn=Math.min(arc,d)/radius;
          u+=radius*(Math.sin(theta+turn)-Math.sin(theta));
          v+=radius*(Math.cos(theta+turn)-Math.cos(theta));
          theta+=turn;if((d-=turn*radius)<=0)break;
        }
        // Keep walkers on the pavements, including at the southern corners.
        const X=s*u,Z=v;
        const distance=Math.hypot(X-x,Z-z);
        man.visible=distance<38&&distance>.58;
        if(!man.visible)return;
        man.position.set(X,0,Z);
        man.rotation.y=Math.atan2(s*Math.cos(theta),-Math.sin(theta));
        pose(t,travel,false,weather);
      });
    };
  }
  // Separate UV ranges keep all the wall designs in three texture sheets.
  const surfaces=new Map();
  function surface(i){
    if(surfaces.has(i))return surfaces.get(i);
    const tex=bank[['panel','gallery','inlay','masonry'][Math.floor(i/4)]].clone();
    tex.repeat.set(.479,.473);tex.offset.set(.01+i%2*.5,.014+(i%4<2?.5:0));
    tex.needsUpdate=true;
    const m=new T.MeshStandardMaterial({map:tex,roughness:i===8?.42:.82,emissiveMap:tex,emissive:0xffffff,emissiveIntensity:.31});
    surfaces.set(i,m);return m;
  }
  function space(kind,p){
    const [style,title,label,item]=themes[kind],scene=new T.Scene(),hero=new T.Group();
    scene.add(hero);scene.background=new T.Color(0x30251e);
    const clean=[],market=kind==='market';
    const own=v=>{clean.push(v);return v};
    const targets=[],walls=[],actions=[];
    const block=(x,z,w,d)=>walls.push([x,z,w/2+.24,d/2+.24]);
    let start,picture,animate=()=>{};
    function hotspot(root,action,x,y,z){
      root.userData.action=action;targets.push(root);
      actions.push({action,x,y,z});
    }
    function image(tex){return own(new T.MeshBasicMaterial({map:tex}))}
    function frame(x,z,w,h){
      const section=group(scene,x,0,z);picture=section;
      const screen=own(display(p,bank,section));
      mesh(section,box,wood,0,1.88,-.082,w+.032,h+.032,.125);
      mesh(section,tile,image(screen),0,1.88,0,w,h);
      hotspot(section,'project',x,1.88-h*.42,z+.05);
    }
    if(market){
      const sky=horizon(scene);scene.userData.sky=sky;
      start={x:1.1,y:1.79,z:8.9,yaw:.11,pitch:.187};
      scene.background.set(0x42546d);scene.fog=new T.FogExp2(0x4d637a,.032);
      scene.add(new T.HemisphereLight(0xffeed9,0xc0ad9d,1.52));
      put(scene,new T.DirectionalLight(0xffdbac,2.33),6,14,6);
      const back=own(new T.MeshBasicMaterial({map:bank.opposite,color:0x9caabb,side:T.DoubleSide}));
      const pools=own(new T.MeshBasicMaterial({map:contact.map,color:0xe79847,transparent:true,opacity:.51,blending:T.AdditiveBlending,depthWrite:false}));
      const lamps=own(new T.MeshBasicMaterial({color:0xffe6a1}));
      const bead=own(new T.SphereGeometry(.062,6,6));
      for(let i=0;i<4;i++){
        const side=group(scene,0,0,0,i*pi/2);
        for(const s of [-1,1]){
          mesh(side,tile,back,s*7.58,5,-12,8.9,10);
          roof(side,s*7.58,10,-12.1,0,1.15);
          const shop=group(side,s*7.58,0,-11.83);
          for(let j=0;j<3;j++){
            mesh(shop,tile,surface(j===1?13:14),(j-1)*2.955,1.71,0,2.97,3.42);
            glow(shop,(j-1)*2.955,1.7,.17,2.09);
            mesh(shop,tile,pools,(j-1)*2.955,.022,1,3.61,4).rotation.x=-pi/2;
          }
          if(i%2===0)model(shop,'Canopy',0,3.37,.1,0,1.08);
          model(side,'Gallery',s*7.58,4.8,-12,0,1.15);
          lamp(side,3.45*s,-9.6);
          glow(side,3.45*s,2.89,-9.66,2.5);
          shade(side,3.45*s,-9.66,1.8,1.42);
        }
        for(let j=-13;j<=13;j++){
          const x=j*.82,h=5.1+x*x*.018;
          mesh(side,bead,lamps,x,h,-8.6,1,1);
          if(j%2===0)glow(side,x,h,-8.6,.64);
          const cord=mesh(side,box,dark,x+.41,h+.076+x*.015,-8.6,.86,.021,.027);
          cord.rotation.z=Math.atan(x*.036);
        }
        model(side,'PlaneTree',7,0,-8);shade(side,7,-8,3,3);
      }
      const tower=group(scene,0,0,-5.8);
      model(tower,'Belfry',0,0,0);shade(tower,0,0,9,9);block(0,-5.8,4.8,4.8);
      const clock=dial();own(clock.texture);
      const face=own(new T.MeshBasicMaterial({map:clock.texture,alphaTest:.5}));
      for(let i=0;i<4;i++){
        const side=group(tower,0,0,0,i*pi/2);
        mesh(side,tile,surface(13),0,1.83,2.26,4.52,3.66);
        mesh(side,tile,surface(12),0,5.98,2.41,4.55,4.68);
        mesh(side,tile,face,0,6.21,2.44,2.51,2.51);
        mesh(side,tile,surface(15),0,10.99,1.81,3.56,3.57);
        mesh(side,tile,pools,0,6.22,2.45,4.23,4.23);
        for(const s of [-1,1])glow(side,1.88*s,2.49,2.3,1.81);
      }
      put(scene,new T.PointLight(0xffb156,31,9),-1.6,2.53,-2);
      put(scene,new T.PointLight(0xfed597,15,7),2.6,2.68,3.94);
      const fountain=createFountain(scene,bank,own);
      scene.userData.fountain=fountain;
      const ada=walker(scene,0,2.46,3.22,-.145);block(2.46,3.22,.68,.59);
      hotspot(ada.man,'use',2.46,.73,3.24);
      ada.man.traverse(o=>o.layers.enable(1));
      const keyLight=put(scene,new T.DirectionalLight(0xffe7d4,1.9),-3.1,3.25,4.71);
      const rimLight=put(scene,new T.DirectionalLight(0xffc48a,3.61),3,3.2,-4);
      const overcast=put(scene,new T.HemisphereLight(0xdce9ff,0xd78f6c,1.16),0,1,0);
      for(const light of [keyLight,rimLight,overcast])light.layers.set(1);
      const backplate=own(new T.WebGLRenderTarget(1,1,{depthBuffer:true}));
      const blur=own(new T.ShaderMaterial({
        uniforms:{plate:{value:backplate.texture},unit:{value:new T.Vector2()}},
        vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy*2.,0.,1.);}',
        fragmentShader:`
          uniform sampler2D plate;uniform vec2 unit;varying vec2 coord;
          void main(){
            vec3 c=vec3(0.);
            for(int i=0;i<16;i++){
              float a=2.399963*float(i);
              vec2 v=vec2(cos(a),sin(a))*sqrt(float(i)+.5)*unit;
              c+=texture2D(plate,coord+v).rgb;
            }
            gl_FragColor=vec4(c*.048,1.);
            #include <colorspace_fragment>
          }`,
        depthWrite:false,depthTest:false
      }));
      const backdrop=new T.Scene();put(backdrop,new T.Mesh(tile,blur),0,0,0);
      const flatCamera=new T.OrthographicCamera(-1,1,1,-1,-1,1);
      scene.userData.focus=(renderer,camera)=>{
        // Render the market through a soft lens, then shade the actual actor at full resolution.
        const h=190,w=Math.round(camera.aspect*h);
        backplate.setSize(w,h);blur.uniforms.unit.value.set(.57/w,.57/h);
        const bg=scene.background;
        try{
          ada.man.visible=false;
          renderer.setRenderTarget(backplate);renderer.render(scene,camera);
          renderer.setRenderTarget(null);
          renderer.render(backdrop,flatCamera);
          ada.man.visible=true;camera.layers.set(1);
          renderer.autoClear=false;scene.background=null;
          renderer.render(scene,camera);
        }finally{
          renderer.autoClear=true;renderer.setRenderTarget(null);camera.layers.set(0);
          scene.background=bg;ada.man.visible=true;
        }
      };
      scene.userData.neighbours=neighbours(scene);
      const flock=life.flock(scene,shade);
      scene.userData.subjects={doves:flock.birds[0].b,fountain:fountain.root,water:fountain.root};
      let minute=-1;
      animate=(t,weather,looking)=>{
        ada.pose(t,0,looking,weather);
        if(Math.floor(Date.now()/60000)!==minute){minute=Math.floor(Date.now()/60000);clock.paint()}
        fountain.update(t,weather);
        flock.update(t);
      };
    }else{
      const R=3.8,D=R;
      start={x:.11,y:1.59,z:2.99,yaw:.023,pitch:-.051};
      scene.add(new T.HemisphereLight(0xffecd9,0xb5876a,1.31));
      const fill=put(scene,new T.PointLight(0xffcc88,14,9,1.66),0,2.69,.13);
      put(scene,new T.PointLight(0xffc478,7,5,1.5),-.7,2.28,-2.16);
      put(scene,new T.PointLight(0xffdbab,4,6,1.4),2.6,2.4,-1);
      for(let k=0;k<4;k++){
        const edge=group(scene,0,0,0,k*pi/2);
        const span=k%2?D:R,dist=k%2?R:D;
        for(let i=0;i<span*2/3.8;i++){
          const x=-span+1.9+i*3.8;
          const design=k===2?10:k===0?style:k===1&&i===0?10:k===3&&i===1?0:style;
          mesh(edge,tile,surface(design),x,1.9,-dist,3.805,3.8);
          for(const sign of [-1,1]){
            const px=x+sign*1.71;
            mesh(edge,box,wood,px,1.9,-dist+.11,.15,3.8,.22);
            for(const y of [.23,.94,3.33,3.52])mesh(edge,box,gold,px,y,-dist+.12,.188,.052,.25);
          }
          if(design===0)for(let y=1;y<3.6;y+=.385)mesh(edge,box,wood,x,y,-dist+.06,3.39,.039,.19);
          if(design===6||design===1||design===3)for(const d of [-1,1])glow(edge,x+d*1.46,2.22,-dist+.2,1.25);
        }
        for(const [y,h,d,m] of [[.08,.16,.28,dark],[.215,.06,.24,wood],[3.56,.075,.29,gold],[3.68,.17,.35,wood],[3.79,.05,.43,dark]])
          mesh(edge,box,m,0,y,-dist+.075,span*2,h,d);
      }
      for(let x=-1.9;x<3.8;x+=3.8)for(let z=-D+1.9;z<D;z+=3.8){
        mesh(scene,tile,surface(8),x,0,z,3.803,3.803).rotation.x=-pi/2;
        mesh(scene,tile,surface(11),x,3.8,z,3.803,3.803).rotation.x=pi/2;
      }
      const exit=group(scene,0,0,3.47,pi);
      mesh(exit,tile,surface(13),0,1.72,0,3.51,3.45);
      hotspot(exit,'exit',0,1.46,3.36);
      mesh(scene,tile,surface(9),0,.008,-.36,5.67,4.29).rotation.x=-pi/2;
      model(scene,'Chandelier',0,3.008,0,0,1.03);
      for(let i=0;i<8;i++)glow(scene,.565*Math.cos(i*pi/4),3.37,.565*Math.sin(i*pi/4),.84);
      frame(-1.5,-3.37,2.78,1.81);
      const side=group(scene,-2.79,0,-.67,pi*.42);
      model(side,'Escritoire',0,0,0);model(side,'Books',-.4,.87,0);
      model(side,'Lampe',.56,.87,0);glow(side,.56,1.42,0,1.58);
      shade(side,0,0,3.4,1.78);block(-2.79,-.67,1.3,2.13);
      const x=1.15,z=-1.43;
      hero.position.set(x,0,z);hero.rotation.y=-.32;
      shade(hero,0,0,3.65,2.07);block(x,z,2.24,1.43);
      let h=1.19;
      if(item==='Piano'||item==='Scope'||item==='Arcade'){
        model(hero,item,0,0,0,item==='Scope'?-.92:0);
        if(item==='Arcade'){
          h=1.47;
          const pips=own(new T.MeshBasicMaterial({color:0xffcb5e}));
          for(let i=0;i<11;i++)mesh(hero,box,pips,(i-5)*.064,1.49+Math.sin(i)*.12,.486,.035,.038,.01);
        }
      }else{
        model(hero,'Escritoire',0,0,0);
        model(hero,'Lampe',.677,.87,-.08);glow(hero,.677,1.42,.04,1.51);
        model(hero,item,0,.876,.068,0,item==='Ribbon'?1.31:1.13);
        if(item==='Ribbon')h=1.68;
        model(hero,'Books',-.564,.87,-.12,.3,.76);
      }
      hotspot(hero,'use',x,h+(item==='Ribbon'?.59:item==='Piano'?.66:.43),z+.29);
      animate=t=>{fill.intensity=14+.29*Math.sin(t*3.8)+.22*Math.sin(t*6.2)};
    }
    return {kind,scene,picture,title,label,animate,targets,actions,start,market,
      constrain(pos,x,z){
        if(market){
          const next={x:pos.x,z:pos.z};
          walk(next,x,z);x=next.x;z=next.z;
        }else{
          x=clamp(x,-3.29,3.29);z=clamp(z,-3.29,3.29);
        }
        for(const [a,b,w,d] of walls){
          if(Math.abs(x-a)<w&&Math.abs(pos.z-b)<d)x=pos.x;
          if(Math.abs(x-a)<w&&Math.abs(z-b)<d)z=pos.z;
        }
        if(market&&Math.max(Math.abs(x),Math.abs(z))<12){
          for(let i=0;i<4;i++)for(const [a,b,r] of [[3.45,-9.6,.39],[-3.45,-9.6,.39],[7,-8,.55]]){
            const u=a*Math.cos(i*pi/2)+b*Math.sin(i*pi/2),v=b*Math.cos(i*pi/2)-a*Math.sin(i*pi/2);
            const d=Math.hypot(x-u,z-v);
            if(d<r&&d>.001){x=u+(x-u)*r/d;z=v+(z-v)*r/d}
          }
        }
        if(market&&Math.hypot(x,z-1)<2.4){
          const angle=Math.atan2(x,z-1);
          x=2.4*Math.sin(angle);z=1+2.4*Math.cos(angle);
        }
        pos.x=x;pos.z=z;
      },dispose(){this.rain?.dispose();for(const o of clean)o.dispose()}
    };
  }
  return {space,architecture,traffic};
}
