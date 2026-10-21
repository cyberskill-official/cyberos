---
id: HR-EX-002
title: "Locked Timesheet Adjustment Production Exemplar"
project: HRM-Core
memory_tier: procedural
item_type: golden_exemplar
language: python
author: "Senior Architect & QA Advisor"
version: "1.0.0"
last_updated: "2026-10-21"
---

# HR-EX-002: Mẫu Triển Khai Xử Lý Phiếu Điều Chỉnh Công Sau Khóa Sổ

> [!NOTE]
> Mẫu mã nguồn sản xuất tiêu chuẩn phục vụ phân hệ **HR-M02 (Timesheet)**.
> Tuân thủ ràng buộc phủ định:
> - `[NC-HR-020]`: Tuyệt đối CẤM lệnh `UPDATE` trực tiếp trên bảng `timesheet_records` một khi kỳ công đã ở trạng thái `LOCKED`.
> - BẮT BUỘC tạo bản ghi qua quy trình `timesheet_adjustments` và chờ cấp thẩm quyền phê duyệt.

```python
from datetime import date, datetime, timezone
from enum import Enum
from typing import Any, Dict, Optional
import uuid


class PeriodStatus(str, Enum):
    OPEN = "OPEN"
    CLOSING = "CLOSING"
    LOCKED = "LOCKED"


class AdjustmentStatus(str, Enum):
    PENDING_APPROVAL = "PENDING_APPROVAL"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class LockedPeriodModificationError(Exception):
    """Ngoại lệ phát sinh khi cố tình ghi đè bảng timesheet_records trong kỳ công đã khóa sổ."""
    pass


async def create_timesheet_adjustment_request(
    db_session: Any,
    employee_id: str,
    work_date: date,
    old_hours: float,
    adjusted_hours: float,
    reason: str,
    requested_by_id: str,
) -> Dict[str, Any]:
    """Tạo phiếu điều chỉnh công chuẩn mực sau khi kỳ công đã khóa sổ (HR-M02).
    
    Quy trình:
    1. Kiểm tra trạng thái kỳ công của work_date.
    2. Nếu kỳ công đã LOCKED: Chặn đứng lệnh direct UPDATE, bắt buộc tạo phiếu điều chỉnh.
    3. Ghi log kiểm toán (Audit Trail) đầy đủ phục vụ HR Admin & Giám đốc Khối duyệt.
    """
    # 1. Truy vấn trạng thái kỳ công
    query_period = """
        SELECT id, period_name, status 
        FROM timesheet_periods 
        WHERE :work_date BETWEEN start_date AND end_date
        LIMIT 1;
    """
    period = await db_session.fetch_one(query_period, {"work_date": work_date})
    if not period:
        raise ValueError(f"Không tìm thấy kỳ công tương ứng cho ngày {work_date}")

    # 2. [NC-HR-020] Kiểm tra trạng thái Khóa sổ
    if period["status"] == PeriodStatus.LOCKED.value:
        # BẢO VỆ TUYỆT ĐỐI: Tuyệt đối không UPDATE trực tiếp timesheet_records
        adjustment_ticket_id = f"TICKET-ADJ-{uuid.uuid4().hex[:8].upper()}"
        now = datetime.now(timezone.utc)

        insert_adjustment_sql = """
            INSERT INTO timesheet_adjustments (
                id, period_id, employee_id, work_date,
                original_hours, adjusted_hours, reason,
                status, requested_by, created_at, updated_at
            ) VALUES (
                :id, :period_id, :employee_id, :work_date,
                :original_hours, :adjusted_hours, :reason,
                :status, :requested_by, :created_at, :updated_at
            )
            RETURNING id, status, created_at;
        """
        params = {
            "id": adjustment_ticket_id,
            "period_id": period["id"],
            "employee_id": employee_id,
            "work_date": work_date,
            "original_hours": old_hours,
            "adjusted_hours": adjusted_hours,
            "reason": reason,
            "status": AdjustmentStatus.PENDING_APPROVAL.value,
            "requested_by": requested_by_id,
            "created_at": now,
            "updated_at": now,
        }
        record = await db_session.execute(insert_adjustment_sql, params)
        return {
            "action": "ADJUSTMENT_TICKET_CREATED",
            "ticket_id": adjustment_ticket_id,
            "status": AdjustmentStatus.PENDING_APPROVAL.value,
            "message": f"Kỳ công {period['period_name']} đã KHÓA SỔ. Đã tạo phiếu điều chỉnh công chờ phê duyệt.",
            "data": params,
        }

    # 3. Trường hợp kỳ công OPEN: Cho phép cập nhật bình thường có tracking
    update_timesheet_sql = """
        UPDATE timesheet_records
        SET hours = :adjusted_hours, updated_at = :now, updated_by = :requested_by
        WHERE employee_id = :employee_id AND work_date = :work_date
        RETURNING id;
    """
    await db_session.execute(
        update_timesheet_sql,
        {
            "adjusted_hours": adjusted_hours,
            "now": datetime.now(timezone.utc),
            "requested_by": requested_by_id,
            "employee_id": employee_id,
            "work_date": work_date,
        },
    )
    return {
        "action": "TIMESHEET_DIRECT_UPDATED",
        "status": "SUCCESS",
        "message": "Cập nhật giờ công thành công (kỳ công đang MỞ).",
    }
```
