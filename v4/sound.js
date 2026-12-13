// The soundtrack is one continuous transport, independent of the camera.
const playlist=[
  ['hour-a','The Thirteenth Hour · I'],['hour-b','The Thirteenth Hour · II'],
  ['arkaden-a','Unter den Arkaden · I'],['arkaden-b','Unter den Arkaden · II'],
  ['laternen-a','Laternen im Regen · I'],['laternen-b','Laternen im Regen · II']
];
// A stream of small, damped bubble resonances above a bed of filtered spray.
// Compute once on first approach. No audio fetches or per-frame oscillators.
function fallingWater(context,fx,noise){
  const bus=context.createGain(),pan=context.createStereoPanner();
  bus.gain.value=0;bus.connect(pan).connect(fx);
  function loop(buffer,hz,Q,gain){
    const source=context.createBufferSource(),filter=context.createBiquadFilter(),level=context.createGain();
    filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=Q;level.gain.value=gain;
    source.buffer=buffer;source.loop=true;source.connect(filter).connect(level).connect(bus);source.start();
  }
  loop(noise,610,.78,.093);
  loop(noise,3960,1.52,.038);
  const rate=24000,bubbles=context.createBuffer(2,rate*7,rate);
  for(let ch=0;ch<2;ch++){
    const out=bubbles.getChannelData(ch);
    for(let i=0;i<1330;i++){
      const origin=Math.floor(Math.random()*out.length),f=340+Math.random()**1.6*1910;
      const a=.004+.027*Math.random()**4,decay=68+Math.random()*124;
      for(let j=0;j<rate*.047;j++){
        const t=j/rate;
        out[(origin+j)%out.length]+=a*Math.sin(2*Math.PI*f*t*(1+3.1*t))*Math.exp(-t*decay);
      }
    }
  }
  loop(bubbles,1120,.55,1.21);
  let previous=-1,direction=-2;
  return (gain,angle)=>{
    const t=context.currentTime;
    if(Math.abs(gain-previous)>.004||(!gain&&previous!==0)){
      bus.gain.setTargetAtTime(gain,t,.18);previous=gain;
    }
    if(Math.abs(angle-direction)>.02){
      pan.pan.setTargetAtTime(angle,t,.09);direction=angle;
    }
  };
}
export function soundtrack(notify){
  let selected=0,volume=.48;
  try {
    selected=Math.max(0,playlist.findIndex(([id])=>id===localStorage.getItem('passage-track')));
    const v=localStorage.getItem('passage-volume');
    if(v!==null&&+v>=0&&+v<=1)volume=+v;
  }catch{}
  const files=playlist.map(([id],i)=>{
    const f=new Audio();f.preload='none';f.src='audio/'+id+'.mp3';
    f.onended=()=>{if(current===i)change((i+1)%playlist.length)};
    return f;
  });
  let context,buses,current=-1,serial=0,noise,rain,fx,ambience=0,lastStep=0,water;
  function ready(){
    if(!context&&window.AudioContext){
      context=new AudioContext();
      buses=files.map(f=>{
        const out=context.createGain();out.gain.value=0;
        context.createMediaElementSource(f).connect(out).connect(context.destination);return out;
      });
      fx=context.createGain();fx.gain.value=current<0?0:volume;fx.connect(context.destination);
      noise=context.createBuffer(1,context.sampleRate*3,context.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      const loop=context.createBufferSource(),filter=context.createBiquadFilter();
      filter.type='lowpass';filter.frequency.value=1700;
      rain=context.createGain();rain.gain.value=0;
      loop.loop=true;loop.buffer=noise;loop.connect(filter).connect(rain).connect(fx);loop.start();
    }
    if(context?.state==='suspended')context.resume().catch(()=>{});
  }
  function gains(fade){
    files.forEach((f,i)=>{
      const level=i===current?volume:0;
      if(context){
        const g=buses[i].gain,t=context.currentTime;
        g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(level,t+fade);
      }else f.volume=level;
    });
    if(context)fx.gain.setTargetAtTime(current<0?0:volume,context.currentTime,.03);
  }
  function change(index,quiet=false){
    const tag=++serial;
    ready();
    if(index>=0){
      if(index!==selected||files[index].ended)files[index].currentTime=0;
      selected=index;
      try{localStorage.setItem('passage-track',playlist[index][0])}catch{}
    }
    current=index;
    gains(index<0?.12:.6);
    files.forEach((f,i)=>{
      if(i===index)f.play().catch(()=>{
        if(serial!==tag)return;
        current=-1;files.forEach(a=>a.pause());gains(0);notify(-1,'Musik konnte nicht starten. Wähle einen anderen Titel.');
      });
      else if(!context)f.pause();
      else setTimeout(()=>{if(serial===tag)f.pause()},index<0?150:640);
    });
    notify(index,quiet?'':index>=0?'♪  '+playlist[index][1]:'Ton aus');
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){files.forEach(f=>f.pause());context?.suspend().catch(()=>{})}
    else if(current>=0)change(current,true);
  });
  function tone(hz,level,seconds,delay=0,manual=false,pan=0){
    if(manual)ready();
    if(!context||(!manual&&current<0))return;
    const note=context.createOscillator(),gain=context.createGain(),t=context.currentTime+delay;
    const stereo=context.createStereoPanner();stereo.pan.value=pan;
    note.frequency.value=hz;note.connect(gain).connect(stereo).connect(manual?context.destination:fx);
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(level,t+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,t+seconds);note.start(t);note.stop(t+seconds+.02);
  }
  return {
    titles:playlist.map(entry=>entry[1]),change,get current(){return current},get selected(){return selected},
    get volume(){return volume},set volume(v){volume=v;gains(.05);try{localStorage.setItem('passage-volume',v)}catch{}},
    toggle(){change(current>=0?-1:selected)},
    piano(hz){[1,.26,.13,.055,.03].forEach((a,i)=>tone(hz*(i+1),.115*a,2.1/(1+i*.36),0,true))},
    chime(){[440,659.25,880].forEach((freq,i)=>tone(freq,.06,1.3,.17*i))},
    mechanism(part){
      if(current<0||!context)return;
      if(part==='lock'){
        for(let i=0;i<7;i++){
          tone(169+i*13,.068,.17,.08+i*.18);
          tone(1268+i*26,.024,.094,.1+i*.18);
        }
        return;
      }
      const start=context.currentTime,rock=context.createBufferSource(),gain=context.createGain(),filter=context.createBiquadFilter();
      rock.buffer=noise;filter.type='lowpass';filter.frequency.value=312;
      rock.connect(filter).connect(gain).connect(fx);
      gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.32,start+.64);
      gain.gain.linearRampToValueAtTime(.18,start+1.84);gain.gain.linearRampToValueAtTime(0,start+2.17);
      rock.start(start);rock.stop(start+2.18);
      tone(59,.118,1.92);tone(81,.12,.43,2.01);tone(125,.047,.36,2.04);
    },
    fountain(distance,angle){
      if(current<0||!context||distance>=12){water?.(0,0);return}
      if(!water)water=fallingWater(context,fx,noise);
      water(Math.min(1,2.88/distance)*(1-distance/12),angle*.69);
    },
    splash(pan){
      if(current<0||!context)return;
      const t=context.currentTime,stereo=context.createStereoPanner();
      stereo.pan.value=pan;stereo.connect(fx);
      for(const [hz,delay] of [[443,0],[736,.047],[1060,.098]]){
        const note=context.createOscillator(),level=context.createGain(),start=t+delay;
        note.frequency.setValueAtTime(hz,start);
        note.frequency.exponentialRampToValueAtTime(hz*1.52,start+.067);
        level.gain.setValueAtTime(0,start);
        level.gain.linearRampToValueAtTime(.052,start+.002);
        level.gain.exponentialRampToValueAtTime(.0001,start+.094);
        note.connect(level).connect(stereo);note.start(start);note.stop(start+.096);
      }
    },
    environment(steps,surface,wet){
      if(current<0||!context){lastStep=steps;return}
      if(wet!==ambience){ambience=wet;rain.gain.setTargetAtTime(.037*wet,context.currentTime,.34)}
      if(steps-lastStep<.72)return;
      lastStep=steps;
      const t=context.currentTime,wood=surface==='wood',stone=surface==='stone';
      const source=context.createBufferSource(),g=context.createGain(),filter=context.createBiquadFilter();
      source.buffer=noise;filter.type='lowpass';filter.frequency.value=wood?500:stone?1450:360;
      source.connect(filter).connect(g).connect(fx);
      g.gain.setValueAtTime(.14,t);g.gain.exponentialRampToValueAtTime(.0001,t+.16);
      source.start(t,Math.random());source.stop(t+.18);
      tone((wood?107:stone?84:57)+Math.random()*9,.044,.16);
    },
    bell(pan){[1,2.001,2.38,4.14].forEach((s,i)=>tone(174.61*s,.045/(i+1),5-i*.52,0,false,pan))}
  };
}
