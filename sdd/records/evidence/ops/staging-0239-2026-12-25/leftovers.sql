-- What the remote suite left on staging: counts only. No name, no address, no hash, no token.
-- Each query gives one row: item, live, all. "live" is what a program or a person can still use, or what a migration can meet.
-- Run them in one transaction: begin transaction isolation level repeatable read read only; ... rollback;
select 'god_record entries' as item, null::bigint as live, count(*) as all from god_record;
select 'god_record entries after seq 428: ' || entry_kind as item, null::bigint as live, count(*) as all from god_record where seq > 428 group by entry_kind order by entry_kind;
select 'god_holders' as item, count(*) filter (where effective_to is null or effective_to > now()) as live, count(*) as all from god_holders;
select 'god_holders, live, of a person not admitted and no current identity' as item, count(*) filter (where u.admitted_at is null and (s.user_id is null or s.retired_at is not null)) as live, count(*) as all
  from god_holders h join users u on u.id = h.user_id left join service_identities s on s.user_id = h.user_id where h.effective_to is null or h.effective_to > now();
select 'org_admins' as item, count(*) filter (where effective_to is null or effective_to > now()) as live, count(*) as all from org_admins;
select 'org_admins, live, with the GOD power revoked' as item, count(*) as live, count(*) as all from org_admins where (effective_to is null or effective_to > now()) and god_revoked_at is not null;
select 'god_acts: ' || state as item, null::bigint as live, count(*) as all from god_acts group by state order by state;
select 'god_direction_tokens' as item, count(*) filter (where revoked_at is null and expires_at > now()) as live, count(*) as all from god_direction_tokens;
select 'users: ' || kind as item, count(*) filter (where admitted_at is not null) as live, count(*) as all from users group by kind order by kind;
select 'service_identities' as item, count(*) filter (where retired_at is null) as live, count(*) as all from service_identities;
select 'service_credentials' as item, count(*) filter (where ended_at is null and expires_at > now()) as live, count(*) as all from service_credentials;
select 'devices' as item, count(*) filter (where revoked_at is null) as live, count(*) as all from devices;
select 'device_attestations' as item, count(*) filter (where revoked_at is null and superseded_at is null and expires_at > now()) as live, count(*) as all from device_attestations;
select 'paired_credentials: ' || source as item, count(*) filter (where revoked_at is null and expires_at > now()) as live, count(*) as all from paired_credentials group by source order by source;
select 'pairing_codes' as item, count(*) filter (where used_at is null and expires_at > now()) as live, count(*) as all from pairing_codes;
select 'pairing_authorizations' as item, count(*) filter (where used_at is null and expires_at > now()) as live, count(*) as all from pairing_authorizations;
select 'shell_handovers' as item, count(*) filter (where used_at is null and expires_at > now()) as live, count(*) as all from shell_handovers;
select 'runners' as item, count(*) filter (where stop_set_at is null) as live, count(*) as all from runners;
select 'provider_keys' as item, null::bigint as live, count(*) as all from provider_keys;
select 'maintenance_windows' as item, count(*) filter (where ended_at is null) as live, count(*) as all from maintenance_windows;
select 'installation' as item, null::bigint as live, count(*) as all from installation;
select 'installation_settings, remote MCP on' as item, count(*) filter (where remote_mcp_on) as live, count(*) as all from installation_settings;
select 'entitlement_signers: ' || release as item, null::bigint as live, count(*) as all from entitlement_signers group by release order by release;
select 'entitlement_files' as item, null::bigint as live, count(*) as all from entitlement_files;
select 'module_switches' as item, null::bigint as live, count(*) as all from module_switches;
select 'projects' as item, null::bigint as live, count(*) as all from projects;
