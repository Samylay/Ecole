# Platform usability audit, 2026-09-30

## Product scope

A learner subscribes to a subject, pays, finds a scheduled class, joins its video
and chat in Google Meet, opens a recording, and downloads the teacher's documents.
The teacher maintains courses, schedules, recordings and materials. Administration
sets prices and confirms cash payments. The existing Nord Campus design,
French/English/Arabic, RTL and stable course/lesson identifiers remain in place.

The baseline was clean on branch `feature/expo-functions-worksheet`. All seven
existing Playwright tests passed. The broad project description that says auth is
mocked is outdated: accounts, roles, content, payments and access already use
SQLite. This work extends those existing services without a new schema or package.

## Findings and changes

| Surface | Observed problem | Result |
| --- | --- | --- |
| Home/catalogue | Eleven demo courses were marketed with invented popularity, instructors and video hours. Prices existed only in administration. | Public discovery leads with configured subject plans and the actual maths worksheet. Demonstration collections remain accessible at their original URLs for existing progress, without promotion as saleable courses. |
| Subscriptions/payments | A learner could not select a configured subject plan or request payment. DB courses advertised free enrolment even though the server rejected it. | Students choose a current plan and request cash payment. The server supplies the price and user identity, deduplicates pending requests atomically, and grants no access until admin confirmation. Existing plan amounts remain in centimes, despite the legacy column name `amount_dzd`. |
| Access | Course/lesson screens used a local enrolment cache as the main presentation signal. | Paid materials and quizzes require the server's protected content projection. Catalogue metadata contains no video/document URLs. Learners see subscription recovery actions rather than an empty player. Active and grace access are respected; expired access cannot fetch a live link or protected materials. |
| Schedule | Future sessions vanished until the 15-minute join window. Students had to hunt through individual course pages. | The dashboard lists the learner's scheduled classes, dates and course links. Joining opens in the existing time window. Past classes are excluded from the dashboard; owners/admins can inspect their authorized schedules. |
| Live discussion | Meet already supplies video and chat, but the platform did not explain where to use them. | Join opens Google Meet in a new tab. Lesson questions and teacher responses remain available through the existing persisted, access-controlled discussion. This work does not introduce a second live-chat provider. |
| Recordings | Demo clips were Big Buck Bunny and a music video. The editor accepts watch/short/youtu.be URLs while the player expects embeds. Empty recording URLs still produced a player, controls and an unavailable transcript pane. | Known demonstration clips are removed from seed content and filtered from DB projections. Supported YouTube URLs become embed URLs. Document-only lessons render documents, never a blank player. The non-working transcript pane is removed. |
| Homework | The actual PDF was attached to a hidden final algebra chapter and a separate acquisition page, behind an unused email/referral form. Other download buttons all opened the same placeholder PDF. | The original PDF appears in maths discovery, the dashboard and Resources, with direct viewing/download and no contact form. Its existing lesson URL and thirteen-exercise checklist remain available. Placeholder documents are removed from learner projections. |
| PDF preview | The app allowed only YouTube frames and returned `X-Frame-Options: DENY` on its own PDFs. | The app can embed same-origin documents. Public document responses allow only same-origin framing; other pages retain anti-framing protection. |
| Email/account creation | No SMTP configuration still reported mail as sent and printed passwordless tokens in logs. Staff-created accounts had no usable password without email activation. | Unconfigured email login is hidden and rejects requests consistently. Delivery-disabled mail returns false and logs no token. Email-dependent account creation is unavailable without delivery. Normal student signup/password login and cash access activation remain usable. |
| Parent/reminders/social proof | Parent progress was the parent's own data; time spent was invented. Reminder/notification toggles had no delivery. Teacher follow did not produce a useful action. Reviews and rating histograms were fabricated. | Parent access states its actual limitation; signup no longer promotes that unfinished role. Ineffective toggles, follow controls, fake reviews and ratings are removed. Existing parent accounts and learner data are preserved. |
| Teacher/admin workflow | Admin course selectors read only seed content. Default teacher images referred to missing files. | Admin selectors read authored course content and expose learner cash references. Teacher defaults use an existing asset, and course cards recover from missing images. |
| Offline | The service worker pre-cached `/offline`, which did not exist, failing installation. PDF navigation skipped its document-cache path. | An offline fallback exists, document navigation reaches the document cache, and offline text directs learners to files on their device. |
| Verification | Separate test files shared a scratch DB while running in parallel. Worker startup could delete the database after the server had opened it. Email side effects were not explicitly disabled. | Cleanup runs once before server startup, and shared-database tests run serially against a newly built verification server. Test SMTP delivery is explicitly disabled. Production `.next`, live service state and user databases are untouched. |
| Mobile/RTL | A long subscription title and native plan selector could stretch the single-column mobile grid. | Cards and selectors can shrink within the viewport. French and Arabic catalogue journeys check for horizontal overflow at 390 px. Arabic navigation and authentication use العيايدة. |

## Route coverage

- `/`, `/courses`, `/resources`: subject discovery, plan selection, honest empty
  and failure states, public maths downloads, mobile filters.
- `/signup`, `/signin`, `/onboarding`, `/profile`, `/auth/magic`: real password
  auth, intended-route return, locale/theme/profile settings, capability-gated
  recovery; removed unsupported reminder/parent promises.
- `/dashboard`, `/my-courses`: scheduled classes, current access, pending payments,
  available materials, resume and completion state.
- `/course/*`, lesson/quiz/certificate routes: protected assets, subscriptions,
  document-only lessons, notes, questions, quizzes and preserved progress URLs.
  Certificates and exam/review tools remain secondary legacy routes, not the
  platform's primary path or a claim of external accreditation.
- `/teacher/manage`, `/teacher/*`, `/admin`: existing role/owner boundaries,
  teacher authoring, Meet scheduling, pricing and cash confirmation.
- `/parent`: explicit unavailable linking state, no fabricated child data.
- `/terms`, `/privacy`, footer: legal pages remain. Inert About/Contact anchors
  are removed. A real privacy contact channel still needs an operator-provided
  address.
- APIs: catalogue asset boundary, current-user program/payment state, cash request
  idempotency, scheduled-class ownership/enrolment, existing question/answer scopes,
  teacher CRUD and admin access confirmation.

## External inputs still needed

The implementation cannot supply real teacher recordings, actual Meet URLs,
subject prices or a class timetable. Staff must enter those existing fields.
No prices, commercial periods or live sessions are seeded into production.

Chargily requires the user's account and API credentials before online payment
can be offered. Cash requests and admin confirmation work without that dependency.
SMTP credentials are still needed for emailed login/account activation. The live
chat uses Meet; persisted lesson discussion is available within the platform.
The PDF remains intentionally public. External unlisted video/Meet URLs have the
sharing characteristics of their provider; this work does not add a video host.

The privacy contact address, publication/retention migration, automated renewal
policy, account-sharing enforcement and optional OCR remain outside this pass.
Existing user data and prices must not be rewritten to resolve those decisions.

## Verification

Baseline: `npm run test:e2e`, 7/7 passed before implementation.
Final gate: `npm run typecheck && npm run test:e2e`; the Playwright server command
runs `npm run build:verify` before serving the resulting `.next-verify` build.
Result on 2026-09-30: typecheck and verification build passed; **11/11 browser
tests passed**. `git diff --check` passed. The published homework PDF and the
original content-inbox PDF have identical SHA-256 hashes.
Added journeys cover payment requests and repeated admin confirmation, private
and expired access, future/current schedules, normalized recording URLs,
student questions/teacher replies, the real PDF/checklist, mobile overflow,
unconfigured email and the offline fallback. Admin confirmation is exercised
through its browser screen, with an API retry checking idempotency. A retired
plan must leave its cash request pending and grant no entitlement.

Recording verification checks the normalized iframe URL with the external frame
mocked. It does not claim to validate a real teacher recording or an external
Meet call. The actual homework PDF is fetched, downloaded through the browser,
and previewed in the lesson. Checklist state survives reload.

Screenshots from the scratch fixtures are in `.scratch/audit/`: desktop dashboard,
French mobile catalogue and Arabic mobile catalogue. Existing tests also verify
dark-mode switching. These generated fixture screenshots are not production data.
