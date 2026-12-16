import json
import os
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.database import engine, get_db
from app.core.security import get_current_user, require_roles
from app.models.models import (
    ClinicDocument,
    CommunicationLog,
    EducationArticle,
    Patient,
    Prescription,
    TestResult,
    User,
)
from app.schemas.schemas import (
    CommunicationCreate,
    CommunicationOut,
    DocumentOut,
    EducationCreate,
    EducationOut,
    EducationUpdate,
    PrescriptionCreate,
    PrescriptionOut,
    SettingsOut,
    SettingsUpdate,
    TestResultOut,
)
from app.services.billing_service import generate_rx_number, generate_test_code, log_audit
from app.services.pdf_excel_service import build_prescription_pdf
from app.services.seed_service import ensure_user_clinic_settings

router = APIRouter(tags=["Clinical, Docs & Settings"])

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".txt", ".csv", ".doc", ".docx"}
MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MB


def _save_safe_upload(file: UploadFile, subfolder: str) -> tuple[str, str, int]:
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"File type '{ext}' is not permitted.")
    raw = file.file.read()
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds 15 MB limit.")
    target_dir = settings.UPLOAD_DIR / subfolder
    target_dir.mkdir(parents=True, exist_ok=True)
    safe_name = f"{uuid.uuid4().hex}{ext}"
    dest = target_dir / safe_name
    dest.write_bytes(raw)
    return Path(file.filename or safe_name).name, str(dest), len(raw)


# --- PRESCRIPTIONS ---
@router.get("/prescriptions", response_model=List[PrescriptionOut])
def list_prescriptions(
    search: Optional[str] = None,
    patient_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        db.query(Prescription)
        .options(joinedload(Prescription.patient))
        .filter(Prescription.owner_user_id == current_user.id)
    )
    if patient_id:
        q = q.filter(Prescription.patient_id == patient_id)
    rows = q.order_by(Prescription.prescribed_at.desc()).all()
    out = []
    for r in rows:
        p_name = r.patient.full_name if r.patient else ""
        if search and search.strip():
            s = search.strip().lower()
            if s not in r.rx_number.lower() and s not in r.diagnosis.lower() and s not in p_name.lower():
                continue
        out.append(
            PrescriptionOut(
                id=r.id,
                rx_number=r.rx_number,
                patient_id=r.patient_id,
                patient_name=p_name,
                patient_code=r.patient.patient_code if r.patient else "",
                doctor_name=r.doctor_name,
                diagnosis=r.diagnosis,
                medicines=json.loads(r.medicines_json),
                notes=r.notes,
                prescribed_at=r.prescribed_at,
            )
        )
    return out


@router.post("/prescriptions", response_model=PrescriptionOut, status_code=status.HTTP_201_CREATED)
def create_prescription(
    payload: PrescriptionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = db.query(Patient).filter(Patient.id == payload.patient_id, Patient.owner_user_id == current_user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    rx_num = generate_rx_number(db, current_user.id)
    rx = Prescription(
        owner_user_id=current_user.id,
        rx_number=rx_num,
        patient_id=payload.patient_id,
        doctor_name=payload.doctor_name,
        diagnosis=payload.diagnosis,
        medicines_json=json.dumps([m.model_dump() for m in payload.medicines]),
        notes=payload.notes,
    )
    db.add(rx)
    db.flush()
    log_audit(db, current_user.email, "CREATE_PRESCRIPTION", "Prescription", rx_num, f"Issued {rx_num} for {patient.full_name}", owner_user_id=current_user.id)
    db.commit()
    db.refresh(rx)
    return PrescriptionOut(
        id=rx.id,
        rx_number=rx.rx_number,
        patient_id=rx.patient_id,
        patient_name=patient.full_name,
        patient_code=patient.patient_code,
        doctor_name=rx.doctor_name,
        diagnosis=rx.diagnosis,
        medicines=json.loads(rx.medicines_json),
        notes=rx.notes,
        prescribed_at=rx.prescribed_at,
    )


@router.delete("/prescriptions/{rx_id}")
def delete_prescription(
    rx_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rx = db.query(Prescription).filter(Prescription.id == rx_id, Prescription.owner_user_id == current_user.id).first()
    if not rx:
        raise HTTPException(status_code=404, detail="Prescription not found.")
    num = rx.rx_number
    db.delete(rx)
    log_audit(db, current_user.email, "DELETE_PRESCRIPTION", "Prescription", num, f"Deleted prescription {num}", owner_user_id=current_user.id)
    db.commit()
    return {"message": "Prescription deleted"}


@router.get("/prescriptions/{rx_id}/pdf")
def export_prescription_pdf(
    rx_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rx = (
        db.query(Prescription)
        .options(joinedload(Prescription.patient))
        .filter(Prescription.id == rx_id, Prescription.owner_user_id == current_user.id)
        .first()
    )
    if not rx:
        raise HTTPException(status_code=404, detail="Prescription not found.")
    clinic = ensure_user_clinic_settings(db, current_user)
    pdf_bytes = build_prescription_pdf(rx, rx.patient, clinic)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{rx.rx_number}.pdf"'},
    )


# --- TEST RESULTS ---
@router.get("/test-results", response_model=List[TestResultOut])
def list_test_results(
    search: Optional[str] = None,
    patient_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        db.query(TestResult)
        .options(joinedload(TestResult.patient))
        .filter(TestResult.owner_user_id == current_user.id)
    )
    if patient_id:
        q = q.filter(TestResult.patient_id == patient_id)
    rows = q.order_by(TestResult.tested_at.desc()).all()
    out = []
    for r in rows:
        p_name = r.patient.full_name if r.patient else ""
        if search and search.strip():
            s = search.strip().lower()
            if s not in r.test_name.lower() and s not in r.test_code.lower() and s not in p_name.lower():
                continue
        out.append(
            TestResultOut(
                id=r.id,
                test_code=r.test_code,
                patient_id=r.patient_id,
                patient_name=p_name,
                patient_code=r.patient.patient_code if r.patient else "",
                test_name=r.test_name,
                category=r.category,
                result_summary=r.result_summary,
                status=r.status,
                file_name=r.file_name,
                file_path=f"/api/test-results/{r.id}/download" if r.file_path else None,
                tested_at=r.tested_at,
            )
        )
    return out


@router.post("/test-results", response_model=TestResultOut, status_code=status.HTTP_201_CREATED)
def create_test_result(
    patient_id: int = Form(...),
    test_name: str = Form(...),
    category: str = Form("Laboratory"),
    result_summary: str = Form(...),
    status_val: str = Form("Completed", alias="status"),
    file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = db.query(Patient).filter(Patient.id == patient_id, Patient.owner_user_id == current_user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    orig_name, saved_path = None, None
    if file and file.filename:
        orig_name, saved_path, _ = _save_safe_upload(file, f"user_{current_user.id}/tests")

    code = generate_test_code(db, current_user.id)
    tr = TestResult(
        owner_user_id=current_user.id,
        test_code=code,
        patient_id=patient_id,
        test_name=test_name,
        category=category,
        result_summary=result_summary,
        status=status_val,
        file_name=orig_name,
        file_path=saved_path,
    )
    db.add(tr)
    db.flush()
    log_audit(db, current_user.email, "CREATE_TEST_RESULT", "TestResult", code, f"Uploaded lab result {test_name} for {patient.full_name}", owner_user_id=current_user.id)
    db.commit()
    db.refresh(tr)
    return TestResultOut(
        id=tr.id,
        test_code=tr.test_code,
        patient_id=tr.patient_id,
        patient_name=patient.full_name,
        patient_code=patient.patient_code,
        test_name=tr.test_name,
        category=tr.category,
        result_summary=tr.result_summary,
        status=tr.status,
        file_name=tr.file_name,
        file_path=f"/api/test-results/{tr.id}/download" if tr.file_path else None,
        tested_at=tr.tested_at,
    )


@router.get("/test-results/{test_id}/download")
def download_test_result(
    test_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tr = db.query(TestResult).filter(TestResult.id == test_id, TestResult.owner_user_id == current_user.id).first()
    if not tr or not tr.file_path or not os.path.exists(tr.file_path):
        raise HTTPException(status_code=404, detail="Report file not found.")
    return FileResponse(path=tr.file_path, filename=tr.file_name or Path(tr.file_path).name)


@router.delete("/test-results/{test_id}")
def delete_test_result(
    test_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tr = db.query(TestResult).filter(TestResult.id == test_id, TestResult.owner_user_id == current_user.id).first()
    if not tr:
        raise HTTPException(status_code=404, detail="Test result not found.")
    if tr.file_path and os.path.exists(tr.file_path):
        os.remove(tr.file_path)
    code = tr.test_code
    db.delete(tr)
    log_audit(db, current_user.email, "DELETE_TEST_RESULT", "TestResult", code, f"Deleted test result {code}", owner_user_id=current_user.id)
    db.commit()
    return {"message": "Test result deleted"}


# --- EDUCATION ---
@router.get("/education", response_model=List[EducationOut])
def list_education(
    search: Optional[str] = None,
    category: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(EducationArticle).filter(EducationArticle.owner_user_id == current_user.id)
    if category and category != "All":
        q = q.filter(EducationArticle.category == category)
    rows = q.order_by(EducationArticle.created_at.desc()).all()
    if search and search.strip():
        s = search.strip().lower()
        rows = [r for r in rows if s in r.title.lower() or s in r.summary.lower() or s in r.category.lower()]
    return rows


@router.post("/education", response_model=EducationOut, status_code=status.HTTP_201_CREATED)
def create_education(
    payload: EducationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    art = EducationArticle(
        owner_user_id=current_user.id,
        title=payload.title.strip(),
        category=payload.category.strip(),
        summary=payload.summary.strip(),
        content=payload.content.strip(),
        author_name=payload.author_name or current_user.full_name,
    )
    db.add(art)
    db.commit()
    db.refresh(art)
    return art


@router.put("/education/{article_id}", response_model=EducationOut)
def update_education(
    article_id: int,
    payload: EducationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    art = db.query(EducationArticle).filter(EducationArticle.id == article_id, EducationArticle.owner_user_id == current_user.id).first()
    if not art:
        raise HTTPException(status_code=404, detail="Article not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(art, k, v)
    db.commit()
    db.refresh(art)
    return art


@router.delete("/education/{article_id}")
def delete_education(
    article_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    art = db.query(EducationArticle).filter(EducationArticle.id == article_id, EducationArticle.owner_user_id == current_user.id).first()
    if not art:
        raise HTTPException(status_code=404, detail="Article not found.")
    db.delete(art)
    db.commit()
    return {"message": "Article deleted"}


# --- CHATS & CALLS ---
@router.get("/communications", response_model=List[CommunicationOut])
def list_communications(
    patient_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        db.query(CommunicationLog)
        .options(joinedload(CommunicationLog.patient))
        .filter(CommunicationLog.owner_user_id == current_user.id)
    )
    if patient_id:
        q = q.filter(CommunicationLog.patient_id == patient_id)
    rows = q.order_by(CommunicationLog.logged_at.desc()).all()
    return [
        CommunicationOut(
            id=r.id,
            patient_id=r.patient_id,
            patient_name=r.patient.full_name if r.patient else "",
            patient_phone=r.patient.phone if r.patient else "",
            channel=r.channel,
            direction=r.direction,
            duration_seconds=r.duration_seconds,
            summary=r.summary,
            staff_name=r.staff_name,
            logged_at=r.logged_at,
        )
        for r in rows
    ]


@router.post("/communications", response_model=CommunicationOut, status_code=status.HTTP_201_CREATED)
def create_communication(
    payload: CommunicationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = db.query(Patient).filter(Patient.id == payload.patient_id, Patient.owner_user_id == current_user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    log = CommunicationLog(
        owner_user_id=current_user.id,
        patient_id=payload.patient_id,
        channel=payload.channel,
        direction=payload.direction,
        duration_seconds=payload.duration_seconds,
        summary=payload.summary.strip(),
        staff_name=current_user.full_name,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return CommunicationOut(
        id=log.id,
        patient_id=log.patient_id,
        patient_name=patient.full_name,
        patient_phone=patient.phone,
        channel=log.channel,
        direction=log.direction,
        duration_seconds=log.duration_seconds,
        summary=log.summary,
        staff_name=log.staff_name,
        logged_at=log.logged_at,
    )


@router.delete("/communications/{log_id}")
def delete_communication(
    log_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = db.query(CommunicationLog).filter(CommunicationLog.id == log_id, CommunicationLog.owner_user_id == current_user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Log entry not found.")
    db.delete(row)
    db.commit()
    return {"message": "Log deleted"}


# --- DOCUMENTS BASE ---
@router.get("/documents", response_model=List[DocumentOut])
def list_documents(
    folder: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    uid = current_user.id
    q = db.query(ClinicDocument).filter(ClinicDocument.owner_user_id == uid)
    if folder and folder != "All":
        q = q.filter(ClinicDocument.folder == folder)
    rows = q.order_by(ClinicDocument.uploaded_at.desc()).all()
    p_map = {p.id: p.full_name for p in db.query(Patient).filter(Patient.owner_user_id == uid).all()}
    out = []
    for r in rows:
        if search and search.strip():
            s = search.strip().lower()
            if s not in r.title.lower() and s not in r.file_name.lower() and s not in r.folder.lower():
                continue
        out.append(
            DocumentOut(
                id=r.id,
                title=r.title,
                folder=r.folder,
                patient_id=r.patient_id,
                patient_name=p_map.get(r.patient_id) if r.patient_id else None,
                file_name=r.file_name,
                file_type=r.file_type,
                file_size=r.file_size,
                file_path=f"/api/documents/{r.id}/download",
                uploaded_by=r.uploaded_by,
                uploaded_at=r.uploaded_at,
            )
        )
    return out


@router.post("/documents", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
def upload_document(
    title: str = Form(...),
    folder: str = Form("General"),
    patient_id: Optional[int] = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if patient_id:
        p = db.query(Patient).filter(Patient.id == patient_id, Patient.owner_user_id == current_user.id).first()
        if not p:
            raise HTTPException(status_code=404, detail="Linked patient not found.")

    orig_name, saved_path, size = _save_safe_upload(file, f"user_{current_user.id}/documents")
    doc = ClinicDocument(
        owner_user_id=current_user.id,
        title=title.strip(),
        folder=folder.strip(),
        patient_id=patient_id,
        file_name=orig_name,
        file_type=file.content_type or "application/octet-stream",
        file_size=size,
        file_path=saved_path,
        uploaded_by=current_user.full_name,
    )
    db.add(doc)
    db.flush()
    log_audit(db, current_user.email, "UPLOAD_DOCUMENT", "Document", str(doc.id), f"Uploaded {orig_name} to {folder}", owner_user_id=current_user.id)
    db.commit()
    db.refresh(doc)
    return DocumentOut(
        id=doc.id,
        title=doc.title,
        folder=doc.folder,
        patient_id=doc.patient_id,
        patient_name=None,
        file_name=doc.file_name,
        file_type=doc.file_type,
        file_size=doc.file_size,
        file_path=f"/api/documents/{doc.id}/download",
        uploaded_by=doc.uploaded_by,
        uploaded_at=doc.uploaded_at,
    )


@router.get("/documents/{doc_id}/download")
def download_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = db.query(ClinicDocument).filter(ClinicDocument.id == doc_id, ClinicDocument.owner_user_id == current_user.id).first()
    if not doc or not os.path.exists(doc.file_path):
        raise HTTPException(status_code=404, detail="Document file not found.")
    return FileResponse(path=doc.file_path, filename=doc.file_name)


@router.delete("/documents/{doc_id}")
def delete_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = db.query(ClinicDocument).filter(ClinicDocument.id == doc_id, ClinicDocument.owner_user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    if doc.file_path and os.path.exists(doc.file_path):
        os.remove(doc.file_path)
    title = doc.title
    db.delete(doc)
    log_audit(db, current_user.email, "DELETE_DOCUMENT", "Document", str(doc_id), f"Deleted document {title}", owner_user_id=current_user.id)
    db.commit()
    return {"message": "Document deleted"}


# --- SETTINGS & BACKUP/RESTORE ---
@router.get("/settings", response_model=SettingsOut)
def get_settings(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    s = ensure_user_clinic_settings(db, current_user)
    db.commit()
    db.refresh(s)
    return s


@router.put("/settings", response_model=SettingsOut)
def update_settings(
    payload: SettingsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    s = ensure_user_clinic_settings(db, current_user)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(s, k, v)
    log_audit(db, current_user.email, "UPDATE_SETTINGS", "Settings", str(s.id), "Updated personal clinic configuration", owner_user_id=current_user.id)
    db.commit()
    db.refresh(s)
    return s


@router.post("/settings/backup")
def create_database_backup(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    if not settings.DATABASE_URL.startswith("sqlite:///"):
        raise HTTPException(status_code=400, detail="File backup is only available for local SQLite deployments. Use PostgreSQL snapshots in cloud production.")
    db_path = Path(settings.DATABASE_URL.replace("sqlite:///", ""))
    if not db_path.exists():
        raise HTTPException(status_code=404, detail="Database file not found.")
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    backup_name = f"clinic_erp_backup_{stamp}.db"
    backup_path = settings.BACKUP_DIR / backup_name
    shutil.copy2(db_path, backup_path)
    log_audit(db, current_user.email, "BACKUP_DATABASE", "Database", backup_name, f"Created backup {backup_name}", owner_user_id=current_user.id)
    db.commit()
    return FileResponse(path=str(backup_path), filename=backup_name, media_type="application/octet-stream")


@router.post("/settings/restore")
def restore_database_backup(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    if not settings.DATABASE_URL.startswith("sqlite:///"):
        raise HTTPException(status_code=400, detail="File restore is only available for local SQLite deployments.")
    raw = file.file.read()
    if not raw.startswith(b"SQLite format 3\x00"):
        raise HTTPException(status_code=400, detail="Invalid SQLite backup file.")
    db_path = Path(settings.DATABASE_URL.replace("sqlite:///", ""))
    db.close()
    engine.dispose()
    db_path.write_bytes(raw)
    return {"message": "Database restored successfully. Please refresh or sign in again."}
