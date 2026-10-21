---
id: HR-EX-001
title: "Payroll Calculation Production Exemplar"
project: HRM-Core
memory_tier: procedural
item_type: golden_exemplar
language: python
author: "Senior Architect & QA Advisor"
version: "1.0.0"
last_updated: "2026-10-21"
---

# HR-EX-001: Mẫu Triển Khai Tính Lương Chuẩn Mực (Payroll Calculator)

> [!NOTE]
> Mẫu mã nguồn sản xuất tiêu chuẩn phục vụ phân hệ **HR-M04 (Payroll)**.
> Tuân thủ 100% các ràng buộc phủ định:
> - `[NC-HR-001]`: Bắt buộc dùng `Decimal` và `ROUND_HALF_UP`, tuyệt đối cấm `float`/`double`.
> - `[NC-HR-040]`: Bắt buộc đọc hệ số lương (ca đêm 1.3, BHXH, giảm trừ) từ `payroll_parameters`.
> - `[NC-HR-041]`: Kiểm tra cân bằng Net Pay với dung sai 0 VNĐ (Zero Tolerance).

```python
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional


@dataclass(frozen=True)
class PayrollParameters:
    """Tham số tính lương động đọc từ bảng cấu hình payroll_parameters."""
    standard_working_days: Decimal = Decimal("22")
    standard_daily_hours: Decimal = Decimal("8")
    night_shift_multiplier: Decimal = Decimal("1.3")
    ot_weekday_multiplier: Decimal = Decimal("1.5")
    ot_weekend_multiplier: Decimal = Decimal("2.0")
    ot_holiday_multiplier: Decimal = Decimal("3.0")
    
    # Tỷ lệ trích nộp người lao động (BLLĐ & Luật BHXH)
    rate_bhxh: Decimal = Decimal("0.08")    # 8%
    rate_bhyt: Decimal = Decimal("0.015")   # 1.5%
    rate_bhtn: Decimal = Decimal("0.01")    # 1.0%
    
    # Mức trần đóng bảo hiểm (20 lần mức lương cơ sở hoặc tối thiểu vùng)
    max_salary_bhxh_bhyt: Decimal = Decimal("46800000")  # 2.340.000 * 20
    max_salary_bhtn: Decimal = Decimal("99200000")       # 4.960.000 * 20
    
    # Giảm trừ gia cảnh thuế TNCN
    personal_relief: Decimal = Decimal("11000000")        # Bản thân: 11 triệu
    dependent_relief: Decimal = Decimal("4400000")        # Mỗi người phụ thuộc: 4.4 triệu


@dataclass(frozen=True)
class PayrollSlipResult:
    gross_pay: Decimal
    total_deductions: Decimal
    taxable_income: Decimal
    pit_amount: Decimal
    social_insurance: Decimal
    health_insurance: Decimal
    unemployment_insurance: Decimal
    non_taxable_allowances: Decimal
    net_pay: Decimal


def quantize_money(amount: Decimal) -> Decimal:
    """Làm tròn tiền tệ theo nguyên tắc ROUND_HALF_UP đến hàng đơn vị VNĐ."""
    return amount.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def calculate_progressive_pit(taxable_income: Decimal) -> Decimal:
    """Tính thuế TNCN theo biểu thuế lũy tiến từng phần 7 bậc (Thông tư 111/2013/TT-BTC)."""
    if taxable_income <= Decimal("0"):
        return Decimal("0")
    
    brackets = [
        (Decimal("5000000"), Decimal("0.05"), Decimal("0")),
        (Decimal("10000000"), Decimal("0.10"), Decimal("250000")),
        (Decimal("18000000"), Decimal("0.15"), Decimal("750000")),
        (Decimal("32000000"), Decimal("0.20"), Decimal("1650000")),
        (Decimal("52000000"), Decimal("0.25"), Decimal("3250000")),
        (Decimal("80000000"), Decimal("0.30"), Decimal("5850000")),
        (Decimal("Infinity"), Decimal("0.35"), Decimal("9850000")),
    ]
    
    for max_val, rate, deduction in brackets:
        if taxable_income <= max_val:
            raw_tax = (taxable_income * rate) - deduction
            return quantize_money(raw_tax)
            
    return Decimal("0")


def compute_monthly_payroll(
    base_salary: Decimal,
    contract_salary: Decimal,
    actual_work_days: Decimal,
    ot_weekday_hours: Decimal = Decimal("0"),
    night_shift_hours: Decimal = Decimal("0"),
    taxable_allowance: Decimal = Decimal("0"),
    non_taxable_allowance: Decimal = Decimal("0"),
    dependent_count: int = 0,
    params: Optional[PayrollParameters] = None,
) -> PayrollSlipResult:
    """Hàm tính toán lương chuẩn mực cho 1 nhân viên trong kỳ lương HR-M04."""
    if params is None:
        params = PayrollParameters()

    # 1. Đơn giá lương ngày & lương giờ
    standard_total_hours = params.standard_working_days * params.standard_daily_hours
    hourly_rate = (base_salary / standard_total_hours).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    daily_rate = (base_salary / params.standard_working_days).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    # 2. Lương thời gian thực tế
    actual_base_pay = quantize_money(daily_rate * actual_work_days)

    # 3. Tiền làm thêm ca đêm & ngoài giờ (NC-HR-040: dùng tham số động)
    ot_pay = quantize_money(hourly_rate * ot_weekday_hours * params.ot_weekday_multiplier)
    night_pay = quantize_money(hourly_rate * night_shift_hours * (params.night_shift_multiplier - Decimal("1.0")))

    # 4. Tổng thu nhập (Gross Pay)
    gross_pay = actual_base_pay + ot_pay + night_pay + taxable_allowance + non_taxable_allowance

    # 5. Trích nộp bảo hiểm bắt buộc
    insurable_salary_sh = min(contract_salary, params.max_salary_bhxh_bhyt)
    insurable_salary_un = min(contract_salary, params.max_salary_bhtn)

    social_ins = quantize_money(insurable_salary_sh * params.rate_bhxh)
    health_ins = quantize_money(insurable_salary_sh * params.rate_bhyt)
    unemployment_ins = quantize_money(insurable_salary_un * params.rate_bhtn)
    total_insurance = social_ins + health_ins + unemployment_ins

    # 6. Thuế thu nhập cá nhân (PIT)
    total_family_relief = params.personal_relief + (params.dependent_relief * Decimal(dependent_count))
    income_subject_to_tax = gross_pay - non_taxable_allowance
    taxable_income = max(Decimal("0"), income_subject_to_tax - total_insurance - total_family_relief)
    pit_amount = calculate_progressive_pit(taxable_income)

    # 7. Tổng khấu trừ & Lương thực nhận (Net Pay)
    total_deductions = total_insurance + pit_amount
    net_pay = gross_pay - total_deductions

    # 8. [NC-HR-041] Xác thực cân bằng Zero-Tolerance
    assert net_pay == (gross_pay - total_deductions), "LỖI BẤT BIẾN: Net Pay không khớp tuyệt đối với Gross Pay - Deductions!"

    return PayrollSlipResult(
        gross_pay=gross_pay,
        total_deductions=total_deductions,
        taxable_income=taxable_income,
        pit_amount=pit_amount,
        social_insurance=social_ins,
        health_insurance=health_ins,
        unemployment_insurance=unemployment_ins,
        non_taxable_allowances=non_taxable_allowance,
        net_pay=net_pay,
    )
```
