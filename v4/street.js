import * as T from './vendor/three.module.min.js';
import {textures,block,ground,position,WIDTH,W,GAP} from './objects.js';

import {district,compass,offset,front,lane,address} from './district.js';
import {town,theme} from './town.js';
import {vault} from './archive.js';
const clamp=T.MathUtils.clamp;
const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const ease=t=>t*t*(3-2*t);
const stride=W+GAP/5;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const project=new T.Vector3(),ray=new T.Raycaster();
const byId=id=>document.getElementById(id);

function drizzle(scene){
  const count=920, points=new Float32Array(count*6);
  for(let i=0;i<points.length;i+=6){
    points[i]=Math.random()*22-11;points[i+1]=Math.random()*8;points[i+2]=Math.random()*10;
    points[i+3]=points[i]+.014;points[i+4]=points[i+1]+.09+Math.random()*.09;points[i+5]=points[i+2];
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(points,3));
  const rain=new T.LineSegments(geo,new T.LineBasicMaterial({transparent:true,opacity:.115,color:0xbbcee0,depthWrite:false,blending:T.AdditiveBlending}));
  const snow=new T.Points(geo,new T.PointsMaterial({color:0xe6ecff,transparent:true,opacity:.76,size:.026,depthWrite:false}));
  scene.add(rain,snow);
  function weatherFrame(dt,x,weather,z=5){
    snow.visible=weather==='snow'&&!reduce.matches;
    rain.visible=weather==='rain'&&!reduce.matches;
    if(!rain.visible&&!snow.visible)return;
    const o=snow.visible?snow:rain;
    o.position.set(Math.round(x/6)*6,0,z-5);

    for(let i=0;i<points.length;i+=6){
      const step=points[i+1]<0?-8:dt*(snow.visible?.57:4.8);
      points[i+1]-=step;points[i+4]-=step;const shift=step*.1+(snow.visible?Math.sin(i+points[i+1])*dt*.17:0);points[i]-=shift;points[i+3]-=shift;
    }
    geo.attributes.position.needsUpdate=true;
  }
  weatherFrame.dispose=()=>{geo.dispose();rain.material.dispose();snow.material.dispose()};
  return weatherFrame;
}

export async function street(projects,initial,events){
  const canvas=byId('street'),panel=byId('panel');
  const context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
  if(!context)throw new Error('WebGL 2 fehlt');
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:false});
  const scene=new T.Group(),camera=new T.PerspectiveCamera(51,1,.04,110);
  const bank=await textures(),kit=await town(bank);
  await document.fonts.load('600 40px Cinzel');
  const plaza=kit.space('market',projects[initial]),world=plaza.scene;
  const fountain=world.userData.fountain,skyDome=world.userData.sky;
  const city=district(world,bank),distant=city.distant(scene);
  scene.position.set(offset,0,front);world.add(scene);
  const traffic=kit.traffic(scene),road=ground(scene,bank,fountain.square),rain=drizzle(world);
  const count=projects.length, wrap=n=>(n%count+count)%count;
  const shops=new Map(),keys=new Set();
  const pin=byId('inspect'),note=byId('enter'),clue=byId('clue');
  let tour=false,space=null,transition=null,elapsed=0,weather='rain',savePhoto=false;
  let ceiling=2950000,slow=0,frames=0,detailLevel=0;
  const map=byId('compassMap'),plot=compass(map);
  const cycle=projects.length*stride;
  let lastBell=-1,conversation=false,streetName='',revealing=false;
  function align(x){
    scene.position.x=offset-cycle*Math.round((x+offset)/cycle);
  }
  function changeZone(next){
    space=next;streetName='';map.hidden=true;events.location(space);hidePins();dirty=true;
  }
  function crossIntoDistrict(x,z){
    align(x);
    pos.x=x+scene.position.x;pos.z=z+front;
    changeZone(plaza);
  }
  function crossIntoPassage(){
    pos.x-=scene.position.x;pos.z-=front;
    changeZone(null);
  }
  function converse(on){
    on=!!(space?.market&&on);
    if(on===conversation)return;
    conversation=on;dirty=true;
    document.body.classList.toggle('talking',on);
    if(space)size();
    if(!reduce.matches)canvas.animate([{opacity:.3},{opacity:1}],{duration:430});
  }
  function portrait(){
    const stacked=innerWidth<=760&&innerHeight>=520;
    camera.position.set(2.27,1.52,4.38);
    const angle=Math.atan(.19/1.16);
    // Keep the eye line clear of both the panel and the shaft of the umbrella.
    const framing=stacked?0:Math.atan(.277*camera.aspect*.45);
    camera.rotation.set(stacked?-.121:-.041,framing-angle,0,'YXZ');
  }
  function sky(w){
    weather=w;
    const s=world;
    s.background.set(({day:0x9ab8cd,night:0x11182a,mist:0x91a1ac,snow:0x738797})[w]||0x405e7a);
    s.fog.color.copy(s.background);s.fog.density=({mist:.102,day:.022,snow:.051,night:.038})[w]||.025;
    canvas.style.filter=space&&!space.market?'':({night:'brightness(.72) saturate(.92)',day:'brightness(1.23) saturate(.93)',snow:'saturate(.6) brightness(1.12)'})[w]||'';
    dirty=true;
  }
  function hidePins(){
    for(const element of [pin,note,clue,byId('actionPin'),byId('marketPin'),byId('exitPin')])element.style.visibility='hidden';
  }
  function leave(){
    converse(false);
    if(revealing){revealing=false;events.reveal('end')}
    transition=null;
    if(!space)return;
    if(!space.market)space.dispose();
    changeZone(null);mode='home';pos=home(active);animation=null;
    sky(weather);size();
  }
  function openRoom(kind){
    converse(false);
    stop();touring(false);
    const i=wrap(active);
    const underground=kind==='tunnel'||kind==='archive';
    if(underground&&space?.vault){
      space.setEntrance(kind,events.discovered());
    }else{
      if(space&&!space.market)space.dispose();
      space=kind==='market'?plaza:underground?vault(bank,kind,events.discovered()):kit.space(kind||theme(projects[i]),projects[i]);
    }
    if(space.market)scene.position.x=offset-cycle*Math.round(active/count);
    transition=null;animation=null;mode='free';
    pos={...space.start};
    changeZone(space);sky(weather);size();
    if(!reduce.matches&&!space.vault)canvas.animate([{opacity:.06},{opacity:1}],{duration:540});
  }
  function advanceReveal(dt,skip=false){
    if(!revealing)return;
    const z=pos.z;
    if(space.advance(pos,dt,skip||reduce.matches)){
      revealing=false;changeZone(space);events.reveal('end');
    }else if(z>8.6&&pos.z<=8.6)events.reveal('discovery');
    dirty=true;
  }
  function enter(kind,id=wrap(active)){
    if(transition||revealing)return;
    if(kind==='reveal'){
      if(space?.kind!=='tunnel')openRoom('tunnel');
      stop();hidePins();revealing=true;
      space.begin(pos,events.track);events.reveal('start');
      advanceReveal(0);return;
    }
    if(kind==='lane'||kind==='nearby'){
      const nearest=lane(pos.x+scene.position.x);
      openRoom('market');
      pos.x=kind==='nearby'?nearest:0;pos.z=47.2;pos.y=1.69;pos.yaw=0;pos.pitch=.109;
      streetName=address(pos.x,pos.z);events.street(streetName);
      return;
    }
    if(kind||space||reduce.matches){if(id!==wrap(active))go(id);openRoom(kind);return}
    stop();touring(false);hidePins();
    const n=id+count*Math.round((active-id)/count);select(n);
    const to={x:position(n)+3.32,y:1.62,z:.63,yaw:0,pitch:0};
    transition={n};mode='free';
    animation={from:{...pos},to,time:0,duration:.87,zoom:true};
  }
  function capture(){
    const out=document.createElement('canvas');
    out.width=canvas.width;out.height=canvas.height;
    const ctx=out.getContext('2d');ctx.filter=canvas.style.filter||'none';ctx.drawImage(canvas,0,0);
    out.toBlob(blob=>{
      if(!blob)return;
      const link=document.createElement('a');link.href=URL.createObjectURL(blob);
      link.download='Passage-'+(subject||space?.kind||projects[wrap(active)].slug)+'.jpg';link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),4000);
    },'image/jpeg',.95);
  }
  let active=initial,animation=null,mode='home',last=performance.now(),drag=null,joy=[0,0],dirty=true;
  let previous='',steps=0,ignoreWheel=0,focused=null;
  function home(n,zoom=false){
    const aspect=camera.aspect;
    const narrow=clamp((1.57-aspect)/1.07,0,1);
    const x=position(n);
    if(zoom)return {x:x+.16,y:1.97,z:Math.max(1.95,2.85/aspect),yaw:.06,pitch:.016};
    return {x:x+3.58-2.18*narrow,y:1.69,z:Math.max(5.59+1.02*narrow,Math.min(8.7,2.77/aspect)),yaw:.498-.469*narrow,pitch:.045};
  }
  let pos;
  function size(){
    const w=innerWidth,h=innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.8,Math.sqrt(ceiling/(w*h))));
    renderer.setSize(w,h,false);camera.aspect=w/h;
    camera.fov=2*Math.atan(Math.max(.465,Math.min(.875,.805/camera.aspect)))*180/Math.PI;
    if(space)camera.fov=Math.max(space.market?72:62,camera.fov);
    if(space?.vault)camera.fov=clamp(72+Math.max(0,1-camera.aspect)*37,72,96);
    if(conversation)camera.fov=innerWidth<=760&&innerHeight>=520?36:31;
    camera.updateProjectionMatrix();
    if(mode!=='free'){pos=home(active,mode==='zoom');animation=null}
    dirty=true;
  }
  size();window.addEventListener('resize',size);
  function updateShops(x=pos.x){
    const c=Math.round(x/stride);
    const radius=4;
    for(const [n,g] of shops){
      if(Math.abs(n-c)>radius){
        scene.remove(g);g.userData.dispose();shops.delete(n);
      }
    }
    for(let n=c-radius;n<=c+radius;n++){
      if(shops.has(n))continue;
      const i=wrap(n),g=block(n,projects[i],i,bank);
      kit.architecture(g,i);
      shops.set(n,g);scene.add(g);dirty=true;
    }
    road.position.x=x;distant(c,radius);
    const pools=road.userData.pools;pools.fill(1000);
    let at=0;
    for(const g of shops.values())if(g.userData.light)pools[at++]=g.position.x+g.userData.light.position.x;
  }
  function select(n){
    if(n===active)return;
    active=n;events.change(wrap(n));
  }
  function touring(on){
    tour=on;const button=byId('tour');
    button.setAttribute('aria-pressed',String(on));
    button.querySelector('span').textContent=on?'Anhalten':'Spazieren';
    button.setAttribute('aria-label',on?'Anhalten und zur Vitrine drehen':'Spazieren');
  }
  function stroll(){
    if(transition||space)return;
    if(tour){go(wrap(active));return}
    stop();touring(true);mode='free';
    const to={x:pos.x+.65,y:1.65,z:5.25,yaw:camera.aspect<.82?-1.38:-1.14,pitch:.052};
    animation={from:{...pos},to,time:0,duration:reduce.matches?.01:1.2,zoom:false};
  }
  function go(id,zoom=false){
    leave();
    touring(false);
    const n=id+count*Math.round((active-id)/count);
    const far=Math.abs(n-active)>2;
    keys.clear();joy=[0,0];select(n);
    mode=zoom?'zoom':'home';
    if(far){
      if(!reduce.matches)canvas.animate([{opacity:.25},{opacity:1}],{duration:480});
      pos=home(n);pos.z+=.6;
    }
    const to=home(n,zoom);
    animation={from:{...pos},to,time:0,duration:reduce.matches?0:zoom?.85:far?.62:1.18,zoom};
    if(!animation.duration){pos=to;animation=null}
    dirty=true;
  }
  function stop(){
    keys.clear();drag=null;joy=[0,0];byId('stick').firstElementChild.style.transform='';
  }
  function movement(dt){
    if(panel.open||transition){stop();return}
    const held=k=>Number(keys.has(k));
    const dx=held('d')-held('a')+joy[0],dz=held('s')-held('w')+joy[1];
    const turn=held('q')-held('e');
    if(tour&&!animation){
      pos.x+=dt*1.72;steps+=dt*1.72;
    }
    if(dx||dz||turn){
      if(tour)touring(false);
      mode='free';animation=null;
      pos.yaw+=dt*turn*1.65;
      const speed=(held('shift')?6.6:3.05)*dt/Math.max(1,Math.hypot(dx,dz));
      const x=pos.x+(Math.cos(pos.yaw)*dx+Math.sin(pos.yaw)*dz)*speed;
      const z=pos.z+(Math.cos(pos.yaw)*dz-Math.sin(pos.yaw)*dx)*speed;
      if(space){
        const beforeX=pos.x,beforeZ=pos.z;space.constrain(pos,x,z);
        steps+=Math.hypot(pos.x-beforeX,pos.z-beforeZ);
        if(space.market){
          if(Math.abs(pos.x)>cycle*.5){
            const shift=Math.sign(pos.x)*cycle;
            pos.x-=shift;scene.position.x-=shift;
          }
          if(pos.z>front+.55)crossIntoPassage();
        }else if(!space.vault&&z>3.32&&Math.abs(pos.x)<.8&&Math.cos(pos.yaw)<-.4)go(wrap(active));
        return;
      }
      const center=lane(x+offset)-offset;
      if(z<.55&&Math.abs(x-center)<=GAP*.5-.6){
        steps+=Math.hypot(pos.x-x,pos.z-z);crossIntoDistrict(x,z);return;
      }
      pos.x=x;pos.z=clamp(z,.55,WIDTH-.8);
      for(const shop of shops.values()){
        if(Math.abs(pos.x-shop.position.x-3.32)<.58&&z<.98&&Math.cos(pos.yaw)>.35){enter(null,shop.userData.id);return}
      }
      for(const shop of shops.values()){
        const pole=shop.userData.light;if(!pole)continue;
        const vx=pos.x-shop.position.x-pole.position.x,vz=pos.z-pole.position.z;
        const d=Math.hypot(vx,vz);
        if(d>0&&d<.43){pos.x+=vx*(.43/d-1);pos.z+=vz*(.43/d-1)}
      }
      steps+=Math.hypot(dx,dz)*speed;
    }
    if(mode==='free'&&!space){
      let targetX=pos.x-clamp(Math.sin(pos.yaw)*pos.z/Math.max(.35,Math.cos(pos.yaw)),-5,5);
      if(Math.cos(pos.yaw)<.35)targetX=pos.x;
      let best=Infinity,chosen=active;
      for(const [n,g] of shops){
        const dist=Math.abs(g.position.x+.45-targetX);
        if(dist<best){best=dist;chosen=n}
      }
      select(chosen);
    }
  }
  function tick(dt){
    if(!animation)return;
    animation.time+=dt;
    const t=Math.min(1,animation.time/animation.duration),s=ease(t);
    const {from,to,zoom}=animation;
    for(const k of ['x','z','y','pitch'])pos[k]=T.MathUtils.lerp(from[k],to[k],s);
    pos.yaw=from.yaw+delta(from.yaw,to.yaw)*s;
    if(!zoom){
      pos.z+=.37*Math.sin(Math.PI*s);
      pos.y+=.028*Math.sin(Math.PI*6*s);
      pos.yaw+=.15*Math.sin(Math.PI*s)*Math.sign(to.x-from.x);
    }
    if(t===1){pos=to;animation=null;if(transition)openRoom()}
  }
  function locate(el,x,y,z,enabled=true){
    project.set((space?0:position(active))+x,y,z);
    if(!space)project.add(scene.position);
    project.project(camera);
    const visible=enabled&&project.z<1&&project.z>0&&Math.abs(project.x)<.92&&Math.abs(project.y)<.68;
    el.style.visibility=visible?'visible':'hidden';
    if(visible)el.style.transform='translate3d('+((1+project.x)*innerWidth/2)+'px,'+((1-project.y)*innerHeight/2)+'px,0) translate(-50%,-50%)';
  }
  let subject='',followX=0,orbit=0,lift=0;
  function follow(name){
    subject=name;followX=pos.x;orbit=lift=0;dirty=true;
    if(name){stop();touring(false);animation=null;transition=null}
    size();
  }
  function frameSubject(){
    const node=(space?.scene||scene).userData.subjects[subject];
    if(!node){follow('');return}
    const car=subject==='saloon'||subject==='landau',cat=subject==='cat';
    const target=node.position;
    followX=target.x;
    const narrow=clamp((1.38-camera.aspect)/.92,0,1);
    if(subject==='fountain'||subject==='water'){
      const detail=subject==='water';
      const angle=(detail?.14:-.501)+orbit;
      const distance=detail?2.73:6.34;
      const h=detail?1.95+lift*3.48:2.39+lift*5.45;
      const offset=detail?.986:0;
      const x=Math.sin(angle),z=Math.cos(angle);
      const actual=z<0?Math.min(distance,-4.04/z):distance;
      camera.position.set(target.x+x*actual,h,target.z+z*actual);
      camera.rotation.order='YXZ';
      camera.lookAt(target.x+x*offset,detail?.854:1.032+.36*narrow,target.z+z*offset);
      const tangent=detail?Math.max(.442,.358/camera.aspect):Math.max(.411,.431/camera.aspect)*distance/actual;
      camera.fov=Math.atan(Math.min(1.7,tangent))*360/Math.PI;
      camera.updateProjectionMatrix();return;
    }
    const span=car?6.22:cat?1.56:1.32;
    const distance=span*(1-.09*narrow);
    const angle=(car?-2.16+.285*narrow:cat?.83*Math.sin(node.rotation.y):node.rotation.y+.91)+orbit;
    const y=target.y+(car?.795:cat?.246:.136);
    const h=(car?1.024:cat?.42:.282)+lift*span;
    const z=target.z+Math.cos(angle)*distance;
    camera.position.set(target.x+Math.sin(angle)*distance,h,space?z:clamp(z,.62,9.97));
    camera.rotation.order='YXZ';
    camera.lookAt(target.x,y,target.z);
    const unit=(car?.251:cat?.268:.267);
    const actual=Math.hypot(camera.position.x-target.x,camera.position.z-target.z);
    const tangent=Math.max(unit,(car?.427:cat?.331:.327)/camera.aspect);
    camera.fov=Math.atan(Math.min(1.71,tangent*distance/Math.max(.26,actual)))*360/Math.PI;
    camera.updateProjectionMatrix();
  }
  function cameraMoved(){
    const key=camera.position.toArray().concat(pos.pitch,pos.yaw).join();
    const moved=previous!==key;previous=key;return moved;
  }
  function frame(now){
    requestAnimationFrame(frame);
    const dt=Math.min(.15,(now-last)/1000);
    if(dt<.007&&last!==now)return;
    last=now;
    if(document.hidden)return;
    if(panel.open&&!animation&&!dirty&&!conversation)return;
    if(revealing)advanceReveal(dt);
    else if(!subject){tick(dt);movement(dt)}
    if(!reduce.matches)elapsed+=dt;
    const outdoors=!space||space.market;
    if(outdoors){
      let x=space?pos.x-scene.position.x:subject?followX:pos.x;
      traffic(elapsed,x,weather,subject);
      if(subject&&!space)x=followX=scene.userData.subjects[subject].position.x;
      if(!space)align(x);
      updateShops(x);
    }else if(space.picture?.userData.dirty){space.picture.userData.dirty=false;dirty=true}
    // Adapt resolution only after a sustained run of slow outdoor frames.
    if(outdoors&&!reduce.matches){
      if(dt>.032)slow++;
      if(++frames===90){
        if(slow>48){
          if(detailLevel<2)fountain.square.quality([.78,.58][detailLevel++]);
          else if(canvas.width*canvas.height>1100000){
            ceiling=Math.max(990000,canvas.width*canvas.height*.72);
            renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.8,Math.sqrt(ceiling/(innerWidth*innerHeight))));
          }
        }
        frames=0;slow=0;
      }
    }
    const surface=outdoors||space.vault?'stone':Math.abs(pos.x)<2.8&&Math.abs(pos.z+.36)<2.1?'rug':'wood';
    if(!outdoors)events.track.fountain(Infinity,0);
    events.track.environment(steps,surface,weather==='rain'?(outdoors?1:space.vault?0:.13):0);
    const foot=mode==='free'&&!reduce.matches&&!space?.vault ? .021*Math.sin(steps*4) : 0;
    camera.position.set(pos.x,pos.y+foot,pos.z);
    camera.rotation.set(pos.pitch,pos.yaw,0,'YXZ');
    if(!outdoors){
      if(!cameraMoved()&&!dirty&&!savePhoto&&(reduce.matches||(!space.vault&&now-(focused||0)<75)))return;
      focused=now;space.animate(elapsed,weather,false);renderer.render(space.scene,camera);
      if(!revealing)for(const a of space.actions)locate(a.action==='use'?byId('actionPin'):a.action==='exit'?byId('exitPin'):pin,a.x,a.y,a.z);
      if(savePhoto){capture();savePhoto=false}
      dirty=false;return;
    }
    plaza.animate(elapsed,weather,conversation);
    if(conversation)portrait();
    if(subject)frameSubject();
    if(!space)camera.position.add(scene.position);
    const eye=camera.position;
    skyDome.position.set(eye.x,0,eye.z);
    city.update(eye.x,eye.z);
    world.userData.neighbours(elapsed,eye.x,eye.z,weather);
    const dx=-eye.x,dz=1-eye.z,dist=Math.hypot(dx,dz,eye.y-1);
    const pan=(dx*Math.cos(camera.rotation.y)-dz*Math.sin(camera.rotation.y))/Math.max(dist,.001);
    events.track.fountain(dist,pan);
    if(space){
      const name=address(pos.x,pos.z);
      if(name!==streetName){streetName=name;events.street(name)}
      map.hidden=!name||!!subject;
      if(!map.hidden)plot(pos.x,pos.z,pos.yaw);
      const minute=Math.floor(Date.now()/60000);
      if(!name&&minute!==lastBell){lastBell=minute;events.track.bell(clamp(-pos.x/8,-1,1))}
    }
    const localX=eye.x-scene.position.x,localZ=eye.z-front;
    for(const key of ['saloon','landau']){
      const c=scene.userData.subjects[key];
      // Never let the camera clip inside a car while crossing the street.
      c.visible=(!!subject||mode==='free'||localZ<6.12)&&
        (Math.abs(localX-c.position.x)>2.38||Math.abs(localZ-c.position.z)>1.11);
    }
    const {saloon,landau}=scene.userData.subjects;
    road.userData.clock.value=elapsed;
    road.userData.rain.value=weather==='rain'?1:0;
    road.userData.headlamps.set(saloon.visible?saloon.position.x:1e6,landau.visible?landau.position.x:1e6);
    const moved=cameraMoved();
    for(const [n,g] of shops){
      const u=g.userData;
      if(u.tree)u.tree.rotation.z=Math.sin(elapsed*1.6+n)*.022;
      const open=transition?.n===n;
      const a=open?1.06:0;
      if(Math.abs(u.door.rotation.y-a)>.001){
        u.door.rotation.y=reduce.matches?a:T.MathUtils.lerp(u.door.rotation.y,a,Math.min(1,5.5*dt));dirty=true;
      }
      if(u.dirty){u.dirty=false;dirty=true}
      u.reflection.material.opacity=.035+.06*Math.min(1,Math.abs(localX-g.position.x)/5);
    }
    if(!moved&&!dirty&&!savePhoto&&reduce.matches&&!conversation&&(!space||now-(focused||0)<1000))return;
    focused=now;
    // The positions, headlight pools and reflection belong to one animation
    // instant. Never skip just the reflection pass on a stationary camera.
    rain(dt,eye.x,weather,eye.z);
    if(conversation)world.userData.focus(renderer,camera);
    else{
      road.visible=false;
      try{fountain.reflect(renderer,camera)}finally{road.visible=true}
      renderer.render(world,camera);
    }
    dirty=false;
    if(savePhoto){capture();savePhoto=false}
    if(space){
      for(const a of space.actions)locate(byId('actionPin'),a.x,a.y,a.z,!streetName&&pos.z>-3.3);
      return;
    }
    const show=!animation&&mode!=='zoom';
    locate(pin,1.06,1.45,.22,show);
    locate(note,3.32,1.72,.23,show);
    const nearest=5*Math.round((active+1)/5);
    locate(byId('marketPin'),position(nearest)-position(active)-6.5,1.53,-1.23,show);
    locate(clue,camera.aspect<.9?-.65:-1.47,1.24,.19,show);
  }
  sky(weather);updateShops();frame(last);
  window.addEventListener('keydown',e=>{
    if(revealing||subject||e.target.tagName==='SELECT'||panel.open||e.metaKey||e.ctrlKey||e.altKey||!['w','a','s','d','q','e','shift'].includes(e.key.toLowerCase()))return;
    e.preventDefault();keys.add(e.key.toLowerCase());
  });
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',stop);
  canvas.onpointerdown=e=>{
    if(transition||revealing||drag||e.button!==0)return;canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:pos.yaw,pitch:pos.pitch,orbit,lift,moved:false};
  };
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(x,y)<5)return;
    drag.moved=true;
    if(subject){
      orbit=drag.orbit+x*4/innerWidth;
      lift=clamp(drag.lift+y/innerHeight,-(subject==='saloon'||subject==='landau'?.143:.219),.68);
      dirty=true;return;
    }
    mode='free';animation=null;
    pos.yaw=drag.yaw+x*3/Math.max(innerWidth,600);pos.pitch=clamp(drag.pitch+y*.0028,-.52,.83);
  };
  canvas.onpointercancel=()=>{drag=null};
  canvas.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const clicked=!drag.moved;drag=null;if(!clicked||animation)return;
    ray.setFromCamera({x:e.clientX*2/innerWidth-1,y:1-e.clientY*2/innerHeight},camera);
    const inPhoto=document.body.classList.contains('photo');
    const target=space&&ray.intersectObjects(space.targets,true)[0];
    if(space?.market&&!streetName){
      const hit=space.scene.userData.fountain.touch(ray,target?.distance??Infinity,!reduce.matches);
      if(hit==='water'){events.track.splash(e.clientX*2/innerWidth-1);dirty=true;return}
      if(hit==='fountain'&&!inPhoto){events.act('fountain');return}
    }
    if(inPhoto)return;
    if(space){
      if(streetName||!target)return;
      let o=target.object;while(o&&!o.userData.action)o=o.parent;
      if(o)events.act(o.userData.action);return;
    }
    const hit=ray.intersectObjects([...shops.values()],true)[0];
    if(!hit){if(tour)go(wrap(active));return}
    let group=hit.object;
    while(group.parent!==scene)group=group.parent;
    const x=hit.point.x-scene.position.x-group.position.x;
    if(x<-3.3||x>4.38||hit.point.y>4.48||hit.point.z-front>1.3){if(tour)go(wrap(active));return}
    if(x>2.66&&x<3.96&&hit.point.y<3.34)enter(null,group.userData.id);
    else events.inspect(group.userData.id);
  };
  canvas.addEventListener('wheel',e=>{
    if(panel.open||e.ctrlKey||space||transition||document.body.classList.contains('photo'))return;
    e.preventDefault();
    const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if(Math.abs(d)<4||performance.now()<ignoreWheel)return;
    ignoreWheel=performance.now()+820;go(wrap(active+Math.sign(d)));
  },{passive:false});
  const stick=byId('stick');
  if(matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints){
    stick.hidden=false;
    let joyID;
    stick.onpointerdown=e=>{joyID=e.pointerId;stick.setPointerCapture(joyID);stick.onpointermove(e)};
    stick.onpointermove=e=>{
      if(joyID!==e.pointerId)return;
      const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
      const scale=Math.max(26,Math.hypot(x,y));
      joy=[x/scale,y/scale];stick.firstElementChild.style.transform='translate('+joy[0]*22+'px,'+joy[1]*22+'px)';
    };
    stick.onlostpointercapture=()=>{joyID=null;joy=[0,0];stick.firstElementChild.style.transform=''};
  }
  return {go,stop,stroll,enter,sky,converse,follow,get revealing(){return revealing},skipReveal(){advanceReveal(0,true)},get streetName(){return streetName},get weather(){return weather},get space(){return space},photo(){savePhoto=true;dirty=true},refresh(){dirty=true}, get zoomed(){return mode==='zoom'}};
}
