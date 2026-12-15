#!/usr/bin/env bash
# Disposable Linux verifier container, networked only to the admitted test PostgreSQL.
set -Eeuo pipefail
[[ $DB_NAME =~ ^whistle_test_phase5_integration_restore_source_[a-f0-9]{12}$ ]]
[[ $FIXTURE_TOKEN =~ ^[a-f0-9]{12}$ ]]
useradd -u 1000 -m -s /bin/bash opsuser
root=$(mktemp -d /tmp/pr283-recovery.XXXXXXXX)
chmod 755 "$root"
mkdir -p "$root/app/backend" "$root/media" "$root/state" "$root/backups"
cp -a /repo/ops "$root/app/ops"
cp /repo/package.json "$root/app/"
cp /repo/backend/package.json "$root/app/backend/"
cp -a /repo/backend/dist /repo/backend/prisma "$root/app/backend/"
ln -s /app/node_modules "$root/app/node_modules"
ln -s /app/backend/node_modules "$root/app/backend/node_modules"
find "$root/app/ops" -type f -exec sed -i 's/\r$//' {} +
cp /repo/.verification/pr283-r2/restore/media-"$FIXTURE_TOKEN"/*.webp "$root/media/"
chown -R 1000:1000 "$root/media" "$root/state" "$root/backups"
chmod 700 "$root/media" "$root/state" "$root/backups"
chmod 600 "$root/media"/*.webp
cat > "$root/pg_service.conf" <<EOF
[pr283_restore]
host=127.0.0.1
port=5432
dbname=$DB_NAME
EOF
pass_user=${DB_USER//\\/\\\\}
pass_user=${pass_user//:/\\:}
pass_value=${DB_PASS//\\/\\\\}
pass_value=${pass_value//:/\\:}
printf '127.0.0.1:5432:%s:%s:%s\n' "$DB_NAME" "$pass_user" "$pass_value" > "$root/pgpass"
chmod 600 "$root/pgpass" "$root/pg_service.conf"
chown 1000:1000 "$root/pgpass" "$root/pg_service.conf"
cat > "$root/ops.conf" <<EOF
OPS_PROFILE=test
OPS_ISOLATED=yes
OPS_APP_REVISION=pr283-c8774c9-round2-local-remediation
OPS_APP_DIR=$root/app
OPS_BACKUP_DIR=$root/backups
OPS_STATE_DIR=$root/state
OPS_MEDIA_ROOT=$root/media
OPS_MEDIA_UID=1000
OPS_DB_NAME=$DB_NAME
PGSERVICE=pr283_restore
PGSERVICEFILE=$root/pg_service.conf
PGPASSFILE=$root/pgpass
PGHOST=127.0.0.1
PGPORT=5432
EOF
printf 'PGUSER=%q\nDATABASE_URL=%q\n' "$DB_USER" "$DB_URL" >> "$root/ops.conf"
chown 0:1000 "$root/ops.conf"
chmod 640 "$root/ops.conf"
export DRILL_ROOT="$root"
su -s /bin/bash opsuser -c '
  set -Eeuo pipefail
  source "$DRILL_ROOT/ops.conf"
  export OPS_APP_DIR OPS_BACKUP_DIR OPS_STATE_DIR OPS_MEDIA_ROOT OPS_MEDIA_UID OPS_DB_NAME
  export OPS_PROFILE OPS_ISOLATED DATABASE_URL PGSERVICE PGSERVICEFILE PGPASSFILE PGHOST PGPORT PGUSER
  export NODE_ENV=test MEDIA_STORAGE_PROFILE=local MEDIA_ROOT="$OPS_MEDIA_ROOT"
  export OPS_CONFIG_FILE="$DRILL_ROOT/ops.conf"
  psql -Xv ON_ERROR_STOP=1 -qc "INSERT INTO maintenance_state(singleton_id,closed,changed_at) VALUES(1,false,clock_timestamp()) ON CONFLICT DO NOTHING; INSERT INTO system_guard(key) VALUES('\''maintenance-admission'\'') ON CONFLICT DO NOTHING;"
  node "$OPS_APP_DIR/ops/backup/tests/phase-5-recovery.cjs"
'
