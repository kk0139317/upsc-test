# Study & Revision — GitHub + Vercel

Existing bilingual dashboard, 20 Polity JSON sets (2,000 questions), two independent profiles, saved attempts, import and review. This port uses Vercel Node functions and Turso (remote SQLite/libSQL) for persistent data. No hosting-specific OpenAI service is required.

## Setup
1. Create a **private** GitHub repository. Extract this archive and upload its contents at the repository root (including hidden configuration files). Do not upload `.env` or `node_modules`. Keep it private because JSON files contain answer keys.
2. Create a database at https://turso.tech and obtain its database URL and auth token from its dashboard.
3. Install Node.js 22, run `npm install`, and set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in your local `.env`. See `.env.example` for the format.
4. Run `npm run db:setup` once to create the remote tables. It is safe to rerun. Alternatively run `drizzle/0000_study.sql` in the database SQL console once.
5. Import the GitHub repository at https://vercel.com/new. Framework preset: Other; root: repository root; build: `npm run build`; output: `public`; Node 22. In Vercel, go to **Settings → Environment Variables** and add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` to **Production**. Also enable **Preview** if you want sign-in on preview deployments. Redeploy after adding or changing these values.
6. Open the deployed URL and sign in as `kundan` or `ananya` using their generated passwords. The server stores both password hashes in `worker/index.js`. Test both profiles before relying on the deployment.

## Troubleshoot Vercel sign-in

Open `/api/me` on the deployment while signed out. A working API responds with HTTP 401 and `{"error":"Sign in to your study account"}`. A 503 response points to missing or invalid deployment configuration. If the API responds with 401 and valid credentials still fail to sign in, check the Vercel runtime logs for the sign-in request, verify the Turso URL and token, and make sure step 4 was run against that same database.

## Local testing
`npm run dev` starts the original local SQLite adapter at http://localhost:4173. It uses a separate local database, not Turso. `npm test` runs the original bank and API regression tests using `KUNDAN_PASS` and `ANANYA_PASS` in `.env`. These values must match the generated profile passwords.

## Add subjects
Copy a compatible 100-question JSON into `question-bank/<subject>/` and redeploy, or use the administrator Import JSON screen to add a set immediately to the shared remote database. See `question-bank/SCHEMA.md`. Keep set IDs unique. Existing sets must not be edited after attempts have been recorded. The manifest is for the original bank regression test; the build discovers JSON recursively.

## Limitations
Existing hosted attempts are not included in this source archive; the new database starts empty. Legacy browser import only works when the old browser data is accessible on the same origin. Original GT-01-B baseline is unconfirmed; verify before relying on it. Question bank is structurally validated, not independently expert-reviewed. Keep passwords and database tokens private. Rotate weak initial passwords before sharing the URL.
