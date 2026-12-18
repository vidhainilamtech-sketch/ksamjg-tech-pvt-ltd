from sqlalchemy import func, select, asc, desc
from sqlalchemy.orm import Session


def paginate(db: Session, stmt, sort_map: dict, sort: str | None, order: str,
             page: int, page_size: int, default_sort: str, tiebreak=None):
    """Apply whitelisted sorting + offset pagination. Returns (rows, total)."""
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    col = sort_map.get(sort or default_sort, sort_map[default_sort])
    direction = desc if order.lower() == "desc" else asc
    stmt = stmt.order_by(direction(col))
    if tiebreak is not None:
        stmt = stmt.order_by(*tiebreak)  # pre-directed expressions, e.g. [Model.date.desc()]
    page = max(page, 1)
    page_size = min(max(page_size, 1), 100)
    rows = db.execute(stmt.offset((page - 1) * page_size).limit(page_size)).all()
    return rows, total, page, page_size
