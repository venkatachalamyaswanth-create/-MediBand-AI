from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import DEMO_PASSWORD
from app.models import AuditLog, Consent, EmergencyCapsule, HealthReading, Hospital, MedicalRecord, PatientProfile, User
from app.security import hash_password
from app.services.crypto import encrypt_payload

UTC = timezone.utc

PATIENTS = [
    {
        "id": "pat_demo_02841", "name": "Olivia Chen", "email": "patient@mediband.demo", "code": "MB-02841", "dob": "1992-04-18", "blood": "O+",
        "allergies": ["Penicillin (reported)"], "medications": ["Cetirizine · 10 mg · as needed", "Vitamin D3 · 1,000 IU · daily"],
        "conditions": ["Seasonal allergic rhinitis", "Vitamin D deficiency"],
        "contact": {"name": "Jamie Chen", "relation": "Partner", "phone": "+1 (415) 555-0148"},
    },
    {"id": "pat_demo_10418", "name": "Ethan Patel", "email": "ethan.patel@mediband.demo", "code": "MB-10418", "dob": "1974-06-12", "blood": None, "allergies": [], "medications": [], "conditions": [], "contact": {}},
    {"id": "pat_demo_77302", "name": "Ana Gomez", "email": "ana.gomez@mediband.demo", "code": "MB-77302", "dob": "1997-11-03", "blood": None, "allergies": [], "medications": [], "conditions": [], "contact": {}},
    {"id": "pat_demo_19220", "name": "Martin Blake", "email": "martin.blake@mediband.demo", "code": "MB-19220", "dob": "1959-02-25", "blood": None, "allergies": [], "medications": [], "conditions": [], "contact": {}},
]

HR_OFFSETS = [1, -2, 3, 0, 2, -1, 4, -3, 1, 0, 2, -1, 1, 3, -2, 0, 2, -1, 4, -3, 2, 33, -2, 1, 0, 3, -1, 2, 0, 1]
BP_OFFSETS = [0, 2, -1, 1, -2, 3, 0, -3, 1, 2, -1, 0, 3, -2, 1, 0, -1, 2, -3, 1, 0, 2, -1, 1, -2, 0, 3, -1, 2, 0]
SPO_OFFSETS = [0, 0, 1, -1, 0, 0, 0, 1, -1, 0, 0, 0, 1, 0, -1, 0, 0, 1, -1, 0, 0, 0, 1, -1, 0, 0, 1, 0, -1, 0]


def seed_simulated_readings(db: Session, patient_id: str, anchor: datetime | None = None) -> dict:
    """Create a reproducible 30-day demo stream, without implying a real device measurement."""
    anchor = anchor or datetime.now(UTC)
    start_day = (anchor - timedelta(days=29)).date()
    for index in range(30):
        timestamp = datetime(start_day.year, start_day.month, start_day.day, 9, 0, tzinfo=UTC) + timedelta(days=index)
        systolic = 118 + BP_OFFSETS[index]
        diastolic = 76 + round(BP_OFFSETS[index] * 0.6)
        values = [
            ("heart_rate", 71 + HR_OFFSETS[index], "bpm"),
            ("systolic_bp", systolic, "mmHg"),
            ("diastolic_bp", diastolic, "mmHg"),
            ("spo2", 98 + SPO_OFFSETS[index], "%"),
            ("temperature", 36.6 if index == 29 else round(36.6 + ((index % 5) - 2) * 0.05, 1), "°C"),
        ]
        for metric, value, unit in values:
            db.add(HealthReading(patient_id=patient_id, metric=metric, value=float(value), unit=unit, recorded_at=timestamp, source="simulated_wearable", is_simulated=True))
    return {"heart_rate": 72, "systolic_bp": 118, "diastolic_bp": 76, "spo2": 98, "temperature": 36.6}


def _add_audit(db: Session, actor_id: str, patient_id: str | None, action: str, resource: str, when: datetime, outcome: str = "allowed"):
    db.add(AuditLog(actor_id=actor_id, patient_id=patient_id, action=action, resource=resource, outcome=outcome, details={"synthetic": True}, created_at=when))


def seed_demo_data(db: Session) -> None:
    existing_user = db.scalar(select(User).where(User.email == "patient@mediband.demo"))
    if existing_user:
        return

    password_hash = hash_password(DEMO_PASSWORD)
    for item in PATIENTS:
        db.add(User(id=item["id"], name=item["name"], email=item["email"], hashed_password=password_hash, role="patient", is_active=True))

    doctor = User(id="doc_demo_01", name="Dr. Amina Patel", email="doctor@mediband.demo", hashed_password=password_hash, role="doctor", is_active=True)
    doctor_two = User(id="doc_demo_02", name="Dr. Marcus Lee", email="doctor2@mediband.demo", hashed_password=password_hash, role="doctor", is_active=True)
    admin = User(id="adm_demo_01", name="Hospital Admin", email="admin@mediband.demo", hashed_password=password_hash, role="admin", is_active=True)
    db.add_all([doctor, doctor_two, admin])
    db.flush()

    for item in PATIENTS:
        db.add(PatientProfile(
            user_id=item["id"], patient_code=item["code"], date_of_birth=item["dob"], blood_type=item["blood"],
            emergency_contact=item["contact"], allergies=item["allergies"], medications=item["medications"], conditions=item["conditions"],
        ))

    active_until = datetime(2027, 1, 15, tzinfo=UTC)
    for item in PATIENTS:
        db.add(Consent(
            patient_id=item["id"], doctor_id=doctor.id, scopes=["medical_history", "reports", "health_trends", "emergency_capsule"],
            granted=item["id"] != "pat_demo_77302", expires_at=active_until,
        ))
    db.add(Consent(patient_id=PATIENTS[0]["id"], doctor_id=doctor_two.id, scopes=["medical_history"], granted=False, expires_at=None))

    records = [
        MedicalRecord(
            id="rpt_demo_cbc", patient_id=PATIENTS[0]["id"], created_by=PATIENTS[0]["id"], record_type="report", title="Complete blood count",
            source="Northstar Family Clinic", recorded_at=datetime(2026, 12, 11, 8, 30, tzinfo=UTC), extracted_text="Patient ID: MB-02841\nReport date: 11 Dec 2026\nComplete blood count. Synthetic sample document.",
            entities={"dates": ["2026-12-11"], "patient_identifiers": ["MB-02841"], "medicines": [], "allergies": [], "diagnoses": []}, flags=[], status="reviewed",
        ),
        MedicalRecord(
            id="rpt_demo_med", patient_id=PATIENTS[0]["id"], created_by=PATIENTS[0]["id"], record_type="report", title="Medication reconciliation",
            source="Harbor Health Centre", recorded_at=datetime(2026, 12, 6, 10, 0, tzinfo=UTC),
            extracted_text="Patient ID: MB-02841\nReport date: 06 Dec 2026\nMedication mention: amoxicillin\nAllergy mention: penicillin. Synthetic sample text.",
            entities={"dates": ["2026-12-06"], "patient_identifiers": ["MB-02841"], "medicines": ["amoxicillin"], "allergies": ["penicillin"], "diagnoses": []},
            flags=[{"type": "medicine_allergy_mention", "severity": "review", "message": "Possible medicine/allergy mention overlap; clinician review required. This is not a clinical incompatibility finding."}], status="needs_review",
        ),
        MedicalRecord(
            id="rpt_demo_allergy", patient_id=PATIENTS[0]["id"], created_by=PATIENTS[0]["id"], record_type="report", title="Allergy history update",
            source="Patient upload", recorded_at=datetime(2026, 11, 28, 12, 0, tzinfo=UTC),
            extracted_text="Patient ID: MB-02841\nReport date: 28 Nov 2026\nAllergy mention: penicillin (reported). Synthetic sample text.",
            entities={"dates": ["2026-11-28"], "patient_identifiers": ["MB-02841"], "medicines": [], "allergies": ["penicillin"], "diagnoses": []}, flags=[], status="processed",
        ),
    ]
    db.add_all(records)

    start = datetime(2026, 11, 17, 9, 0, tzinfo=UTC)
    for index in range(30):
        timestamp = start + timedelta(days=index)
        systolic = 118 + BP_OFFSETS[index]
        diastolic = 76 + round(BP_OFFSETS[index] * 0.6)
        values = [
            ("heart_rate", 71 + HR_OFFSETS[index], "bpm"),
            ("systolic_bp", systolic, "mmHg"),
            ("diastolic_bp", diastolic, "mmHg"),
            ("spo2", 98 + SPO_OFFSETS[index], "%"),
            ("temperature", 36.6 if index == 29 else round(36.6 + ((index % 5) - 2) * 0.05, 1), "°C"),
        ]
        for metric, value, unit in values:
            db.add(HealthReading(patient_id=PATIENTS[0]["id"], metric=metric, value=float(value), unit=unit, recorded_at=timestamp, source="simulated_wearable", is_simulated=True))

    capsule = {
        "patient_id": PATIENTS[0]["id"],
        "patient_code": "MB-02841",
        "allergies": PATIENTS[0]["allergies"],
        "medications": PATIENTS[0]["medications"],
        "conditions": PATIENTS[0]["conditions"],
        "emergency_contact": PATIENTS[0]["contact"],
        "latest_health": "Simulated snapshot · 2026-12-16: HR 72 bpm · BP 118/76 mmHg · SpO2 98% · temperature 36.6 °C",
    }
    nonce, ciphertext = encrypt_payload(capsule)
    db.add(EmergencyCapsule(patient_id=PATIENTS[0]["id"], nonce=nonce, ciphertext=ciphertext, key_version="v1"))
    db.add(Hospital(name="Northstar Care", organization_code="NSC-DEMO-0042", region="United States · West", admin_contact="care-ops@northstar.example.com", phone="+1 (415) 555-0181", settings={"retention_review_required": True}))

    _add_audit(db, doctor.id, PATIENTS[0]["id"], "Viewed medical memory", "MB-02841", datetime(2026, 12, 16, 10, 42, tzinfo=UTC))
    _add_audit(db, PATIENTS[0]["id"], PATIENTS[0]["id"], "Updated care-team consent", "Dr. Amina Patel", datetime(2026, 12, 16, 9, 18, tzinfo=UTC))
    _add_audit(db, admin.id, PATIENTS[0]["id"], "Reviewed access policy", "NSC-DEMO-0042", datetime(2026, 12, 16, 9, 0, tzinfo=UTC))
    db.commit()
