#!/usr/bin/env bash
# Review probe runner (not for commit): tools/live-sync.sh, running only
# apps/mobile/zz_review_live/live_orders_probe_test.dart, then reading the stock movements and audit
# actions it wrote. Run under the lock: it uses the fixed ports and the sineobex_e2e database.
set -euo pipefail
cd "$(dirname "$0")/.."
ADMIN_URL="${ADMIN_URL:-postgres://postgres@localhost:5432/postgres}"
LOGS="${RUNNER_TEMP:-$(mktemp -d)}"
API_PORT=8787
IDP_PORT=8790
HOST_PART="${ADMIN_URL#*@}"
API_DATABASE_URL="postgres://sineobex_api_e2e:e2e-local-only@${HOST_PART%/*}/sineobex_e2e"

listening() { curl -s -o /dev/null "http://localhost:$1/"; }
up() {
  curl -sf "http://localhost:$API_PORT/v1/health" > /dev/null &&
    curl -sf "http://localhost:$IDP_PORT/.well-known/jwks.json" > /dev/null
}
for port in "$API_PORT" "$IDP_PORT"; do
  if listening "$port"; then
    echo "Something is already listening on port $port; stop it first." >&2
    exit 1
  fi
done
ADMIN_URL="$ADMIN_URL" E2E_TEST_NOTE_TYPES=1 tools/e2e-db.sh
idp_group=""
api_group=""
trap 'kill -TERM -- "-$idp_group" "-$api_group" 2> /dev/null || true' EXIT
DEV_IDP_PORT="$IDP_PORT" setsid node tools/dev-idp.mjs > "$LOGS/idp.log" 2>&1 &
idp_group=$!
(
  cd services/api
  APP_ENV=test \
    DATABASE_URL="$API_DATABASE_URL" \
    OIDC_ISSUER="http://localhost:$IDP_PORT" \
    OIDC_AUDIENCE=sineobex-local \
    OIDC_JWKS_URL="http://localhost:$IDP_PORT/.well-known/jwks.json" \
    MFA_MODE=aal \
    IDENTITY_ADMIN=memory \
    PORT="$API_PORT" \
    exec setsid pnpm -s exec tsx src/entry/node.ts
) > "$LOGS/api.log" 2>&1 &
api_group=$!
for _ in $(seq 1 60); do
  up && break
  sleep 1
done
if ! up; then
  echo "The API or the identity provider did not start." >&2
  cat "$LOGS/api.log" "$LOGS/idp.log" >&2
  exit 1
fi
status=0
(
  cd apps/mobile
  export SINEOBEX_LIVE_API="http://localhost:$API_PORT"
  export SINEOBEX_LIVE_IDP="http://localhost:$IDP_PORT"
  export SINEOBEX_LIVE_REQUIRED=1
  flutter test zz_review_live/live_orders_probe_test.dart -r expanded
) || status=$?
E2E_URL="${ADMIN_URL%/*}/sineobex_e2e"
echo "== stock movements (in order written)"
psql "$E2E_URL" -At -F ' | ' -c "select m.reason, m.quantity, (m.order_id is not null) as has_order, m.effective_at <= m.received_at as at_le_receipt, m.clock_verified, m.device_id is not null as has_device, m.change_id is not null as has_change, l.kind as location_kind from sineobex.stock_movements m left join sineobex.stock_locations l on l.team_id = m.team_id and l.id = m.location_id order by m.created_at, m.id" || true
echo "== stock balances"
psql "$E2E_URL" -At -F ' | ' -c "select quantity, carried from sineobex.stock_balances" || true
echo "== stock alerts"
psql "$E2E_URL" -At -F ' | ' -c "select kind, closed_at is null as open from sineobex.stock_alerts order by opened_at" || true
echo "== orders: how many, how many receipt instants; each dispense at its order's receipt"
psql "$E2E_URL" -At -F ' | ' -c "select count(*), count(distinct received_at) from sineobex.encounter_orders" || true
psql "$E2E_URL" -At -F ' | ' -c "select m.reason, o.received_at = m.received_at as at_order_receipt, o.ordered_at <= o.received_at from sineobex.encounter_orders o join sineobex.stock_movements m on m.team_id = o.team_id and m.order_id = o.id order by m.created_at, m.id" || true
echo "== audit actions for orders and alerts (action, entity, details keys)"
psql "$E2E_URL" -At -F ' | ' -c "select action, entity, (select string_agg(k, ',') from jsonb_object_keys(details) k) from sineobex.audit_events where entity in ('encounter_order', 'patient_alert') or action like 'order.%' or action like 'patient_alert.%' or action like 'inventory.%' order by id" || true
if [[ $status -ne 0 ]]; then
  tail -n 200 "$LOGS/api.log" >&2
fi
exit "$status"
