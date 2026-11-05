import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

export type SaveDraftArgs = {
  projectId: string;
  draftId: string;
  expectedVersion: number;
  content: Record<string, unknown>;
  actorId: string;
  requestId: string;
};

export type Deps = {
  currentUserId(req: NextRequest): Promise<string | null>;
  saveDraft(args: SaveDraftArgs): Promise<unknown>;
};

export async function createPutHandler(deps: Deps) {
  return async (req: NextRequest, ctx: { params: Promise<{ projectId: string; draftId: string }> }) => {
    const { projectId, draftId } = await ctx.params;
    const { expectedVersion, content, requestId } = await req.json();

    if (typeof expectedVersion !== 'number' || typeof content !== 'object' || typeof requestId !== 'string') {
      return NextResponse.json({ error: 'UNPROCESSABLE' }, { status: 422 });
    }

    const actorId = await deps.currentUserId(req);
    if (!actorId) {
      return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
    }

    const args: SaveDraftArgs = { projectId, draftId, expectedVersion, content, actorId, requestId };

    try {
      const result = await deps.saveDraft(args);
      return NextResponse.json(result);
    } catch (error) {
      if (error.message === 'ERR_NOT_FOUND' || error.message === 'ERR_FORBIDDEN') {
        return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
      }
      throw error;
    }
  };
}
