from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4
import mimetypes

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import select, desc
from sqlalchemy.orm import Session

from app.core.config import APP_ENV, CORS_ORIGINS, MAX_UPLOAD_BYTES, UPLOAD_DIR
from app.db import Base, SessionLocal, engine, get_db
from app.dependencies import get_current_user, require_roles
from app.models import AuditLog, Consent, DoctorNote, EmergencyCapsule, HealthReading, Hospital, MedicalRecord, PatientProfile, User, utcnow
from app.schemas import (
    AdminUserPatch, AlertReviewRequest, CapsuleUpdate, ConsentUpdate, DoctorNoteCreate, HospitalUpdate,
    LoginRequest, PatientProfileUpdate, RegisterRequest, ReportReviewRequest, TokenResponse, UserResponse,
)
from app.security import create_access_token, hash_password, verify_password
from app.seed import seed_demo_data, seed_simulated_readings
from app.services.analytics import analyze_readings
from app.services.crypto import decrypt_payload, encrypt_payload
from app.services.documents import compare_report, extract_entities, extract_text, sha256_file
from app.services.memory import build_memory_graph

UTC = timezone.utc
app = FastAPI(
    title="MediBand AI API",
    version="0.1.0",
    description="Patient health intelligence, medical memory and emergency capsule API. Demo records are synthetic.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.on_event("startup")
def initialize_demo_database():
    # Quick-start behavior for local development. Production deployments should apply Alembic migrations.
    if APP_ENV != "production":
        Base.metadata.create_all(bind=engine)
        with SessionLocal() as db:
            seed_demo_data(db)


def add_audit(db: Session, actor_id: str | None, action: str, resource: str = "", patient_id: str | None = None, outcome: str = "allowed", details: dict | None = None):
    db.add(AuditLog(actor_id=actor_id, patient_id=patient_id, action=action, resource=resource, outcome=outcome, details=details or {}))
    db.flush()


def _is_expired(expires_at: datetime | None) -> bool:
    if not expires_at:
        return False
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    return expires_at <= datetime.now(UTC)

def authorize_patient(db: Session, actor: User, patient_id: str, scope: str = "medical_history") -> tuple[User, PatientProfile]:
    patient = db.get(User, patient_id)
    profile = db.get(PatientProfile, patient_id)
    if not patient or patient.role != "patient" or not profile:
        raise HTTPException(status_code=404, detail="Patient profile not found")
        add_audit(db, actor.id, "Patient record access", scope, patient_id)
        return patient, profile
    if actor.role == "admin":
        add_audit(db, actor.id, "Administrative patient access", scope, patient_id, details={"role": "admin"})
        return patient, profile
    if actor.role == "doctor":
        consent = db.scalar(select(Consent).where(Consent.patient_id == patient_id, Consent.doctor_id == actor.id, Consent.granted.is_(True)))
        scope_aliases = {"medical_history": {"medical_history"}, "reports": {"reports"}, "health_trends": {"health_trends"}, "emergency_capsule": {"emergency_capsule"}}
        allowed_scopes = set(consent.scopes or []) if consent else set()
        has_scope = bool(allowed_scopes.intersection(scope_aliases.get(scope, {scope})))
        if consent and not _is_expired(consent.expires_at) and has_scope:
            add_audit(db, actor.id, "Consent-authorized patient access", scope, patient_id, details={"consent_id": consent.id})
            return patient, profile
    add_audit(db, actor.id, "Patient access denied", scope, patient_id, outcome="denied", details={"role": actor.role})
    db.commit()
    raise HTTPException(status_code=403, detail="Active patient consent is required for this record")


def _user_payload(user: User, profile: PatientProfile | None = None) -> dict:
    result = {"id": user.id, "name": user.name, "email": user.email, "role": user.role, "is_active": user.is_active}
    if profile:
        result.update({
            "patient_code": profile.patient_code,
            "date_of_birth": profile.date_of_birth,
            "blood_type": profile.blood_type,
            "emergency_contact": profile.emergency_contact or {},
            "allergies": profile.allergies or [],
            "medications": profile.medications or [],
            "conditions": profile.conditions or [],
        })
    return result


def _record_payload(record: MedicalRecord) -> dict:
    return {
        "id": record.id,
        "title": record.title,
        "category": record.record_type,
        "date": record.recorded_at.isoformat(),
        "source": record.source,
        "status": record.status,
        "extracted_text": record.extracted_text,
        "entities": record.entities or {},
        "flags": record.flags or [],
        "original_filename": record.original_filename,
        "mime_type": record.mime_type,
    }


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "mediband-ai-api", "environment": APP_ENV, "synthetic_demo_seed": APP_ENV != "production"}


@app.post("/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user_id = str(uuid4())
    patient_code = f"MB-{uuid4().hex[:6].upper()}"
    user = User(id=user_id, name=payload.name.strip(), email=email, hashed_password=hash_password(payload.password), role="patient", is_active=True)
    profile = PatientProfile(user_id=user_id, patient_code=patient_code, allergies=[], medications=[], conditions=[], emergency_contact={})
    db.add_all([user, profile])
    db.flush()
    latest = seed_simulated_readings(db, user_id) if APP_ENV != "production" else {}
    capsule_payload = {
        "patient_id": user_id,
        "patient_code": patient_code,
        "allergies": [],
        "medications": [],
        "conditions": [],
        "emergency_contact": {},
        "latest_health": f"Simulated snapshot · {datetime.now(UTC).date().isoformat()}: HR {latest['heart_rate']} bpm · BP {latest['systolic_bp']}/{latest['diastolic_bp']} mmHg · SpO2 {latest['spo2']}% · temperature {latest['temperature']} °C" if latest else None,
    }
    nonce, ciphertext = encrypt_payload(capsule_payload)
    db.add(EmergencyCapsule(patient_id=user_id, nonce=nonce, ciphertext=ciphertext, key_version="v1"))
    add_audit(db, user_id, "Patient account registered", "user_profile", user_id)
    db.commit()
    return TokenResponse(access_token=create_access_token(user.id, user.role), role=user.role, user_id=user.id)


@app.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.hashed_password) or not user.is_active:
        if user:
            add_audit(db, user.id, "Sign-in failed", "authentication", outcome="denied")
            db.commit()
        raise HTTPException(status_code=401, detail="Email or password is incorrect")
    add_audit(db, user.id, "Sign-in successful", "authentication")
    db.commit()
    return TokenResponse(access_token=create_access_token(user.id, user.role), role=user.role, user_id=user.id)


@app.get("/auth/me", response_model=UserResponse)
def current_profile(user: User = Depends(get_current_user)):
    return user


@app.get("/patients")
def list_patients(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role == "patient":
        profile = db.get(PatientProfile, user.id)
        return [_user_payload(user, profile)] if profile else []
    if user.role == "admin":
        patients = db.scalars(select(User).where(User.role == "patient").order_by(User.name)).all()
    elif user.role == "doctor":
        consents = db.scalars(select(Consent).where(Consent.doctor_id == user.id, Consent.granted.is_(True))).all()
        valid_ids = [item.patient_id for item in consents if not _is_expired(item.expires_at)]
        patients = db.scalars(select(User).where(User.role == "patient", User.id.in_(valid_ids)).order_by(User.name)).all() if valid_ids else []
    else:
        raise HTTPException(status_code=403, detail="Insufficient role")
    results = []
    for patient in patients:
        add_audit(db, user.id, "Patient directory searched", "patient_directory", patient.id)
        results.append(_user_payload(patient, db.get(PatientProfile, patient.id)))
    db.commit()
    return results


@app.get("/patients/identity/{identity_token}")
def resolve_patient_identity(identity_token: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role not in {"doctor", "admin"}:
        raise HTTPException(status_code=403, detail="Clinician or administrator role required")
    token_value = identity_token.removeprefix("MEDIBAND:").strip()
    profile = db.scalar(select(PatientProfile).where(PatientProfile.patient_code == token_value))
    if not profile:
        raise HTTPException(status_code=404, detail="Patient identity token not found")
    patient, profile = authorize_patient(db, user, profile.user_id, "medical_history")
    db.commit()
    return _user_payload(patient, profile)


@app.get("/patients/me")
def get_my_patient_profile(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role != "patient":
        raise HTTPException(status_code=403, detail="Patient role required")
    patient, profile = authorize_patient(db, user, user.id)
    db.commit()
    return _user_payload(patient, profile)


@app.patch("/patients/me")
def update_my_patient_profile(payload: PatientProfileUpdate, db: Session = Depends(get_db), user: User = Depends(require_roles("patient"))):
    profile = db.get(PatientProfile, user.id)
    if not profile:
        raise HTTPException(status_code=404, detail="Patient profile not found")
    updated_fields = payload.model_dump(exclude_unset=True)
    changed_field_names = list(updated_fields.keys())
    if "name" in updated_fields:
        user.name = updated_fields.pop("name")
    if "email" in updated_fields:
        email = updated_fields.pop("email")
        if email is None:
            raise HTTPException(status_code=422, detail="Email address cannot be empty")
        email = str(email).lower()
        duplicate = db.scalar(select(User).where(User.email == email, User.id != user.id))
        if duplicate:
            raise HTTPException(status_code=409, detail="That email address is already in use")
        user.email = email
    for key, value in updated_fields.items():
        setattr(profile, key, value)
    capsule = db.get(EmergencyCapsule, user.id)
    capsule_payload = {}
    if capsule:
        try:
            capsule_payload = decrypt_payload(capsule.nonce, capsule.ciphertext)
        except Exception:
            raise HTTPException(status_code=503, detail="Emergency capsule key is unavailable; profile changes were not saved")
    capsule_payload.update({
        "patient_id": user.id,
        "patient_code": profile.patient_code,
        "allergies": profile.allergies or [],
        "medications": profile.medications or [],
        "conditions": profile.conditions or [],
        "emergency_contact": profile.emergency_contact or {},
        "latest_health": capsule_payload.get("latest_health"),
    })
    nonce, ciphertext = encrypt_payload(capsule_payload)
    if capsule:
        capsule.nonce = nonce
        capsule.ciphertext = ciphertext
        capsule.updated_at = utcnow()
    else:
        db.add(EmergencyCapsule(patient_id=user.id, nonce=nonce, ciphertext=ciphertext, key_version="v1"))
    add_audit(db, user.id, "Patient profile updated", "patient_profile", user.id, details={"fields": changed_field_names, "capsule_synced": True})
    db.commit()
    return _user_payload(user, profile)


@app.get("/patients/{patient_id}")
def get_patient(patient_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    patient, profile = authorize_patient(db, user, patient_id, "medical_history")
    db.commit()
    return _user_payload(patient, profile)


@app.get("/analytics/patients/{patient_id}/readings")
def get_readings(patient_id: str, days: int = Query(default=30, ge=1, le=365), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    authorize_patient(db, user, patient_id, "health_trends")
    cutoff = datetime.now(UTC) - timedelta(days=days)
    readings = db.scalars(select(HealthReading).where(HealthReading.patient_id == patient_id, HealthReading.recorded_at >= cutoff).order_by(HealthReading.recorded_at)).all()
    db.commit()
    return [{"id": row.id, "metric": row.metric, "value": row.value, "unit": row.unit, "recorded_at": row.recorded_at.isoformat(), "source": row.source, "is_simulated": row.is_simulated} for row in readings]


@app.get("/analytics/patients/{patient_id}/summary")
def get_health_summary(patient_id: str, days: int = Query(default=30, ge=1, le=365), db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    authorize_patient(db, user, patient_id, "health_trends")
    cutoff = datetime.now(UTC) - timedelta(days=days)
    readings = db.scalars(select(HealthReading).where(HealthReading.patient_id == patient_id, HealthReading.recorded_at >= cutoff).order_by(HealthReading.recorded_at)).all()
    summary = analyze_readings(readings)
    db.commit()
    return summary


@app.post("/analytics/patients/{patient_id}/readings/{reading_id}/review")
def review_health_alert(patient_id: str, reading_id: str, payload: AlertReviewRequest, db: Session = Depends(get_db), user: User = Depends(require_roles("doctor"))):
    authorize_patient(db, user, patient_id, "health_trends")
    reading = db.get(HealthReading, reading_id)
    if not reading or reading.patient_id != patient_id:
        raise HTTPException(status_code=404, detail="Reading not found")
    note = DoctorNote(patient_id=patient_id, doctor_id=user.id, body=payload.note or "Health-change prompt reviewed.", review_decision=payload.review_status)
    db.add(note)
    add_audit(db, user.id, "Health-change alert reviewed", reading_id, patient_id, details={"review_status": payload.review_status})
    db.commit()
    return {"status": "saved", "reading_id": reading_id, "review_status": payload.review_status, "note_id": note.id}


@app.get("/memory/patients/{patient_id}")
def get_medical_memory(patient_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    patient, profile = authorize_patient(db, user, patient_id, "medical_history")
    records = db.scalars(select(MedicalRecord).where(MedicalRecord.patient_id == patient_id).order_by(desc(MedicalRecord.recorded_at))).all()
    readings = db.scalars(select(HealthReading).where(HealthReading.patient_id == patient_id).order_by(desc(HealthReading.recorded_at)).limit(200)).all()
    graph = build_memory_graph(profile, patient, records, readings)
    db.commit()
    return graph


@app.get("/reports/patients/{patient_id}")
def list_patient_reports(patient_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    authorize_patient(db, user, patient_id, "reports")
    reports = db.scalars(select(MedicalRecord).where(MedicalRecord.patient_id == patient_id, MedicalRecord.record_type == "report").order_by(desc(MedicalRecord.recorded_at))).all()
    db.commit()
    return [_record_payload(record) for record in reports]


@app.post("/reports", status_code=status.HTTP_201_CREATED)
async def upload_report(
    file: UploadFile = File(...),
    patient_id: str | None = Form(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    target_id = patient_id or user.id
    if user.role == "patient" and target_id != user.id:
        raise HTTPException(status_code=403, detail="Patients may upload reports only to their own profile")
    if user.role == "doctor":
        if not patient_id:
            raise HTTPException(status_code=422, detail="patient_id is required when a doctor uploads for a patient")
        authorize_patient(db, user, target_id, "reports")
    elif user.role == "admin":
        authorize_patient(db, user, target_id, "reports")
    elif user.role == "patient":
        authorize_patient(db, user, target_id, "reports")
    else:
        raise HTTPException(status_code=403, detail="Insufficient role")

    safe_name = Path(file.filename or "report").name
    suffix = Path(safe_name).suffix.lower()
    allowed_suffixes = {".pdf", ".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp"}
    content_type = file.content_type or mimetypes.guess_type(safe_name)[0] or "application/octet-stream"
    if suffix not in allowed_suffixes:
        raise HTTPException(status_code=415, detail="Only PDF and image reports are accepted")
    if suffix == ".pdf":
        content_type = "application/pdf"
    elif not content_type.startswith("image/"):
        content_type = mimetypes.guess_type(safe_name)[0] or "image/unknown"

    content = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail=f"File exceeds the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB upload limit")
    if not content:
        raise HTTPException(status_code=400, detail="The uploaded file is empty")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    stored_path = UPLOAD_DIR / f"{uuid4().hex}{suffix}"
    stored_path.write_bytes(content)
    source_hash = sha256_file(stored_path)
    text, extraction_method = extract_text(stored_path, content_type)
    entities = extract_entities(text)
    entities["extraction_method"] = extraction_method
    entities["text_extraction_complete"] = bool(text)
    profile = db.get(PatientProfile, target_id)
    if not profile:
        stored_path.unlink(missing_ok=True)
        raise HTTPException(status_code=404, detail="Patient profile not found")
    existing_hashes = set(db.scalars(select(MedicalRecord.source_hash).where(MedicalRecord.patient_id == target_id, MedicalRecord.source_hash.is_not(None))).all())
    flags = compare_report(entities, source_hash, existing_hashes, profile)
    if not text:
        flags.append({"type": "extraction_unavailable", "severity": "info", "message": "No text was extracted. The original source must be reviewed; OCR may need to be installed and configured."})
    record = MedicalRecord(
        patient_id=target_id, created_by=user.id, record_type="report", title=Path(safe_name).stem[:240] or "Uploaded report",
        source="Patient upload" if user.role == "patient" else f"Uploaded by {user.name}", recorded_at=utcnow(),
        extracted_text=text or "No text was extracted; verify the original document.", entities=entities, flags=flags,
        source_hash=source_hash, storage_path=str(stored_path), original_filename=safe_name[:255], mime_type=content_type,
        status="needs_review" if flags else "processed",
    )
    db.add(record)
    db.flush()
    add_audit(db, user.id, "Medical report uploaded and processed", record.title, target_id, details={"record_id": record.id, "mime_type": content_type, "extraction_method": extraction_method})
    db.commit()
    db.refresh(record)
    return _record_payload(record)


@app.get("/reports/{record_id}/document")
def get_report_document(record_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    record = db.get(MedicalRecord, record_id)
    if not record or not record.storage_path or not Path(record.storage_path).is_file():
        raise HTTPException(status_code=404, detail="Source document not found")
    authorize_patient(db, user, record.patient_id, "reports")
    add_audit(db, user.id, "Viewed report source document", record_id, record.patient_id)
    db.commit()
    return FileResponse(record.storage_path, media_type=record.mime_type or "application/octet-stream", filename=record.original_filename or "report")


@app.post("/reports/{record_id}/review")
def review_report(record_id: str, payload: ReportReviewRequest, db: Session = Depends(get_db), user: User = Depends(require_roles("doctor"))):
    record = db.get(MedicalRecord, record_id)
    if not record or record.record_type != "report":
        raise HTTPException(status_code=404, detail="Report not found")
    authorize_patient(db, user, record.patient_id, "reports")
    record.status = "reviewed" if payload.review_decision in {"reviewed", "not_a_conflict"} else "needs_review"
    note = DoctorNote(patient_id=record.patient_id, doctor_id=user.id, record_id=record.id, body=payload.note or "Report review decision recorded.", review_decision=payload.review_decision)
    db.add(note)
    add_audit(db, user.id, "Report review decision saved", record_id, record.patient_id, details={"review_decision": payload.review_decision})
    db.commit()
    return {"status": record.status, "review_decision": payload.review_decision, "note_id": note.id, "flags_preserved": bool(record.flags)}


@app.get("/capsules/{patient_id}")
def get_emergency_capsule(
    patient_id: str,
    reason: str = Query(min_length=3, max_length=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    patient, profile = authorize_patient(db, user, patient_id, "emergency_capsule")
    capsule = db.get(EmergencyCapsule, patient_id)
    if not capsule:
        raise HTTPException(status_code=404, detail="Emergency capsule has not been configured")
    try:
        payload = decrypt_payload(capsule.nonce, capsule.ciphertext)
    except Exception:
        raise HTTPException(status_code=503, detail="Capsule could not be decrypted; verify key configuration and key version")
    add_audit(db, user.id, "Emergency capsule opened", "emergency_capsule", patient_id, details={"reason": reason.strip()[:200], "key_version": capsule.key_version})
    db.commit()
    return {"patient_id": patient.id, "patient_name": patient.name, "patient_code": profile.patient_code, "updated_at": capsule.updated_at.isoformat(), **payload}


@app.put("/capsules/me")
def update_emergency_capsule(payload: CapsuleUpdate, db: Session = Depends(get_db), user: User = Depends(require_roles("patient"))):
    data = payload.model_dump()
    nonce, ciphertext = encrypt_payload({"patient_id": user.id, "patient_code": (db.get(PatientProfile, user.id).patient_code if db.get(PatientProfile, user.id) else None), **data})
    capsule = db.get(EmergencyCapsule, user.id)
    if capsule:
        capsule.nonce = nonce
        capsule.ciphertext = ciphertext
        capsule.key_version = "v1"
        capsule.updated_at = utcnow()
    else:
        capsule = EmergencyCapsule(patient_id=user.id, nonce=nonce, ciphertext=ciphertext, key_version="v1")
        db.add(capsule)
    add_audit(db, user.id, "Emergency capsule updated", "emergency_capsule", user.id)
    db.commit()
    return {"status": "updated", "updated_at": capsule.updated_at.isoformat()}


@app.get("/consents/patients/{patient_id}")
def get_patient_consents(patient_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.role == "patient" and user.id != patient_id:
        raise HTTPException(status_code=403, detail="Patients may view only their own consent settings")
    if user.role == "doctor":
        authorize_patient(db, user, patient_id, "medical_history")
        rows = db.scalars(select(Consent).where(Consent.patient_id == patient_id, Consent.doctor_id == user.id)).all()
    elif user.role in {"patient", "admin"}:
        if user.role == "admin":
            add_audit(db, user.id, "Administrative consent review", "consents", patient_id)
        rows = db.scalars(select(Consent).where(Consent.patient_id == patient_id).order_by(Consent.created_at.desc())).all()
    else:
        raise HTTPException(status_code=403, detail="Insufficient role")
    db.commit()
    return [{"id": row.id, "patient_id": row.patient_id, "doctor_user_id": row.doctor_id, "doctor_name": db.get(User, row.doctor_id).name if db.get(User, row.doctor_id) else "Unknown", "scopes": row.scopes, "granted": row.granted and not _is_expired(row.expires_at), "expires_at": row.expires_at.isoformat() if row.expires_at else None} for row in rows]


@app.put("/consents/me")
def update_consent(payload: ConsentUpdate, db: Session = Depends(get_db), user: User = Depends(require_roles("patient"))):
    doctor = db.get(User, payload.doctor_user_id)
    if not doctor or doctor.role != "doctor":
        raise HTTPException(status_code=404, detail="Doctor account not found")
    allowed_scopes = {"medical_history", "reports", "health_trends", "emergency_capsule"}
    if not set(payload.scopes).issubset(allowed_scopes):
        raise HTTPException(status_code=422, detail="One or more consent scopes are not supported")
    if payload.expires_at and _is_expired(payload.expires_at) and payload.granted:
        raise HTTPException(status_code=422, detail="A granted permission must have a future expiry or no expiry")
    consent = db.scalar(select(Consent).where(Consent.patient_id == user.id, Consent.doctor_id == doctor.id))
    if consent:
        consent.granted = payload.granted
        consent.scopes = payload.scopes
        consent.expires_at = payload.expires_at
        consent.updated_at = utcnow()
    else:
        consent = Consent(patient_id=user.id, doctor_id=doctor.id, granted=payload.granted, scopes=payload.scopes, expires_at=payload.expires_at)
        db.add(consent)
    add_audit(db, user.id, "Patient consent updated", doctor.name, user.id, details={"granted": payload.granted, "scopes": payload.scopes})
    db.commit()
    return {"id": consent.id, "granted": consent.granted, "scopes": consent.scopes, "expires_at": consent.expires_at.isoformat() if consent.expires_at else None}


@app.post("/notes/patients/{patient_id}")
def add_doctor_note(patient_id: str, payload: DoctorNoteCreate, record_id: str | None = None, db: Session = Depends(get_db), user: User = Depends(require_roles("doctor"))):
    authorize_patient(db, user, patient_id, "medical_history")
    if payload.record_id:
        record = db.get(MedicalRecord, payload.record_id)
        if not record or record.patient_id != patient_id:
            raise HTTPException(status_code=404, detail="Source record not found for this patient")
    note = DoctorNote(patient_id=patient_id, doctor_id=user.id, record_id=payload.record_id, body=payload.body, review_decision=payload.review_decision)
    db.add(note)
    add_audit(db, user.id, "Clinician note recorded", payload.record_id or "patient_history", patient_id)
    db.commit()
    return {"id": note.id, "patient_id": patient_id, "record_id": note.record_id, "review_decision": note.review_decision, "created_at": note.created_at.isoformat()}


@app.get("/admin/users")
def admin_users(db: Session = Depends(get_db), user: User = Depends(require_roles("admin"))):
    rows = db.scalars(select(User).order_by(User.created_at.desc())).all()
    add_audit(db, user.id, "Admin listed user accounts", "users")
    db.commit()
    return [{"id": row.id, "name": row.name, "email": row.email, "role": row.role, "is_active": row.is_active, "created_at": row.created_at.isoformat()} for row in rows]


@app.patch("/admin/users/{user_id}")
def admin_update_user(user_id: str, payload: AdminUserPatch, db: Session = Depends(get_db), user: User = Depends(require_roles("admin"))):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    values = payload.model_dump(exclude_unset=True)
    if target.id == user.id and values.get("is_active") is False:
        raise HTTPException(status_code=422, detail="An administrator cannot deactivate their own active session")
    for key, value in values.items():
        setattr(target, key, value)
    add_audit(db, user.id, "Admin updated user account", user_id, details={"fields": list(values.keys())})
    db.commit()
    return {"id": target.id, "name": target.name, "email": target.email, "role": target.role, "is_active": target.is_active}


@app.get("/admin/audit")
def admin_audit(limit: int = Query(default=200, ge=1, le=500), db: Session = Depends(get_db), user: User = Depends(require_roles("admin"))):
    rows = db.scalars(select(AuditLog).order_by(desc(AuditLog.created_at)).limit(limit)).all()
    add_audit(db, user.id, "Admin viewed audit trail", "audit_logs", details={"limit": limit})
    result = []
    for row in rows:
        actor = db.get(User, row.actor_id) if row.actor_id else None
        result.append({"id": row.id, "actor": actor.name if actor else "System", "action": row.action, "subject": row.resource, "patient_id": row.patient_id, "time": row.created_at.isoformat(), "result": row.outcome, "details": row.details})
    db.commit()
    return result


@app.get("/admin/hospital")
def get_hospital(db: Session = Depends(get_db), user: User = Depends(require_roles("admin"))):
    hospital = db.scalar(select(Hospital).order_by(Hospital.name))
    if not hospital:
        raise HTTPException(status_code=404, detail="Hospital workspace is not configured")
    add_audit(db, user.id, "Admin viewed hospital settings", hospital.organization_code)
    db.commit()
    return {"id": hospital.id, "name": hospital.name, "organization_code": hospital.organization_code, "region": hospital.region, "admin_contact": hospital.admin_contact, "phone": hospital.phone, "settings": hospital.settings, "updated_at": hospital.updated_at.isoformat()}


@app.put("/admin/hospital")
def update_hospital(payload: HospitalUpdate, db: Session = Depends(get_db), user: User = Depends(require_roles("admin"))):
    hospital = db.scalar(select(Hospital).order_by(Hospital.name))
    if not hospital:
        raise HTTPException(status_code=404, detail="Hospital workspace is not configured")
    hospital.name = payload.name
    hospital.region = payload.region
    hospital.admin_contact = payload.admin_contact
    hospital.phone = payload.phone
    hospital.updated_at = utcnow()
    add_audit(db, user.id, "Admin updated hospital settings", hospital.organization_code)
    db.commit()
    return {"id": hospital.id, "name": hospital.name, "organization_code": hospital.organization_code, "region": hospital.region, "admin_contact": hospital.admin_contact, "phone": hospital.phone, "updated_at": hospital.updated_at.isoformat()}
