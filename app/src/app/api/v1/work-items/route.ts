// The work items (spec REQ-RUN-07; ADR-019 point 4; T-RUN01-01).
// GET /api/v1/work-items[?projectId=]: 200 {work_items}, the 200 latest the actor reads. S reads each work item. A project's approver
// reads the work items of the project. An agent account reads its own. Each has its derived state: a held item whose lease ended
// reads `queued`.
// POST /api/v1/work-items {projectId, agentAccount, repository, baseBranch, taskRef, instructions, light, requestId}: S, or the
// project's approver, makes a work item for an agent account that is a current member of the project. 200 {status: created,
// work_item}.
// - 404 `C-06-membership` for a person who is not a member of the project and not S.
// - 403 `agent:not_runner_manager` for a member who is not the project's approver.
// - 422 `core:input_shape` for a field of the wrong shape, or an agent account that is not a current member of the project.
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { actor, handle, json } from "../../_lib";
import { createWorkItem, workItemsView } from "../runners/_runners";

const text = (v: unknown, name: string): string => {
  if (typeof v !== "string") throw new DomainError("UNPROCESSABLE", `${name} must be text`);
  return v;
};

export const GET = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const p = new URL(req.url).searchParams.get("projectId");
  return NextResponse.json(await workItemsView(transitionClient(), { actorId, projectId: p === null ? null : requireUuid(p, "projectId") }),
    { headers: { "cache-control": "no-store" } });
});

export const POST = (req: Request) => handle(req, async () => {
  const actorId = await actor(); const b = await json(req);
  if (typeof b.light !== "boolean") throw new DomainError("UNPROCESSABLE", "light must be true or false");
  return NextResponse.json(await createWorkItem(transitionClient(), {
    projectId: requireUuid(b.projectId, "projectId"), agentAccount: requireUuid(b.agentAccount, "agentAccount"),
    repository: text(b.repository, "repository"), baseBranch: text(b.baseBranch, "baseBranch"), taskRef: text(b.taskRef, "taskRef"),
    instructions: text(b.instructions, "instructions"), light: b.light, actorId, requestId: requireUuid(b.requestId, "requestId"),
  }));
});
