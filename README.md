# AUTO SIGN — Render + PostgreSQL

Online exams support automatic marking, teacher review, answer photos, and optional AI photo analysis. See [exam setup and workflow](EXAMS.md).

The app now stores users, students, attendance, payments, and notifications in PostgreSQL.

ClickPesa collection and automatic Airtel payouts are deployed and enabled, with both provider fees charged to the parent. AUTO SIGN uses its own application/key and callbacks. The required payout preview needs sufficient merchant balance; a full live payment/payout remains untested. See [ClickPesa setup](CLICKPESA.md).

## Deploy on Render

1. Upload this folder to a GitHub repository.
2. In Render select **New → Blueprint**, then select that repository.
3. Render reads `render.yaml`, creates the web service and `auto-sign-db`, then injects its database connection as `DATABASE_URL`.
4. Deploy and open the public URL.

This uses Render's documented `fromDatabase.connectionString` Blueprint configuration: [Render Blueprint docs](https://render.com/docs/blueprint-spec).

## Demo accounts

- Teacher: `teacher@autosign.tz` / `autosign123`
- Parent: `parent@autosign.tz` / `autosign123`

Change the demo credentials before a real launch. Parents added by the teacher begin with `autosign123`.
