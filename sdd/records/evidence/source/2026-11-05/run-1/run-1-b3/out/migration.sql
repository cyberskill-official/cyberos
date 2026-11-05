-- Table drafts
CREATE TABLE drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  title TEXT NOT NULL DEFAULT '',
  current_version INTEGER NOT NULL DEFAULT 0,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table draft_versions
CREATE TABLE draft_versions (
  id UUID,
  draft_id UUID REFERENCES drafts,
  project_id UUID,
  kind TEXT CHECK (kind IN ('accepted', 'conflict')),
  version INTEGER,
  base_version INTEGER NOT NULL,
  content JSONB NOT NULL,
  content_sha256 TEXT NOT NULL,
  request_id UUID NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (draft_id, version)
);

-- Row-level security
ALTER TABLE drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE draft_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY select_drafts ON drafts
  FOR SELECT
  USING (is_current_member(project_id, auth.uid()));

CREATE POLICY select_draft_versions ON draft_versions
  FOR SELECT
  USING (is_current_member(project_id, auth.uid()));

-- Function save_draft
CREATE OR REPLACE FUNCTION save_draft(
  p_project UUID,
  p_draft UUID,
  p_expected_version INTEGER,
  p_content JSONB,
  p_actor UUID,
  p_request_id UUID
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_current_member(p_project, p_actor) THEN
    RAISE EXCEPTION 'ERR_NOT_FOUND';
  END IF;

  IF p_expected_version = (SELECT current_version FROM drafts WHERE id = p_draft AND project_id = p_project) THEN
    INSERT INTO draft_versions (id, draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
    VALUES (gen_random_uuid(), p_draft, p_project, 'accepted', (SELECT current_version FROM drafts WHERE id = p_draft) + 1, p_expected_version, p_content, lower(encode(digest(p_content::text, 'sha256'), 'hex')), p_request_id, p_actor);

    UPDATE drafts
    SET current_version = current_version + 1
    WHERE id = p_draft;

    RETURN jsonb_build_object('status', 'saved', 'version', (SELECT current_version FROM drafts WHERE id = p_draft));
  ELSE
    INSERT INTO draft_versions (id, draft_id, project_id, kind, base_version, content, content_sha256, request_id, created_by)
    VALUES (gen_random_uuid(), p_draft, p_project, 'conflict', p_expected_version, p_content, lower(encode(digest(p_content::text, 'sha256'), 'hex')), p_request_id, p_actor);

    RETURN jsonb_build_object(
      'status', 'conflict',
      'current', jsonb_build_object('version', (SELECT current_version FROM drafts WHERE id = p_draft), 'content', (SELECT content FROM draft_versions WHERE draft_id = p_draft AND kind = 'accepted' ORDER BY version DESC LIMIT 1)),
      'yours', jsonb_build_object('base_version', p_expected_version, 'content', p_content)
    );
  END IF;
END;
$$;

-- Revoke execute on save_draft from public, anon and authenticated
REVOKE EXECUTE ON FUNCTION save_draft(p_project uuid, p_draft uuid, p_expected_version integer, p_content jsonb, p_actor uuid, p_request_id uuid) FROM public, anon, authenticated;
