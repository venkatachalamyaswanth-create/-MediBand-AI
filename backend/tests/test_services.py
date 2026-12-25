from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from app.services.analytics import analyze_readings
from app.services.crypto import decrypt_payload, encrypt_payload
from app.services.documents import compare_report, extract_entities


def test_capsule_encryption_round_trip():
    payload = {"patient_code": "MB-TEST", "allergies": ["sample allergy"]}
    nonce, ciphertext = encrypt_payload(payload)
    assert decrypt_payload(nonce, ciphertext) == payload
    assert len(nonce) == 12


def test_entity_extraction_normalizes_identifiers_and_dates():
    entities = extract_entities("Patient ID: MB-02841\nReport date: 2026-12-11\nMedication: cetirizine 10 mg; allergy mention: penicillin")
    assert "MB-02841" in entities["patient_identifiers"]
    assert "2026-12-11" in entities["dates"]
    assert "cetirizine" in entities["medicines"]
    assert "penicillin" in entities["allergies"]
    assert entities["entities_are_unverified"] is True


def test_possible_mention_conflict_is_review_only():
    profile = SimpleNamespace(patient_code="MB-02841", allergies=["Penicillin (reported)"])
    flags = compare_report({"patient_identifiers": ["MB-02841"], "medicines": ["amoxicillin"], "allergies": []}, "hash-a", set(), profile)
    assert flags
    assert flags[0]["severity"] == "review"
    assert "does not decide" in flags[0]["message"] or "not a clinical compatibility finding" in flags[0]["message"]


def test_health_change_detector_explains_synthetic_outlier():
    start = datetime(2026, 11, 1, tzinfo=timezone.utc)
    values = [72, 71, 74, 70, 73, 69, 72, 71, 73, 70, 74, 72, 71, 73, 72, 70, 69, 74, 71, 73, 72, 104, 70, 73, 72, 71, 74, 69, 72, 73]
    readings = [SimpleNamespace(id=f"r{i}", metric="heart_rate", value=value, unit="bpm", recorded_at=start + timedelta(days=i), is_simulated=True) for i, value in enumerate(values)]
    result = analyze_readings(readings)
    assert result["alerts"]
    assert result["alerts"][0]["value"] == 104
    assert "not a diagnosis" in result["alerts"][0]["explanation"]
    assert result["metrics"][0]["is_simulated"] is True
