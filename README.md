# MediBand AI

**MediBand AI – Intelligent Patient Health Intelligence, Medical Memory and Emergency Response System**

A software-first full-stack healthcare workflow prototype. It combines a patient workspace, clinician review tools and hospital administration with synthetic medical records and simulated wearable readings. The code is structured to connect real devices later, but no physical hardware is required for the demo.

> **Safety:** This is a development prototype, not a medical device or clinical service. Sample patients, reports and readings are synthetic. Trend flags and document-extraction prompts are not diagnoses or treatment recommendations. Do not upload real patient data to the demo.

## What is included

- **Patient workspace:** sign in/register, editable profile, medical history, simulated readings, trend summaries, report upload, patient QR identity, allergies/medicine list, emergency capsule and consent settings.
- **Doctor workspace:** authorized patient search (including QR token lookup), graph and history review, report-extraction flags, health-change prompts, review decisions and clinician notes.
- **Hospital admin:** user/role management, audit trail and hospital settings.
- **Medical memory:** clickable graph in the browser; the API builds its graph with NetworkX and links extracted entities back to source records.
- **Health-change detector:** synthetic heart rate, blood pressure, SpO₂ and temperature samples; rolling baseline, robust outlier prompts and Isolation Forest candidate scoring. The API returns an explanation and marks simulated readings explicitly.
- **Report processing:** PDF text extraction with PyMuPDF; image/scanned-PDF OCR through OpenCV, Pytesseract and Tesseract; date, identifier, medicine, allergy and condition entity hints; possible duplicate/identifier/mention-overlap prompts. Clinical interpretation remains with a clinician.
- **Emergency capsule:** limited JSON payload encrypted with AES-256-GCM. Opening requires role/consent checks, a purpose and an audit event.
- **Backend:** FastAPI REST API, SQLAlchemy models, Pydantic validation, JWT bearer auth, bcrypt password hashing, role-based access, consent checks, audit logs and Alembic bootstrap migration.
- **Database:** PostgreSQL with Docker Compose, plus SQLite for a quick local API run.
- **Frontend:** React + Vite, Tailwind CSS, React Router, Recharts, Axios and QR rendering.

## Run the frontend demo

```bash
cd mediband-ai
npm install
npm run dev
```

Open the Vite URL shown in the terminal. When the FastAPI service is not running, the UI uses local synthetic data. The role selector lets you preview patient, doctor and hospital-admin workspaces. Browser uploads stay in that browser session when the API is disconnected.

## Run the API with SQLite

Python 3.10+ is required. The project defaults to SQLite for local development.

```bash
cd backend
python -m venv .venv
# macOS/Linux
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env
```

For the shortest local setup, set these values in `backend/.env`:

```dotenv
APP_ENV=development
DATABASE_URL=sqlite:///./mediband.db
JWT_SECRET_KEY=local-only-replace-this-secret
CAPSULE_ENCRYPTION_KEY=
CORS_ORIGINS=http://localhost:5173
DEMO_PASSWORD=Demo-Only-2026!
```

Then start the API:

```bash
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

In a second terminal, run `npm run dev` from the repository root. Vite proxies `/api/*` to the FastAPI service. API docs are available at `http://localhost:8000/docs`.

The development-only capsule key fallback is intentionally deterministic so seeded demo data can be read locally. **Never use it for real data.** Configure a fresh 32-byte key before deployment:

```bash
openssl rand -hex 32
```

Set that 64-character hex value as `CAPSULE_ENCRYPTION_KEY` and use a separate random `JWT_SECRET_KEY`. In production, set `APP_ENV=production`; startup seeding/table creation is disabled and the application refuses the development JWT secret. Apply Alembic migrations explicitly before starting the API.

## Run with PostgreSQL and Docker

```bash
docker compose up --build
```

This starts PostgreSQL 16 and the FastAPI service. The Compose credentials and encryption key are **local-development examples only**. For any deployment, replace all secrets, passwords, origins, upload policy and database credentials. Start the frontend separately with `npm run dev`.

## Demo accounts

Seeded automatically only when `APP_ENV=development` and the database is empty:

| Role | Email | Password |
|---|---|---|
| Patient | `patient@mediband.demo` | `Demo-Only-2026!` |
| Doctor | `doctor@mediband.demo` | `Demo-Only-2026!` |
| Hospital admin | `admin@mediband.demo` | `Demo-Only-2026!` |

Additional synthetic users are seeded for patient lookup and care-team examples. Use the sign-in page's role selector to switch demo account. The UI also supports a local-only role preview without a token, so its role switcher is not an authentication boundary.

## Useful commands

```bash
# Frontend production build
npm run build

# Backend tests
cd backend && pytest -q

# Generate a new Alembic revision after changing models
cd backend && alembic revision --autogenerate -m "describe change"
```

## Main API routes

- `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
- `GET/PATCH /patients/me`, `GET /patients/{patient_id}`, `GET /patients`, `GET /patients/identity/{token}`
- `GET /analytics/patients/{patient_id}/readings`, `GET /analytics/patients/{patient_id}/summary`
- `POST /analytics/patients/{patient_id}/readings/{reading_id}/review`
- `GET /memory/patients/{patient_id}`
- `POST /reports`, `GET /reports/patients/{patient_id}`, `GET /reports/{record_id}/document`, `POST /reports/{record_id}/review`
- `GET /capsules/{patient_id}`, `PUT /capsules/me`
- `GET /consents/patients/{patient_id}`, `PUT /consents/me`
- `POST /notes/patients/{patient_id}`
- `GET /admin/users`, `PATCH /admin/users/{user_id}`, `GET /admin/audit`, `GET/PUT /admin/hospital`

Every patient-data endpoint checks self-access, administrator role, or active clinician consent as applicable. Emergency capsule access has its own scope check and requires a reason. Audit events are stored for record access and administrative actions.

## Architecture notes and known prototype limits

- The last line of the supplied brief ended after “Latest available health…”. For the emergency capsule, this prototype interprets that as a **latest available health snapshot** and labels it simulated.
- The built-in reading stream and all example records are artificial. New patient registrations receive a synthetic 30-day sample stream only in development; production registration does not create sample readings. Device integration can be added behind the `source` field on `HealthReading`; a wearable integration should preserve provenance, timestamps, consent and data-quality checks.
- OCR and NLP are probabilistic. The extraction pipeline uses PyMuPDF, Tesseract and a local spaCy `EntityRuler` vocabulary where available, with simple rule-based fallback. It never treats an extracted entity as verified fact.
- The medicine/allergy prompt is a source-text mention review—not a drug-interaction or clinical compatibility engine.
- PostgreSQL/Alembic, JWT and AES-GCM are implemented as a starting point, not a security or regulatory certification. A real deployment needs threat modeling, key management/rotation, encrypted storage and backups, malware scanning, rate limits, MFA, consent/legal workflows, retention policy, monitoring and jurisdiction-specific clinical/privacy review.
- The emergency QR value is a demo identity reference only. A production identity token should be opaque, appropriately short-lived/rotatable, and must not contain PHI; record access must still be authorized server-side.
