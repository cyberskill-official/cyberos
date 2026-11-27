-- 0121 — a cloud profile carries S's estimated cost per request, so the organization's key spends under the cap.
-- Audit finding inference/cloud-org-key-request-unpaid-bypasses-cap (2026-11-28), fixed as DEC-318 decides; a defect against
-- REQ-AI-07 (REQ-KEY-04, REQ-KEY-05, AC-KEY-02, ADR-010). No task id; open item audit-keys-cap-fix.
--
-- Before: the cloud overload of add_catalog_profile (0114) stored a cloud entry unpaid with est_cost_usd 0, so
-- create_inference_request (0117) reserved USD 0 for every request on the organization's key and the shared cap never held.
--
-- add_catalog_profile   the cloud overload takes p_est_cost_usd: required for a cloud entry, above zero at the column's four
--                       decimals and below its limit, else ERR_UNPROCESSABLE: estimate_required. The row is stored paid with that
--                       estimate. A workstation entry takes none (estimate_not_cloud) and stays unpaid, as 0100. The 0114
--                       overload without the estimate is dropped, so no caller can still add an unpaid cloud entry.
-- profiles              profiles_cloud_estimate_check: a row with an adapter is paid with a positive estimate, for any writer.
--
-- Unchanged: create_inference_request reserves est_cost_usd for a paid profile unless the key is a member's (0117), so an
-- organization-key request now reserves the estimate against org_policy.cap_usd and is refused cap when the cap cannot cover
-- it; a member-key request still reserves nothing (REQ-KEY-05); settle_job_reservation (0071) settles a paid profile's reservation.
--
-- Existing rows: the check is validated, not NOT VALID. 0114 reached staging on 2026-11-28 (0113 to 0119, before this fix) and
-- no other database; nothing adds a cloud profile there before this migration follows. If any unestimated cloud row exists, this
-- migration stops before any change, naming the profile and what to do, instead of leaving it in use.

do $$
declare v_names text;
begin
  select string_agg(name, ', ' order by name) into v_names from profiles where adapter is not null and not (paid and est_cost_usd > 0 and est_cost_usd <> 'NaN');
  if v_names is not null then
    raise exception 'cloud profile(s) without an estimated cost per request: %. Set each one''s estimate (update profiles set paid = true, est_cost_usd = <USD per request> where name = ...) or remove it, then apply 0121 again (DEC-318)', v_names;
  end if;
end $$;

alter table profiles add constraint profiles_cloud_estimate_check check (adapter is null or (paid and est_cost_usd > 0 and est_cost_usd <> 'NaN'));

drop function add_catalog_profile(text, text, text, text, text, text, text, text, timestamptz, text, text, uuid, uuid);

create function add_catalog_profile(p_name text, p_runtime text, p_route_class text, p_model_id text, p_model_digest text, p_tier text,
                                    p_evaluation_ref text, p_evaluation_sha256 text, p_evaluated_at timestamptz,
                                    p_adapter text, p_endpoint text, p_est_cost_usd numeric, p_actor uuid, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_resp jsonb; v_id uuid;
begin
  perform maintenance_guard();
  v_resp := replay(p_request_id, 'add_catalog_profile', p_actor); if v_resp is not null then return v_resp; end if;
  if not is_org_admin(p_actor) then raise exception 'ERR_FORBIDDEN: only S adds a catalog entry (U-04)' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_model_id), '') = '' then
    raise exception 'ERR_UNPROCESSABLE: a catalog entry needs a name and a model id' using errcode = 'P0001'; end if;
  if p_adapter is not null or p_endpoint is not null then   -- REQ-KEY-11: the adapter, and an HTTPS endpoint on its provider's host (0114)
    if p_route_class is distinct from 'cloud' then
      raise exception 'ERR_UNPROCESSABLE: only a cloud profile names an adapter and an endpoint' using errcode = 'P0001'; end if;
    if cloud_adapter_host(p_adapter) is null then
      raise exception 'ERR_UNPROCESSABLE: adapter_unknown: a cloud profile names an adapter of the registry' using errcode = 'P0001'; end if;
    if p_endpoint is null or p_endpoint !~ '^https://' then
      raise exception 'ERR_UNPROCESSABLE: endpoint_not_https: a cloud endpoint is https://' using errcode = 'P0001'; end if;
    if length(p_endpoint) > 500 or substring(p_endpoint from '^https://([^/?#]*)') is distinct from cloud_adapter_host(p_adapter) then
      raise exception 'ERR_UNPROCESSABLE: endpoint_wrong_host: the endpoint''s host must be %', cloud_adapter_host(p_adapter) using errcode = 'P0001'; end if;
    if p_runtime is distinct from 'cloud:' || p_adapter then
      raise exception 'ERR_UNPROCESSABLE: a cloud profile''s runtime is cloud:<adapter>' using errcode = 'P0001'; end if;
    -- DEC-318 (REQ-AI-07): what each request on the organization's key reserves against the shared cap; NaN and overflow refused
    if p_est_cost_usd is null or not (round(p_est_cost_usd, 4) > 0 and round(p_est_cost_usd, 4) < 100000000) then
      raise exception 'ERR_UNPROCESSABLE: estimate_required: a cloud profile needs its estimated cost per request in USD, above zero (DEC-318)' using errcode = 'P0001'; end if;
  else   -- a workstation entry, as 0100
    if p_runtime is null or p_runtime not in ('lmstudio', 'ollama') then
      raise exception 'ERR_UNPROCESSABLE: runtime must be lmstudio or ollama for a workstation profile (a cloud profile names its adapter and endpoint)' using errcode = 'P0001'; end if;
    if p_route_class is distinct from 'local' then
      raise exception 'ERR_UNPROCESSABLE: route class must be local for a workstation runtime' using errcode = 'P0001'; end if;
    if p_est_cost_usd is not null then
      raise exception 'ERR_UNPROCESSABLE: estimate_not_cloud: only a cloud profile takes an estimated cost per request' using errcode = 'P0001'; end if;
  end if;
  if p_tier is null or p_tier not in ('T1', 'T2') then   -- DEC-019: T2 for protected content, T1 for synthetic fixtures; T0 never, T3 reserved
    raise exception 'ERR_UNPROCESSABLE: tier must be T1 or T2 (DEC-019)' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_evaluation_ref), '') = '' or p_evaluation_sha256 is null or p_evaluation_sha256 !~ '^[0-9a-f]{64}$' or p_evaluated_at is null then
    raise exception 'ERR_UNPROCESSABLE: a catalog entry needs its evaluation record: report path, its SHA-256 and the evaluation date (REQ-AI-03, AC-06)' using errcode = 'P0001'; end if;
  if exists (select 1 from profiles where name = p_name) then raise exception 'ERR_CONFLICT: a profile with this name exists' using errcode = 'P0001'; end if;
  begin
    insert into profiles (name, runtime, route_class, model_id, model_digest, tier, evaluation_ref, evaluation_sha256, evaluated_at, adapter, endpoint,
                          paid, est_cost_usd, created_by)
      values (p_name, p_runtime, p_route_class, p_model_id, p_model_digest, p_tier, p_evaluation_ref, p_evaluation_sha256, p_evaluated_at, p_adapter, p_endpoint,
              p_adapter is not null, coalesce(round(p_est_cost_usd, 4), 0), p_actor)
      returning id into v_id;
  exception when unique_violation then   -- a concurrent add of the same name
    raise exception 'ERR_CONFLICT: a profile with this name exists' using errcode = 'P0001';
  end;
  v_resp := jsonb_build_object('status', 'added', 'profile_id', v_id, 'enabled', false);
  insert into request_log (request_id, operation, actor_id, response) values (p_request_id, 'add_catalog_profile', p_actor, v_resp);
  return v_resp;
end $function$;
revoke execute on function add_catalog_profile(text, text, text, text, text, text, text, text, timestamptz, text, text, numeric, uuid, uuid) from public, anon, authenticated;
grant execute on function add_catalog_profile(text, text, text, text, text, text, text, text, timestamptz, text, text, numeric, uuid, uuid) to service_role;

create or replace function add_catalog_profile(p_name text, p_runtime text, p_route_class text, p_model_id text, p_model_digest text, p_tier text,
                                               p_evaluation_ref text, p_evaluation_sha256 text, p_evaluated_at timestamptz, p_actor uuid, p_request_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  perform maintenance_guard();
  return add_catalog_profile(   -- a workstation entry; a cloud entry names its adapter, endpoint and estimate through the overload above (0121)
                             p_name, p_runtime, p_route_class, p_model_id, p_model_digest, p_tier, p_evaluation_ref, p_evaluation_sha256,
                             p_evaluated_at, null, null, null, p_actor, p_request_id);
end $function$;
