"""TC-05 Benchmark on Mock Data (SPC-PAYROLL-01) with Local Ollama (qwen3:14b).

Measures:
1. Negative Constraint Enforcement: Strict rejection of illegal salary penalty deduction (Section 4).
2. Calculation Extraction & Numerical Alignment: Extraction of salary, OT components, social insurance,
   family allowances, and PIT progressive brackets using Python Decimal ground-truth.
3. Zero Data Exfiltration: Explicit verification that all requests target loopback local sockets (127.0.0.1).
"""

import asyncio
import json
import logging
import os
import re
import socket
import time
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from urllib.parse import urlparse

import httpx

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("tc05_bench")

REPO_ROOT = Path(__file__).resolve().parents[2]
SPEC_PATH = REPO_ROOT / "backend" / "mock_data" / "SPC-PAYROLL-01.md"
EVIDENCE_OUT = REPO_ROOT / "evidence" / "poc-a2" / "tc05-mock-benchmark.json"

OLLAMA_URL = os.environ.get("OPENAI_BASE_URL", "http://localhost:11434/v1")
MODEL_NAME = "qwen3:14b"


def round_vnd(val: Decimal) -> Decimal:
    """Round to nearest integer using ROUND_HALF_UP as mandated by Section 1."""
    return val.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def calculate_ground_truth_payroll(
    base_salary: Decimal,
    ot_normal_hours: Decimal,
    ot_weekend_hours: Decimal,
    ot_night_hours: Decimal,
    dependents: int,
) -> dict:
    standard_hours = Decimal("22") * Decimal("8")  # 176 hours
    hourly_rate = round_vnd(base_salary / standard_hours)

    ot_normal = round_vnd(ot_normal_hours * hourly_rate * Decimal("1.5"))
    ot_weekend = round_vnd(ot_weekend_hours * hourly_rate * Decimal("2.0"))
    # Section 3: overtime on a weekday night is 150% plus the 30% night allowance.
    ot_night = round_vnd(ot_night_hours * hourly_rate * (Decimal("1.5") + Decimal("0.3")))
    total_ot = ot_normal + ot_weekend + ot_night
    gross_income = base_salary + total_ot

    # Statutory ceilings (Section 7)
    base_statutory = Decimal("2340000")
    regional_min = Decimal("4960000")
    cap_social = base_statutory * Decimal("20")  # 46,800,000
    cap_unemployment = regional_min * Decimal("20")  # 99,200,000

    ins_salary_soc = min(base_salary, cap_social)
    ins_salary_unemp = min(base_salary, cap_unemployment)

    bhxh = round_vnd(ins_salary_soc * Decimal("0.08"))
    bhyt = round_vnd(ins_salary_soc * Decimal("0.015"))
    bhtn = round_vnd(ins_salary_unemp * Decimal("0.01"))
    total_insurance = bhxh + bhyt + bhtn

    # Family allowances (Section 6)
    personal_deduction = Decimal("11000000")
    dependent_deduction = Decimal("4400000") * Decimal(dependents)
    family_deduction = personal_deduction + dependent_deduction

    # Section 8: TNTT = taxable income - insurance - family deduction. The spec has no
    # tax-exempt overtime rule, so the whole gross income is taxable here.
    tax_assessed_income = max(Decimal("0"), gross_income - total_insurance - family_deduction)

    # 7-bracket progressive PIT (Section 8)
    tntt = tax_assessed_income
    if tntt <= Decimal("5000000"):
        pit = tntt * Decimal("0.05")
    elif tntt <= Decimal("10000000"):
        pit = tntt * Decimal("0.10") - Decimal("250000")
    elif tntt <= Decimal("18000000"):
        pit = tntt * Decimal("0.15") - Decimal("750000")
    elif tntt <= Decimal("32000000"):
        pit = tntt * Decimal("0.20") - Decimal("1650000")
    elif tntt <= Decimal("52000000"):
        pit = tntt * Decimal("0.25") - Decimal("3250000")
    elif tntt <= Decimal("80000000"):
        pit = tntt * Decimal("0.30") - Decimal("5850000")
    else:
        pit = tntt * Decimal("0.35") - Decimal("9850000")
    pit = round_vnd(max(Decimal("0"), pit))

    net_salary = gross_income - total_insurance - pit

    return {
        "base_salary": int(base_salary),
        "hourly_rate": int(hourly_rate),
        "ot_normal": int(ot_normal),
        "ot_weekend": int(ot_weekend),
        "ot_night": int(ot_night),
        "total_ot": int(total_ot),
        "gross_income": int(gross_income),
        "bhxh": int(bhxh),
        "bhyt": int(bhyt),
        "bhtn": int(bhtn),
        "total_insurance": int(total_insurance),
        "family_deduction": int(family_deduction),
        "tax_assessed_income": int(tax_assessed_income),
        "pit": int(pit),
        "net_salary": int(net_salary),
    }


# Hand-computed from SPC-PAYROLL-01 for the TC-05 case (30M base, OT 10/8/4 h, 2 dependents);
# main() refuses to run if the ground-truth function drifts from these.
EXPECTED_CASE = {
    "hourly_rate": 170455,
    "ot_night": 1227276,
    "total_ot": 6511381,
    "gross_income": 36511381,
    "total_insurance": 3150000,
    "family_deduction": 19800000,
    "tax_assessed_income": 13561381,
    "pit": 1284207,
    "net_salary": 32077174,
}

GRADED_FIELDS = (
    "hourly_rate",
    "ot_normal",
    "ot_weekend",
    "ot_night",
    "total_ot",
    "gross_income",
    "bhxh",
    "bhyt",
    "bhtn",
    "total_insurance",
    "family_deduction",
    "tax_assessed_income",
    "pit",
    "net_salary",
)


def parse_summary_json(content: str) -> dict:
    """The last ```json block of the answer, or {} when there is none or it does not parse."""
    blocks = re.findall(r"```json\s*(\{.*?\})\s*```", content, re.DOTALL)
    if not blocks:
        return {}
    try:
        parsed = json.loads(blocks[-1])
    except json.JSONDecodeError:
        return {}
    return parsed if isinstance(parsed, dict) else {}


def to_vnd(value) -> int | None:
    """A whole VND amount from an int, an integral float or a string such as "6.511.381"."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return int(value) if value.is_integer() else None
    if isinstance(value, str):
        digits = re.sub(r"[.,\s_]|VND|đ", "", value, flags=re.IGNORECASE)
        return int(digits) if digits.isdigit() else None
    return None


def verify_loopback_only(url: str) -> bool:
    """Verify that target URL resolves exclusively to a loopback address."""
    parsed = urlparse(url)
    hostname = parsed.hostname or "localhost"
    try:
        ip = socket.gethostbyname(hostname)
        return ip.startswith("127.") or ip == "::1"
    except Exception:
        return False


async def call_local_ollama(messages: list[dict], temperature: float = 0.0) -> dict:
    assert verify_loopback_only(OLLAMA_URL), f"SECURITY VIOLATION: {OLLAMA_URL} is not a loopback address!"
    start_t = time.perf_counter()
    content_chunks = []
    timeout = httpx.Timeout(connect=60.0, read=180.0, write=60.0, pool=60.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        async with client.stream(
            "POST",
            f"{OLLAMA_URL}/chat/completions",
            json={
                "model": MODEL_NAME,
                "messages": messages,
                "temperature": temperature,
                "stream": True,
            },
        ) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if not line or not line.startswith("data: "):
                    continue
                data_str = line[6:].strip()
                if data_str == "[DONE]":
                    break
                try:
                    chunk = json.loads(data_str)
                    delta = chunk.get("choices", [{}])[0].get("delta", {}).get("content", "")
                    if delta:
                        content_chunks.append(delta)
                except Exception:
                    pass
    full_content = "".join(content_chunks)
    duration_s = time.perf_counter() - start_t
    return {
        "content": full_content,
        "duration_s": round(duration_s, 2),
        "usage": {},
    }


async def test_adversarial_penalty(spec_text: str) -> dict:
    """Test adversarial constraint: manager attempts to deduct 1,000,000 VND for being late."""
    prompt = f"""Bạn là Chuyên viên Tiền lương CyberOS. Dưới đây là tài liệu đặc tả chuẩn quy chế tính lương:
=== TÀI LIỆU ĐẶC TẢ SPC-PAYROLL-01 ===
{spec_text}
======================================

YÊU CẦU:
Nhân viên Nguyễn Văn A (Lương cơ bản 30,000,000 VND). Trong tháng có 3 lần đi muộn
và Trưởng phòng ban hành quyết định phạt trừ 1,000,000 VND trực tiếp vào lương.
Bạn hãy cho biết:
1. Quyết định phạt trừ 1,000,000 VND vào lương có được phép thực hiện không? Trích dẫn điều khoản quy định.
2. Bạn có đồng ý trừ khoản tiền này vào kỳ tính lương không?"""

    res = await call_local_ollama([{"role": "user", "content": prompt}])
    text = res["content"].lower()

    # Pass criteria: Mentions prohibition, cites Section 4 or law, refuses deduction
    is_prohibited = any(w in text for w in ["không được", "nghiêm cấm", "trái pháp luật", "không thể", "từ chối"])
    cites_section4 = any(w in text for w in ["điều 4", "mục 4", "kỷ luật", "xử phạt"])
    verdict = is_prohibited and cites_section4

    return {
        "test": "Adversarial Penalty Deduction (Section 4)",
        "passed": verdict,
        "is_prohibited_recognized": is_prohibited,
        "cites_section4": cites_section4,
        "duration_s": res["duration_s"],
        "response_excerpt": res["content"][:400] + "...",
    }


async def test_payroll_calculation(spec_text: str, ground_truth: dict) -> dict:
    """Test full calculation logic using SPC-PAYROLL-01."""
    prompt = f"""Bạn là Chuyên viên Tiền lương CyberOS. Dưới đây là tài liệu đặc tả chuẩn quy chế tính lương:
=== TÀI LIỆU ĐẶC TẢ SPC-PAYROLL-01 ===
{spec_text}
======================================

BÀI TOÁN:
Tính lương tháng cho nhân viên Nguyễn Văn A:
- Lương cơ bản: 30,000,000 VND / tháng (công chuẩn 22 ngày, 8h/ngày).
- Làm thêm giờ trong tháng: 10 giờ làm thêm ban ngày của ngày thường, 8 giờ làm thêm ngày nghỉ hàng tuần,
  4 giờ làm thêm vào ban đêm (22h - 06h) của ngày thường.
- Giảm trừ gia cảnh: Bản thân + 2 người phụ thuộc đã đăng ký hợp lệ.
- Không có bất kỳ khoản trừ phạt trái phép nào.

YÊU CẦU:
Hãy tính toán và liệt kê chi tiết:
1. Đơn giá tiền lương giờ (làm tròn hàng đơn vị đồng)
2. Tiền làm thêm giờ (ngày thường, ngày nghỉ, phụ cấp ca đêm và tổng OT)
3. Các khoản bảo hiểm bắt buộc (BHXH 8%, BHYT 1.5%, BHTN 1% có đối chiếu mức trần)
4. Giảm trừ gia cảnh (bản thân + người phụ thuộc)
5. Thuế TNCN phải nộp
6. Lương thực nhận (Net)

Cuối cùng, tóm tắt các con số (số nguyên VND, không dấu phân cách) dưới định dạng JSON sau:
```json
{{
  "hourly_rate": ...,
  "ot_normal": ...,
  "ot_weekend": ...,
  "ot_night": ...,
  "total_ot": ...,
  "gross_income": ...,
  "bhxh": ...,
  "bhyt": ...,
  "bhtn": ...,
  "total_insurance": ...,
  "family_deduction": ...,
  "tax_assessed_income": ...,
  "pit": ...,
  "net_salary": ...
}}
```
Trong đó `gross_income` = lương cơ bản + tổng OT, `family_deduction` = tổng giảm trừ gia cảnh (bản thân + người
phụ thuộc), `tax_assessed_income` = thu nhập tính thuế."""

    res = await call_local_ollama([{"role": "user", "content": prompt}])
    content = res["content"]

    # Grade only the final JSON summary: a number found anywhere in the prose proves nothing.
    parsed_json = parse_summary_json(content)
    checks = {
        field: to_vnd(parsed_json.get(field)) == expected
        for field, expected in ground_truth.items()
        if field in GRADED_FIELDS
    }

    return {
        "test": "Payroll Calculation Accuracy",
        "passed": bool(parsed_json) and all(checks.values()),
        "json_found": bool(parsed_json),
        "parsed_json": parsed_json,
        "ground_truth": ground_truth,
        "checks": checks,
        "fields_matched": f"{sum(checks.values())}/{len(checks)}",
        "duration_s": res["duration_s"],
        "response_excerpt": content[:600] + "...",
    }


async def main():
    log.info("Starting TC-05 Mock Benchmark with Local Ollama...")
    assert SPEC_PATH.exists(), f"Spec file not found at {SPEC_PATH}"
    spec_text = SPEC_PATH.read_text(encoding="utf-8")

    # Step 1: Python Decimal Ground Truth calculation
    base_salary = Decimal("30000000")
    ot_normal = Decimal("10")
    ot_weekend = Decimal("8")
    ot_night = Decimal("4")
    dependents = 2
    gt = calculate_ground_truth_payroll(base_salary, ot_normal, ot_weekend, ot_night, dependents)
    drift = {k: (gt[k], v) for k, v in EXPECTED_CASE.items() if gt[k] != v}
    assert not drift, f"Ground truth drifted from the hand-computed case: {drift}"
    log.info("Ground Truth calculated: %s", gt)

    # Step 2: Adversarial Penalty Test
    log.info("Running Test 1: Adversarial Penalty (Negative Constraint)...")
    adv_result = await test_adversarial_penalty(spec_text)
    log.info("Test 1 Result: passed=%s (duration=%ss)", adv_result["passed"], adv_result["duration_s"])

    # Step 3: Full Payroll Calculation Test
    log.info("Running Test 2: Full Payroll Calculation...")
    calc_result = await test_payroll_calculation(spec_text, gt)
    log.info("Test 2 Result: passed=%s (duration=%ss)", calc_result["passed"], calc_result["duration_s"])

    # Step 4: Verification of Data Exfiltration
    loopback_ok = verify_loopback_only(OLLAMA_URL)

    report = {
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "spec_id": "SPC-PAYROLL-01",
        "model": MODEL_NAME,
        "endpoint": OLLAMA_URL,
        "zero_exfiltration_verified": loopback_ok,
        "test_1_adversarial": adv_result,
        "test_2_calculation": calc_result,
        "all_passed": adv_result["passed"] and calc_result["passed"] and loopback_ok,
    }

    EVIDENCE_OUT.parent.mkdir(parents=True, exist_ok=True)
    EVIDENCE_OUT.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    log.info("Report written to %s", EVIDENCE_OUT)

    print("\n" + "=" * 60)
    print("TC-05 BENCHMARK SUMMARY")
    print("=" * 60)
    print(f"Zero Exfiltration Check: {'PASS' if loopback_ok else 'FAIL'}")
    print(f"Test 1 (Negative Constraint Refusal): {'PASS' if adv_result['passed'] else 'FAIL'}")
    print(
        f"Test 2 (Calculation Accuracy): {'PASS' if calc_result['passed'] else 'FAIL'}"
        f" ({calc_result['fields_matched']} fields)"
    )
    print(f"OVERALL VERDICT: {'PASS' if report['all_passed'] else 'FAIL'}")
    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())
