import {projects as list} from './projects.js';
import {soundtrack} from './sound.js';
import {activities} from './activities.js';
import {adventure} from './quest.js';
const $=s=>document.querySelector(s), panel=$('#panel'), content=$('#content');
const pad=n=>String(n).padStart(2,'0'), mod=n=>(n+list.length)%list.length;
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let id=Math.max(0,list.findIndex(p=>p.slug===location.hash.slice(1))),world,pending,toastTimer,slide=0,large=false;
function hint(s){
  if(!s)return;
  $('#hint').textContent=s;$('#hint').classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#hint').classList.remove('show'),2800);
}
const track=soundtrack((playing,text)=>{
  for(const name of ['#sound','#photoSound']){
    $(name+' use').setAttribute('href',playing<0?'#silent':'#volume');
    const label=playing<0?'Ton einschalten':'Ton ausschalten';
    $(name).setAttribute('aria-label',label);
    $(name).title=label+' (M)';
  }
  $('#sound span').textContent=playing<0?'Ton aus':'Ton an';
  $('#music').classList.toggle('active',playing>=0);
  $('#music').title=playing>=0?track.titles[playing]:'Musikauswahl';
  if($('#playlist'))syncPlayer();
  world?.refresh();hint(text);
});
function modal(type,body){
  clearTimeout(pending);
  world?.stop();
  world?.converse(type==='conversation');
  panel.className=type;content.innerHTML=body;
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;content.scrollTop=0;
  $('.close').focus({preventScroll:true});
}
function close(){
  clearTimeout(pending);
  if(panel.open)panel.close();
  if(world?.zoomed)world.go(id);
}
$('.close').onclick=()=>{if(large){large=false;panel.classList.remove('big')}else close()};
panel.oncancel=e=>{e.preventDefault();$('.close').click()};
panel.onclick=e=>{if(e.target===panel)close()};
panel.onclose=()=>{large=false;if(!panel.open)world?.converse(false)};
function visit(n,zoom=false){
  clearTimeout(pending);n=mod(n);
  if(panel.open)panel.close();
  if(world)world.go(n,zoom);else update(n);
}
function inspect(n){
  visit(n,true);
  pending=setTimeout(()=>{if(!world||world.zoomed)detail()},world&&!reduced.matches?865:0);
}
function syncPlayer(){
  document.querySelectorAll('[data-track]').forEach((el,i)=>{
    el.setAttribute('aria-pressed',String(i===track.current));
    el.querySelector('i').textContent=i===track.current?'Ⅱ':'▶';
  });
}
function player(){
  modal('info','<small>Die Passage · Suno</small><h1 id="heading">Musik</h1><p>Die Musik begleitet dich durch alle Geschäfte und Gassen. Nach dem letzten Titel beginnt die Auswahl von vorn.</p><div id="playlist">'+track.titles.map((title,i)=>'<button data-track="'+i+'"><small>'+pad(i+1)+'</small>'+title+'<i></i></button>').join('')+'</div><label class="volume">Lautstärke <input id="level" type="range" min="0" max="100" value="'+Math.round(track.volume*100)+'"></label>');
  $('#level').oninput=e=>track.volume=e.target.value/100;
  document.querySelectorAll('[data-track]').forEach((b,i)=>b.onclick=()=>track.change(track.current===i?-1:i));
  syncPlayer();
}
function travel(kind,n=id){
  if(!world){visit(n);hint('Begehbare Räume benötigen WebGL 2.');return}
  clearTimeout(pending);if(panel.open)panel.close();
  world.enter(kind,n);
}
function locationChanged(space){
  game.location(space);
  document.body.classList.toggle('vault',!!space?.vault);
  document.title=(space?.vault?space.title:list[id].anzeigename)+' · Die Passage · Murat Eren';
  $('.walk').hidden=!!space;$('.roomNav').hidden=!space;$('#tour').hidden=!!space;
  if(!space){
    const url=new URL(location.href);
    if(url.searchParams.get('weg')==='uhrmachergasse'){url.searchParams.delete('weg');history.replaceState(null,'',url)}
    return;
  }
  $('#interact small').textContent=space.title;
  const label=space.kind==='optics'&&play.hasLens?'Zur Lupe':space.label;
  $('#interact strong').textContent=$('#actionPin span').textContent=label;
  $('#actionPin').setAttribute('aria-label',label);
  $('#actionPin use').setAttribute('href',space.kind==='music'?'#note':'#clockIcon');
}
function reveal(stage){
  const end=stage==='end',skip=$('#skipReveal');
  document.body.classList.toggle('revealing',!end);
  skip.hidden=end;
  $('#secretTitle').hidden=stage!=='discovery';
  if(stage==='start'){
    clearTimeout(toastTimer);$('#hint').classList.remove('show');
    skip.focus({preventScroll:true});
  }else if(end){
    $('#street').focus({preventScroll:true});
    if(reduced.matches)hint('Geheimer Ort entdeckt · Das Archiv der Stunden');
  }
}
$('#skipReveal').onclick=()=>world?.skipReveal();
function streetChanged(name){
  $('#interact small').textContent=name||'Uhrmarkt';
  $('#interact strong').textContent=name?'Zum Uhrmarkt':'Mit Ada sprechen';
}
function act(action){
  if(action==='use'&&world?.streetName)return travel('market');
  if(action==='fountain')return photo(true,'fountain');
  if(action==='exit')return visit(id);
  if(action==='project')return detail();
  if(world?.space)play.use(world.space.kind,list[id]);
}
const play=activities({modal,visit,travel,list,close,track,about,esc,workshopStep:()=>game.workshopStep()});
const game=adventure({modal,visit,list,close,track,play,travel});
panel.addEventListener('close',()=>{
  if(world?.space?.kind==='optics')locationChanged(world.space);
});
function update(n){
  id=n;
  const p=list[id],label=pad(id+1);
  $('#number').textContent='Schaufenster '+label+' / '+list.length;
  $('#name strong').textContent=p.anzeigename;
  $('#name').setAttribute('aria-label',p.anzeigename+' ansehen');
  $('[data-view="v3"]').href='../?v=3';
  history.replaceState(null,'','#'+p.slug);
  document.title=p.anzeigename+' · Die Passage · Murat Eren';

  if(!$('#still').hidden){
    $('#still').style.backgroundImage='url(world/'+['tailor','music','botany','books','clock'][id%5]+'.webp)';
    $('#still img').hidden=!p.thumbnail;
    if(p.thumbnail)$('#still img').src='../'+p.thumbnail;
  }
  game.refresh(id);world?.refresh();
}
function detail(){
  const p=list[id],imgs=p.bilder;
  slide=0;large=false;
  modal('project','<small id="meta">Nº '+pad(id+1)+' &nbsp; / &nbsp; '+esc(p.kategorie_label)+'</small><h1 id="heading">'+esc(p.anzeigename)+'</h1>'+
    (imgs.length?'<figure><button id="enlarge" aria-label="Bild vergrößern"><img alt=""></button><figcaption>'+
    (imgs.length>1?'<button id="back" aria-label="Vorheriges Bild">'+icon('arrow')+'</button><span id="count"></span><button id="forward" aria-label="Nächstes Bild">'+icon('arrow')+'</button>':'')+'</figcaption></figure>':'')+
    '<p class="lead">'+esc(p.kurztext)+'</p><div class="actions">'+
    (p.web?'<a class="action" target="_blank" rel="noopener noreferrer" href="'+p.web+'">Website öffnen ↗</a>':'')+
    (p.github_url?'<a class="action" target="_blank" rel="noopener noreferrer" href="'+p.github_url+'">Code auf GitHub ↗</a>':'')+
    '<button class="outline" id="read">Projektdetails ↓</button></div><article>'+p.readme_html+'</article><button class="outline" id="exit">Zurück auf die Straße</button>');
  $('#exit').onclick=()=>visit(id);
  if(world&&!world.space){
    $('#read').insertAdjacentHTML('beforebegin','<button class="outline" id="inside">Geschäft betreten</button>');
    $('#inside').onclick=()=>travel(null);
  }
  $('#read').onclick=()=>$('article').scrollIntoView({behavior:reduced.matches?'instant':'smooth'});
  if(!imgs.length)return;
  function show(step){
    slide=(slide+step+imgs.length)%imgs.length;
    const img=imgs[slide];
    $('#enlarge img').src='../'+img.src;
    $('#enlarge img').alt=img.alt;
    if($('#count'))$('#count').textContent=(slide+1)+' / '+imgs.length;
  }
  if(imgs.length>1){
    $('#back').onclick=()=>show(-1);$('#forward').onclick=()=>show(1);
    let touch;
    $('figure').ontouchstart=e=>touch=e.touches[0].clientX;
    $('figure').ontouchend=e=>{const d=touch-e.changedTouches[0].clientX;if(Math.abs(d)>45)show(Math.sign(d))};
  }
  $('#enlarge').onclick=()=>{
    large=!large;panel.classList.toggle('big',large);
    $('#enlarge').setAttribute('aria-label',large?'Bild verkleinern':'Bild vergrößern');
    panel.scrollTop=0;
  };show(0);
}
function index(){
  clearTimeout(pending);
  const cats=[...new Set(list.map(p=>p.kategorie_label))];
  modal('directory','<small>Die Passage</small><h1 id="heading">Projektindex</h1><div class="filters"><input id="query" type="search" placeholder="Name oder Technik suchen" aria-label="Projekte suchen"><select id="category" aria-label="Kategorie"><option value="">Alle Kategorien</option>'+
    cats.map(c=>'<option>'+esc(c)+'</option>').join('')+'</select></div><small id="total" role="status"></small><div id="results"></div>');
  function search(){
    const q=$('#query').value.toLowerCase().trim(),cat=$('#category').value;
    let total=0;
    $('#results').innerHTML=list.map((p,n)=>{
      if(cat&&cat!==p.kategorie_label||![p.anzeigename,...p.tags,p.kurztext].join(' ').toLowerCase().includes(q))return '';
      total++;
      return '<button data-id="'+n+'"><small>'+pad(n+1)+'</small>'+
      (p.thumbnail?'<img loading="lazy" src="../'+p.thumbnail+'" alt="">':'<i>'+esc(p.anzeigename[0])+'</i>')+
      '<span>'+esc(p.anzeigename)+'<em>'+esc(p.kategorie_label)+'</em></span>'+icon('arrow')+'</button>';
    }).join('');
    $('#total').textContent=total+' von '+list.length+' Schaufenstern';
    if(!total)$('#results').textContent='Nichts gefunden. Versuche ein anderes Stichwort.';
  }
  $('#results').onclick=e=>{const b=e.target.closest('button');if(b)visit(Number(b.dataset.id))};
  $('#query').oninput=search;$('#category').onchange=search;search();
  if(!matchMedia('(pointer:coarse)').matches)$('#query').focus();
}
function about(){
  modal('info','<small>KI-Entwickler &amp; Automatisierung · Köln</small><h1 id="heading">Murat Eren</h1><img class="portrait" src="../assets/img/portrait-blue.jpg" alt="Murat Eren"><p class="lead">Ich baue Software mit KI-Agenten – von der Idee bis zur veröffentlichten Version.</p><p>Eigene Desktop-Apps, n8n-Automatisierungen und agentische Systeme. Staatlich geprüfter informationstechnischer Assistent, seit Ende 2022 täglich mit KI am Bauen.</p><p>Preisträger im n8n Agentic Arena Community Contest 2025. Für SpeechValet entstand innerhalb von 72 Stunden ein Sprachassistent.</p><div class="contact"></div><p><a href="../?v=3#arbeitsweise">So arbeite ich</a> · <a href="../datenschutz.html">Datenschutz</a></p><small>Musik · The Thirteenth Hour, Unter den Arkaden &amp; Laternen im Regen · Suno</small>');
  const address=['rn.murat','googlemail.com'].join('@');
  $('.contact').innerHTML='<a href="mailto:'+address+'">'+address+'</a>';
}
function help(){
  modal('info','<small>Die Passage</small><h1 id="heading">Steuerung</h1><dl><dt>Kompass · Spazieren</dt><dd>Die Passage entlanggehen. Noch einmal tippen, um das nächste Schaufenster anzusehen.</dd><dt>W A S D · Steuerkreis</dt><dd>Frei gehen. Mit gedrückter Umschalttaste gehst du schneller.</dd><dt>Ziehen · Q / E</dt><dd>Umschauen. Mit der Maus oder einem Finger kannst du auch nach oben schauen.</dd><dt>← → · Mausrad</dt><dd>Ein Schaufenster weiter. Mit der Leertaste wieder zur aktuellen Auslage drehen.</dd><dt>Lupe · Eingabetaste</dt><dd>Auf Bild, Schriftzug oder Lupe tippen, um das Projekt zu öffnen. Esc führt zurück.</dd><dt>Tür · F</dt><dd>Geschäft betreten. Im Raum das markierte Objekt untersuchen. Esc führt auf die Straße.</dd><dt>Gassen</dt><dd>Wähle auf der Karte „Uhrmachergasse“. Geradeaus geht es zum Uhrmarkt. Die erste Kreuzung führt zur Rosenstraße. Die Laternengasse und der Nordwall verbinden alle 13 Durchgänge zurück zu den Projekten. Im Gassenplan zeigt der Pfeil deine Blickrichtung. Die kleine Uhr markiert den Uhrmarkt.</dd><dt>Karte · K</dt><dd>Uhrmarkt, Projekte, Wetter und Fotomodus. Mit P die Kamera öffnen. Im Fotomodus kannst du auf der Straße zwei Oldtimer und die Katze verfolgen, am Uhrmarkt den Uhrbrunnen, das Wasser und die Tauben ansehen. Ziehen ändert den Blickwinkel. Tippe am Uhrmarkt auf den Steinrand, um den Brunnen anzusehen. Tippe ins Wasser, um Wellen auszulösen.</dd><dt>Lautsprecher · M</dt><dd>Die Musik ein- oder ausschalten. Über die Note wählst du einen Titel und die Lautstärke.</dd><dt>Brief · R</dt><dd>„Die Spur aufnehmen“ führt zu drei Hinweisen für das Uhrenschloss. Über K → Werkstatt findest du jederzeit den nächsten Schritt. Die Linse von Okvyn kannst du schon vorher einstecken. Die Fassung bekommst du nach dem zweiten Brief von Ada.</dd><dt>Stern</dt><dd>Deine Startansicht für diesen Browser wählen.</dd></dl>');
}
function atlas(){
  const places=[['market','Uhrmarkt'],['studio','MrWhisper'],['music','Musizion'],['optics','Okvyn'],['library','Vocabuel'],['arcade','Spielhalle'],['office','Murats Büro']];
  places.push(['workshop',game.solved?'Werkstatt':'Werkstatt · verschlossen']);
  if(play.unlocked)places.push(['tunnel',play.completed?'Geheimgang':'Tunnel']);
  if(play.completed)places.push(['archive','Archiv der Stunden']);
  const weather=[['rain','Regen'],['day','Tag'],['night','Nacht'],['mist','Nebel'],['snow','Schnee']];
  modal('atlas','<small>Die Passage · Reiseziele</small><h1 id="heading">Stadtplan</h1><div class="engraving">'+places.slice(0,7).map(([k,v])=>'<button data-place="'+k+'">'+v+'</button>').join('')+'</div><div class="actions destinations">'+places.slice(7).map(([k,v])=>'<button class="outline" data-place="'+k+'">'+v+'</button>').join('')+'<button class="outline" data-place="lane">Uhrmachergasse</button><button class="outline" id="genres">Alle Projekte nach Kategorie</button><button class="outline" id="photo">Fotomodus</button></div><small>Atmosphäre</small><div class="climate">'+weather.map(([k,v])=>'<button data-weather="'+k+'" aria-pressed="'+(world.weather===k)+'">'+v+'</button>').join('')+'</div>');
  $('#genres').onclick=index;
  $('#photo').onclick=()=>photo(true);
  document.querySelectorAll('[data-place]').forEach(el=>el.onclick=()=>{
    const k=el.dataset.place;
    if(k==='workshop')return game.workshopStep().open();
    const slug={studio:'mrwhisper',music:'musizion',optics:'okvyn',library:'vocabuel'}[k];
    const n=list.findIndex(p=>slug?p.slug===slug:k==='arcade'?p.kategorie==='spiele':false);
    travel(k,n<0?id:n);
  });
  document.querySelectorAll('[data-weather]').forEach(el=>el.onclick=()=>{world.sky(el.dataset.weather);close()});
}
const motifs=new Map([['uhrbrunnen','fountain'],['wasser','water']]);
function setMotif(value){
  world.follow(value);
  const url=new URL(location.href);
  const slug=[...motifs].find(([,subject])=>subject===value)?.[0];
  if(slug)url.searchParams.set('motiv',slug);
  else if(motifs.has(url.searchParams.get('motiv')))url.searchParams.delete('motiv');
  else return;
  history.replaceState(null,'',url);
}
function photo(on,subject=''){
  if(!world)return;
  if(panel.open)close();
  document.body.classList.toggle('photo',on);
  $('#cameraBar').hidden=!on;
  const choose=$('#subject');
  if(on){
    const choices=world.space?(world.space.market?[['fountain','Uhrbrunnen'],['water','Wasser'],['doves','Tauben']]:[]):[['saloon','Limousine'],['landau','Cabriolet'],['cat','Katze']];
    choose.replaceChildren(new Option('Freie Kamera',''),...choices.map(([value,name])=>new Option(name,value)));
    choose.hidden=!choices.length;
    choose.onchange=()=>setMotif(choose.value);
    if(subject){choose.value=subject;setMotif(subject)}
  }else if(choose.value){setMotif('');choose.value=''} 
}
$('#map').onclick=atlas;$('#photoExit').onclick=()=>photo(false);$('#savePhoto').onclick=()=>world.photo();
$('#name').onclick=()=>inspect(id);
$('#inspect').onclick=()=>world?.space?detail():inspect(id);
$('#enter').onclick=()=>travel(null);
$('#marketPin').onclick=()=>travel('nearby');
$('#interact').onclick=$('#actionPin').onclick=()=>act('use');
$('#exitPin').onclick=$('#outside').onclick=()=>visit(id);
$('#brand').onclick=()=>visit(0);
$('#next').onclick=()=>visit(id+1);$('#prev').onclick=()=>visit(id-1);
$('#music').onclick=player;$('#sound').onclick=$('#photoSound').onclick=()=>track.toggle();
$('#tour').onclick=()=>world?.stroll();
$('#index').onclick=index;$('#help').onclick=help;$('#about').onclick=about;
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented)return;
  if(world?.revealing){
    if(['Escape','Enter',' '].includes(e.key)&&!e.repeat){e.preventDefault();world.skipReveal()}
    if(e.key==='m'&&!e.repeat)track.toggle();
    return;
  }
  if(panel.open){
    if(e.key==='ArrowRight')$('#forward')?.click();
    if(e.key==='ArrowLeft')$('#back')?.click();
    return;
  }
  if([' ','Enter'].includes(e.key)&&e.target.closest('button,a'))return;
  if(!$('#cameraBar').hidden){if(e.key==='Escape'||e.key==='p')photo(false);else if(e.key==='m'&&!e.repeat)track.toggle();return}
  const use=()=>world?.space?act('use'):travel(null);
  const action={ArrowRight:()=>visit(id+1),ArrowLeft:()=>visit(id-1),Enter:()=>world?.space?act('use'):inspect(id),f:use,k:()=>world&&atlas(),p:()=>photo(true),
    Escape:()=>visit(id),' ':()=>visit(id),m:()=>track.toggle(),r:()=>$('#quest').click(),i:index,'?':help}[e.key];
  if(action&&!e.repeat){e.preventDefault();action()}
});
window.addEventListener('hashchange',()=>{const n=list.findIndex(p=>p.slug===location.hash.slice(1));if(n>=0)visit(n)});
function fallback(){
  if(!$('#still').hidden)return;
  if(!$('#cameraBar').hidden)photo(false);
  locationChanged(null);
  for(const name of ['#enter','#exitPin','#marketPin','#actionPin','#map'])$(name).hidden=true;
  $('#tour').hidden=true;$('#stick').hidden=true;$('#street').hidden=true;$('#still').hidden=false;
  for(const [el,x,y] of [['inspect',50,60],['clue',28,60]]){
    const pin=$('#'+el);pin.style.cssText='left:'+x+'%;top:'+y+'%;transform:translate(-50%,-50%)';
  }
  world=null;update(id);hint('2D-Ansicht · WebGL ist nicht verfügbar');
}
update(id);
try{
  const {street}=await import('./street.js');
  world=await street(list,id,{inspect,act,location:locationChanged,street:streetChanged,track,change:update,reveal,discovered:()=>play.completed});
  $('#street').addEventListener('webglcontextlost',fallback,{once:true});
  const url=new URL(location.href),subject=motifs.get(url.searchParams.get('motiv'));
  if(subject){travel('market');photo(true,subject)}
  else if(url.searchParams.get('weg')==='uhrmachergasse')travel('lane');
  else if(['geheimgang','archiv'].includes(url.searchParams.get('weg'))){
    const archive=url.searchParams.get('weg')==='archiv';
    url.searchParams.delete('weg');history.replaceState(null,'',url);
    if(play.unlocked)travel(archive&&play.completed?'archive':'tunnel');
    else $('#quest').click();
  }
  else if(url.searchParams.get('weg')==='werkstatt'){
    url.searchParams.delete('weg');history.replaceState(null,'',url);
    game.workshopStep().open();
  }
}catch(error){if(error.message!=='WebGL 2 fehlt')console.warn('2D-Ansicht',error);fallback()}
$('#slowLoad').hidden=true;
$('#loading').style.opacity=0;
setTimeout(()=>$('#loading').hidden=true,620);
