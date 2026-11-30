const grading=require('./exam-marking');
const {createAnalyser}=require('./exam-ai');
const schema=`
CREATE TABLE IF NOT EXISTS exams(
 id SERIAL PRIMARY KEY,teacher_id INT NOT NULL REFERENCES users(id),title TEXT NOT NULL,
 instructions TEXT NOT NULL DEFAULT '',questions JSONB NOT NULL,
 state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','published')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),published_at TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS exam_students(
 exam_id INT REFERENCES exams(id) ON DELETE CASCADE,student_id INT REFERENCES students(id) ON DELETE CASCADE,
 PRIMARY KEY(exam_id,student_id));
CREATE TABLE IF NOT EXISTS exam_submissions(
 id SERIAL PRIMARY KEY,exam_id INT NOT NULL REFERENCES exams(id),student_id INT NOT NULL REFERENCES students(id),
 answers JSONB NOT NULL DEFAULT '{}'::jsonb,marking JSONB NOT NULL DEFAULT '[]'::jsonb,
 state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','submitted','released')),
 submitted_by INT REFERENCES users(id),submitted_at TIMESTAMPTZ,released_at TIMESTAMPTZ,
 teacher_feedback TEXT NOT NULL DEFAULT '',revision INT NOT NULL DEFAULT 0,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),UNIQUE(exam_id,student_id));
CREATE INDEX IF NOT EXISTS exam_students_student_idx ON exam_students(student_id,exam_id);
CREATE INDEX IF NOT EXISTS exam_submissions_teacher_idx ON exam_submissions(exam_id,state);
ALTER TABLE exams ADD COLUMN IF NOT EXISTS duration_minutes INT CHECK(duration_minutes BETWEEN 1 AND 240);
ALTER TABLE exams ADD COLUMN IF NOT EXISTS anti_cheat BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE exam_submissions ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;
ALTER TABLE exam_submissions ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
ALTER TABLE exam_submissions ADD COLUMN IF NOT EXISTS timed_out BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE exam_submissions ADD COLUMN IF NOT EXISTS integrity_events JSONB NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS exam_expiry_idx ON exam_submissions(expires_at) WHERE state='draft';
`;
const fail=(status,message)=>{const e=Error(message);e.status=status;throw e;};
const id=v=>/^\d+$/.test(String(v))&&Number(v)>0&&Number(v)<=2147483647?Number(v):fail(400,'ID si sahihi.');
const total=qs=>qs.reduce((n,q)=>n+q.marks,0);
function installExams({app,db,q,auth,config,analyser=createAnalyser(config)}){
 const route=(path,roles,fn,method='post')=>app[method](path,auth(...roles),async(req,res)=>{
  try{await fn(req,res)}catch(e){if(e.status)return res.status(e.status).json({error:e.message});throw e;}
 });
 async function tx(fn){const c=await db.connect();try{await c.query('BEGIN');const r=await fn(async(s,p=[])=>(await c.query(s,p)).rows);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
 async function expire(query=q,examId=null){
  // A server clock and row locks protect deadlines even when the browser is closed.
  const due=await query(`SELECT s.id,s.answers,e.questions FROM exam_submissions s JOIN exams e ON e.id=s.exam_id WHERE s.state='draft' AND s.expires_at<=clock_timestamp() AND ($1::int IS NULL OR s.exam_id=$1) FOR UPDATE OF s SKIP LOCKED`,[examId]);
  for(const s of due){const as=grading.answers(s.questions,s.answers);await query("UPDATE exam_submissions SET answers=$1::jsonb,marking=$2::jsonb,state='submitted',submitted_at=expires_at,timed_out=true,revision=revision+1,updated_at=NOW() WHERE id=$3 AND state='draft'",[JSON.stringify(as),JSON.stringify(grading.mark(s.questions,as)),s.id]);}
 }
 const expireAll=()=>tx(query=>expire(query));
 async function teacherExam(eid,uid,query=q){const e=(await query('SELECT * FROM exams WHERE id=$1 AND teacher_id=$2',[id(eid),uid]))[0];if(!e)fail(404,'Mtihani haujapatikana.');return e;}
 async function parentExam(eid,sid,uid,query=q){const e=(await query(`SELECT e.* FROM exams e JOIN exam_students es ON es.exam_id=e.id JOIN parent_student_access p ON p.student_id=es.student_id WHERE e.id=$1 AND es.student_id=$2 AND p.parent_id=$3 AND e.state='published'`,[id(eid),id(sid),uid]))[0];if(!e)fail(404,'Mtihani haujapatikana kwa mtoto huyu.');return e;}
 async function submission(subid,uid,query=q,lock=false){const s=(await query(`SELECT s.*,e.questions,e.teacher_id,e.title,st.name student_name FROM exam_submissions s JOIN exams e ON e.id=s.exam_id JOIN students st ON st.id=s.student_id WHERE s.id=$1 AND e.teacher_id=$2${lock?' FOR UPDATE OF s':''}`,[id(subid),uid]))[0];if(!s)fail(404,'Majibu hayajapatikana.');return s;}
 function ordered(qs,e,sid,released){
  const visible=grading.publicQuestions(qs,released);if(!e.anti_cheat)return visible;
  const rank=v=>require('crypto').createHmac('sha256',config.JWT_SECRET||'exam-order').update(e.id+':'+sid+':'+v).digest('hex');
  visible.sort((a,b)=>rank(a.id).localeCompare(rank(b.id)));
  for(const qu of visible)if(qu.type==='choice')qu.choiceOrder=qu.options.map((_,i)=>i).sort((a,b)=>rank(qu.id+':'+a).localeCompare(rank(qu.id+':'+b)));
  return visible;
 }
 const safeSubmission=(s,released)=>!s?null:{id:s.id,state:s.state,answers:s.answers,started_at:s.started_at,expires_at:s.expires_at,timed_out:s.timed_out,submitted_at:s.submitted_at,released_at:s.released_at,...(released?{marking:s.marking,teacher_feedback:s.teacher_feedback,score:s.marking.reduce((n,m)=>n+(m.score||0),0)}:{})};
 route('/api/exams',['teacher'],async(req,res)=>{
  await expireAll();
  const exams=await q(`SELECT e.id,e.title,e.state,e.created_at,(SELECT COUNT(*)::int FROM exam_students es WHERE es.exam_id=e.id) students,(SELECT COUNT(*)::int FROM exam_submissions s WHERE s.exam_id=e.id AND s.state<>'draft') submitted FROM exams e WHERE e.teacher_id=$1 ORDER BY e.id DESC`,[req.user.id]);
  res.json({exams,aiEnabled:analyser.ready()});
 },'get');
 route('/api/exams',['teacher'],async(req,res)=>{
  const x=req.body||{};if(typeof x.title!=='string'||!x.title.trim()||x.title.length>200||typeof (x.instructions||'')!=='string'||(x.instructions||'').length>5000)fail(400,'Weka jina la mtihani (hadi herufi 200).');
  let qs;try{qs=grading.questions(x.questions)}catch(e){fail(400,e.message);}
  if(!Array.isArray(x.studentIds)||!x.studentIds.length||x.studentIds.length>200)fail(400,'Chagua wanafunzi 1–200.');
  const ids=[...new Set(x.studentIds.map(id))];
  const duration=x.durationMinutes===undefined||x.durationMinutes===null?null:x.durationMinutes;
  if(duration!==null&&(!Number.isInteger(duration)||duration<1||duration>240))fail(400,'Muda uwe dakika 1–240, au acha bila muda.');
  if(x.antiCheat!==undefined&&typeof x.antiCheat!=='boolean')fail(400,'Anti-cheat si sahihi.');
  const exam=await tx(async query=>{
   const students=await query('SELECT id FROM students WHERE id=ANY($1::int[]) AND teacher_id=$2',[ids,req.user.id]);if(students.length!==ids.length)fail(403,'Chagua wanafunzi wako pekee.');
   const e=(await query('INSERT INTO exams(teacher_id,title,instructions,questions,duration_minutes,anti_cheat) VALUES($1,$2,$3,$4::jsonb,$5,$6) RETURNING id',[req.user.id,x.title.trim(),x.instructions||'',JSON.stringify(qs),duration,x.antiCheat===true]))[0];
   for(const sid of ids)await query('INSERT INTO exam_students(exam_id,student_id) VALUES($1,$2)',[e.id,sid]);return e;
  });res.status(201).json(exam);
 });
 route('/api/exams/:id',['teacher'],async(req,res)=>{
  const e=await teacherExam(req.params.id,req.user.id);
  await tx(query=>expire(query,e.id));
  const students=await q(`SELECT st.id,st.name,s.id submission_id,s.state,s.submitted_at FROM exam_students es JOIN students st ON st.id=es.student_id LEFT JOIN exam_submissions s ON s.exam_id=es.exam_id AND s.student_id=es.student_id WHERE es.exam_id=$1 ORDER BY st.name`,[e.id]);
  res.json({exam:e,students,maxMarks:total(e.questions),aiEnabled:analyser.ready()});
 },'get');
 route('/api/exams/:id/publish',['teacher'],async(req,res)=>{
  await tx(async query=>{const e=await teacherExam(req.params.id,req.user.id,query);if(e.state==='published')return;
   const updated=await query("UPDATE exams SET state='published',published_at=NOW() WHERE id=$1 AND state='draft' RETURNING id",[e.id]);if(!updated.length)return;
   await query(`INSERT INTO notifications(parent_id,message) SELECT DISTINCT p.parent_id,$2 FROM exam_students es JOIN parent_student_access p ON p.student_id=es.student_id WHERE es.exam_id=$1`,[e.id,'Mtihani mpya: '+e.title]);
  });res.json({ok:true});
 });
 route('/api/parent/exams',['parent'],async(req,res)=>{
  await expireAll();
  const exams=await q(`SELECT e.id,e.title,e.published_at,st.id student_id,st.name student_name,s.id submission_id,s.state submission_state FROM exams e JOIN exam_students es ON es.exam_id=e.id JOIN students st ON st.id=es.student_id JOIN parent_student_access p ON p.student_id=st.id LEFT JOIN exam_submissions s ON s.exam_id=e.id AND s.student_id=st.id WHERE p.parent_id=$1 AND e.state='published' ORDER BY e.id DESC,st.name`,[req.user.id]);res.json({exams});
 },'get');
 route('/api/parent/exams/:id/students/:studentId',['parent'],async(req,res)=>{
  const e=await parentExam(req.params.id,req.params.studentId,req.user.id);
  await tx(query=>expire(query,e.id));
  const s=(await q('SELECT * FROM exam_submissions WHERE exam_id=$1 AND student_id=$2',[e.id,req.params.studentId]))[0];const released=s?.state==='released';
  res.json({serverNow:new Date().toISOString(),exam:{id:e.id,title:e.title,instructions:e.instructions,durationMinutes:e.duration_minutes,antiCheat:e.anti_cheat,questionCount:e.questions.length,questions:(e.duration_minutes||e.anti_cheat)&&!s?.started_at?[]:ordered(e.questions,e,req.params.studentId,released)},submission:safeSubmission(s,released),maxMarks:total(e.questions)});
 },'get');
 route('/api/parent/exams/:id/students/:studentId/start',['parent'],async(req,res)=>{
  const sid=id(req.params.studentId);
  await tx(async query=>{
   const e=await parentExam(req.params.id,sid,req.user.id,query);
   await query('INSERT INTO exam_submissions(exam_id,student_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[e.id,sid]);
   const s=(await query('SELECT * FROM exam_submissions WHERE exam_id=$1 AND student_id=$2 FOR UPDATE',[e.id,sid]))[0];
   if(s.state!=='draft')fail(409,'Mtihani umeshakusanywa.');
   if(!s.started_at)await query(`UPDATE exam_submissions SET started_at=clock_timestamp(),expires_at=CASE WHEN $1::int IS NULL THEN NULL ELSE clock_timestamp()+($1 * INTERVAL '1 minute') END,submitted_by=$2 WHERE id=$3`,[e.duration_minutes,req.user.id,s.id]);
  });res.json({ok:true});
 });
 route('/api/parent/exams/:id/students/:studentId/save',['parent'],async(req,res)=>{
  const sid=id(req.params.studentId);
  const result=await tx(async query=>{
   const e=await parentExam(req.params.id,sid,req.user.id,query);
   await expire(query,e.id);
   let as;try{as=grading.answers(e.questions,req.body?.answers)}catch(e){fail(400,e.message);}
   await query('INSERT INTO exam_submissions(exam_id,student_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[e.id,sid]);
   const s=(await query('SELECT * FROM exam_submissions WHERE exam_id=$1 AND student_id=$2 FOR UPDATE',[e.id,sid]))[0];
   if(s.timed_out)return {ok:true,state:s.state,timedOut:true};
   if(s.state!=='draft')fail(409,'Mtihani umeshakusanywa. Majibu hayawezi kubadilishwa.');
   if((e.duration_minutes||e.anti_cheat)&&!s.started_at)fail(409,'Bonyeza Anza mtihani kwanza.');
   if(s.expires_at&&new Date(s.expires_at).getTime()<=Date.now()){
    const saved=grading.answers(e.questions,s.answers);await query("UPDATE exam_submissions SET answers=$1::jsonb,marking=$2::jsonb,state='submitted',submitted_at=expires_at,timed_out=true,revision=revision+1 WHERE id=$3",[JSON.stringify(saved),JSON.stringify(grading.mark(e.questions,saved)),s.id]);return {ok:true,state:'submitted',timedOut:true};
   }
   const final=req.body?.submit===true;const marked=final?grading.mark(e.questions,as):[];
   await query(`UPDATE exam_submissions SET answers=$1::jsonb,marking=$2::jsonb,state=$3,submitted_by=$4,submitted_at=CASE WHEN $5 THEN NOW() ELSE NULL END,revision=revision+1,updated_at=NOW() WHERE id=$6`,[JSON.stringify(as),JSON.stringify(marked),final?'submitted':'draft',req.user.id,final,s.id]);
   return {ok:true,state:final?'submitted':'draft'};
  });res.json(result);
 });
 route('/api/parent/exams/:id/students/:studentId/integrity',['parent'],async(req,res)=>{
  const e=await parentExam(req.params.id,req.params.studentId,req.user.id);
  if(!e.anti_cheat)fail(400,'Anti-cheat haijawashwa kwa mtihani huu.');
  const type=req.body?.type;if(!['tab_hidden','window_blur','copy_blocked','paste_blocked','context_menu'].includes(type))fail(400,'Tukio si sahihi.');
  // Keep only event type and server time, never clipboard contents or browsing history.
  await q(`UPDATE exam_submissions SET integrity_events=integrity_events||jsonb_build_array(jsonb_build_object('type',$1::text,'at',clock_timestamp())) WHERE exam_id=$2 AND student_id=$3 AND state='draft' AND started_at IS NOT NULL AND (expires_at IS NULL OR expires_at>clock_timestamp()) AND jsonb_array_length(integrity_events)<500 AND (jsonb_array_length(integrity_events)=0 OR (integrity_events->-1->>'at')::timestamptz<clock_timestamp()-INTERVAL '1 second')`,[type,e.id,id(req.params.studentId)]);
  res.json({ok:true});
 });
 route('/api/parent/exams/:id/students/:studentId/timeout',['parent'],async(req,res)=>{
  const e=await parentExam(req.params.id,req.params.studentId,req.user.id);
  await tx(query=>expire(query,e.id));
  const s=(await q('SELECT state FROM exam_submissions WHERE exam_id=$1 AND student_id=$2',[e.id,id(req.params.studentId)]))[0];
  res.json({state:s?.state||'draft'});
 });
 route('/api/exam-submissions/:id',['teacher'],async(req,res)=>{
  await expireAll();
  const s=await submission(req.params.id,req.user.id);if(s.state==='draft')fail(409,'Mtoto hajakusanya majibu bado.');res.json({submission:s,maxMarks:total(s.questions),aiEnabled:analyser.ready()});
 },'get');
 route('/api/exam-submissions/:id/mark',['teacher'],async(req,res)=>{
  await tx(async query=>{
   const s=await submission(req.params.id,req.user.id,query,true);if(s.state!=='submitted')fail(409,'Majibu hayapo kwenye hatua ya kusahihisha.');
   const edits=req.body?.marking;if(!Array.isArray(edits)||edits.length!==s.questions.length)fail(400,'Hakiki marks za kila swali.');
   const seen=new Set();const marking=edits.map(m=>{
    const qu=s.questions.find(x=>x.id===m.questionId);if(!qu||seen.has(m.questionId))fail(400,'Swali si sahihi.');seen.add(m.questionId);
    if(m.score!==null&&(typeof m.score!=='number'||!Number.isFinite(m.score)||m.score<0||m.score>qu.marks))fail(400,'Marks zisizidi kiwango cha swali.');
    if(typeof (m.feedback||'')!=='string'||(m.feedback||'').length>3000)fail(400,'Feedback ni ndefu mno.');
    const previous=s.marking.find(x=>x.questionId===m.questionId);
    return {...previous,questionId:m.questionId,score:m.score,status:m.score===null?'pending':previous?.score===m.score?previous.status:'teacher',feedback:m.feedback||''};
   });
   const release=req.body?.release===true;
   if(release&&marking.some(m=>m.score===null))fail(409,'Marking pending. Sahihisha maswali yote kabla ya kutuma matokeo.');
   const feedback=req.body?.feedback||'';if(typeof feedback!=='string'||feedback.length>5000)fail(400,'Feedback ni ndefu mno.');
   await query(`UPDATE exam_submissions SET marking=$1::jsonb,teacher_feedback=$2,state=$3,released_at=CASE WHEN $4 THEN NOW() ELSE NULL END,revision=revision+1,updated_at=NOW() WHERE id=$5`,[JSON.stringify(marking),feedback,release?'released':'submitted',release,s.id]);
   if(release)await query('INSERT INTO notifications(parent_id,message) SELECT parent_id,$2 FROM parent_student_access WHERE student_id=$1',[s.student_id,'Matokeo ya mtihani yapo tayari: '+s.title]);
  });res.json({ok:true});
 });
 const analysing=new Set();
 route('/api/exam-submissions/:id/analyse',['teacher'],async(req,res)=>{
  const s=await submission(req.params.id,req.user.id);if(s.state!=='submitted')fail(409,'Majibu hayapo kwenye hatua ya kusahihisha.');
  const qu=s.questions.find(x=>x.id===req.body?.questionId);if(!qu||qu.type!=='photo'||qu.requiresTeacher)fail(400,'Swali hili linahitaji mwalimu; AI hairuhusiwi.');
  if(!analyser.ready())fail(503,'AI haijaunganishwa bado. Marking pending; mwalimu anaweza kusahihisha.');
  if(!s.answers[qu.id]?.image)fail(400,'Hakuna picha ya kuchambua.');
  const current=s.marking.find(m=>m.questionId===qu.id);if(current?.status!=='pending')fail(409,'Swali hili limeshasahihishwa.');
  const key=s.id+':'+qu.id;if(analysing.has(key))fail(409,'Analysis inaendelea. Subiri.');analysing.add(key);
  try{
   const context=await q(`SELECT id,title,description FROM activities WHERE student_id=$1 AND teacher_id=$2 AND kind='daily' AND created_at<=$3 ORDER BY day DESC,id DESC LIMIT 10`,[s.student_id,req.user.id,s.submitted_at]);
   let result;try{result=await analyser.analyse({question:qu,answer:s.answers[qu.id],context})}catch(e){fail(503,e.message);}
   const marking=s.marking.map(m=>m.questionId===qu.id?result:m);
   const changed=await q("UPDATE exam_submissions SET marking=$1::jsonb,revision=revision+1,updated_at=NOW() WHERE id=$2 AND revision=$3 AND state='submitted' RETURNING id",[JSON.stringify(marking),s.id,s.revision]);
   if(!changed.length)fail(409,'Marks zimebadilishwa wakati AI inachambua. Pakia majibu tena.');res.json({ok:true});
  }finally{analysing.delete(key);}
 });
 return {expire:expireAll};
}
module.exports={schema,installExams};
