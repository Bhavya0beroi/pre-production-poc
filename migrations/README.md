# Manual database operations (reference only)

These files are **not** run automatically by the app or Railway deploy.

**Do not execute against production** unless you fully understand the impact and have a backup. This POC holds live business data with no automatic backup.

## Files

| File | Purpose |
|------|---------|
| `database-migration.sql` | Adds columns on `shoots` (`call_time`, `vendor_quotes`, `vendor_slot_names`, `payment_confirmed`). Much of this is also applied on API startup via `ALTER TABLE … IF NOT EXISTS` in `server/index.js`. |
| `fix-existing-shoots.sql` | **Data fix:** sets `status` for shoots that already have `invoice_file` but wrong status (`pending_invoice` / `completed`). Run the `SELECT` blocks first to preview. |
| `RESET_SHOOTS_STATUS.sql` | **DESTRUCTIVE:** sets every shoot in `with_vendor` back to `new_request`. Would disrupt a year of workflow state if run blindly. **Never run on live without explicit intent.** |
| `supabase-schema.sql` | Historical Supabase-era schema snapshot. Production uses Railway PostgreSQL; schema is created/updated by `server/index.js` on boot. |
| `RESET_SHOOTS_GUIDE.md` | Human notes for `RESET_SHOOTS_STATUS.sql`. |

## How to run (if you must)

Use the Railway PostgreSQL **Query** tab or `psql` with your `DATABASE_URL`. Copy/paste one file at a time. There is no migration runner in this repo.