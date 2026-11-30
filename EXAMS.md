# Online exams

Teachers use **Mitihani ya online → Tengeneza mtihani**, select their students, add questions and a marking guide, save a draft, then publish. Published questions and their answer keys are immutable. Create a new exam to change them. Up to 30 questions and 200 assigned students are supported per exam.

Parents open the exam for the appropriate child. Answers can be saved as a draft and resumed on another device. Submission locks that child's answers for all linked parents; there is one attempt per child. Marks and answer keys remain hidden until the teacher releases the results.

Automatic marking runs on the server on submission:

- Choice and True/False: exact correct answer.
- Fill in the blank: any teacher-provided accepted answer, ignoring letter case and extra whitespace; no fuzzy spelling matching. Use one blank per question.
- Matching: proportional credit for correct pairs, rounded to two decimal places.
- Photo, manual, or any question marked as requiring the teacher: marking pending.

## Exam time and anti-cheat

At creation the teacher may set a duration of 1–240 minutes or leave it untimed. Students see the duration before pressing **Anza mtihani**; timed exam questions are hidden until that start. The server stores the start and deadline once for each child, shared across all parent accounts. Reloading, reopening, or changing the device clock does not restart the timer. Answers autosave after input. A visible countdown locks the form at expiry. The server submits the last saved answers at the deadline and rejects late replacements. If the device is offline, unsaved changes cannot be recovered; the parent should watch the save status. A server worker checks expired attempts every 15 seconds, and expiry is also checked when exams are opened.

Optional anti-cheat gives each child a stable shuffled question and multiple-choice order, blocks copy/cut/paste/context menu inside the answer form, and records tab hiding, window blur and blocked actions with server timestamps. It requires the start step even for untimed exams. The teacher can view the records alongside submitted answers. Only event types and timestamps are recorded, with throttling and a 500-event cap; no camera, screen recording, clipboard text or browsing history is collected. Browser events may reflect legitimate interruptions, and clients can bypass browser checks. They are review signals, never proof of cheating or automatic grade deductions.

Teachers can review and correct every mark, save pending marking, add feedback, and release results only after every question has a score. Released results are locked. A notification appears in linked parent accounts. Uploaded answer photos are restricted to JPEG/PNG/WebP, 2 MB per question, approximately 5 MB total per submission; photos and answers are available only to the owning teacher and linked parents.

## Optional photo analysis

AI is **off by default**. Exams and manual photo marking work without an API key. Set these server environment variables through Render's secret environment controls when an appropriate API account is available:

```text
EXAM_AI_ENABLED=true
OPENAI_API_KEY=<secret; never put in browser code or Git>
OPENAI_EXAM_MODEL=<a model available to your API project supporting image inputs and structured outputs>
```

The teacher chooses **Chambua picha kwa AI** for a submitted photo answer. The server sends the photo, answer text, question, teacher rubric, and the text of up to ten of that child's latest daily activities created before submission to OpenAI's Responses API, using `store: false`. No activity attachments or explicit student/parent identifiers are sent. Do not include unnecessary personal information in answer photos or activity text. Only enable analysis when this data use is appropriate for your school.

Daily activities provide reference context; this is not model training or permanent learning. The rubric remains the grading authority. AI output includes a transcription, feedback, marks, model name, and activity reference IDs. The server validates score bounds and marks uncertain responses pending. Questions requiring teacher presence never go to AI. Provider outages, missing credentials, malformed output, and unreadable answers remain pending for manual marking. The teacher approves the final result in every case. AI accuracy and real provider credentials must be checked with representative sample work before relying on it; the automated suite uses mocked AI responses and does not spend API credits.

References: [Responses API quickstart](https://developers.openai.com/api/docs/quickstart), [image inputs](https://developers.openai.com/api/docs/guides/images-vision), [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs).

Run `node --test test-*.cjs` for the complete suite. `test-exams.cjs` checks authorization, hidden answer keys, draft persistence, immutable submissions, automatic marks, pending results, manual release, image validation, and mocked AI behavior. Database tables are created idempotently at application startup.
