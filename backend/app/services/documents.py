import hashlib
import re
from datetime import date
from functools import lru_cache
from io import BytesIO
from pathlib import Path

MEDICAL_TERMS = {
    "medicines": ["amoxicillin", "penicillin", "cetirizine", "vitamin d", "metformin", "lisinopril", "atorvastatin", "ibuprofen", "acetaminophen", "aspirin"],
    "allergies": ["penicillin", "latex", "peanut", "shellfish", "sulfa", "pollen", "bee sting"],
    "diagnoses": ["hypertension", "type 2 diabetes", "asthma", "seasonal allergic rhinitis", "vitamin d deficiency", "migraine"],
}
DATE_PATTERNS = [
    re.compile(r"\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b"),
    re.compile(r"\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b"),
    re.compile(r"\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4}\b", re.I),
]


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _pdf_text(path: Path) -> str:
    try:
        import fitz
        with fitz.open(path) as doc:
            return "\n".join(page.get_text("text") for page in doc).strip()
    except Exception:
        return ""


def _pdf_ocr(path: Path) -> str:
    """OCR scanned PDF pages when Tesseract is installed (bounded to the first five pages)."""
    try:
        import fitz
        import pytesseract
        from PIL import Image
        pieces = []
        with fitz.open(path) as doc:
            for page_index in range(min(len(doc), 5)):
                pixmap = doc[page_index].get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
                image = Image.open(BytesIO(pixmap.tobytes("png")))
                text = pytesseract.image_to_string(image).strip()
                if text:
                    pieces.append(text)
        return "\n".join(pieces)
    except Exception:
        return ""


def _image_ocr(path: Path) -> str:
    try:
        import cv2
        import pytesseract
        image = cv2.imread(str(path))
        if image is None:
            return ""
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        gray = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]
        return pytesseract.image_to_string(gray).strip()
    except Exception:
        try:
            from PIL import Image
            import pytesseract
            return pytesseract.image_to_string(Image.open(path)).strip()
        except Exception:
            return ""


def extract_text(path: Path, mime_type: str) -> tuple[str, str]:
    if mime_type == "application/pdf" or path.suffix.lower() == ".pdf":
        text = _pdf_text(path)
        if text:
            return text, "pdf_text"
        text = _pdf_ocr(path)
        return (text, "tesseract_ocr_pdf") if text else ("", "ocr_unavailable_or_scanned_pdf")
    if mime_type.startswith("image/"):
        text = _image_ocr(path)
        return text, "tesseract_ocr" if text else "ocr_unavailable_or_no_text"
    return "", "unsupported_format"


def _normalize_dates(text: str) -> list[str]:
    found = []
    for pattern in DATE_PATTERNS:
        for match in pattern.finditer(text):
            raw = match.group(0)
            normalized = raw
            try:
                if pattern is DATE_PATTERNS[0]:
                    year, month, day = [int(v) for v in match.groups()]
                    normalized = date(year, month, day).isoformat()
                elif pattern is DATE_PATTERNS[1]:
                    first, second, year = [int(v) for v in match.groups()]
                    year = year + (2000 if year < 100 else 0)
                    # Date order is intentionally not inferred for ambiguous dates.
                    normalized = f"ambiguous:{first:02d}/{second:02d}/{year:04d}"
                else:
                    from dateutil.parser import parse
                    normalized = parse(raw, fuzzy=False).date().isoformat()
            except Exception:
                continue
            if normalized not in found:
                found.append(normalized)
    return found[:30]


@lru_cache(maxsize=1)
def _spacy_pipeline():
    import spacy
    nlp = spacy.blank("en")
    ruler = nlp.add_pipe("entity_ruler", config={"phrase_matcher_attr": "LOWER"})
    labels = {"medicines": "MEDICINE", "allergies": "ALLERGY", "diagnoses": "CONDITION"}
    patterns = [{"label": labels[category], "pattern": term} for category, terms in MEDICAL_TERMS.items() for term in terms]
    ruler.add_patterns(patterns)
    return nlp


def extract_entities(text: str) -> dict:
    lower = text.lower()
    terms = {key: {term for term in values if term in lower} for key, values in MEDICAL_TERMS.items()}
    # Use a local spaCy EntityRuler vocabulary when available; regex matching remains the fallback.
    try:
        doc = _spacy_pipeline()(text[:100000])
        labels = {"MEDICINE": "medicines", "ALLERGY": "allergies", "CONDITION": "diagnoses"}
        for entity in doc.ents:
            category = labels.get(entity.label_)
            if category:
                terms[category].add(entity.text.lower())
    except Exception:
        pass
    terms = {key: sorted(values) for key, values in terms.items()}
    identifiers = []
    for match in re.finditer(r"\b(?:patient\s*(?:id|no\.?|#)|mrn|medical\s*record\s*(?:no\.?|#)|MB-)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{3,})", text, re.I):
        identifiers.append(match.group(1).strip())
    units = sorted(set(re.findall(r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|mL|mmol/L|mmHg|°C|°F|IU)\b", text, re.I)))
    return {
        **terms,
        "dates": _normalize_dates(text),
        "patient_identifiers": sorted(set(identifiers)),
        "units": units[:30],
        "entities_are_unverified": True,
    }


def compare_report(entities: dict, source_hash: str, existing_hashes: set[str], profile) -> list[dict]:
    flags = []
    if source_hash in existing_hashes:
        flags.append({"type": "possible_duplicate", "severity": "review", "message": "The uploaded file matches a previously stored source hash. Confirm whether this is a duplicate report."})
    identifiers = entities.get("patient_identifiers", [])
    if identifiers and profile.patient_code not in identifiers:
        flags.append({"type": "identifier_mismatch", "severity": "review", "message": "The extracted identifier does not match the current profile code. Verify the patient and source document before use."})
    existing_allergies = [str(item).lower() for item in (profile.allergies or [])]
    extracted_meds = [str(item).lower() for item in entities.get("medicines", [])]
    extracted_allergies = [str(item).lower() for item in entities.get("allergies", [])]
    # This is deliberately a mention-overlap prompt, not a drug-interaction or compatibility checker.
    overlap = set(extracted_meds) & set(existing_allergies + extracted_allergies)
    if overlap:
        flags.append({"type": "medicine_allergy_mention", "severity": "review", "message": f"The term(s) {', '.join(sorted(overlap))} appear in both medicine and allergy mentions. This is not a clinical compatibility finding; clinician review is required."})
    elif any("penicillin" in allergy for allergy in existing_allergies) and any(name in " ".join(extracted_meds) for name in ("amoxicillin", "penicillin")):
        flags.append({"type": "medicine_allergy_mention", "severity": "review", "message": "A medicine term and a patient-reported penicillin allergy appear in the related record set. Verify the source and patient context; this system does not decide whether they are clinically incompatible."})
    return flags
