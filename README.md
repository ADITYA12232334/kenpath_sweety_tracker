# Sweety

Sweety is a blood glucose tracker built with React, Node.js, Express, and PostgreSQL. Sign up to log up to four readings per day, manage past readings, and view daily, month-to-date, and previous-month reports.

![Sweety dashboard with the daily glucose summary, time slots, and reading form](docs/dashboard.png)

## Run locally

You’ll need Node.js 22.12 or newer, npm, and PostgreSQL. From the project directory, install dependencies and copy the environment template.

```sh
npm ci
cp .env.example .env
```

Create the development and test databases using a PostgreSQL administrator account. For example, open `psql` as the administrator and run the following.

```sql
CREATE ROLE sweety LOGIN PASSWORD 'sweety_dev';
CREATE DATABASE sweety OWNER sweety;
CREATE DATABASE sweety_test OWNER sweety;
```

If PostgreSQL is available through Docker, this command starts a development database that matches the environment template. Run the next command to create the test database too.

```sh
docker run --name sweety-db -d \
  -e POSTGRES_USER=sweety -e POSTGRES_PASSWORD=sweety_dev -e POSTGRES_DB=sweety \
  -p 127.0.0.1:5432:5432 -v sweety-data:/var/lib/postgresql/data postgres:17
docker exec sweety-db psql -U sweety -d sweety -c "CREATE DATABASE sweety_test"
```

Update `DATABASE_URL` and `TEST_DATABASE_URL` if your hostname, ports, or credentials differ. Initialize the schema and optionally load sample readings.

```sh
npm run db:setup
npm run db:seed
```

The demo login is `demo@sweety.example` with password `SweetyDemo123!`. The seed script fills missing demo slots relative to the current date and preserves existing readings. Use the demo account on a local database.

Start the API and client in separate terminals.

```sh
npm run dev:server
npm run dev:client
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Vite proxies API requests to Express on port 3001 by default.

To serve the built frontend and API together, run `npm run build` followed by `npm start` and open [http://localhost:3001](http://localhost:3001). For an HTTPS deployment, start Express with `NODE_ENV=production` to enable Secure session cookies.

## Tests

```sh
npm test
```

The API tests connect to `TEST_DATABASE_URL` and create and remove an isolated schema. They exercise bcrypt and session behavior, reading validation, simultaneous duplicate submissions, account isolation, reading edits and deletes, report boundaries, rounding, and empty reports.

## Screenshots

[Sign in](docs/sign-in.png) · [Previous-month report](docs/previous-month.png) · [Reading log](docs/reading-log.png) · [Mobile overview](docs/mobile.png)

## Notes

- Readings are calendar dates in the configured `APP_TIME_ZONE`, which defaults to `Asia/Kolkata`. Reports use inclusive dates. For 15 October 2026, month-to-date covers 1–15 October and the monthly report covers 1–30 September.
- The four slots are Morning (fasting), After breakfast, After lunch, and After dinner. A PostgreSQL uniqueness constraint enforces one reading per user, date, and slot, which also caps the day at four entries. A duplicate gets a slot-specific error. The form displays the daily cap when the selected day is full.
- With more time, I’d add sign-in rate limiting, automatic cleanup of expired sessions, and repeatable frontend tests for the reading form.
