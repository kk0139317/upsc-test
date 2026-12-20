# Study & Revision — GitHub + Vercel

Existing bilingual dashboard, 20 Polity JSON sets (2,000 questions), two independent profiles, saved attempts, import and review. Vercel runs with browser storage by default. Turso can sync progress across devices.

## Setup
1. Import the repository at https://vercel.com/new. `vercel.json` sets the build command and output directory. Keep `.env` and `node_modules` out of Git.
2. Open the deployed URL and sign in as `kundan` or `ananya` with their generated passwords. `worker/index.js` contains the password hashes. You can sign in without setting environment variables on Vercel.
3. In browser mode, progress and imported sets are stored on the current browser and device. Clearing that site's browser data deletes this progress.

## Optional sync with Turso

1. Create a database at https://turso.tech and put its URL and auth token in your local `.env` using the names in `.env.example`.
2. Run `npm run db:setup` to create the tables. It is safe to rerun.
3. Add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` to Vercel's **Production** environment variables and redeploy. Progress saved in browser mode stays in that browser when you switch to Turso.

## Local testing
`npm run dev` starts the original local SQLite adapter at http://localhost:4173. It uses a separate local database, not Turso. `npm test` runs the original bank and API regression tests using `KUNDAN_PASS` and `ANANYA_PASS` in `.env`. These values must match the generated profile passwords.

## Add subjects
Copy a compatible 100-question JSON into `question-bank/<subject>/` and redeploy, or use the administrator Import JSON screen to add a set immediately to the active workspace. See `question-bank/SCHEMA.md`. Keep set IDs unique. Existing sets must not be edited after attempts have been recorded. The manifest is for the original bank regression test; the build discovers JSON recursively.

## Limitations
Existing hosted attempts are not included in this source archive; the new database starts empty. Legacy browser import only works when the old browser data is accessible on the same origin. Original GT-01-B baseline is unconfirmed; verify before relying on it. Question bank is structurally validated, not independently expert-reviewed. Keep passwords and database tokens private. Rotate weak initial passwords before sharing the URL.
