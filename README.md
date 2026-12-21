# PathPrism

PathPrism is a student career exploration app for Classes 9–12. It uses Node.js 20+, Express, SQLite and static HTML/CSS/JavaScript. Career interest profiles are illustrative RIASEC-style matches for reflection; this is not a validated psychometric instrument or a promise of admission or employment.

## Run locally

1. Install Node.js 20 or later.
2. In this folder, run `npm install`.
3. Copy `.env.example` to `.env` and replace `JWT_SECRET` with a private random value at least 32 characters long. For links opened on another device, set `APP_URL` to a reachable HTTPS address. When SMTP is configured, password-reset and parent-consent link emails are blocked if `APP_URL` points to localhost. Add SMTP credentials only for password reset, parental consent, and optional email features. Use an email provider app password or SMTP token, never your normal account password. Keep `.env` private.
4. Run `npm start` and open `http://localhost:3000/`.
5. Run `npm test` to execute the full integration and regression suite. Run `npm run check` for project-wide JavaScript syntax, JSON validation, and the same suite. Run `npm audit` to review dependency advisories.

The local SQLite database is created at `db/pathprism.sqlite` unless `DB_PATH` is set. Back it up to preserve local accounts and progress. This is a development setup, not a public hosting configuration. Production cookies are automatically marked Secure.

## Deployment and persistence

Deploy with Node.js 20 or later over HTTPS and set `NODE_ENV=production`. SQLite needs a persistent disk or volume mounted for the lifetime of the application: set `DB_PATH` to an absolute path on that persistent storage. Do not store the database in an ephemeral app directory; redeploys can replace that directory and lose accounts and assessment progress. Back up the SQLite database and its `-wal`/`-shm` files consistently while the server is stopped, or use SQLite's online backup API; verify that a restore works.

Set `APP_URL` to the exact public HTTPS origin used for reset and parental-consent links. If PathPrism is behind a reverse proxy, `TRUST_PROXY` is a non-negative integer hop count used to read client IPs for rate limiting. It defaults to `0` in development and `1` in production. Set it to the number of trusted proxy hops in your deployment; do not trust forwarded IP headers from untrusted clients or proxies.

## Account and privacy flow

Registration accepts `{name,email,username,password,classLevel,consent,ageGroup,parentConsentCode?,usernameEmailConsent?}`. Username is 3–30 characters from letters, numbers, `.`, `_`, and `-`; passwords are 8–72 UTF-8 bytes. Sign-in uses username and password. Passwords are hashed and are never sent by email. The optional username email is separate from registration.

For an under-18 student, the interface asks a parent or guardian to review the privacy notice and confirm before the student's account details are entered. The app uses a guardian email link plus one-time code. This verifies access to an email inbox and records a declaration; it does not independently verify identity or relationship. Collect only the details needed for the account and saved assessment. A lawyer familiar with Indian data protection law should review the consent flow, notice, retention, deletion and deployment before real students use the service.

Emailing a report is optional and separate from account creation. On the result page, the student can request a PDF copy at the account email. The server reports whether the mail provider accepted the request; this does not guarantee delivery. No password is included. SMTP configuration is optional; without it, report results remain saved and the PDF can be printed locally. Reset and parental-consent links require an `APP_URL` the recipient can reach; localhost links are blocked when SMTP is configured.

## API

- `GET /api/health` — service health.
- `POST /api/auth/register` — create account using the fields above.
- `POST /api/auth/login` — `{username,password}`.
- `POST /api/auth/logout` — clear the session cookie.
- `POST /api/auth/forgot-password` — `{username}`; always returns a generic response. If configured, emails a short-lived reset link.
- `POST /api/auth/reset-password` — `{token,password,passwordConfirm}`; changes the password and invalidates existing sessions and reset links.
- `GET /api/me` — current account.
- `GET /api/me/export` — download current account, saved careers, and assessment history as JSON.
- `DELETE /api/me` — `{password}` confirmation required; deletes account and related saved data.
- `POST /api/parental-consent/request` — `{parentEmail}`.
- `POST /api/parental-consent/confirm` — `{token,guardianDeclaration:true}`; returns a one-time code for the student.
- `POST /api/parental-consent/verify` — `{code}`.
- `POST /api/tests` — optional `{questionBankVersion}`; new attempts use `v4`. Previously created `v3` attempts remain resumable but cannot be created again.
- `POST /api/tests/:id/start` — starts or resumes the timer; returns `{startedAt,expiresAt,remainingSeconds}` and returns `409` if already submitted.
- `POST /api/guest/score` — `{answers}` for a complete 45-question guest attempt; returns the result without answer-key details and is rate limited.
- `PATCH /api/tests/:id` — partial `{answers,scores,result,status}`; completed results are validated and cannot be changed.
- `GET /api/tests` and `GET /api/tests/:id` — saved attempt history/details.
- `DELETE /api/tests/:id` — delete one saved attempt.
- `POST /api/tests/:id/email-report` — `{reportConsent:true}` for an optional PDF email. This consent is separate from registration.
- `GET /api/saved-careers`, `POST /api/saved-careers` (`{careerId}`), and `DELETE /api/saved-careers/:careerId` — saved career list and edits.

Account and assessment routes require the HTTP-only same-site session cookie. Request JSON is limited to 64 KB. User ownership is checked on saved records. Sign-up, login and reset endpoints have rate limits.

## Career and assessment data

`data/questions.json` is the private 90-item question bank. `public/data/questions.json` contains the same question text, options and IDs, with answer keys removed. New `v4` attempts use the 45 IDs listed in `public/data/site-config.json` and a 30-minute timer. New attempts require one saved answer per question in order; earlier questions cannot be reopened, and saved answers submit when time expires. The 5-question preview remains separate. Existing `v3` attempts keep their original 90-question bank and timer so saved work can be resumed. Authenticated and guest results are scored server-side; guest results do not return answer-key details. Knowledge results are reported as correct/total by skill; unanswered personality dimensions show “not enough data”. Career match ranks are based on illustrative RIASEC-style profiles and the student's available interest profile. Each career keeps subjects, eligibility, exams, courses and next steps. Verify those details with the official institution because requirements can change.


## Files that need manual review

- `db/index.js`: migration against a copy of any existing SQLite database.
- PDF output: open a generated PDF and verify page breaks, legibility and answer details.
- Privacy notice and parental consent: obtain review from an Indian privacy lawyer before launch.
- Email delivery: verify SMTP sender authentication and check the report/reset emails in the actual mailbox.

Three.js is loaded only after the hero enters view on supported desktop devices. Mobile and reduced-motion users receive the static visual fallback.
