# Audit to Draft

Install 20261227210000_audit_draft_automation.sql and
20261227211000_bound_draft_backfill.sql before enabling the control on
/admin/audited-products?status=draft. It is disabled by default. Enable once and
keep the tab open for the historical pass. Resume with the batch button after
interruption. Future ready transitions run in PostgreSQL, without an open tab.
Disabling stops subsequent applications, not audits or already saved drafts.

## Trust boundary

Only authenticated, active owners/admins can delegate via the RPC. The helper
and trigger have no client grant. The active delegator is checked under lock
on each application. Result delivery does not accept publication instructions.
Only the current successful result for an unapproved Draft can be applied.
Archived, rejected, ambiguous variants, existing dimensions and conflicting
edits are left for review. A changed product timestamp is allowed only after
snapshot comparison of the affected fields and source, never a variant revision.
Audit logs retain the original snapshot, delegation, warning and automatic mode.
The human reviewer remains unset. Publication is separate; a status change or
storefront card during application rolls the item back. The worker never sets
price, commercial or production approvals. No new model requests are launched.

Inspect catalog_draft_batch and catalog_draft_auto_apply_failed audit events
for skipped counts and exceptions. Recheck source and gallery before publishing:
the existing auditor can sample only one image and retains unsampled media.
Use NODE_PATH pointing to a test install of @electric-sql/pglite when running
node --test tools/catalog-draft-automation.test.mjs.
