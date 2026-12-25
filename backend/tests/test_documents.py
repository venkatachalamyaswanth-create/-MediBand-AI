from app.services.documents import _normalize_dates, compare_report


def test_normalize_dates_keeps_ambiguous_numeric_dates_unresolved():
    assert _normalize_dates("Collected 2026-12-16; next visit 12/11/2026") == [
        "2026-12-16",
        "ambiguous:12/11/2026",
    ]


def test_long_form_date_is_normalized():
    assert _normalize_dates("Report date: December 16, 2026") == ["2026-12-16"]


def test_medicine_allergy_mentions_only_prompt_clinician_review():
    class Profile:
        patient_code = "MB-TEST1"
        allergies = ["penicillin"]

    flags = compare_report(
        {"patient_identifiers": [], "medicines": ["amoxicillin"], "allergies": []},
        "source-hash",
        set(),
        Profile(),
    )
    assert len(flags) == 1
    assert flags[0]["type"] == "medicine_allergy_mention"
    assert flags[0]["severity"] == "review"
    assert "does not decide" in flags[0]["message"]
