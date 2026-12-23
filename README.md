# 한글파티 2.0 | 사랑한글학교

Teacher-led Korean-language classroom quiz show. Static HTML, CSS, JavaScript and original vector guardian badges; no runtime packages or remote APIs.

## Classroom use

- 2–4 teams: 청룡, 주작, 백호, 현무, with editable team names.
- Select a class level (0–4) and a difficulty adjustment (−2…+2, clamped to 0–4). Six learning categories, 2–5 point tiers, and optional timed play. 300 draft questions, with two alternatives per category / classroom level / point tier; teachers should review the question bank for their learners. Open-ended answers are sample answers, not exhaustive accepted answers.
- The teacher reads and adjudicates each question. Before revealing the answer, another team may attempt it, or a team may use its retry/hint. Selecting a question alone does not consume the tile. Cancel an accidental selection before revealing/attempting.
- Correct answers can bank points or use the optional roulette (two uses/team). Only the current question's reward changes; accumulated points cannot be swapped by chance. Shields prevent a reduced wheel award once. Extra challenges are independent 100-point questions. 
- **± 점수 조정** supports direct addition/subtraction, and **두 팀 점수 동시에 정정** transfers an incorrectly assigned amount in one transaction. Negative totals are rejected; change records and undo are available. Undo rolls back the previous meaningful action; an audit entry records the reversal.
- After each question, review the answer and explanation. A common final challenge is teacher-scored for all teams. Ties are recognized. Export the learning record as local text.
- State is saved locally if browser storage is available; no student data is sent to a server. Refresh resumes the stored game (timer restarts on reopening). 
- Desktop and landscape use a viewport-fitting board; narrow portrait screens intentionally allow scrolling. Fullscreen depends on browser and embedding permissions. Reduced-motion preference is respected.

## Tests

`node --test tests/engine.test.cjs`

Browser smoke tests: `npm install --no-save --package-lock=false playwright@1.56.1`, `npx playwright install chromium`, `node tests/browser.cjs`. Set CHROMIUM_EXECUTABLE for a system Chromium installation.

Question-bank language and historical accuracy need human review; automated checks cover structure and game mechanics, not comprehensive educational validation.
