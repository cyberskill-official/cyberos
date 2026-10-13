-- CyberOS SDD — schema v0, part 69: text/html is no longer an allowed attachment type (agent review 6130228167, low; 0051,
-- REC-AUDIT-004 F-052, DEC-120).
-- An evidence object is served through a 60 s signed URL on the storage origin; HTML there is active content a member could
-- hand to another member. attachment_mime_allowed drops text/html, and so does the evidence bucket's allowed_mime_types where
-- the storage schema exists. Objects already bound keep their record (objects are write-once). The bind route now also
-- compares the Content-Type the bytes were stored with against the staged type (src/domain/attachments.ts), so a member cannot
-- stage text/plain and upload text/html behind it. tests/api/review4_mime.test.ts.

create or replace function attachment_mime_allowed(p_mime text) returns boolean language sql immutable set search_path = public as $$
  select p_mime = any (array['application/pdf', 'application/json', 'application/zip', 'application/gzip', 'application/x-ndjson',
    'text/plain', 'text/markdown', 'text/csv', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'video/mp4', 'video/webm']);
$$;
revoke execute on function attachment_mime_allowed(text) from public, anon, authenticated;
grant execute on function attachment_mime_allowed(text) to service_role;

do $do$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage schema absent: bucket unchanged';
    return;
  end if;
  update storage.buckets set allowed_mime_types = array_remove(allowed_mime_types, 'text/html') where id = 'evidence';
end
$do$;
