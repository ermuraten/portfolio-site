const $=s=>document.querySelector(s),key='passage-xiii-v1';
export function activities({modal,visit,travel,list,close,track,about,esc,workshopStep}){
  let state={},release=()=>{};
  try{const data=JSON.parse(localStorage.getItem(key));if(data&&typeof data==='object')state=data}catch{}
  const save=patch=>{state={...state,...patch};try{localStorage.setItem(key,JSON.stringify(state))}catch{}};
  const go=(place,slug)=>travel(place,slug?list.findIndex(p=>p.slug===slug):undefined);
  const scene=(speaker,title,text,buttons=[],extra='')=>{
    modal(speaker.startsWith('Ada')?'conversation':'journal','<small>'+speaker+'</small><h1 id="heading">'+title+'</h1><p>'+text+'</p>'+extra+
      '<div class="actions">'+buttons.map(([label,fn,id],i)=>'<button class="'+(i?'outline':'action')+'" data-choice="'+i+'" '+(id?'id="'+id+'"':'')+'>'+label+'</button>').join('')+'</div>');
    buttons.forEach(([,fn],i)=>$('[data-choice="'+i+'"]').onclick=fn);
  };
  function journal(){
    if(state.ending)return ending();
    const bag=state.scope?'Messinglupe':[['frame','Fassung'],['lens','Linse']].filter(([k])=>state[k]).map(([,s])=>s).join(' · ')||'Brief';
    const choices=[];
    let next;
    if(state.opened){
      next='Hinter der steinernen Tür liegt das Archiv der Stunden. Auf dem Pult wartet die letzte Seite.';
      choices.push(['Ins Archiv',()=>go('archive'),'toArchive'],['Geheimgang erneut öffnen',()=>go('reveal'),'replay']);
    }else if(state.unlocked){
      next='Drei Töne haben den Boden unter dem Klavier geöffnet. Die Reihenfolge steht im Buch.';
      choices.push(['In den Tunnel',()=>go('tunnel'),'down']);
    }else if(state.code){
      next='„Die Geige beginnt. Zwei Saiten tauschen ihre Plätze.“ Am Rand steht die Folge G · A · D. Spiel sie im Musiksalon.';
      choices.push(['Zum Klavier',()=>go('music','musizion'),'salon']);
    }else if(state.scope){
      next='Durch die gefasste Linse erkennst du auf dem Brief ein winziges V. Dein nächster Halt ist das Wörterbuch in der Bibliothek.';
      choices.push(['Zu Vocabuel',()=>go('library','vocabuel'),'shelves']);
    }else if(state.frame&&state.lens){
      next='Die Kerben der beiden Fundstücke passen genau ineinander.';
      choices.push(['Linse in die Fassung setzen',()=>{save({scope:true});track.chime();journal()},'combine']);
    }else{
      next=state.lens?'Dir fehlt die Fassung. Sprich am Brunnen auf dem Uhrmarkt mit Ada und frage nach der Fassung.':
        state.frame?'Dir fehlt die Linse. Drehe sie bei Okvyn, bis die Gravuren übereinanderliegen, und stecke sie ein.':
        'Für die Messinglupe brauchst du zwei Teile. Ada hat die Fassung am Brunnen auf dem Uhrmarkt. Die Linse liegt bei Okvyn.';
      if(!state.frame)choices.push(['Zum Uhrmarkt',()=>go('market'),'square']);
      if(!state.lens)choices.push(['Zu Okvyn',()=>go('optics','okvyn'),'lens']);
    }
    choices.push(['Zur Werkstatt',()=>go('workshop')]);
    scene('Kapitel II · Notizbuch','Die dreizehnte Stunde',next,choices,'<p class="inventory">In der Tasche · '+bag+(state.code?' · G A D':'')+'</p>');
  }
  function workshop(){
    scene('Der Uhrmacher · Kapitel II','Die dreizehnte Stunde','„Die Stadt schenkt uns jede Nacht eine Stunde. Seit ich sie in meinem Archiv einschließe, fehlen den Menschen ihre schönsten Erinnerungen. Nimm diesen Brief. Ada hat die Fassung für die Lupe. '+(state.lens?'Die Linse hast du schon.':'Die Linse findest du bei Okvyn.')+'“',
      [[state.started?'Notizbuch öffnen':'Den Brief annehmen',()=>{save({started:true});journal()},'accept'],['Später',close]]);
  }
  function guide(speaker,title,intro,back=['Weiter umsehen',close]){
    const step=workshopStep();
    scene(speaker,title,intro+' '+step.hint,[[step.label,step.open,'toWorkshop'],back]);
  }
  function market(){
    if(!state.started)return guide('Ada · Kartenzeichnerin','Die Fassung der Lupe','„Bring mir den zweiten Brief des Uhrmachers. Dann gebe ich dir die Messingfassung.“');
    scene('Ada · Kartenzeichnerin','Eine Fassung aus Messing','„Er wollte nur mehr Zeit für seine Werkstatt. Jetzt erinnert sich mein Vater nicht mehr an unser erstes Konzert.“',[
      ['Was ist geschehen?',()=>scene('Ada','Das Konzert','„Der Geiger stimmte sein Instrument. G, D, A, E. Bei der Zugabe vertauschte er die mittleren Saiten. Der Uhrmacher lächelte und schrieb etwas ins Wörterbuch.“',[['Zurück zu Ada',market]])],
      [state.frame?'Zum Notizbuch':'Nach der Fassung fragen',()=>{save({frame:true});journal()},'frame']]);
  }
  function optics(){
    function pocket(){
      if(state.started)return journal();
      guide('Okvyn · Optisches Kabinett','Linse eingesteckt','Die Linse bleibt in deiner Tasche. Die Fassung bekommst du von Ada, sobald du den zweiten Brief in der Werkstatt angenommen hast.');
    }
    if(state.lens)return pocket();
    scene('Okvyn · Optisches Kabinett','Das zweite Auge','Drehe die Linse mit dem Regler, bis die weiße Linie die goldene bedeckt.',[],
      '<div class="lensPuzzle"><i></i><b></b><span></span></div><input id="rotate" aria-label="Linse drehen" aria-describedby="glassNote" type="range" min="0" max="180" value="0"><p role="status" id="glassNote">Die Schrift ist doppelt.</p><button class="action" id="take" disabled>Linse einstecken</button>');
    const slider=$('#rotate'),take=$('#take');
    slider.oninput=()=>{
      const diff=Math.abs(112-slider.value);
      const aligned=diff<5;
      $('.lensPuzzle b').style.transform=aligned?'rotate(112deg)':'rotate('+slider.value+'deg)';
      $('.lensPuzzle span').textContent=aligned?'XIII':'';
      $('#glassNote').textContent=aligned?'„Suche im Wörterbuch die verlorene Zeit.“':diff<24?'Fast deckungsgleich …':'Die Schrift ist doppelt.';
      take.disabled=!aligned;
    };
    take.onclick=()=>{save({lens:true});pocket()};
  }
  function library(p){
    scene('Bibliothek · Lesepult','Die verlorene Zeit','Ein Buch liegt offen. Die letzte Seite trägt einen Eintrag in einer fremden Schrift.',
      [['Eintrag lesen',()=>scene(esc(p.anzeigename),'Aus dem Katalog',esc(p.kurztext),[['Zurück zum Buch',()=>library(p)]])],
       [state.scope?'Messinglupe benutzen':'Inschrift ansehen',()=>{
         if(state.scope){save({code:true});journal();return}
         if(state.started)return journal();
         guide('Chiffre · XIII','Ein winziges Alphabet','Für die Inschrift brauchst du eine Messinglupe. '+(state.lens?'Die Linse hast du schon.':'Die Linse findest du bei Okvyn.')+' Ada gibt dir die Fassung nach dem zweiten Brief.', ['Zurück zum Buch',()=>library(p)]);
       },'decode']]);
  }
  function piano(){
    const keys=['C','D','E','F','G','A','H','C′'],hz=[261.63,293.66,329.63,349.23,392,440,493.88,523.25];
    scene('Musizion · Salon','Das alte Klavier','Spiele mit den Tasten 1 bis 8 oder berühre die Klaviatur.'+(state.code?' Am Notenständer steht G · A · D.':''),[],
      '<div class="keyboard">'+keys.map((v,i)=>'<button data-key="'+i+'">'+v+'</button>').join('')+'</div><p id="notes" aria-live="polite"></p><button hidden id="hatch" class="action">Geheimtür öffnen</button>');
    let sequence=[];
    document.querySelectorAll('[data-key]').forEach((el,i)=>el.onclick=()=>{
      track.piano(hz[i]);sequence.push(keys[i]);sequence=sequence.slice(-8);
      $('#notes').textContent=sequence.join(' · ');
      if(state.code&&sequence.slice(-3).join('')==='GAD'){save({unlocked:true});$('#notes').textContent='Unter dem Klavier springt eine Falltür auf.';$('#hatch').hidden=false}
    });
    $('#hatch').onclick=()=>go('tunnel');
  }
  function tunnel(){
    if(state.opened)return go('reveal');
    const alphabet='CDEFGAH';
    const wheels=[0,0,0];
    scene('Unter den Arkaden','Das Räderwerk','An der Tür steht „Das Echo geht den Weg zurück.“ Auf dem Messing wiederholen sich die Töne G · A · D.',[],
      '<div id="wheels"><button>C</button><button>C</button><button>C</button></div><p id="response" role="status"></p><button class="action" id="latch">Riegel ziehen</button>');
    document.querySelectorAll('#wheels button').forEach((b,i)=>b.onclick=()=>{
      wheels[i]=(wheels[i]+1)%alphabet.length;b.textContent=alphabet[wheels[i]];
    });
    $('#latch').onclick=()=>{
      if(wheels.map(i=>alphabet[i]).join('')==='DAG'){save({opened:true});go('reveal')}
      else $('#response').textContent='Ein Zahn greift daneben. Beginne beim letzten Ton.';
    };
  }
  function archive(){
    if(state.ending)return ending();
    scene('MuratOS · Archiv der Stunden','Die letzte Seite','Im offenen Buch ist Platz für eine einzige Erinnerung. Eine Seite gehört dem Uhrmacher, die andere der Stadt. Du kannst nur auf eine schreiben.',
      [['Ada die Stunde schenken',()=>ending('ada'),'ada'],['Die Stunde bewahren',()=>ending('clock'),'clockmaker']]);
  }
  function ending(choice){
    if(choice)save({ending:choice});
    const ada=state.ending==='ada';
    scene('Epilog · '+(ada?'Die Stadt':'Die Werkstatt'),ada?'Die Zugabe':'Der dreizehnte Schlag',
      ada?'Aus hundert Fenstern klingt dieselbe Melodie. Am Brunnen legt ein alter Mann seiner Tochter die Hand auf die Schulter. „Noch einmal, Ada?“ Die Turmuhr geht eine Stunde nach.':'Im ersten Morgenlicht findest du eine Uhr an deiner Tür. Sie hat einen einzigen Zeiger und auf der Rückseite steht „Für all die Dinge, die du immer auf morgen verschoben hast.“',
      [['Zur Passage',()=>visit(0)],['Anderes Ende erkunden',()=>{save({ending:null});archive()},'other'],['Kapitel II neu beginnen',()=>{reset();save({started:true});journal()}]]);
  }
  function studio(){
    scene('MrWhisper · Tonstudio','Deine Stimme im Raum','Die Pegelanzeige benutzt dein Mikrofon erst nach deiner Freigabe. Der Ton bleibt auf diesem Gerät und wird weder aufgenommen noch übertragen.',[],
      '<canvas width="820" height="172" id="meter"></canvas><p id="device" role="status">Bereit</p><button class="action" id="listen">Mikrofon testen</button>');
    const btn=$('#listen'),status=$('#device'),meter=$('#meter'),ctx=meter.getContext('2d');
    btn.onclick=async()=>{
      if(btn.dataset.on){release();return}
      let cancelled=false,stream,ac,frame;
      btn.disabled=true;status.textContent='Warte auf Freigabe …';
      release=()=>{
        cancelled=true;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());ac?.close().catch(()=>{});
        btn.disabled=false;delete btn.dataset.on;btn.textContent='Mikrofon testen';status.textContent='Mikrofon aus';release=()=>{};
      };
      try{
        ac=new AudioContext();await ac.resume();
        if(cancelled)return;
        stream=await navigator.mediaDevices.getUserMedia({audio:true});
        if(cancelled){stream.getTracks().forEach(t=>t.stop());return}
        const a=ac.createAnalyser();a.fftSize=1024;ac.createMediaStreamSource(stream).connect(a);
        const data=new Uint8Array(a.fftSize);
        btn.disabled=false;btn.dataset.on='1';btn.textContent='Mikrofon ausschalten';status.textContent='Mikrofon an';
        const paint=()=>{
          a.getByteTimeDomainData(data);
          ctx.clearRect(0,0,820,172);ctx.strokeStyle='#edc682';ctx.lineWidth=3;ctx.beginPath();
          data.forEach((v,i)=>ctx.lineTo(i*820/data.length,86+(128-v)*1.3));ctx.stroke();
          frame=requestAnimationFrame(paint);
        };
        paint();
      }catch{if(!cancelled){release();status.textContent='Kein Mikrofon verfügbar oder Zugriff abgelehnt.'}}
    };
  }
  function arcade(){
    let deck=[...'☀☂♞♫★☾☀☂♞♫★☾'];
    for(let i=11;i>0;i--){let j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
    scene('Spielhalle · Memory','Nachtschicht','Finde die sechs Paare mit möglichst wenigen Zügen.',[],
      '<div class="cards">'+deck.map((v,i)=>'<button aria-label="Karte '+(i+1)+'">✦</button>').join('')+'</div><p id="moves" role="status"></p><button class="outline" id="shuffle">Neu mischen</button>');
    let first=-1,moves=0,pairs=0,busy=false;
    const cards=[...document.querySelectorAll('.cards button')];
    cards.forEach((b,i)=>b.onclick=()=>{
      if(busy||i===first||b.disabled)return;
      b.textContent=deck[i];b.classList.add('up');
      if(first===-1){first=i;return}
      const a=cards[first];moves++;
      if(deck[first]===deck[i]){pairs++;a.disabled=b.disabled=true;track.chime()}
      else{busy=true;setTimeout(()=>{a.textContent=b.textContent='✦';a.className=b.className='';busy=false},760)}
      first=-1;$('#moves').textContent=(pairs===6?'Geschafft! ':'')+pairs+' / 6 Paare · '+moves+(moves===1?' Zug':' Züge');
    });
    $('#shuffle').onclick=arcade;
  }
  document.addEventListener('keydown',e=>{
    if($('#panel').open&&!e.repeat&&/^[1-8]$/.test(e.key))$('[data-key="'+(+e.key-1)+'"]')?.click();
  });
  $('#panel').addEventListener('close',()=>release());
  window.addEventListener('pagehide',()=>release());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release()});
  function reset(){state={};save({})}
  return {journal,reset,get started(){return state.started},get hasLens(){return !!state.lens},get unlocked(){return state.unlocked},get completed(){return state.opened},
    use(kind,p){({studio,music:piano,library,optics,arcade,office:about,market,workshop,tunnel,archive})[kind](p)}};
}
