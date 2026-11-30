const {test}=require('node:test');const assert=require('node:assert/strict');const {PGlite}=require('@electric-sql/pglite');const {createApplication}=require('./server');
test('server deadlines survive reloads and submit only saved answers; integrity is scoped',async t=>{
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




 const qs=[{type:'choice',prompt:'One?',marks:2,options:['1','2'],correct:0},{type:'blank',prompt:'Word?',marks:1,accepted:['yes']}];
 for(const durationMinutes of [0,241,1.5,'60'])assert.equal((await api('/exams',{title:'Bad',studentIds:[student.id],questions:qs,durationMinutes},teacher)).status,400);
 const made=await api('/exams',{title:'Timed',studentIds:[student.id],questions:qs,durationMinutes:30,antiCheat:true},teacher);assert.equal(made.status,201);const eid=made.data.id;
 await api('/exams/'+eid+'/publish',{},teacher);const endpoint='/parent/exams/'+eid+'/students/'+student.id;
 let data=(await api(endpoint,undefined,parent)).data;assert.equal(data.exam.durationMinutes,30);assert.equal(data.exam.antiCheat,true);assert.equal(data.exam.questions.length,0);
 assert.equal((await api(endpoint+'/save',{answers:{'1':0}},parent)).status,409);
 assert.equal((await api(endpoint+'/start',{},stranger)).status,404);
 assert.equal((await api(endpoint+'/start',{},parent)).status,200);
 data=(await api(endpoint,undefined,parent)).data;assert.equal(data.exam.questions.length,2);const expires=data.submission.expires_at,sid=data.submission.id;
 assert.ok(Date.parse(expires)>Date.now());assert.ok(data.exam.questions.find(q=>q.type==='choice').choiceOrder);assert.equal(data.exam.questions[0].correct,undefined);
 await api(endpoint+'/start',{},parent);assert.equal((await api(endpoint,undefined,parent)).data.submission.expires_at,expires);
 assert.equal((await api(endpoint+'/timeout',{},parent)).data.state,'draft');
 assert.equal((await api(endpoint+'/integrity',{type:'tab_hidden'},stranger)).status,404);
 assert.equal((await api(endpoint+'/integrity',{type:'unknown'},parent)).status,400);
 assert.equal((await api(endpoint+'/integrity',{type:'tab_hidden',clipboard:'secret'},parent)).status,200);
 let events=(await db.query('SELECT integrity_events FROM exam_submissions WHERE id=$1',[sid])).rows[0].integrity_events;assert.equal(events.length,1);assert.equal(events[0].type,'tab_hidden');assert.equal(events[0].clipboard,undefined);
 await api(endpoint+'/save',{answers:{'1':0,'2':'no'}},parent);
 await db.query("UPDATE exam_submissions SET expires_at=NOW()-INTERVAL '1 second' WHERE id=$1",[sid]);
 // A late answer cannot replace saved work or add time.
 assert.equal((await api(endpoint+'/save',{answers:{'1':1,'2':'yes'},submit:true},parent)).data.timedOut,true);
 const result=(await api('/exam-submissions/'+sid,undefined,teacher)).data.submission;assert.equal(result.state,'submitted');assert.equal(result.timed_out,true);assert.deepEqual(result.marking.map(m=>m.score),[2,0]);assert.equal(result.integrity_events.length,1);
 assert.equal((await api(endpoint,undefined,parent)).data.submission.marking,undefined);
 const before=(await db.query('SELECT answers FROM exam_submissions WHERE id=$1',[sid])).rows[0].answers;
 await api(endpoint+'/save',{answers:{'1':1},submit:true},parent);assert.deepEqual((await db.query('SELECT answers FROM exam_submissions WHERE id=$1',[sid])).rows[0].answers,before);
 // Expiry is also enforced when only the teacher returns, even if the child closed the browser.
 const other=(await api('/exams',{title:'Closed browser',studentIds:[student.id],questions:qs,durationMinutes:1},teacher)).data.id;await api('/exams/'+other+'/publish',{},teacher);
 const ep='/parent/exams/'+other+'/students/'+student.id;await api(ep+'/start',{},parent);await db.query("UPDATE exam_submissions SET expires_at=NOW()-INTERVAL '1 second' WHERE exam_id=$1",[other]);
 const students=(await api('/exams/'+other,undefined,teacher)).data.students;assert.equal(students[0].state,'submitted');
});