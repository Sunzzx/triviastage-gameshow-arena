# TriviaStage — Live Topic Game-Show Arena

Turn **any topic** into a timed, multi-tier game-show quiz powered by live knowledge extraction—complete with `50:50`, `Host Hint`, `Skip` lifelines, `1x–3x` streak multipliers, Web Audio API stage sound effects, source-verified explanations, and shareable scorecards.

## Features
- **Any-Topic Serverless Engine (`/api/quiz`):** Fetches live Wikipedia summaries and builds verifiable 4-option concept and year-milestone questions with zero static question decks.
- **Game-Show Stage UI:** 20-second countdown timer, keyboard shortcuts (`1-4`, `H`, `S`, `Enter`), streak multipliers, and Web Audio stage sound effects.
- **Freemium & Lead Capture:** 3 free custom shows/day in `localStorage`, Pro Showrunner upgrade modal, and beta waitlist capture.

## Local Development & Tests
```bash
npm test
npx vercel dev
```
