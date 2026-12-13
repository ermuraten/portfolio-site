const $=s=>document.querySelector(s);
const key='passage-uhrmacher-v1';
const items=[
  {slug:'mrwhisper',name:'Der Spiegel',riddle:'Dort, wo ein Flüstern zu Schrift wird.',note:'Der kleine Zeiger steht zwei Stunden vor Mitternacht.'},
  {slug:'musizion',name:'Die Spieluhr',riddle:'Dort, wo du ein Musikstück üben kannst.',note:'Die Spieluhr hat viermal angeschlagen.'},
  {slug:'tradinguhr-247',name:'Die Glasplatte',riddle:'Dort, wo die Börsen der Welt die Zeit ablesen.',note:'Jeder Schlag zählt fünf Minuten.'}
];
const pad=n=>String(n).padStart(2,'0');
export function adventure({modal,visit,list,close,track,play,travel}){
  let state={started:false,found:[],done:false},active=0,attempt=0,timer,inWorkshop=false;
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(saved?.found))state={started:!!saved.started,found:items.map((_,i)=>i).filter(i=>saved.found.includes(i)),done:!!saved.done};
  }catch{}
  const targets=items.map(item=>list.findIndex(p=>p.slug===item.slug));
  function refresh(id){
    active=id;
    $('#clue').hidden=!state.started||!targets.includes(active)||state.found.includes(targets.indexOf(active));
    const next=play.started?'Notizbuch öffnen':inWorkshop?'Zweiten Brief lesen':'Werkstatt betreten';
    $('#quest b').textContent=state.done?next:!state.started?'Brief öffnen':state.found.length===3?'Uhr einstellen':state.found.length+' / 3 Hinweise';
    $('#quest').setAttribute('aria-label','Der Uhrmacher · '+$('#quest b').textContent);
    $('#quest use').setAttribute('href',state.started?'#clockIcon':'#mail');
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify(state))}catch{}
    refresh(active);
  }
  // The map and encounters all lead to the same next step, even on a return visit.
  function workshopStep(){
    if(state.done)return {label:'Zur Werkstatt',open:()=>travel('workshop'),
      hint:'Die Werkstatt ist offen. Lies dort den zweiten Brief und nimm ihn an.'};
    if(!state.started)return {label:'Brief öffnen',open:letter,
      hint:'Die Werkstatt ist verschlossen. Öffne den Brief des Uhrmachers und folge den drei Spuren.'};
    if(state.found.length<items.length)return {label:'Zum Notizbuch',open:journal,
      hint:'Für die Werkstatt brauchst du drei Hinweise. Im Notizbuch führt „Zur Vitrine“ zum jeweiligen Schaufenster.'};
    return {label:'Uhr einstellen',open:lock,
      hint:'Du hast alle drei Hinweise. Stelle die Uhr an der Werkstatttür ein und drehe den Schlüssel.'};
  }
  function letter(){
    modal('paper','<small>Ein Brief ohne Absender</small><h1 id="heading">Der verschwundene Uhrmacher</h1>'+
      '<div class="seal">XII</div><p>Lieber Finder,</p><p>Heute Nacht verschwinde ich aus der Passage. Ich habe eine Stunde entdeckt, die auf keiner Uhr steht. Wer sie betritt, gewinnt Zeit für all die Dinge, die er immer auf morgen verschoben hat.</p>'+
      '<p>Drei Stücke meiner Uhr liegen in den Schaufenstern. Halte nach dem goldenen Uhrsymbol Ausschau. Wenn du meine letzte Uhrzeit einstellst, springt die Tür der Werkstatt auf.</p><p class="signature">Dein Uhrmacher</p>'+
      '<button class="action" id="start">Die Spur aufnehmen</button>');
    $('#start').onclick=()=>{state.started=true;save();journal()};
  }
  function journal(){
    modal('journal','<small>Notizbuch · '+state.found.length+' von 3</small><h1 id="heading">Der verschwundene Uhrmacher</h1>'+
      '<p>Untersuche die goldene Taschenuhr an jeder Vitrine. Die drei Hinweise öffnen die Werkstatt.</p>'+
      (play.hasLens?'<p class="inventory">In der Tasche · Linse</p>':'')+
      items.map((item,i)=>'<div class="entry"><h2>'+(state.found.includes(i)?'✓ ':pad(i+1)+' · ')+item.name+'</h2><p>'+(state.found.includes(i)?item.note:item.riddle)+'</p>'+
      (state.found.includes(i)?'':'<button class="textlink" data-trace="'+i+'">Zur Vitrine →</button>')+'</div>').join('')+
      '<div class="actions">'+(state.found.length===3?'<button class="action" id="unlock">Uhr einstellen</button>':'<button class="action" id="walk">Selbst suchen</button>')+
      '<button class="outline" id="again">Brief lesen</button></div>');
    document.querySelectorAll('[data-trace]').forEach(b=>b.onclick=()=>visit(targets[+b.dataset.trace]));
    if($('#unlock'))$('#unlock').onclick=lock;
    if($('#walk'))$('#walk').onclick=close;
    $('#again').onclick=letter;
  }
  function find(){
    const i=targets.indexOf(active);if(i<0)return;
    const item=items[i];
    modal('journal','<small>Fundstück · '+list[active].anzeigename+'</small><h1 id="heading">'+item.name+'</h1>'+
      ['<p>Jemand hat die Rückseite des Spiegels beschrieben.</p><div class="mirror"><span></span></div><button class="outline" id="turn">Spiegel wenden</button>',
      '<p>Eine Melodie ist auf der Walze eingeritzt. Zähle die Schläge, die das Messing zum Leuchten bringen.</p><div class="tines">'+Array.from({length:12},(_,i)=>'<i style="height:'+(36+i*4)+'px"></i>').join('')+'</div><button class="outline" id="wind">Spieluhr aufziehen</button>',
      '<p>Die Schrift im Glas wird nur im schrägen Licht sichtbar. Verschiebe die Laterne.</p><div class="mirror glass"><span>'+item.note+'</span></div><input id="light" type="range" min="0" max="100" value="0" aria-label="Laterne verschieben">'][i]+
      '<div id="found" aria-live="polite"></div>');
    function reveal(){
      if(!$('#found'))return;
      if(!state.found.includes(i))state.found.push(i);
      save();
      $('#found').innerHTML='<p>'+item.note+'</p><button class="action" id="log">Zum Notizbuch</button>';
      $('#log').onclick=journal;
    }
    if(i===0){
      $('.mirror span').textContent=item.note;
      $('#turn').onclick=()=>{$('.mirror').classList.add('turned');$('#turn').hidden=true;reveal()};
    }else if(i===1){
      $('#wind').onclick=()=>{
        let beats=0;$('#wind').disabled=true;
        const pulse=()=>{
          if(!$('#wind'))return;
          if(beats===4){$('#wind').disabled=false;reveal();return}
          const tine=document.querySelectorAll('.tines i')[[2,7,5,10][beats++]];
          tine.classList.add('ringing');track.chime();timer=setTimeout(pulse,880);
        };
        document.querySelectorAll('.tines i').forEach(t=>t.classList.remove('ringing'));pulse();
      };
    }else{
      $('#light').oninput=e=>{
        const v=+e.target.value;
        $('.glass').style.setProperty('--beam',v+'%');
        $('.glass span').style.opacity=Math.max(0,1-Math.abs(75-v)/40);
        if(Math.abs(75-v)<=10){$('.glass span').style.opacity=1;e.target.disabled=true;reveal()}
      };
    }
  }
  function lock(){
    let h=12,m=0;
    modal('journal lock','<small>Die Werkstatttür</small><h1 id="heading">Das Uhrenschloss</h1><div class="dial"><i></i><b></b></div>'+
      '<div class="hands"><button aria-label="Stunde zurück">−</button><output></output><button aria-label="Stunde vor">+</button><span>:</span><button aria-label="Fünf Minuten zurück">−</button><output></output><button aria-label="Fünf Minuten vor">+</button></div>'+
      '<p id="status" role="status">Stelle die letzte Uhrzeit ein.</p><button class="action" id="check">Schlüssel drehen</button><div class="notes">'+items.map(o=>'<p>'+o.note+'</p>').join('')+'</div><button class="textlink" id="log">Notizbuch</button>');
    const dial=$('.dial');
    for(let i=1;i<=12;i++){
      const label=document.createElement('span'),r=i*Math.PI/6;
      label.style.cssText='left:'+(50+40*Math.sin(r))+'%;top:'+(50-40*Math.cos(r))+'%';label.textContent=i;dial.append(label);
    }
    function draw(){
      $('.dial i').style.transform='rotate('+(h*30+m/2)+'deg)';
      $('.dial b').style.transform='rotate('+m*6+'deg)';
      const nums=document.querySelectorAll('output');nums[0].value=pad(h);nums[1].value=pad(m);
    }
    document.querySelectorAll('.hands button').forEach((b,i)=>b.onclick=()=>{
      if(i<2)h=1+(h+(i===0?10:12))%12;else m=(m+(i===2?55:5))%60;draw();
    });
    draw();$('#log').onclick=journal;
    $('#check').onclick=()=>{
      if(h===10&&m===20){state.done=true;save();track.chime();room()}
      else $('#status').textContent=++attempt<2?'Das Schloss klemmt. Prüfe beide Zeiger.':'Der kleine Zeiger zählt von zwölf zurück. Multipliziere die Schläge mit den Minuten pro Schlag.';
    };
  }
  function room(){
    modal('workshop','<div class="ending"><small>Das Geheimnis der Passage · 10:20</small><h1 id="heading">Die verborgene Werkstatt</h1><p>„Du hast mich gefunden. Nur die Uhren draußen stehen still. Hier drin habe ich endlich die Zeit, an meinen eigenen Ideen zu arbeiten.“</p><div class="actions"><button class="action" id="continue">In die Werkstatt · Kapitel II</button><button id="leave" class="outline">Zur Passage</button><button id="reset" class="outline">Erneut spielen</button></div></div>');
    $('#continue').onclick=()=>travel('workshop');
    $('#leave').onclick=close;
    $('#reset').onclick=()=>{play.reset();state={started:false,found:[],done:false};attempt=0;save();letter()};
  }
  $('#panel').addEventListener('close',()=>{clearTimeout(timer);refresh(active)});
  $('#quest').onclick=()=>{
    if(!state.done)return state.started?journal():letter();
    if(play.started)return play.journal();
    if(inWorkshop)return play.use('workshop');
    room();
  };
  $('#clue').onclick=find;
  return {refresh,workshopStep,location(space){
    inWorkshop=space?.kind==='workshop';
    refresh(active);
  },get solved(){return state.done}};
}
