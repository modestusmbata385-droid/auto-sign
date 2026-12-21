// AUTO SIGN - Admin dashboard + Daily Activity UI
// Loaded BEFORE app.js. Uses helpers from app.js (el, api, esc, money, tbl, badge, toast, dialogForm, confirmBox, token) only at run time.
let adminData = null;

const MIME_BY_EXT = {
  pdf: 'application/pdf', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain', gif: 'image/gif'
};
const mimeOf = f => f.type || MIME_BY_EXT[(f.name.split('.').pop() || '').toLowerCase()] || '';
const activityToday=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const toB64 = f => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1]);
  r.onerror = no;
  r.readAsDataURL(f);
});

// Shrinks phone photos (max 1280px, JPEG) so uploads stay small; other files are sent as-is.
async function prepareFile(f) {
  const type = mimeOf(f);
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return { name: f.name, type, data: await toB64(f) };
  const url = URL.createObjectURL(f);
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return { name: f.name.replace(/\.\w+$/, '') + '.jpg', type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.8).split(',')[1] };
}

async function fileUrl(id) {
  const r = await fetch('/api/activity-files/' + id, { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) throw Error('Faili halipatikani');
  return URL.createObjectURL(await r.blob());
}

function activityHtml(a, canDelete) {
  const files = a.files || [], cs = a.comments || [];
  const imgs = files.filter(f => f.mime.startsWith('image/'));
  const others = files.filter(f => !f.mime.startsWith('image/'));
  const weekly = a.kind === 'weekly';
  return '<article class="activity" data-id="' + a.id + '">' +
    '<div class="activity-top">' + badge(weekly ? 'Ripoti ya wiki' : 'Shughuli ya siku', weekly ? 'info' : 'ok') + '<time>' + esc(a.day) + '</time></div>' +
    '<h3>' + esc(a.title) + '</h3><p class="meta">' + esc(a.student_name) + '</p>' +
    (a.description ? '<p class="report-text">' + esc(a.description) + '</p>' : '') +
    (imgs.length ? '<div class="thumbs">' + imgs.map(f => '<img data-file="' + f.id + '" alt="' + esc(f.name) + '">').join('') + '</div>' : '') +
    (others.length ? '<div class="files">' + others.map(f => '<button type="button" class="alt dl" data-file="' + f.id + '" data-name="' + esc(f.name) + '">📎 ' + esc(f.name) + '</button>').join('') + '</div>' : '') +
    (canDelete ? '<div class="activity-actions"><button type="button" class="btn-danger delAct" data-id="' + a.id + '">Futa</button></div>' : '') +
    '<details class="comments"><summary>Maoni (' + cs.length + ')</summary>' +
    cs.map(c => '<div class="report-comment"><b>' + esc(c.author_name) + '</b> ' + badge(roleName(c.author_role)) + ' <small>' + esc(new Date(c.created_at).toLocaleString()) + '</small><p class="report-text">' + esc(c.body) + '</p></div>').join('') +
    '<form class="activity-comment" data-id="' + a.id + '"><label>Andika maoni<textarea name="body" rows="2" maxlength="2000" required></textarea></label><button>Tuma maoni</button><p role="status"></p></form></details></article>';
}

function wireActivities(root, reload) {
  root.querySelectorAll('.activity-comment').forEach(f => f.onsubmit = async e => {
    e.preventDefault(); const b = f.querySelector('button'); b.disabled = true;
    try {
      await api('/activities/' + f.dataset.id + '/comments', { method: 'POST', body: JSON.stringify({ body: f.elements.body.value }) });
      await reload();
      document.querySelectorAll('.activity[data-id="' + f.dataset.id + '"] details').forEach(d => d.open = true);
    } catch (x) { f.querySelector('[role="status"]').textContent = x.message; }
    finally { b.disabled = false; }
  });
  root.querySelectorAll('img[data-file]').forEach(i => fileUrl(i.dataset.file).then(u => { i.src = u; }).catch(() => {}));
  root.querySelectorAll('.dl').forEach(b => b.onclick = async () => {
    try { const a = document.createElement('a'); a.href = await fileUrl(b.dataset.file); a.download = b.dataset.name; a.click(); }
    catch (x) { toast(x.message, 'error'); }
  });
  root.querySelectorAll('.delAct').forEach(b => b.onclick = async () => {
    if (!await confirmBox('Futa shughuli hii pamoja na maoni yake?', 'Futa', true)) return;
    try { await api('/activities/' + b.dataset.id + '/delete', { method: 'POST' }); toast('Imefutwa', 'ok'); reload(); }
    catch (x) { toast(x.message, 'error'); }
  });
}

// ---------- TEACHER: add + list activities ----------
async function teacherActivities() {
  const box = document.createElement('section');
  box.className = 'card';
  el('#app').appendChild(box);
  box.innerHTML = '<h2>Shughuli za kila siku na ripoti za wiki</h2><p>Inapakia...</p>';
  try {
    const d = await api('/activities');
    if (!d.students.length) { box.innerHTML = '<h2>Shughuli za kila siku na ripoti za wiki</h2><p class="empty">Sajili mwanafunzi kwanza ili uweke shughuli.</p>'; return; }
    box.innerHTML = '<h2>Shughuli za kila siku na ripoti za wiki</h2><p>Weka shughuli/kazi ya mtoto. Mzazi wa mtoto huyo ataiona kwenye akaunti yake.</p>' +
      '<form id="actForm"><div class="form-grid"><div><label for="actStudent">Mwanafunzi</label><select id="actStudent" name="studentId" required>' + d.students.map(s => '<option value="' + s.id + '">' + esc(s.name) + '</option>').join('') + '</select></div>' +
      '<div><label for="actKind">Aina</label><select id="actKind" name="kind"><option value="daily">Shughuli ya siku</option><option value="weekly">Ripoti ya wiki</option></select></div></div>' +
      '<input name="title" placeholder="Kichwa (mf. Hisabati: kujumlisha)" maxlength="200" required>' +
      '<textarea name="description" rows="3" placeholder="Maelezo"></textarea>' +
      '<div><label for="actDay">Tarehe</label><input id="actDay" name="day" type="date" value="' + activityToday() + '"></div>' +
      '<div><label>Picha / faili (hadi 5)<input name="files" type="file" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"></label><small class="filehint"></small></div>' +
      '<button>Hifadhi shughuli</button></form><h3 class="section-title">Shughuli za hivi karibuni</h3>' +
      (d.activities.map(a => activityHtml(a, true)).join('') || '<p class="empty">Bado hakuna.</p>');
    wireActivities(box, load);
    const fi = box.querySelector('input[name="files"]');
    fi.onchange = () => { box.querySelector('.filehint').textContent = fi.files.length ? 'Zimechaguliwa: ' + fi.files.length : ''; };
    box.querySelector('#actForm').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, b = f.querySelector('button');
      b.disabled = true; b.textContent = 'Inahifadhi...';
      try {
        const files = await Promise.all([...f.elements.files.files].map(prepareFile));
        await api('/activities', { method: 'POST', body: JSON.stringify({
          kind: f.elements.kind.value, studentId: f.elements.studentId.value, title: f.elements.title.value,
          description: f.elements.description.value, day: f.elements.day.value, files }) });
        toast('Shughuli imehifadhiwa', 'ok');
        load();
      } catch (x) { toast(x.message, 'error'); } finally { b.disabled = false; b.textContent = 'Hifadhi shughuli'; }
    };
  } catch (x) { box.innerHTML = '<h2>Shughuli za kila siku na ripoti za wiki</h2><p>' + esc(x.message) + '</p>'; }
}

// ---------- PARENT: view activities ----------
async function parentActivities() {
  const box = document.createElement('section');
  box.className = 'card';
  el('#app').appendChild(box);
  box.innerHTML = '<h2>Shughuli za kila siku na ripoti za wiki</h2><p>Inapakia...</p>';
  try {
    const d = await api('/parent/activities');
    box.innerHTML = '<h2>Shughuli za kila siku na ripoti za wiki</h2><p>Shughuli alizoweka mwalimu kwa mtoto wako.</p>' +
      (d.activities.map(a => activityHtml(a, false)).join('') || '<p class="empty">Bado hakuna shughuli.</p>');
    wireActivities(box, load);
  } catch (x) { box.innerHTML = '<h2>Shughuli za kila siku na ripoti za wiki</h2><p>' + esc(x.message) + '</p>'; }
}

// ---------- ADMIN ----------
async function showAdmin(tab) {
  adminData = await api('/admin');
  adminView(tab || localStorage.adminTab || 'users');
}

function adminView(tab) {
  const d = adminData;
  localStorage.adminTab = tab;
  const b = (act, id, label, cls) => '<button type="button" class="' + (cls || 'alt') + '" data-act="' + act + '" data-id="' + id + '">' + label + '</button> ';
  const tabs = [['users', 'Watumiaji (' + d.users.length + ')'], ['students', 'Wanafunzi (' + d.students.length + ')'], ['payments', 'Malipo'], ['acts', 'Shughuli']];
  const paidTotal = d.payments.reduce((a, p) => a + Number(p.amount || 0), 0);
  let body = '';
  if (tab === 'users') body = tbl(['Jina', 'Barua pepe', 'Nafasi', ''], d.users.map(u => [
    '<b>' + esc(u.name) + '</b>', esc(u.email), badge(roleName(u.role), u.role === 'admin' ? 'info' : ''),
    b('userEdit', u.id, 'Hariri') + (u.id === d.me ? '' : b('userDel', u.id, 'Futa', 'btn-danger'))]));
  if (tab === 'students') body = tbl(['Mwanafunzi', 'Shule / Darasa', 'Mwalimu', 'Code', 'Wazazi', 'Siku', 'Imelipwa', ''], d.students.map(s => [
    '<b>' + esc(s.name) + '</b>', esc(s.school) + ' / ' + esc(s.class_name), esc(s.teacher_name || '—'), '<span class="code">' + esc(s.access_code) + '</span>', String(s.parents), String(s.days), money(s.paid),
    b('stuEdit', s.id, 'Hariri') + b('stuAtt', s.id, 'Mahudhurio') + b('stuDel', s.id, 'Futa', 'btn-danger')]));
  if (tab === 'payments') body = d.payments.length ? tbl(['Mwanafunzi', 'Kiasi', 'Maelezo', 'Tarehe', ''], d.payments.map(p => [
    '<b>' + esc(p.student_name) + '</b>', money(p.amount), esc(p.note), esc(p.paid_on),
    b('payEdit', p.id, 'Hariri') + b('payDel', p.id, 'Futa', 'btn-danger')])) : '<p class="empty">Hakuna malipo bado.</p>';
  if (tab === 'acts') body = d.activities.map(a => activityHtml(a, true)).join('') || '<p class="empty">Bado hakuna shughuli.</p>';
  el('#app').innerHTML = '<div class="page-head"><div><h1>Dashibodi ya Msimamizi</h1><p>Simamia watumiaji, wanafunzi, malipo na shughuli zote.</p></div></div>' +
    '<div class="grid"><div class="metric">Watumiaji<b>' + d.users.length + '</b></div><div class="metric">Wanafunzi<b>' + d.students.length + '</b></div><div class="metric">Jumla iliyolipwa<b>' + money(paidTotal) + '</b></div></div>' +
    '<div class="tabs" role="tablist">' + tabs.map(t => '<button type="button" role="tab" aria-selected="' + (t[0] === tab) + '" class="' + (t[0] === tab ? '' : 'alt') + '" data-act="tab" data-id="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' +
    (tab === 'acts' ? '' : '<input type="search" id="adminSearch" class="search" placeholder="Tafuta...">') +
    '<section class="card">' + body + '</section>';
  const q = el('#adminSearch');
  if (q) q.oninput = () => { const v = q.value.toLowerCase(); document.querySelectorAll('#app tbody tr').forEach(r => { r.hidden = !r.textContent.toLowerCase().includes(v); }); };
  wireActivities(el('#app'), () => showAdmin());
}

document.addEventListener('click', async e => {
  const btn = e.target.closest('button[data-act]');
  if (!btn || !adminData || typeof user === 'undefined' || !user || user.role !== 'admin') return;
  const d = adminData, id = btn.dataset.id, act = btn.dataset.act;
  const post = async (path, body, msg) => {
    try { await api('/admin' + path, { method: 'POST', body: JSON.stringify(body || {}) }); await showAdmin(); toast(msg || 'Imehifadhiwa', 'ok'); }
    catch (x) { toast(x.message, 'error'); }
  };
  if (act === 'tab') return adminView(id);
  if (act === 'userEdit') {
    const u = d.users.find(x => x.id == id);
    const r = await dialogForm('Hariri mtumiaji', [
      { name: 'name', label: 'Jina', value: u.name, required: true },
      { name: 'email', label: 'Barua pepe', value: u.email, type: 'email', required: true },
      { name: 'role', label: 'Nafasi', value: u.role, options: [['teacher', 'Mwalimu'], ['parent', 'Mzazi'], ['admin', 'Msimamizi']] },
      { name: 'password', label: 'Nenosiri jipya', type: 'password', autocomplete: 'new-password', hint: 'Acha tupu kama hutaki kulibadilisha.' }]);
    if (!r) return;
    return post('/users/' + id + '/update', r);
  }
  if (act === 'userDel') {
    if (await confirmBox('Futa mtumiaji huyu? Hatua hii haiwezi kurudishwa.', 'Futa', true)) post('/users/' + id + '/delete', null, 'Mtumiaji amefutwa');
    return;
  }
  if (act === 'stuEdit') {
    const s = d.students.find(x => x.id == id);
    const r = await dialogForm('Hariri mwanafunzi', [
      { name: 'name', label: 'Jina la mwanafunzi', value: s.name, required: true },
      { name: 'school', label: 'Shule', value: s.school || '' },
      { name: 'className', label: 'Darasa', value: s.class_name || '' },
      { name: 'teacherId', label: 'Mwalimu', value: s.teacher_id || '', options: [['', 'Hakuna mwalimu']].concat(d.users.filter(u => u.role === 'teacher').map(u => [u.id, u.name])) }]);
    if (!r) return;
    return post('/students/' + id + '/update', r);
  }
  if (act === 'stuAtt') {
    const r = await dialogForm('Hariri mahudhurio', [
      { name: 'day', label: 'Tarehe', type: 'date', value: activityToday(), required: true },
      { name: 'status', label: 'Hali', value: 'present', options: [['present', 'Yupo'], ['absent', 'Hayupo'], ['clear', 'Futa rekodi ya siku hiyo']] }]);
    if (!r) return;
    return post('/attendance', { studentId: id, day: r.day, status: r.status });
  }
  if (act === 'stuDel') {
    if (await confirmBox('Futa mwanafunzi huyu pamoja na mahudhurio, malipo na shughuli zake zote?', 'Futa', true)) post('/students/' + id + '/delete', null, 'Mwanafunzi amefutwa');
    return;
  }
  if (act === 'payEdit') {
    const p = d.payments.find(x => x.id == id);
    const r = await dialogForm('Hariri malipo', [
      { name: 'amount', label: 'Kiasi (TSh)', type: 'number', min: 1, inputmode: 'numeric', value: p.amount, required: true },
      { name: 'note', label: 'Maelezo', value: p.note || '' }]);
    if (!r) return;
    return post('/payments/' + id + '/update', r);
  }
  if (act === 'payDel') {
    if (await confirmBox('Futa malipo haya?', 'Futa', true)) post('/payments/' + id + '/delete', null, 'Malipo yamefutwa');
  }
});
