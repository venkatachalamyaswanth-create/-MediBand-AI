from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    email: EmailStr
    password: str = Field(min_length=10, max_length=200)
    role: Literal["patient"] = "patient"


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    user_id: str


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    email: EmailStr
    role: str
    is_active: bool


class ConsentUpdate(BaseModel):
    doctor_user_id: str
    granted: bool
    scopes: list[str] = Field(default_factory=lambda: ["medical_history", "reports", "health_trends"])
    expires_at: datetime | None = None


class CapsuleUpdate(BaseModel):
    allergies: list[str] = Field(default_factory=list, max_length=30)
    medications: list[str] = Field(default_factory=list, max_length=40)
    conditions: list[str] = Field(default_factory=list, max_length=40)
    emergency_contact: dict = Field(default_factory=dict)
    latest_health: str | None = Field(default=None, max_length=500)


class DoctorNoteCreate(BaseModel):
    body: str = Field(min_length=1, max_length=8000)
    record_id: str | None = None
    review_decision: str = Field(default="note", max_length=60)


class AdminUserPatch(BaseModel):
    is_active: bool | None = None
    role: Literal["patient", "doctor", "admin"] | None = None


class HospitalUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    region: str = Field(max_length=120)
    admin_contact: EmailStr
    phone: str = Field(max_length=40)


class PatientProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=180)
    email: EmailStr | None = None
    date_of_birth: str | None = Field(default=None, pattern=r"^\\d{4}-\\d{2}-\\d{2}$")
    blood_type: str | None = Field(default=None, max_length=8)
    emergency_contact: dict = Field(default_factory=dict)
    allergies: list[str] = Field(default_factory=list, max_length=30)
    medications: list[str] = Field(default_factory=list, max_length=40)
    conditions: list[str] = Field(default_factory=list, max_length=40)


class AlertReviewRequest(BaseModel):
    review_status: Literal["reviewed", "follow_up", "dismissed"] = "reviewed"
    note: str = Field(default="", max_length=2000)


class ReportReviewRequest(BaseModel):
    review_decision: Literal["reviewed", "clarification_requested", "not_a_conflict"]
    note: str = Field(default="", max_length=4000)
