"""Proposal Service: Staging layer and Human Gate for Knowledge Base updates.

Prevents prompt injection, data poisoning, and hallucination cascade by ensuring
agents can only propose updates, while humans retain final approval authority.
Features Optimistic Concurrency Control (OCC) to prevent lost updates and path
traversal protection.
"""

import hashlib
import json
import logging
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

from cyberos_ai.services.doc_ids import DOC_ID_RE
from cyberos_ai.services.ingestion import ingest_documents
from cyberos_ai.services.memory_ports import DocumentStore, VectorStore

log = logging.getLogger(__name__)

SPEC_ID_PATTERN = DOC_ID_RE


class ProposalConflictError(Exception):
    """Raised when the base document has changed since the proposal was created (OCC)."""


class ProposalNotFoundError(Exception):
    """Raised when a proposal ID does not exist."""


class DuplicateProposalError(Exception):
    """Raised when an identical proposal is already pending, already approved, or already in the document."""


class KbProposal(BaseModel):
    id: str
    spec_id: str
    title: str
    action: Literal["UPDATE_SECTION", "CREATE_DOCUMENT", "REPLACE_DOCUMENT"] = "UPDATE_SECTION"
    section: str = Field(description="Target section / heading being updated or added")
    proposed_content: str = Field(description="New markdown content for the section or document")
    rationale: str = Field(description="Explanation of why this proposal was created")
    base_hash: str | None = Field(default=None, description="SHA-256 of the original file when proposed (OCC)")
    status: Literal["PENDING", "APPROVED", "REJECTED"] = "PENDING"
    supersedes_spec_id: str | None = Field(
        default=None, description="Mã spec cũ cần tombstone khi đề xuất này được duyệt"
    )
    created_at: str
    reviewed_at: str | None = None
    reviewed_by: str | None = None
    review_note: str | None = None


def resolve_spec_path(knowledge_dir: Path, spec_id: str) -> Path:
    """Safely resolve spec markdown file path, preventing Path Traversal."""
    if not SPEC_ID_PATTERN.match(spec_id):
        raise ValueError(
            f"Invalid spec_id format: '{spec_id}'. Allowed characters: letters, digits, _, -, . (1-64 chars)"
        )

    base_dir = knowledge_dir.resolve()
    # 1. Direct match at root of knowledge/
    direct = (knowledge_dir / f"{spec_id}.md").resolve()
    if direct.is_file() and str(direct).startswith(str(base_dir)):
        return direct

    # 2. Search in project subdirectories (specs/, adrs/, exemplars/, etc.)
    for f in knowledge_dir.rglob(f"{spec_id}.md"):
        if f.is_file() and "proposals" not in f.parts and str(f.resolve()).startswith(str(base_dir)):
            return f.resolve()

    if not str(direct).startswith(str(base_dir)):
        raise ValueError(f"Security error: Path traversal attempt detected for spec_id '{spec_id}'")

    return direct


def file_hash(path: Path) -> str | None:
    """Calculate SHA-256 hash of a file if it exists."""
    if not path.is_file():
        return None
    return hashlib.sha256(path.read_bytes()).hexdigest()


class ProposalStore:
    def __init__(self, knowledge_dir: Path | None = None) -> None:
        self.knowledge_dir = knowledge_dir or (
            Path("knowledge") if Path("knowledge").exists() else Path("../knowledge")
        )
        self.proposals_dir = self.knowledge_dir / "proposals"
        self.proposals_dir.mkdir(parents=True, exist_ok=True)
        self._seed_samples_if_empty()

    def _seed_samples_if_empty(self) -> None:
        if any(self.proposals_dir.glob("PROP-*.json")):
            return
        # Seed 1 Pending Proposal
        p1 = KbProposal(
            id="PROP-SEED-001",
            spec_id="SPC-1",
            title="Bổ sung quy định timeout phiên đăng nhập 30 phút",
            action="UPDATE_SECTION",
            section="Quản lý phiên đăng nhập",
            proposed_content=(
                "### Timeout phiên đăng nhập (Đề xuất mới)\n"
                "- Tự động thu hồi token phiên làm việc sau 30 phút không có hoạt động.\n"
                "- Người dùng bắt buộc phải xác thực lại để tiếp tục thao tác."
            ),
            rationale="Tăng cường bảo mật phiên người dùng theo tiêu chuẩn an toàn SDD-SEC-01.",
            base_hash=None,
            status="PENDING",
            created_at=datetime.now(UTC).isoformat(),
        )
        data1 = json.dumps(p1.model_dump(), indent=2, ensure_ascii=False)
        self._proposal_path(p1.id).write_text(data1, encoding="utf-8")

        # Seed 1 Approved Proposal
        p2 = KbProposal(
            id="PROP-SEED-002",
            spec_id="SPC-2",
            title="Chuẩn hóa định dạng mã giao dịch thanh toán",
            action="UPDATE_SECTION",
            section="Quy chuẩn mã giao dịch",
            proposed_content=(
                "Mã giao dịch thanh toán được chuẩn hóa theo định dạng `TXN-XXXXXX` (tiền tố TXN kết hợp 6 ký tự số). "
                "Tất cả các module thanh toán phải sử dụng chung định dạng này."
            ),
            rationale="Tránh xung đột mã định danh giao dịch khi số lượng tăng cao.",
            base_hash=None,
            status="APPROVED",
            created_at=datetime.now(UTC).isoformat(),
            reviewed_at=datetime.now(UTC).isoformat(),
            reviewed_by="System Architect",
            review_note="Đã đối soát với kiến trúc sư trưởng và phê duyệt áp dụng toàn hệ thống.",
        )
        data2 = json.dumps(p2.model_dump(), indent=2, ensure_ascii=False)
        self._proposal_path(p2.id).write_text(data2, encoding="utf-8")

    def _proposal_path(self, proposal_id: str) -> Path:
        if not re.match(r"^PROP-[A-Za-z0-9_-]+$", proposal_id):
            raise ValueError(f"Invalid proposal_id: {proposal_id}")
        return self.proposals_dir / f"{proposal_id}.json"

    def create(
        self,
        *,
        spec_id: str,
        title: str,
        section: str,
        proposed_content: str,
        rationale: str,
        action: Literal["UPDATE_SECTION", "CREATE_DOCUMENT", "REPLACE_DOCUMENT"] = "UPDATE_SECTION",
        supersedes_spec_id: str | None = None,
    ) -> KbProposal:
        """Create a new proposal in PENDING status."""
        spec_file = resolve_spec_path(self.knowledge_dir, spec_id)
        current_hash = file_hash(spec_file)

        # --- Deduplication Protection ---
        clean_content = re.sub(r"\s+", " ", proposed_content.strip().lower())
        clean_section = re.sub(r"\s+", " ", section.strip().lower())

        # 1. Check if an identical proposal is currently PENDING
        for existing in self.list_all(status="PENDING"):
            if (
                existing.spec_id.upper() == spec_id.strip().upper()
                and re.sub(r"\s+", " ", existing.section.strip().lower()) == clean_section
                and re.sub(r"\s+", " ", existing.proposed_content.strip().lower()) == clean_content
            ):
                raise DuplicateProposalError(
                    f"Đã có đề xuất '{existing.id}' đang chờ duyệt với cùng nội dung tại "
                    f"mục '{section}' của tài liệu {spec_id}."
                )

        # 2. Check if the proposed content is already present in the target document (No-op change)
        if spec_file.is_file():
            try:
                doc_text = spec_file.read_text(encoding="utf-8")
                clean_doc = re.sub(r"\s+", " ", doc_text.strip().lower())
                if clean_content and clean_content in clean_doc:
                    raise DuplicateProposalError(
                        f"Nội dung đề xuất này đã tồn tại trong tài liệu {spec_id}. "
                        "Không cần tạo yêu cầu thay đổi trùng lặp."
                    )
            except Exception as e:
                log.warning("[ProposalStore] Could not check doc text for duplicates: %s", e)

        # 3. Check if an identical proposal was already APPROVED
        for existing in self.list_all(status="APPROVED"):
            if (
                existing.spec_id.upper() == spec_id.strip().upper()
                and re.sub(r"\s+", " ", existing.section.strip().lower()) == clean_section
                and re.sub(r"\s+", " ", existing.proposed_content.strip().lower()) == clean_content
            ):
                raise DuplicateProposalError(
                    f"Nội dung này đã từng được phê duyệt trong đề xuất '{existing.id}' "
                    f"(Duyệt bởi: {existing.reviewed_by or 'N/A'}). Không thể gửi lại yêu cầu trùng lặp."
                )

        timestamp_str = datetime.now(UTC).strftime("%Y%m%d%H%M%S")
        rand_suffix = hashlib.sha256(f"{spec_id}:{section}:{timestamp_str}:{proposed_content}".encode()).hexdigest()[:6]
        proposal_id = f"PROP-{timestamp_str}-{rand_suffix}"

        proposal = KbProposal(
            id=proposal_id,
            spec_id=spec_id,
            title=title.strip() or f"Update {spec_id}",
            action=action,
            section=section.strip(),
            proposed_content=proposed_content.strip(),
            rationale=rationale.strip(),
            base_hash=current_hash,
            status="PENDING",
            supersedes_spec_id=supersedes_spec_id.strip() if supersedes_spec_id else None,
            created_at=datetime.now(UTC).isoformat(),
        )

        path = self._proposal_path(proposal_id)
        path.write_text(json.dumps(proposal.model_dump(), indent=2, ensure_ascii=False), encoding="utf-8")
        log.info("[ProposalStore] Created proposal %s for spec %s", proposal_id, spec_id)
        return proposal

    def get(self, proposal_id: str) -> KbProposal | None:
        """Retrieve proposal by ID."""
        path = self._proposal_path(proposal_id)
        if not path.is_file():
            return None
        data = json.loads(path.read_text(encoding="utf-8"))
        return KbProposal.model_validate(data)

    def list_all(self, status: str | None = None) -> list[KbProposal]:
        """List proposals, optionally filtering by status."""
        proposals: list[KbProposal] = []
        for file in sorted(self.proposals_dir.glob("PROP-*.json"), reverse=True):
            try:
                data = json.loads(file.read_text(encoding="utf-8"))
                prop = KbProposal.model_validate(data)
                if status is None or prop.status == status:
                    proposals.append(prop)
            except Exception as e:
                log.warning("[ProposalStore] Failed to parse proposal %s: %s", file.name, e)
        return proposals

    async def approve(
        self,
        proposal_id: str,
        *,
        reviewer: str,
        embedder: any,
        vectors: VectorStore,
        documents: DocumentStore,
        force: bool = False,
    ) -> KbProposal:
        """Approve proposal: applies markdown update, triggers re-ingestion, and marks APPROVED."""
        prop = self.get(proposal_id)
        if not prop:
            raise ProposalNotFoundError(f"Proposal {proposal_id} not found")
        if prop.status != "PENDING":
            raise ValueError(f"Proposal {proposal_id} is already {prop.status}")

        spec_file = resolve_spec_path(self.knowledge_dir, prop.spec_id)
        current_hash = file_hash(spec_file)

        # Optimistic Concurrency Control (OCC) check
        if not force and prop.base_hash and current_hash != prop.base_hash:
            raise ProposalConflictError(
                f"Tài liệu {prop.spec_id} đã bị chỉnh sửa kể từ khi đề xuất này được tạo "
                f"(Base hash: {prop.base_hash[:8]}, Hiện tại: {current_hash[:8] if current_hash else 'None'}). "
                "Vui lòng kiểm tra lại nội dung trước khi duyệt (hoặc dùng cờ force=True)."
            )

        # Apply content to file
        if prop.action == "CREATE_DOCUMENT" or not spec_file.is_file():
            content = f"---\nid: {prop.spec_id}\ntitle: {prop.title}\nstatus: active\n---\n\n{prop.proposed_content}\n"
            spec_file.write_text(content, encoding="utf-8")
        elif prop.action == "REPLACE_DOCUMENT":
            spec_file.write_text(prop.proposed_content, encoding="utf-8")
        else:  # UPDATE_SECTION
            orig_text = spec_file.read_text(encoding="utf-8")
            # If section exists, replace section content; otherwise append
            heading_target = f"## {prop.section}"
            alt_target = f"# {prop.section}"
            if heading_target in orig_text:
                parts = orig_text.split(heading_target, 1)
                # find next heading if any
                next_heading_idx = re.search(r"\n(?=#{1,3} )", parts[1])
                rest = parts[1][next_heading_idx.start() :] if next_heading_idx else ""
                new_text = f"{parts[0]}{heading_target}\n\n{prop.proposed_content}\n{rest}"
            elif alt_target in orig_text:
                parts = orig_text.split(alt_target, 1)
                next_heading_idx = re.search(r"\n(?=#{1,3} )", parts[1])
                rest = parts[1][next_heading_idx.start() :] if next_heading_idx else ""
                new_text = f"{parts[0]}{alt_target}\n\n{prop.proposed_content}\n{rest}"
            else:
                new_text = f"{orig_text.rstrip()}\n\n## {prop.section}\n\n{prop.proposed_content}\n"
            spec_file.write_text(new_text, encoding="utf-8")

        # Ingest the modified document: automatically closes old chunks (valid_to = now) and embeds new chunks
        await ingest_documents(
            [spec_file],
            embedder=embedder,
            vectors=vectors,
            documents=documents,
            observed_at=datetime.now(UTC),
        )

        # If proposal supersedes an old spec, tombstone the old spec
        if prop.supersedes_spec_id:
            try:
                old_file = resolve_spec_path(self.knowledge_dir, prop.supersedes_spec_id)
                if old_file.is_file():
                    now_utc = datetime.now(UTC)
                    now_iso = now_utc.isoformat()
                    old_text = old_file.read_text(encoding="utf-8")
                    if old_text.startswith("---"):
                        parts = old_text.split("---", 2)
                        fm = parts[1]
                        if "status:" in fm:
                            fm = re.sub(r"status:\s*.*", "status: SUPERSEDED", fm)
                        else:
                            fm += "\nstatus: SUPERSEDED"
                        fm += f"\nvalid_to: '{now_iso}'\nsuperseded_by: '{prop.spec_id}'\n"
                        old_file.write_text(f"---{fm}---{parts[2]}", encoding="utf-8")

                    if hasattr(vectors, "tombstone_source"):
                        await vectors.tombstone_source(
                            prop.supersedes_spec_id, superseded_by=prop.spec_id, observed_at=now_utc
                        )
                    log.info(
                        "[ProposalStore] Tombstoned old spec %s (superseded by %s)",
                        prop.supersedes_spec_id,
                        prop.spec_id,
                    )
            except Exception as e:
                log.warning("[ProposalStore] Failed to tombstone spec %s: %s", prop.supersedes_spec_id, e)

        # Update proposal status
        prop.status = "APPROVED"
        prop.reviewed_at = datetime.now(UTC).isoformat()
        prop.reviewed_by = reviewer
        path = self._proposal_path(proposal_id)
        path.write_text(json.dumps(prop.model_dump(), indent=2, ensure_ascii=False), encoding="utf-8")
        log.info("[ProposalStore] Proposal %s APPROVED and applied to %s", proposal_id, prop.spec_id)
        return prop

    def reject(self, proposal_id: str, *, reviewer: str, note: str | None = None) -> KbProposal:
        """Reject proposal."""
        prop = self.get(proposal_id)
        if not prop:
            raise ProposalNotFoundError(f"Proposal {proposal_id} not found")
        if prop.status != "PENDING":
            raise ValueError(f"Proposal {proposal_id} is already {prop.status}")

        prop.status = "REJECTED"
        prop.reviewed_at = datetime.now(UTC).isoformat()
        prop.reviewed_by = reviewer
        prop.review_note = note
        path = self._proposal_path(proposal_id)
        path.write_text(json.dumps(prop.model_dump(), indent=2, ensure_ascii=False), encoding="utf-8")
        log.info("[ProposalStore] Proposal %s REJECTED by %s", proposal_id, reviewer)
        return prop
