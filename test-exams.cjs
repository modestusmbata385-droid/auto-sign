const {test}=require('node:test');const assert=require('node:assert/strict');const {PGlite}=require('@electric-sql/pglite');const {createApplication}=require('./server');const grading=require('./exam-marking');const {createAnalyser}=require('./exam-ai');
test('exam flow isolates children, hides keys, auto marks, preserves pending, and releases teacher results',async t=>{
  const pg=new PGlite();
  await pg.exec('SET search_path=autosign,public');
  const db={async query(sql,args=[]){
    if(!args.length && sql.includes(';')) {const results=await pg.exec(sql);return {...results.at(-1),rowCount:results.at(-1)?.affectedRows||0};}
    const r=await pg.query(sql,args);return {...r,rowCount:r.affectedRows||r.rows.length};
  },async connect(){return {query:this.query.bind(this),release(){}};}};
  const config={JWT_SECRET:'integration-test-only',CLICKPESA_CLIENT_ID:'test-client',CLICKPESA_API_KEY:'test-key',CLICKPESA_CHECKSUM_KEY:'test-checksum',CLICKPESA_COLLECTION_ENABLED:'true',CLICKPESA_PAYOUT_ENABLED:'true',CLICKPESA_PAYOUT_FEE_MODE:'parent',CLICKPESA_RECIPIENT_PHONE:'255781234567',CLICKPESA_RECIPIENT_NAME:'TEST RECIPIENT'};
  const instance=createApplication(db,config);
  await instance.initialize();
  const server=instance.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await pg.close();});
  const base='http://127.0.0.1:'+server.address().port;
  async function api(path,body,token){const r=await fetch(base+'/api'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()};}
  const teacher=(await api('/register',{name:'Teacher',email:'teacher@example.test',password:'testing123',role:'teacher'})).data.token;
  const parent=(await api('/register',{name:'Parent',email:'parent@example.test',password:'testing123',role:'parent'})).data.token;
  const stranger=(await api('/register',{name:'Other',email:'other@example.test',password:'testing123',role:'parent'})).data.token;
  assert.ok(teacher);assert.ok(parent);
  const student=(await api('/students',{name:'Child',school:'School'},teacher)).data;
  assert.equal((await api('/claim-students',{codes:[student.code]},parent)).status,200);



 const otherTeacher=(await api('/register',{name:'Other teacher',email:'other-teacher@example.test',password:'testing123',role:'teacher'})).data.token;
 const qs=[{type:'choice',prompt:'2+2?',marks:2,options:['3','4'],correct:1},{type:'true_false',prompt:'Earth is round',marks:1,correct:true},{type:'blank',prompt:'Capital ____',marks:2,accepted:['Dodoma']},{type:'matching',prompt:'Match',marks:4,pairs:[{left:'One',right:'Moja'},{left:'Two',right:'Mbili'}]},{type:'photo',prompt:'Write',marks:3,rubric:'Legible word'},{type:'manual',prompt:'Read aloud',marks:3,rubric:'Teacher listens'}];
 const created=await api('/exams',{title:'Practice',instructions:'Do your best',studentIds:[student.id],questions:qs},teacher);assert.equal(created.status,201);const eid=created.data.id;
 assert.equal((await api('/exams/'+eid,undefined,otherTeacher)).status,404);
 assert.equal((await api('/exams',{title:'Bad',studentIds:[student.id],questions:qs},otherTeacher)).status,403);
 assert.equal((await api('/parent/exams',undefined,parent)).data.exams.length,0);
 assert.equal((await api('/parent/exams/'+eid+'/students/'+student.id,undefined,parent)).status,404);
 assert.equal((await api('/exams/'+eid+'/publish',{},teacher)).status,200);
 assert.equal((await api('/parent/exams',undefined,parent)).data.exams.length,1);
 assert.equal((await api('/parent/exams',undefined,stranger)).data.exams.length,0);
 const path='/parent/exams/'+eid+'/students/'+student.id;
 const studentView=(await api(path,undefined,parent)).data;const pub=studentView.exam.questions;
 for(const qu of pub){assert.equal(qu.correct,undefined);assert.equal(qu.accepted,undefined);assert.equal(qu.rubric,undefined);}
 const key=(await api('/exams/'+eid,undefined,teacher)).data.exam.questions;
 const answers={'1':1,'2':true,'3':'  DODOMA  ','4':[key[3].correct[0],''],'5':{text:'Written work',image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jVuoAAAAASUVORK5CYII='},'6':'Read aloud'};
 assert.equal((await api(path+'/save',{answers},stranger)).status,404);
 assert.equal((await api(path+'/save',{answers},parent)).status,200);
 assert.equal((await api(path,undefined,parent)).data.submission.answers['3'],'  DODOMA  ');
 const sid=(await api(path,undefined,parent)).data.submission.id;
 assert.equal((await api('/exam-submissions/'+sid,undefined,teacher)).status,409);
 assert.equal((await api(path+'/save',{answers,submit:true,marking:[{score:999}]},parent)).status,200);
 assert.equal((await api(path+'/save',{answers,submit:true},parent)).status,409);
 assert.equal((await api('/exam-submissions/'+sid,undefined,otherTeacher)).status,404);
 const submitted=(await api(path,undefined,parent)).data.submission;assert.equal(submitted.marking,undefined);assert.equal(submitted.score,undefined);
 assert.match((await api('/exam-submissions/'+sid,undefined,teacher)).data.submission.answers['5'].image,/^data:image\/png/);
 const marked=(await api('/exam-submissions/'+sid,undefined,teacher)).data.submission;
 assert.deepEqual(marked.marking.map(m=>m.score),[2,1,2,2,null,null]);
 const endpoint='/exam-submissions/'+sid+'/mark';
 assert.equal((await api(endpoint,{marking:marked.marking,release:true},teacher)).status,409);
 assert.equal((await api('/exam-submissions/'+sid+'/analyse',{questionId:'5'},teacher)).status,503);
 assert.equal((await api('/exam-submissions/'+sid+'/analyse',{questionId:'6'},teacher)).status,400);
 const marks=marked.marking.map(m=>({...m,score:m.score??2}));
 assert.equal((await api(endpoint,{marking:marks.map(m=>({...m,score:1000}))},teacher)).status,400);
 assert.equal((await api(endpoint,{marking:marks},parent)).status,403);
 assert.equal((await api(endpoint,{marking:marks,feedback:'Well done',release:true},teacher)).status,200);
 const released=(await api(path,undefined,parent)).data;assert.equal(released.submission.score,11);assert.equal(released.submission.state,'released');assert.equal(released.submission.teacher_feedback,'Well done');assert.equal(released.exam.questions[0].correct,1);
 assert.equal((await api(endpoint,{marking:marks},teacher)).status,409);
 await instance.initialize();assert.equal((await api(path,undefined,parent)).data.submission.score,11);
});
test('question validation and exact automatic marking reject malformed answers',()=>{
 assert.throws(()=>grading.questions([]));assert.throws(()=>grading.questions([{type:'choice',prompt:'A',marks:1,options:['a','a'],correct:0}]));
 const qs=grading.questions([{type:'true_false',prompt:'A',marks:1,correct:false},{type:'blank',prompt:'B',marks:1,accepted:['cat']},{type:'choice',prompt:'C',marks:1,options:['a','b'],correct:0,requiresTeacher:true}]);
 const answers=grading.answers(qs,{'1':false,'2':' CAT ','3':0});assert.deepEqual(grading.mark(qs,answers).map(m=>m.score),[1,1,null]);
 assert.throws(()=>grading.answers(qs,{'1':'false'}));assert.throws(()=>grading.answers(qs,{'3':8}));assert.equal(grading.validPhoto('data:image/png;base64,YmFk'),false);
});
test('AI image analysis uses constrained output, private scoped context, and pending on uncertainty',async()=>{
 let request;const config={EXAM_AI_ENABLED:'true',OPENAI_API_KEY:'test-only',OPENAI_EXAM_MODEL:'test-model'};
 const model=payload=>createAnalyser(config,async(url,opts)=>{request=JSON.parse(opts.body);return {ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(payload)}]}]})};});
 const args={question:{id:'1',prompt:'Write cat',rubric:'cat',marks:2},answer:{image:'data:image/png;base64,aGVsbG8=',text:''},context:[{id:5,title:'Words',description:'cat'}]};
 const good={score:2,confidence:0.98,needs_teacher:false,feedback:'Sahihi',transcription:'cat'};
 const r=await model(good).analyse(args);assert.equal(r.status,'ai');assert.equal(r.score,2);assert.deepEqual(r.contextIds,[5]);assert.equal(request.store,false);assert.equal(request.text.format.strict,true);assert.equal(request.input[0].content[1].type,'input_image');
 assert.equal((await model({...good,confidence:0.5}).analyse(args)).score,null);
 assert.equal((await model({...good,needs_teacher:true}).analyse(args)).status,'pending');
 await assert.rejects(()=>model({...good,score:9}).analyse(args));
 assert.equal(createAnalyser({}).ready(),false);await assert.rejects(()=>model(good).analyse({...args,question:{...args.question,requiresTeacher:true}}));
});

test('malformed photos, blank keys and teacher-presence overrides are handled safely',()=>{
 assert.equal(grading.validPhoto('data:image/png;base64,aGVsbG8='),false);
 assert.equal(grading.validPhoto('data:image/svg+xml;base64,aGVsbG8='),false);
 assert.throws(()=>grading.questions([{type:'choice',prompt:'x',marks:1,options:['A',' a '],correct:0}]));
 const qs=grading.questions([{type:'true_false',prompt:'x',marks:2,correct:true,requiresTeacher:true}]);
 assert.equal(grading.mark(qs,grading.answers(qs,{'1':true}))[0].score,null);
 assert.throws(()=>grading.answers(grading.questions([{type:'photo',prompt:'x',marks:1,rubric:'x'}]),{'1':{image:'https://example.com/test.png'}}));
});
