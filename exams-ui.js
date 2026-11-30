let stopExamAttempt=()=>{};
const examTypes={choice:'Choose the correct answer',true_false:'True or False',matching:'Matching items',blank:'Fill in the blank',photo:'Jibu kwa picha',manual:'Jibu la mwalimu / maelezo'};
const examState=s=>({draft:'Rasimu',submitted:'Imekusanywa · marking pending / inahakikiwa',released:'Matokeo yapo tayari',published:'Imechapishwa'}[s]||'Haijajibiwa');
const examLines=s=>s.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
async function examDashboard(){
 stopExamAttempt();
 if(!['teacher','parent'].includes(user.role))return;
 const section=document.createElement('section');section.className='card exam-section';
 el('#app').append(section);
 section.innerHTML='<h2>Mitihani ya online</h2><div class="exam-home"></div><div class="exam-detail" aria-live="polite"></div>';
 const home=section.querySelector('.exam-home'),detail=section.querySelector('.exam-detail');
 const teacher=user.role==='teacher';
 const message=(host,text)=>{host.textContent=text;};
 async function action(button,host,fn){button.disabled=true;try{await fn();}catch(e){message(host,e.message);}finally{button.disabled=false;}}
 async function list(){
  home.textContent='Inapakia mitihani…';
  try{
   const data=await api(teacher?'/exams':'/parent/exams');
   home.innerHTML=(teacher?'<button type="button" class="new-exam">Tengeneza mtihani</button><p>'+ (data.aiEnabled?'AI ya picha imeunganishwa. Mwalimu ahakiki matokeo.':'AI ya picha haijaunganishwa: picha zitabaki marking pending hadi mwalimu asahihishe.')+'</p>':'<p>Chagua mtihani wa mtoto. Unaweza kuhifadhi rasimu kabla ya kukusanya.</p>')+'<div class="exam-list">'+(data.exams.map((e,i)=>'<button type="button" class="alt open-exam" data-index="'+i+'">'+esc(e.title)+(teacher?' · '+esc(examState(e.state))+' · '+e.submitted+'/'+e.students+' wamekusanya':' · '+esc(e.student_name)+' · '+esc(examState(e.submission_state)))+'</button>').join('')||'<p>Hakuna mitihani bado.</p>')+'</div>';
   if(teacher)home.querySelector('.new-exam').onclick=()=>create();
   home.querySelectorAll('.open-exam').forEach(b=>b.onclick=()=>{const e=data.exams[Number(b.dataset.index)];teacher?viewTeacher(e.id):viewParent(e.id,e.student_id);});
  }catch(e){home.textContent=e.message;const b=document.createElement('button');b.textContent='Jaribu tena';b.onclick=list;home.append(b);}
 }
 function heading(text){stopExamAttempt();detail.innerHTML='<h3>'+esc(text)+'</h3><p class="exam-status" role="status"></p>';return detail.querySelector('.exam-status');}
 async function create(){
  const status=heading('Tengeneza mtihani');
  try{
   const d=await api('/teacher');
   if(!d.students.length){message(status,'Sajili mwanafunzi kwanza.');return;}
   detail.innerHTML='<h3>Tengeneza mtihani</h3><form class="exam-create"><label>Jina la mtihani<input name="title" maxlength="200" required></label><label>Maelekezo<textarea name="instructions" maxlength="5000" rows="2"></textarea></label><label>Muda wa mtihani (dakika 1–240; acha tupu bila muda)<input name="durationMinutes" type="number" min="1" max="240"></label><label><input type="checkbox" name="antiCheat"> Washa anti-cheat: changanya maswali/chaguo, zuia copy/paste na rekodi kutoka kwenye tab</label><fieldset class="exam-students"><legend>Watoto watakaofanya mtihani</legend>'+d.students.map(s=>'<label><input type="checkbox" name="studentIds" value="'+s.id+'"> '+esc(s.name)+'</label>').join('')+'</fieldset><div class="exam-builder"></div><button type="button" class="alt add-question">Ongeza swali</button><button>Hifadhi rasimu ya mtihani</button><p class="exam-status" role="status"></p></form>';
   const form=detail.querySelector('form'),builder=form.querySelector('.exam-builder');let counter=0;
   function add(){
    if(builder.children.length>=30)return;
    const box=document.createElement('fieldset');box.className='exam-question';const n=++counter;
    box.innerHTML='<legend>Swali '+n+'</legend><label>Aina ya swali<select name="type">'+Object.entries(examTypes).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select></label><label>Swali<textarea name="prompt" rows="2" maxlength="3000" required></textarea></label><label>Marks<input type="number" name="marks" min="1" max="100" value="1" required></label><div class="question-settings"></div><label><input type="checkbox" name="requiresTeacher"> Linahitaji uwepo / usahihishaji wa mwalimu (marking pending)</label><button type="button" class="alt remove-question">Ondoa swali</button>';
    const type=box.querySelector('[name="type"]'),settings=box.querySelector('.question-settings');
    function change(){
     settings.innerHTML=type.value==='choice'?'<label>Chaguo (kila chaguo mstari wake)<textarea name="options" rows="4" placeholder="Jibu la kwanza&#10;Jibu la pili" required></textarea></label><label>Namba ya jibu sahihi<input name="correct" type="number" min="1" max="8" value="1" required></label>':type.value==='true_false'?'<label>Jibu sahihi<select name="correct"><option value="true">True</option><option value="false">False</option></select></label>':type.value==='matching'?'<p>Kila mstari wa kushoto ulingane na mstari wenye namba hiyo kulia. Majibu yatachanganywa kwa mtoto. Marks hugawanywa kwa jozi sahihi.</p><label>Vipengele vya kushoto<textarea name="left" rows="4" required></textarea></label><label>Majibu yake kulia<textarea name="right" rows="4" required></textarea></label>':type.value==='blank'?'<p>Weka nafasi moja kwenye swali, mfano: Mji mkuu wa Tanzania ni ____.</p><label>Majibu yanayokubalika (kila jibu mstari wake)<textarea name="accepted" rows="3" required></textarea></label><p>Herufi kubwa/ndogo na nafasi za ziada hazibadilishi marks.</p>':'<label>Jibu la mfano na mgawanyo wa marks<textarea name="rubric" rows="4" maxlength="5000" required></textarea></label><p>'+(type.value==='photo'?'Mtoto atapiga/atapakia picha. AI ikiwashwa, mwalimu ataweza kuichambua kwa kutumia mwongozo huu na daily activities za mtoto.':'Swali hili litasubiri mwalimu alisahihishe.')+'</p>';
    }
    type.onchange=change;change();box.querySelector('.remove-question').onclick=()=>box.remove();builder.append(box);
   }
   form.querySelector('.add-question').onclick=add;add();
   form.onsubmit=e=>{
    e.preventDefault();const b=form.querySelector('button:not([type])'),st=form.querySelector('.exam-status');
    action(b,st,async()=>{
     const questions=[...builder.children].map(box=>{
      const get=n=>box.querySelector('[name="'+n+'"]');const type=get('type').value;
      const q={type,prompt:get('prompt').value,marks:Number(get('marks').value),requiresTeacher:get('requiresTeacher').checked};
      if(type==='choice'){q.options=examLines(get('options').value);q.correct=Number(get('correct').value)-1;}
      if(type==='true_false')q.correct=get('correct').value==='true';
      if(type==='matching'){const left=examLines(get('left').value),right=examLines(get('right').value);if(left.length!==right.length)throw Error('Matching: idadi ya vipengele na majibu ilingane.');q.pairs=left.map((v,i)=>({left:v,right:right[i]}));}
      if(type==='blank')q.accepted=examLines(get('accepted').value);
      if(type==='photo'||type==='manual')q.rubric=get('rubric').value;
      return q;
     });
     const r=await api('/exams',{method:'POST',body:JSON.stringify({title:form.elements.title.value,instructions:form.elements.instructions.value,durationMinutes:form.elements.durationMinutes.value===""?null:Number(form.elements.durationMinutes.value),antiCheat:form.elements.antiCheat.checked,studentIds:[...form.querySelectorAll('[name="studentIds"]:checked')].map(v=>Number(v.value)),questions})});
     await list();await viewTeacher(r.id);
    });
   };
  }catch(e){message(status,e.message);}
 }
 function questionSummary(q,i,keys=false){
  return '<h4>'+(i+1)+'. '+esc(q.prompt)+' <small>('+q.marks+' marks · '+esc(examTypes[q.type])+')</small></h4>'+(q.requiresTeacher?'<p>Marking pending mpaka mwalimu asahihishe.</p>':'')+(keys?'<p class="exam-key">Mwongozo: '+esc(q.type==='choice'?q.options[q.correct]:q.type==='true_false'?String(q.correct):q.type==='blank'?q.accepted.join(' / '):q.type==='matching'?q.left.map((l,j)=>l+' → '+q.options[q.correct[j]]).join('; '):q.rubric)+'</p>':'');
 }
 async function viewTeacher(eid){
  const st=heading('Mtihani');
  try{
   const d=await api('/exams/'+eid),e=d.exam;
   detail.innerHTML='<h3>'+esc(e.title)+'</h3><p>'+esc(examState(e.state))+' · Jumla '+d.maxMarks+' marks · '+(e.duration_minutes?e.duration_minutes+' dakika':'Bila muda')+' · Anti-cheat '+(e.anti_cheat?'ON':'OFF')+'</p><p class="report-text">'+esc(e.instructions)+'</p>'+(e.state==='draft'?'<p>Hakiki maswali na majibu kabla ya kuchapisha. Mtihani uliochapishwa hautabadilishwa.</p><button class="publish-exam">Chapisha kwa watoto</button>':'')+'<details><summary>Maswali na mwongozo wa majibu</summary>'+e.questions.map((q,i)=>questionSummary(q,i,true)).join('')+'</details><h4>Majibu ya watoto</h4>'+d.students.map((s,i)=>'<div class="exam-student-row">'+esc(s.name)+' · '+esc(examState(s.state))+(s.submission_id&&s.state!=='draft'?' <button class="alt mark-submission" data-id="'+s.submission_id+'">Sahihisha / angalia matokeo</button>':'')+'</div>').join('')+'<p class="exam-status" role="status"></p><div class="exam-marking"></div>';
   const status=detail.querySelector('.exam-status'),publish=detail.querySelector('.publish-exam');
   if(publish)publish.onclick=()=>action(publish,status,async()=>{await api('/exams/'+eid+'/publish',{method:'POST'});await list();await viewTeacher(eid);});
   detail.querySelectorAll('.mark-submission').forEach(b=>b.onclick=()=>review(b.dataset.id,eid));
  }catch(e){message(st,e.message);}
 }
 function answerHtml(q,a){
  if(q.type==='photo')return (a?.image&&safePhoto(a.image)?'<img class="exam-answer-photo" src="'+a.image+'" alt="Picha ya jibu">':'<p>Hakuna picha.</p>')+'<p class="report-text">'+esc(a?.text||'')+'</p>';
  return '<p class="report-text">Jibu: '+esc(q.type==='choice'?q.options[a]??'—':q.type==='matching'?q.left.map((l,i)=>l+' → '+(q.options[a?.[i]]??'—')).join('\n'):typeof a==='boolean'?String(a):a||'—')+'</p>';
 }
 async function review(sid,eid){
  const host=detail.querySelector('.exam-marking');host.textContent='Inapakia majibu…';
  try{
   const d=await api('/exam-submissions/'+sid),s=d.submission,locked=s.state==='released';
   host.innerHTML='<h3>Majibu: '+esc(s.student_name)+'</h3><p>'+esc(examState(s.state))+' · Jumla '+d.maxMarks+' marks</p><form class="exam-mark-form">'+s.questions.map((q,i)=>{const m=s.marking.find(m=>m.questionId===q.id);return '<fieldset class="exam-mark-question" data-q="'+q.id+'">'+questionSummary(q,i,true)+answerHtml(q,s.answers[q.id])+'<p>'+esc(m.status==='pending'?'Marking pending':m.status==='auto'?'Automatic marking':m.status==='ai'?'AI marks · hakiki kabla ya kutuma':'Mwalimu')+'</p>'+(m.transcription?'<p>AI ilisoma: '+esc(m.transcription)+'</p>':'')+(m.contextIds?.length?'<p>Rejea za daily activity: '+m.contextIds.map(v=>esc(v)).join(', ')+'</p>':'')+'<label>Marks (acha tupu kama pending)<input class="mark-score" type="number" step="0.01" min="0" max="'+q.marks+'" value="'+(m.score===null?'':m.score)+'" '+(locked?'disabled':'')+'></label><label>Maoni<textarea class="mark-feedback" maxlength="3000" '+(locked?'disabled':'')+'>'+esc(m.feedback||'')+'</textarea></label>'+(!locked&&q.type==='photo'&&!q.requiresTeacher&&m.status==='pending'?'<button type="button" class="alt analyse-answer" data-q="'+q.id+'" '+(!d.aiEnabled?'disabled':'')+'>Chambua picha kwa AI</button>':'')+'</fieldset>';}).join('')+'<label>Maoni ya mwalimu kwa mtihani<textarea name="feedback" maxlength="5000" '+(locked?'disabled':'')+'>'+esc(s.teacher_feedback)+'</textarea></label>'+(locked?'<p>Matokeo yametumwa kwa mzazi.</p>':'<p>AI ikitumika, picha na maandishi ya jibu, swali, mwongozo na daily activities 10 za hivi karibuni za mtoto huyu hutumwa OpenAI kwa analysis. Matokeo hutumwa kwa mzazi baada ya uhakiki wako.</p>'+(!d.aiEnabled?'<p>AI haijaunganishwa. Weka marks mwenyewe au acha marking pending.</p>':'')+'<button type="submit">Hifadhi marking</button><button type="button" class="release-results">Tuma matokeo kwa mzazi</button>')+'<p class="exam-status" role="status"></p></form>';
   const evidence=document.createElement('div');evidence.className='exam-integrity';evidence.innerHTML='<h4>Rekodi za mtihani</h4><p>'+(s.timed_out?'Muda uliisha; majibu yaliyohifadhiwa yalikusanywa automatic.':'')+'</p><p>Matukio ya anti-cheat: '+(s.integrity_events||[]).length+'. Hizi ni ishara za kuhakiki, si uthibitisho wa udanganyifu.</p><details><summary>Angalia matukio</summary>'+ (s.integrity_events||[]).map(v=>'<p>'+esc(v.type)+' · '+esc(new Date(v.at).toLocaleString())+'</p>').join('')+'</details>';host.prepend(evidence);
   if(locked)return;
   const form=host.querySelector('form'),status=form.querySelector('.exam-status');
   function payload(release=false){return {release,feedback:form.elements.feedback.value,marking:[...form.querySelectorAll('.exam-mark-question')].map(box=>({questionId:box.dataset.q,score:box.querySelector('.mark-score').value===''?null:Number(box.querySelector('.mark-score').value),feedback:box.querySelector('.mark-feedback').value}))};}
   async function save(release){await api('/exam-submissions/'+sid+'/mark',{method:'POST',body:JSON.stringify(payload(release))});}
   form.onsubmit=e=>{e.preventDefault();action(form.querySelector('[type="submit"]'),status,async()=>{await save(false);message(status,'Marking imehifadhiwa.');});};
   form.querySelector('.release-results').onclick=e=>action(e.target,status,async()=>{if(!form.reportValidity())return;await save(true);await viewTeacher(eid);await review(sid,eid);await list();});
   form.querySelectorAll('.analyse-answer').forEach(b=>b.onclick=()=>action(b,status,async()=>{if(!form.reportValidity())return;await save(false);message(status,'AI inachambua picha…');await api('/exam-submissions/'+sid+'/analyse',{method:'POST',body:JSON.stringify({questionId:b.dataset.q})});await review(sid,eid);}));
  }catch(e){host.textContent=e.message;}
 }
 async function viewParent(eid,studentId){
  const st=heading('Mtihani wa mtoto');
  try{
   const d=await api('/parent/exams/'+eid+'/students/'+studentId),e=d.exam,s=d.submission,locked=s&&s.state!=='draft',released=s?.state==='released',as=s?.answers||{};
   if((e.durationMinutes||e.antiCheat)&&!s?.started_at){
    detail.innerHTML='<h3>'+esc(e.title)+'</h3><p>'+e.questionCount+' maswali · '+e.durationMinutes+' dakika</p><p class="report-text">'+esc(e.instructions)+'</p><p>Muda unaanza ukibonyeza Anza mtihani. Ku-refresh au kutoka kwenye ukurasa hakuanzi muda upya. Majibu yaliyohifadhiwa yatakusanywa automatic muda ukiisha.</p>'+(e.antiCheat?'<p>Anti-cheat imewashwa: kutoka kwenye tab/kubadili window kunarekodiwa, copy/paste inazuiwa na maswali/chaguo yanachanganywa. Hakuna kamera au kurekodi screen.</p>':'')+'<button class="start-exam">Anza mtihani</button><p class="exam-status" role="status"></p>';
    const b=detail.querySelector('.start-exam');b.onclick=()=>action(b,detail.querySelector('.exam-status'),async()=>{await api('/parent/exams/'+eid+'/students/'+studentId+'/start',{method:'POST'});await viewParent(eid,studentId);});return;
   }
   detail.innerHTML='<h3>'+esc(e.title)+'</h3><p>Jumla '+d.maxMarks+' marks · '+esc(examState(s?.state))+'</p><p class="report-text">'+esc(e.instructions)+'</p>'+(released?'<h3>Marks: '+Math.round(s.score*100)/100+' / '+d.maxMarks+'</h3><p class="report-text">'+esc(s.teacher_feedback)+'</p>':'')+'<form class="exam-answer-form">'+e.questions.map((q,i)=>{
    const a=as[q.id];let input='';
    if(locked)input=answerHtml(q,a);
    else if(q.type==='choice'||q.type==='true_false'){
     const opts=q.type==='choice'?(q.choiceOrder||q.options.map((_,i)=>i)).map(j=>({v:q.options[j],j})):[{v:'True',j:0},{v:'False',j:1}];input=opts.map(({v,j})=>'<label class="exam-radio"><input type="radio" name="q'+q.id+'" value="'+j+'" '+((q.type==='choice'?a===j:typeof a==='boolean'&&a===(j===0))?'checked':'')+'> '+esc(v)+'</label>').join('');
    }else if(q.type==='matching')input=q.left.map((l,j)=>'<label>'+esc(l)+'<select name="q'+q.id+'_'+j+'"><option value="">Chagua jibu</option>'+q.options.map((o,k)=>'<option value="'+k+'" '+(a?.[j]===k?'selected':'')+'>'+esc(o)+'</option>').join('')+'</select></label>').join('');
    else if(q.type==='photo')input='<label>Piga / pakia picha ya jibu (hadi 2 MB)<input name="image'+q.id+'" type="file" accept="image/jpeg,image/png,image/webp" capture="environment"></label>'+(a?.image&&safePhoto(a.image)?'<p>Picha iliyohifadhiwa:</p><img class="exam-answer-photo" src="'+a.image+'" alt="Picha iliyohifadhiwa"><label><input type="checkbox" name="remove'+q.id+'"> Ondoa picha hii</label>':'')+'<label>Maelezo ya jibu<textarea name="q'+q.id+'" maxlength="5000">'+esc(a?.text||'')+'</textarea></label>';
    else input='<label>Jibu lako<textarea name="q'+q.id+'" maxlength="5000" rows="'+(q.type==='blank'?'1':'4')+'">'+esc(a||'')+'</textarea></label>';
    const m=released?s.marking.find(m=>m.questionId===q.id):null;
    return '<fieldset>'+questionSummary(q,i,released)+input+(m?'<p><b>Marks: '+m.score+' / '+q.marks+'</b></p><p class="report-text">'+esc(m.feedback)+'</p>':'')+'</fieldset>';
   }).join('')+(locked?'<p>'+(released?'Matokeo yamehakikiwa na mwalimu.':'Mtihani umekusanywa. Majibu yanasubiri uhakiki na matokeo ya mwalimu.')+'</p>':'<button type="button" class="save-answers">Hifadhi rasimu ya majibu</button><button type="submit">Kusanya majibu</button>')+'<p class="exam-status" role="status"></p></form>';
   if(locked)return;
   const form=detail.querySelector('form'),status=form.querySelector('.exam-status');
   async function collect(){
    const result={};for(const q of e.questions){
     if(q.type==='choice'||q.type==='true_false'){const radio=form.querySelector('[name="q'+q.id+'"]:checked');result[q.id]=radio?(q.type==='choice'?Number(radio.value):radio.value==='0'):'';}
     else if(q.type==='matching')result[q.id]=q.left.map((_,i)=>{const v=form.elements['q'+q.id+'_'+i].value;return v===''?'':Number(v);});
     else if(q.type==='photo'){
      const f=form.elements['image'+q.id].files[0];let image=form.elements['remove'+q.id]?.checked?null:as[q.id]?.image||null;
      if(f){if(!['image/jpeg','image/png','image/webp'].includes(f.type))throw Error('Picha iwe JPEG, PNG au WebP.');if(f.size>15*1024*1024)throw Error('Picha ni kubwa mno. Chagua picha ndogo.');const prepared=await prepareFile(f);image='data:'+prepared.type+';base64,'+prepared.data;}
      result[q.id]={text:form.elements['q'+q.id].value,image};
     }else result[q.id]=form.elements['q'+q.id].value;
    }return result;
   }
   let saving=false,stopped=false,debounce,ticker;
   const serverAt=Date.parse(d.serverNow),perfAt=performance.now();
   const remaining=()=>s?.expires_at?Math.max(0,Date.parse(s.expires_at)-(serverAt+performance.now()-perfAt)):Infinity;
   const timer=document.createElement('div');timer.className='exam-timer';timer.setAttribute('role','timer');timer.setAttribute('aria-label','Muda uliobaki');form.prepend(timer);
   const warning=document.createElement('p');warning.className='exam-integrity-warning';warning.setAttribute('role','status');form.prepend(warning);
   async function event(type){if(stopped||!form.isConnected||!e.antiCheat)return;warning.textContent='Anti-cheat: tukio limerekodiwa kwa mwalimu. Endelea kujibu hapa.';try{await api('/parent/exams/'+eid+'/students/'+studentId+'/integrity',{method:'POST',body:JSON.stringify({type})});}catch{warning.textContent='Tukio halijatumwa; hakikisha una intaneti.';}}
   const hidden=()=>{if(document.hidden)event('tab_hidden');};const blurred=()=>event('window_blur');
   const clipboard=ev=>{ev.preventDefault();event(ev.type==='paste'?'paste_blocked':ev.type==='copy'||ev.type==='cut'?'copy_blocked':'context_menu');};
   if(e.antiCheat){document.addEventListener('visibilitychange',hidden);window.addEventListener('blur',blurred);for(const t of ['copy','cut','paste','contextmenu'])form.addEventListener(t,clipboard);warning.textContent='Anti-cheat imewashwa. Kubadili tab/window kunarekodiwa; copy/paste imezuiwa.';}
   const changed=()=>{clearTimeout(debounce);debounce=setTimeout(()=>send(false,true),700);};
   form.addEventListener('input',changed);form.addEventListener('change',changed);
   stopExamAttempt=()=>{stopped=true;clearTimeout(debounce);clearInterval(ticker);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('blur',blurred);form.removeEventListener('input',changed);form.removeEventListener('change',changed);for(const t of ['copy','cut','paste','contextmenu'])form.removeEventListener(t,clipboard);};
   async function tick(){if(!form.isConnected||user?.role!=='parent'){stopExamAttempt();return;}const left=remaining();if(left===Infinity){timer.textContent='Bila muda';return;}const seconds=Math.ceil(left/1000);timer.textContent='Muda uliobaki: '+String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');if(left<=0){form.querySelectorAll('input,textarea,select').forEach(n=>n.disabled=true);if(!saving){saving=true;try{const r=await api('/parent/exams/'+eid+'/students/'+studentId+'/timeout',{method:'POST'});if(r.state!=='draft'){await list();await viewParent(eid,studentId);message(detail.querySelector('.exam-status'),'Muda umeisha. Majibu yaliyohifadhiwa yamekusanywa automatic.');}}catch{message(status,'Muda umeisha. Inasubiri mtandao ili kuthibitisha majibu yaliyokusanywa.');}finally{saving=false;}}}}
   ticker=setInterval(tick,500);tick();
   async function send(final,automatic=false){
    if(stopped)return;if(saving){if(automatic&&!final)debounce=setTimeout(()=>send(false,true),700);return;}if(final&&!automatic&&!confirm('Kusanya mtihani sasa? Baada ya kukusanya huwezi kubadilisha majibu.'))return;
    saving=true;const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
    try{message(status,'Inahifadhi majibu…');const answers=await collect();const saved=await api('/parent/exams/'+eid+'/students/'+studentId+'/save',{method:'POST',body:JSON.stringify({answers,submit:final})});if(automatic&&!final&&saved.state==='draft'){message(status,'Rasimu imehifadhiwa automatic.');return;}await list();await viewParent(eid,studentId);message(detail.querySelector('.exam-status'),saved.timedOut?'Muda umeisha. Majibu yaliyohifadhiwa yamekusanywa automatic.':final?'Majibu yamekusanywa.':'Rasimu imehifadhiwa. Unaweza kuendelea baadaye.');}
    catch(err){if(automatic&&!final&&!stopped)debounce=setTimeout(()=>send(false,true),3000);message(status,remaining()<=0?'Muda umeisha. Inajaribu kuunganisha ili kuthibitisha majibu yaliyokusanywa.':err.message);}finally{saving=false;buttons.forEach(b=>b.disabled=false);}
   }
   form.querySelector('.save-answers').onclick=()=>send(false);form.onsubmit=ev=>{ev.preventDefault();send(true);};
  }catch(e){message(st,e.message);}
 }
 await list();
}
