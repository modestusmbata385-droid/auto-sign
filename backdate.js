// AUTO SIGN - sahihi na mahudhurio kwa tarehe yoyote ya nyuma (hadi siku 90).
// Imesakinishwa kabla ya routes za zamani, kwa hiyo /api/teacher, /api/sign na
// /api/attendance/:id za hapa zinachukua nafasi ya zile za zamani.
const TZ = 'Africa/Dar_es_Salaam', BACK_DAYS = 90;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const validYmd = s => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
};

function install({ app, db, auth, q, notice, owned, fee }) {
  const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

  // Tarehe ya leo kwa saa za Tanzania (EAT), ili isitegemee saa ya seva (UTC).
  async function dates() {
    const r = (await q("SELECT (NOW() AT TIME ZONE '" + TZ + "')::date::text AS today, ((NOW() AT TIME ZONE '" + TZ + "')::date - $1::int)::text AS min", [BACK_DAYS]))[0];
    return { today: r.today, min: r.min };
  }
  // Rudisha { day, today, min } au { error }.
  async function pickDay(raw) {
    const { today, min } = await dates();
    if (raw == null || raw === '') return { day: today, today, min };
    if (!validYmd(raw)) return { error: 'Tarehe si sahihi.' };
    if (raw > today) return { error: 'Huwezi kuchagua tarehe ya baadaye.' };
    if (raw < min) return { error: 'Unaweza kurudi nyuma hadi siku ' + BACK_DAYS + ' tu.' };
    return { day: raw, today, min };
  }

  app.get('/api/teacher', auth('teacher'), async (req, res) => {
    const p = await pickDay(req.query.day);
    if (p.error) return bad(res, p.error);
    const students = await q(`SELECT s.*,COALESCE(a.days,0)::int days,COALESCE(p.paid,0)::int paid FROM students s LEFT JOIN(SELECT student_id,COUNT(*) FILTER(WHERE status='present') days FROM student_attendance GROUP BY student_id)a ON a.student_id=s.id LEFT JOIN(SELECT student_id,SUM(amount) paid FROM payments GROUP BY student_id)p ON p.student_id=s.id WHERE s.teacher_id=$1 ORDER BY s.id`, [req.user.id]);
    const rec = (await q('SELECT signin,signout FROM teacher_attendance WHERE teacher_id=$1 AND day=$2::date', [req.user.id, p.day]))[0];
    const markRows = await q('SELECT a.student_id,a.status FROM student_attendance a JOIN students s ON s.id=a.student_id WHERE s.teacher_id=$1 AND a.day=$2::date', [req.user.id, p.day]);
    const recent = await q('SELECT day::text AS day,signin,signout FROM teacher_attendance WHERE teacher_id=$1 ORDER BY day DESC LIMIT 14', [req.user.id]);
    const marks = {}; markRows.forEach(m => { marks[m.student_id] = m.status; });
    res.json({
      students: students.map(s => ({ ...s, total: s.days * fee, balance: s.days * fee - s.paid })),
      today: rec, day: p.day, isToday: p.day === p.today, serverToday: p.today, minDay: p.min, marks, recent
    });
  });

  app.post('/api/sign', auth('teacher'), async (req, res) => {
    const p = await pickDay(req.body && req.body.day);
    if (p.error) return bad(res, p.error);
    const isToday = p.day === p.today;
    let time = req.body && req.body.time;
    const rec = (await q('SELECT * FROM teacher_attendance WHERE teacher_id=$1 AND day=$2::date', [req.user.id, p.day]))[0];
    if (!isToday && time != null && time !== '' && !TIME.test(time)) return bad(res, 'Saa si sahihi.');
    const at = "(($2::date+$3::time) AT TIME ZONE '" + TZ + "')";
    if (!rec) {
      time = time || '08:00';
      const ins = isToday
        ? await q('INSERT INTO teacher_attendance(teacher_id,day,signin) VALUES($1,$2::date,NOW()) ON CONFLICT(teacher_id,day) DO NOTHING RETURNING id', [req.user.id, p.day])
        : await q('INSERT INTO teacher_attendance(teacher_id,day,signin) VALUES($1,$2::date,' + at + ') ON CONFLICT(teacher_id,day) DO NOTHING RETURNING id', [req.user.id, p.day, time]);
      if (!ins.length) return bad(res, 'Tayari umeshasaini siku hii. Pakia ukurasa tena.', 409);
      return res.json({ state: 'in', day: p.day });
    }
    if (rec.signout) return bad(res, 'Sahihi ya siku hii imekamilika.');
    time = time || '17:00';
    const upd = isToday
      ? await q('UPDATE teacher_attendance SET signout=NOW() WHERE id=$1 RETURNING id', [rec.id])
      : await q('UPDATE teacher_attendance SET signout=' + at + ' WHERE teacher_id=$1 AND day=$2::date AND ' + at + ' > signin RETURNING id', [req.user.id, p.day, time]);
    if (!upd.length) return bad(res, 'Saa ya kuondoka lazima iwe baada ya saa ya kuingia.');
    res.json({ state: 'out', day: p.day });
  });

  app.post('/api/attendance/:id', auth('teacher'), async (req, res) => {
    const s = await owned(req.params.id, req.user.id);
    if (!s) return bad(res, 'Mwanafunzi hajapatikana.', 404);
    const p = await pickDay(req.body && req.body.day);
    if (p.error) return bad(res, p.error);
    const t = (await q('SELECT signin FROM teacher_attendance WHERE teacher_id=$1 AND day=$2::date', [req.user.id, p.day]))[0];
    if (!t || !t.signin) return bad(res, 'Weka sahihi ya kuingia kwanza kwa tarehe hii.');
    const status = req.body.status === 'present' ? 'present' : 'absent';
    await q('INSERT INTO student_attendance(student_id,day,status) VALUES($1,$2::date,$3) ON CONFLICT(student_id,day) DO UPDATE SET status=EXCLUDED.status', [s.id, p.day, status]);
    await notice(s.id, s.name + ' ameandikwa ' + (status === 'present' ? 'Yupo' : 'Hayupo') + (p.day === p.today ? ' leo.' : ' tarehe ' + p.day + '.'));
    res.json({ ok: true, day: p.day });
  });
}

module.exports = { install, validYmd };
