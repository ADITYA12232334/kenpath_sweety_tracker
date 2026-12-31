# Sweety

Sweety is a blood glucose tracker built with React, Node.js, Express, and PostgreSQL. Sign up to log up to four readings per day, manage past readings, and view daily, month-to-date, and previous-month reports.

![Sweety dashboard with the daily glucose summary, time slots, and reading form](docs/dashboard.png)

## Try it with Docker Compose

From the repository root, run the following commands with Docker Desktop or Docker Engine and Compose v2 running.

```sh
docker compose up --build --wait
docker compose exec app npm run db:seed
```

Open [Sweety on localhost](http://localhost:3001). All three local demo accounts use the password `SweetyDemo123!`.

| Account | Email | What to try |
| --- | --- | --- |
| Doctor | `doctor@sweety.example` | Switch between Aditya and Meera and review their reports |
| Aditya | `demo@sweety.example` | Add an evening reading and check the updated daily average |
| Meera Shah | `meera@sweety.example` | Review a shorter history with gaps between readings |

Compose starts PostgreSQL on a private network, initializes the schema, and serves React and the API together. Run `docker compose down` to stop the services. PostgreSQL keeps its data in a named volume. Set `PORT` in `.env` to use a different host port.

## Run locally with Node.js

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

Alternatively, to run just PostgreSQL in Docker for local development, start the container below. Once PostgreSQL is ready, run the second command to create the test database.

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

Use the demo credentials above. The seed script fills missing sample slots across this month and the previous month and assigns both demo patients to the demo doctor. It preserves existing readings. For an older local installation, rerun `npm run db:setup` and `npm run db:seed`, then restart the server. Existing accounts default to the patient role.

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

Use `npm run test:client` to run the React Testing Library tests alone. These cover invalid values, date and slot validation, duplicate retries, and editing on a full day. They run in jsdom without a database.

Use `npm run test:server` to run the API tests alone. They connect to `TEST_DATABASE_URL` and create and remove an isolated schema. They exercise bcrypt and session behavior, reading validation, simultaneous duplicate submissions, account isolation, reading edits and deletes, report boundaries, rounding, empty reports, daily trend values, pagination, read-only doctor access, and revoked assignments.

## Monthly trends and reading history

![Previous-month report with daily glucose averages](docs/previous-month.png)

- Select **Month-to-date** or **Previous month** to see the daily averages. Hover over a point or use the arrow keys while the chart is focused to see the value and reading count. Gaps indicate days without readings. The report average weights each individual reading equally.
- The reading log shows ten entries per page, newest date first and in slot order within each day. `GET /api/readings?page=1&limit=20` returns `readings` and `hasNext`. Page numbers start at 1 and the limit accepts 1–100. Omitting both parameters returns the full array.

## Doctor access

![Doctor viewing an assigned patient’s daily glucose report](docs/doctor.png)

Sign in as the demo doctor, select a patient from **Assigned patients**, then choose a date and report period. The refresh button reloads the assignments and readings. To see an update, add a reading as a patient in another browser profile and refresh the doctor view.

Public signup creates patient accounts. A database administrator manages doctor roles and assignments. The API checks the current assignment whenever a doctor requests a report. Doctors have read-only access to daily readings, summaries, and monthly charts.

To assign an additional registered patient to the demo doctor, replace `patient@example.com` below with the patient's email and run the query in the Sweety database.

```sql
INSERT INTO doctor_patients (doctor_id, patient_id)
SELECT d.id, p.id FROM users d CROSS JOIN users p
WHERE d.email = 'doctor@sweety.example' AND d.role = 'doctor'
  AND p.email = 'patient@example.com' AND p.role = 'patient'
ON CONFLICT DO NOTHING;
```

Deleting the corresponding row from `doctor_patients` revokes access on the next request.

## Screenshots

[Sign in](docs/sign-in.png) · [Reading log](docs/reading-log.png) · [Mobile overview](docs/mobile.png)

## Notes

- Readings are calendar dates in the configured `APP_TIME_ZONE`, which defaults to `Asia/Kolkata`. Reports use inclusive dates. For 15 October 2026, month-to-date covers 1–15 October and the monthly report covers 1–30 September.
- The four slots are Morning (fasting), After breakfast, After lunch, and After dinner. A PostgreSQL uniqueness constraint enforces one reading per user, date, and slot, which also caps the day at four entries. A duplicate gets a slot-specific error. The form displays the daily cap when the selected day is full.
- With more time, I’d add sign-in rate limiting, automatic cleanup of expired sessions, and end-to-end browser tests in continuous integration.
