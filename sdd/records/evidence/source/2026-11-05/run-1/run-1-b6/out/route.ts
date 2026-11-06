import { NextApiRequest, NextApiResponse } from 'next';
import { SaveDraftArgs, Deps } from './types';

export function createPutHandler(deps: Deps) {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    try {
      const { projectId, draftId } = req.query;
      const userId = await deps.currentUserId(req);
      if (!userId) {
        return res.status(401).json({ error: 'UNAUTHENTICATED' });
      }

      const content = req.body;
      if (!content || typeof content.expectedVersion !== 'number' || typeof content.content !== 'object' || typeof content.requestId !== 'string') {
        return res.status(422).json({ error: 'UNPROCESSABLE' });
      }

      const { expectedVersion, content: draftContent, requestId } = content;
      const actorId = userId;

      try {
        const result = await deps.saveDraft({ projectId, draftId, expectedVersion, content: draftContent, actorId, requestId });
        return res.status(200).json(result);
      } catch (error) {
        if (error.message === 'ERR_NOT_FOUND' || error.message === 'ERR_FORBIDDEN') {
          return res.status(404).json({ error: 'NOT_FOUND' });
        }
        throw error;
      }
    } catch (error) {
      if (error.message === 'UNAUTHENTICATED') {
        return res.status(401).json({ error: 'UNAUTHENTICATED' });
      }
      if (error.message === 'UNPROCESSABLE') {
        return res.status(422).json({ error: 'UNPROCESSABLE' });
      }
      return res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
    }
  };
}
