// The statement in place of a part of a module that is not shown (T-MOD01-03; spec §13 "Module off", REQ-MOD-04, REQ-ENT-04, AC-MOD-03,
// AC-85; ADR-014 point 3; ADR-018 point 5). It has no server import, so a client component can show it too (the approval inbox).
import { entitlementDetail, entitlementStatement } from "@/domain/entitlement";
import { moduleOffCode, moduleOffStatement, moduleUnreadStatement, type Hidden } from "@/domain/modules";

/** One statement for each reason that hiddenWhy gives, with its code in the detail; it says nothing else and offers no action.
 *  Off: the module is off and the organization owner switches it on. Not entitled: the reason, with the entitlement's own code and
 *  never the module-off one. Unread: only that the state could not be read, with no code (review round 3, L-E). */
export function ModuleOffStatement({ hidden: { module: m, why } }: { hidden: Hidden }) {
  if (why === "unread") return <div role="status" data-module-unread={m.id}><p>{moduleUnreadStatement(m)}</p></div>;
  if (why === "off") return (
    <div role="status" data-module-off={m.id}>
      <p>{moduleOffStatement(m)}</p>
      <details><summary>Details</summary><code>module_off {moduleOffCode(m.id)}</code></details>
    </div>);
  return (
    <div role="status" data-module-not-entitled={m.id}>
      <p>{entitlementStatement(m, why)}</p>
      <details><summary>Details</summary><code>{entitlementDetail(m.id, why)}</code></details>
    </div>);
}
