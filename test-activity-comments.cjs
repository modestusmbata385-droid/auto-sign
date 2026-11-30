const {test}=require('node:test');const assert=require('node:assert/strict');const {PGlite}=require('@electric-sql/pglite');const {createApplication}=require('./server');
test('existing activities and weekly reports support authorized comments',async t=>{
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


for(const kind of ['daily','weekly']){
 assert.equal((await api('/activities',{studentId:student.id,kind,title:'Learning',description:'Reading',day:'2026-11-23',files:[]},teacher)).status,201);
 const a=(await api('/activities',undefined,teacher)).data.activities[0];assert.equal(a.kind,kind);
 assert.equal((await api('/activities/'+a.id+'/comments',{body:'Asante'},parent)).status,201);
 assert.equal((await api('/activities/'+a.id+'/comments',{body:'Karibu'},teacher)).status,201);
 assert.equal((await api('/activities/'+a.id+'/comments',{body:'No'},stranger)).status,404);
 for(const body of ['', '   ', 'x'.repeat(2001),42])assert.equal((await api('/activities/'+a.id+'/comments',{body},parent)).status,400);
 const listed=(await api('/parent/activities',undefined,parent)).data.activities.find(x=>x.id===a.id);
 assert.equal(listed.comments.length,2);assert.equal(listed.comments[0].author_name,'Parent');assert.equal(listed.comments[0].body,'Asante');
}
assert.equal((await api('/parent/activities',undefined,stranger)).data.activities.length,0);
assert.equal((await api('/activities/1/comments',{body:'No'})).status,401);
assert.equal((await api('/activities/2147483648/comments',{body:'No'},parent)).status,404);
assert.equal((await api('/activities',{studentId:student.id,kind:'bad',title:'Bad'},teacher)).status,400);
assert.equal((await api('/activities',{studentId:student.id,day:'2026-02-30',title:'Bad'},teacher)).status,400);
await instance.initialize();assert.equal((await api('/parent/activities',undefined,parent)).data.activities[0].comments.length,2);
});