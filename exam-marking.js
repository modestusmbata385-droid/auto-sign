const TYPES=['choice','true_false','matching','blank','photo','manual'];
const normalize=s=>String(s??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
function questions(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>30)throw Error('Weka maswali 1–30.');
 return raw.map((x,i)=>{
  if(!x||!TYPES.includes(x.type)||typeof x.prompt!=='string'||!x.prompt.trim()||x.prompt.length>3000||!Number.isInteger(x.marks)||x.marks<1||x.marks>100)throw Error('Kila swali lihitaji aina, swali na marks 1–100.');
  const q={id:String(i+1),type:x.type,prompt:x.prompt.trim(),marks:x.marks,requiresTeacher:x.requiresTeacher===true||x.type==='manual'};
  if(x.type==='choice'){
   if(!Array.isArray(x.options)||x.options.length<2||x.options.length>8||x.options.some(v=>typeof v!=='string'||!v.trim()||v.length>500)||new Set(x.options.map(normalize)).size!==x.options.length||!Number.isInteger(x.correct)||x.correct<0||x.correct>=x.options.length)throw Error('Chaguo liwe na majibu 2–8 tofauti na jibu sahihi.');
   q.options=x.options.map(v=>v.trim());q.correct=x.correct;
  }else if(x.type==='true_false'){
   if(typeof x.correct!=='boolean')throw Error('Chagua True au False.');q.correct=x.correct;
  }else if(x.type==='matching'){
   if(!Array.isArray(x.pairs)||x.pairs.length<2||x.pairs.length>10||x.pairs.some(p=>typeof p.left!=='string'||!p.left.trim()||p.left.length>500||typeof p.right!=='string'||!p.right.trim()||p.right.length>500)||new Set(x.pairs.map(p=>normalize(p.right))).size!==x.pairs.length)throw Error('Matching ihitaji jozi 2–10 zenye majibu tofauti.');
   q.left=x.pairs.map(p=>p.left.trim());const order=x.pairs.map((_,j)=>j);for(let k=order.length-1;k>0;k--){const j=require('crypto').randomInt(k+1);[order[k],order[j]]=[order[j],order[k]];}q.options=order.map(j=>x.pairs[j].right.trim());q.correct=x.pairs.map((_,j)=>order.indexOf(j));
  }else if(x.type==='blank'){
   if(!Array.isArray(x.accepted)||!x.accepted.length||x.accepted.length>20||x.accepted.some(v=>typeof v!=='string'||!v.trim()||v.length>300))throw Error('Weka jibu sahihi la fill in the blank.');q.accepted=x.accepted.map(v=>v.trim());
  }else{
   if(typeof x.rubric!=='string'||!x.rubric.trim()||x.rubric.length>5000)throw Error('Weka jibu la mfano na mwongozo wa marks kwa swali la picha/mwalimu.');q.rubric=x.rubric.trim();
  }
  return q;
 });
}
function publicQuestions(qs,keys=false){return qs.map(q=>{const x={...q};if(!keys){delete x.correct;delete x.accepted;delete x.rubric;}return x;});}
function validPhoto(data){
 if(typeof data!=='string'||data.length>2800000||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(data))return false;
 const b=Buffer.from(data.split(',')[1],'base64');
 return b.length<=2*1024*1024&&((data.startsWith('data:image/jpeg;')&&b[0]===255&&b[1]===216&&b[2]===255)||(data.startsWith('data:image/png;')&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))||(data.startsWith('data:image/webp;')&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'));
}
function answers(qs,raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Majibu si sahihi.');
 const result={};let bytes=0;
 for(const q of qs){const a=raw[q.id];
  if(q.type==='matching'){
   if(a!==undefined&&(!Array.isArray(a)||a.length!==q.left.length||a.some(v=>v!==''&&(!Number.isInteger(v)||v<0||v>=q.options.length))))throw Error('Majibu ya matching si sahihi.');result[q.id]=a||q.left.map(()=>'');
  }else if(q.type==='photo'){
   const v=a||{};if(typeof v!=='object'||Array.isArray(v)||typeof (v.text||'')!=='string'||(v.text||'').length>5000||v.image&&!validPhoto(v.image))throw Error('Picha iwe JPEG, PNG au WebP hadi 2 MB.');
   bytes+=(v.image||'').length;if(bytes>6500000)throw Error('Picha zote zisizidi 5 MB.');result[q.id]={text:v.text||'',image:v.image||null};
  }else if(q.type==='choice'){
   if(a!==undefined&&a!==''&&(!Number.isInteger(a)||a<0||a>=q.options.length))throw Error('Chaguo si sahihi.');result[q.id]=a??'';
  }else if(q.type==='true_false'){
   if(a!==undefined&&a!==''&&typeof a!=='boolean')throw Error('Jibu True au False.');result[q.id]=a??'';
  }else{if(a!==undefined&&(typeof a!=='string'||a.length>5000))throw Error('Jibu liwe maandishi hadi herufi 5000.');result[q.id]=a||'';}
 }
 return result;
}
function mark(qs,as){return qs.map(q=>{
 const a=as[q.id];let score=0,status='auto',feedback='';
 if(q.requiresTeacher||q.type==='manual'){score=null;status='pending';feedback='Marking pending: mwalimu anahitajika.';}
 else if(q.type==='photo'){score=null;status='pending';feedback='Marking pending: picha inahitaji analysis au mwalimu.';}
 else if(q.type==='choice'||q.type==='true_false')score=a===q.correct?q.marks:0;
 else if(q.type==='blank')score=q.accepted.some(v=>normalize(v)===normalize(a))?q.marks:0;
 else if(q.type==='matching')score=Math.round(q.correct.filter((v,i)=>a[i]===v).length/q.correct.length*q.marks*100)/100;
 return {questionId:q.id,score,status,feedback};
});}
module.exports={questions,publicQuestions,answers,mark,validPhoto};
