import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { SpecCardBody } from "@/components/chat/citation-badge";
import { isSpecId, Markdown, withoutUnfinishedLink } from "@/components/markdown/markdown";

afterEach(cleanup);

const ANSWER = "Đơn hàng chỉ chuyển sang PAID khi nhận IPN hợp lệ, chi tiết tại [Luồng thanh toán](SPC-123) và [Từ điển](SDD_CORE_002).";

describe("citations", () => {
  it("recognises spec ids, not URLs or paths", () => {
    expect(["SPC-123", "SDD_CORE_002", "SDD-AUTH-001"].every(isSpecId)).toBe(true);
    expect(["https://vnpay.vn", "/docs/a", "README", "", undefined].some(isSpecId)).toBe(false);
  });

  it("renders a citation as an inline badge in the middle of the sentence", () => {
    const { container } = render(<Markdown text={ANSWER} />);

    const badge = screen.getByLabelText("Tài liệu SPC-123: Luồng thanh toán");
    expect(badge.tagName).toBe("BUTTON");
    expect(badge.closest("p")?.textContent).toContain("chi tiết tại");
    expect(container.querySelector('a[href="SPC-123"]')).toBeNull();
  });

  it("never throws nor shows raw brackets while a citation streams in, character by character", () => {
    for (let end = 1; end <= ANSWER.length; end++) {
      const { container, unmount } = render(<Markdown text={ANSWER.slice(0, end)} streaming />);
      expect(container.textContent).not.toMatch(/\]\(|\[Lu|\[Từ/);
      unmount();
    }
  });

  it("hides only an unfinished link at the end", () => {
    expect(withoutUnfinishedLink("chi tiết tại [Luồng thanh toán](SPC-")).toBe("chi tiết tại ");
    expect(withoutUnfinishedLink("chi tiết tại [Luồng thanh")).toBe("chi tiết tại ");
    expect(withoutUnfinishedLink("xem [A](SPC-1).")).toBe("xem [A](SPC-1).");
  });
});

describe("SpecCardBody", () => {
  it("shows the spec's name, owner and status", () => {
    render(
      <SpecCardBody
        specId="SPC-2"
        failure={null}
        card={{ spec_id: "SPC-2", title: "Luồng thanh toán đơn hàng", owner: "Trần Quốc Bảo", status: "APPROVED" }}
      />,
    );
    expect(screen.getByText("Luồng thanh toán đơn hàng")).toBeTruthy();
    expect(screen.getByText("Trần Quốc Bảo")).toBeTruthy();
    expect(screen.getByText("Approved")).toBeTruthy();
  });
});
