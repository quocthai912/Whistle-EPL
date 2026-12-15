#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname -- "$0")/common.sh"
[[ $# = 4 || $# = 5 ]] || { echo 'Usage: maintenance.sh status|close|verify|release backup|restore|manual reason operation-uuid [selected-set-path]' >&2; exit 1; }
ops_lock
if [[ $1 = verify || $1 = release ]]; then
  # Restore verifies after installing its selected set; other controllers must
  # prove that current projections still match current Official Results.
  if [[ $2 != restore ]]; then ops_verify_database; fi
fi
ops_maintenance "$1" "$2" "$3" "$4" "${5:--}"
