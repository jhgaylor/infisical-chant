# Backup & restore

| Op | What it does | Gated? |
|---|---|---|
| `infisical-backup` | `pg_dump` via `kubectl exec`, gzipped, written to `INFISICAL_BACKUP_DIR` (default `./backups`). | No — local executor |
| `infisical-restore-drill` | Restores the latest backup into a throwaway namespace, asserts it has tables, deletes the namespace. Proves the backup restores. | No — local executor |
| `infisical-restore` | Scales `infisical-app` to 0, drops and reloads the live database from a named backup file, scales back up. | Yes — destructive cutover |

## Back up

```sh
npm run backup
# writes ./backups/infisical-<timestamp>.sql.gz
```

Schedule it: `.github/workflows/backup.yml` runs this on a daily cron,
inert until the repo variable `DEPLOY=true` is set (same gating convention
`deploy.yml` uses).

## Prove a backup restores

```sh
npm run restore-drill
```

Non-destructive — the live deployment is never touched. Run this after
every backup you'd actually want to rely on; an untested backup is not a
backup.

## Restore (gated cutover)

```sh
INFISICAL_RESTORE_FILE=./backups/infisical-20260101t000000z.sql.gz chant run infisical-restore --temporal
chant run signal infisical-restore approve-infisical-restore
```

This overwrites the live database. `infisical-app` is scaled to 0 for the
duration of the restore (so nothing writes to the database mid-restore) and
scaled back up once it completes.

## What's out of scope here

- Point-in-time recovery — `pg_dump` snapshots only. If you need PITR,
  that's another argument for `INFISICAL_DB_MODE=reference-existing`
  against a managed Postgres with native PITR support (see
  `docs/adoption.md`).
- Cross-region/cross-cluster backup replication — `INFISICAL_BACKUP_DIR`
  is wherever the invoking machine (a CI runner, an operator's laptop)
  writes to; shipping that file to durable/replicated storage is a step you
  add around `npm run backup`, not something this Op does for you.
