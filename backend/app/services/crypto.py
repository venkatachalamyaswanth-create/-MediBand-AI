import base64
import hashlib
import json
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import APP_ENV, CAPSULE_ENCRYPTION_KEY

AAD = b"mediband-emergency-capsule:v1"


def _key_bytes() -> bytes:
    raw = CAPSULE_ENCRYPTION_KEY.strip()
    if not raw:
        if APP_ENV == "production":
            raise RuntimeError("CAPSULE_ENCRYPTION_KEY must be configured in production")
        # Deterministic development-only key to make local synthetic seed data reproducible.
        return hashlib.sha256(b"MediBand AI development-only capsule key; never use for real data").digest()
    try:
        if len(raw) == 64:
            key = bytes.fromhex(raw)
        else:
            key = base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4))
    except Exception as exc:
        raise RuntimeError("CAPSULE_ENCRYPTION_KEY must be a 32-byte base64url or 64-character hex value") from exc
    if len(key) != 32:
        raise RuntimeError("CAPSULE_ENCRYPTION_KEY must decode to exactly 32 bytes")
    return key


def encrypt_payload(payload: dict) -> tuple[bytes, bytes]:
    nonce = os.urandom(12)
    plaintext = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    ciphertext = AESGCM(_key_bytes()).encrypt(nonce, plaintext, AAD)
    return nonce, ciphertext


def decrypt_payload(nonce: bytes, ciphertext: bytes) -> dict:
    plaintext = AESGCM(_key_bytes()).decrypt(nonce, ciphertext, AAD)
    return json.loads(plaintext.decode("utf-8"))
