import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({
  getSpecCard: vi.fn(async (specId: string) => ({
    spec_id: specId,
    title: "Luồng thanh toán đơn hàng",
    owner: "Trần Quốc Bảo",
    status: "APPROVED",
  })),
}));

const { CitationBadge } = await import("@/components/chat/citation-badge");

afterEach(cleanup);

describe("CitationBadge", () => {
  it("opens the spec card on a tap or click, not only on hover (phones have no hover)", async () => {
    render(<CitationBadge specId="SPC-2" title="Luồng thanh toán" />);

    fireEvent.click(screen.getByLabelText("Tài liệu SPC-2: Luồng thanh toán"));

    expect(await screen.findByText("Trần Quốc Bảo")).toBeTruthy();
  });
});
