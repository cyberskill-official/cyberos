-- The memory of the Postgres backend (PoC-A2, #297), spec section 5. The extensions live in public (one per database);
-- the tables have no schema prefix: ensure_schema() creates the schema and runs this file with search_path = <schema>,
-- public. {dimensions} is EMBEDDING_DIMENSIONS. Every statement is IF NOT EXISTS: running it again changes nothing.
-- Two deviations from spec section 5 (PoC-A2 review): the foreign keys do not cascade, so a delete racing another
-- source's revision fails instead of silently dropping that source's rows (delete_source removes children itself);
-- and the assertions get full indexes on their fact, since the open-only ones cannot serve a past time or a delete.
CREATE EXTENSION IF NOT EXISTS vector SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA public;

-- immutable helper function for generated tsv column (array_to_string is stable, not immutable)
CREATE OR REPLACE FUNCTION chunks_generate_tsv(headings text[], content text)
RETURNS tsvector AS $$
BEGIN
    RETURN to_tsvector('simple', coalesce(array_to_string(headings, ' '), '') || ' ' || coalesce(content, ''));
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- vector memory
CREATE TABLE IF NOT EXISTS chunks (
    id          bigserial PRIMARY KEY,
    spec_id     text        NOT NULL,
    chunk_key   text        NOT NULL,
    revision    text        NOT NULL,       -- the spec's revision when the chunk was first written
    headings    text[]      NOT NULL,
    content     text        NOT NULL,
    status      text        NOT NULL,
    chunk_index integer     NOT NULL,
    embedding   vector({dimensions}) NOT NULL,
    valid_from  timestamptz NOT NULL,
    valid_to    timestamptz,
    project_id  text        NOT NULL DEFAULT 'CyberOS',
    tsv         tsvector    GENERATED ALWAYS AS (chunks_generate_tsv(headings, content)) STORED
);

-- idempotent column migrations for pre-existing tables before indexes are defined
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'chunks' AND column_name = 'project_id'
    ) THEN
        ALTER TABLE chunks ADD COLUMN project_id text NOT NULL DEFAULT 'CyberOS';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'chunks' AND column_name = 'tsv'
    ) THEN
        ALTER TABLE chunks ADD COLUMN tsv tsvector
        GENERATED ALWAYS AS (chunks_generate_tsv(headings, content)) STORED;
    END IF;
END $$;

-- who may read a chunk (PoC-B, #297): its document's ACL, e.g. {public} or {github_repo:org/repo}; {} is nobody.
-- Rows written before PoC-B were public specs: the default fills them, then goes, so every write states its ACL.
ALTER TABLE chunks ADD COLUMN IF NOT EXISTS acl_principals text[] NOT NULL DEFAULT '{public}';
ALTER TABLE chunks ALTER COLUMN acl_principals DROP DEFAULT;

CREATE UNIQUE INDEX IF NOT EXISTS chunks_open_key ON chunks (spec_id, chunk_key) WHERE valid_to IS NULL;
CREATE INDEX IF NOT EXISTS chunks_spec ON chunks (spec_id);
CREATE INDEX IF NOT EXISTS chunks_project_id ON chunks (project_id);
CREATE INDEX IF NOT EXISTS chunks_embedding ON chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS chunks_tsv_idx ON chunks USING gin (tsv);
CREATE INDEX IF NOT EXISTS chunks_acl ON chunks USING gin (acl_principals);

CREATE TABLE IF NOT EXISTS documents (
    spec_id    text PRIMARY KEY,
    title      text NOT NULL,
    content    text NOT NULL,
    project_id text NOT NULL DEFAULT 'CyberOS'
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'documents' AND column_name = 'project_id'
    ) THEN
        ALTER TABLE documents ADD COLUMN project_id text NOT NULL DEFAULT 'CyberOS';
    END IF;
END $$;

-- the document's ACL, its source (sdd-file, fixture, github…) and where it lives there (PoC-B)
ALTER TABLE documents ADD COLUMN IF NOT EXISTS acl_principals text[] NOT NULL DEFAULT '{public}';
ALTER TABLE documents ALTER COLUMN acl_principals DROP DEFAULT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'sdd-file';
ALTER TABLE documents ADD COLUMN IF NOT EXISTS url text;
CREATE INDEX IF NOT EXISTS documents_acl ON documents USING gin (acl_principals);

-- graph: identities
CREATE TABLE IF NOT EXISTS entities (
    id    text PRIMARY KEY,                 -- e.g. "db_table:users"
    label text NOT NULL,                    -- ontology label (Spec, Feature, Database_Table, API_Endpoint, Role)
    name  text NOT NULL
);
CREATE INDEX IF NOT EXISTS entities_name_trgm ON entities USING gin (name gin_trgm_ops);

CREATE TABLE IF NOT EXISTS relations (
    id   bigserial PRIMARY KEY,
    src  text NOT NULL REFERENCES entities (id),
    type text NOT NULL,                     -- DEFINES, CALLS, MODIFIES, DEPENDS_ON
    dst  text NOT NULL REFERENCES entities (id),
    UNIQUE (src, type, dst)
);
CREATE INDEX IF NOT EXISTS relations_dst ON relations (dst);

-- graph: assertions, one row per (fact, source, chunk) for each interval of validity
CREATE TABLE IF NOT EXISTS entity_assertions (
    entity_id  text        NOT NULL REFERENCES entities (id),
    source_id  text        NOT NULL,
    chunk_key  text        NOT NULL,
    valid_from timestamptz NOT NULL,
    valid_to   timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS entity_assertions_open
    ON entity_assertions (entity_id, source_id, chunk_key) WHERE valid_to IS NULL;
CREATE INDEX IF NOT EXISTS entity_assertions_source ON entity_assertions (source_id, chunk_key);
CREATE INDEX IF NOT EXISTS entity_assertions_entity ON entity_assertions (entity_id);

CREATE TABLE IF NOT EXISTS relation_assertions (
    relation_id bigint      NOT NULL REFERENCES relations (id),
    source_id   text        NOT NULL,
    chunk_key   text        NOT NULL,
    valid_from  timestamptz NOT NULL,
    valid_to    timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS relation_assertions_open
    ON relation_assertions (relation_id, source_id, chunk_key) WHERE valid_to IS NULL;
CREATE INDEX IF NOT EXISTS relation_assertions_source ON relation_assertions (source_id, chunk_key);
CREATE INDEX IF NOT EXISTS relation_assertions_relation ON relation_assertions (relation_id);

CREATE TABLE IF NOT EXISTS graph_sources (
    id           text PRIMARY KEY,
    revision     text        NOT NULL,
    content_hash text        NOT NULL,
    observed_at  timestamptz NOT NULL,
    chunk_keys   text[]      NOT NULL       -- the chunks with an extraction (PoC-A's (:Source))
);

-- identities (PoC-B, #297): a user's identities on each source, seeded by an admin, and each source's groups
CREATE TABLE IF NOT EXISTS identity_links (
    user_id   text NOT NULL,
    principal text NOT NULL,                -- e.g. "github_user:alice", "google_user:a@x"
    PRIMARY KEY (user_id, principal)
);
CREATE INDEX IF NOT EXISTS identity_links_principal ON identity_links (principal);

CREATE TABLE IF NOT EXISTS principal_members (
    source    text NOT NULL,                -- the connector that synced the membership: replaced whole per source
    principal text NOT NULL,                -- e.g. "github_repo:org/repo"
    member    text NOT NULL,                -- e.g. "github_user:alice"
    PRIMARY KEY (source, principal, member)
);
CREATE INDEX IF NOT EXISTS principal_members_member ON principal_members (member);
