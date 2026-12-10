from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.database.mongo import get_database
from app.utils.timezone import utc_now

router = APIRouter(prefix="/api", tags=["Health"])


@router.get("/health")
def health_check(db: Database = Depends(get_database)):
    db_status = "ok"
    try:
        db.command("ping")
    except Exception:
        db_status = "unavailable"
    return {
        "status": "ok",
        "service": "zayd-api",
        "database": db_status,
        "timestamp": utc_now().isoformat(),
    }
