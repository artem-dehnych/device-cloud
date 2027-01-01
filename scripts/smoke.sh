#!/usr/bin/env bash
# End-to-end check of a running platform: a device can be registered, new
# telemetry from the simulator reaches the API (readings stored before this run
# do not count), and the API rejects unauthenticated calls.
#
# Usage: scripts/smoke.sh <base-url> <api-key>
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <base-url> <api-key>" >&2
  exit 2
fi
BASE_URL="${1%/}"
API_KEY="$2"
DEVICE_ID="console-001"

fail() {
  echo "smoke: FAILED: $*" >&2
  exit 1
}

# Prints the HTTP status; the body goes to $BODY_FILE.
BODY_FILE="$(mktemp)"
trap 'rm -f "$BODY_FILE"' EXIT
status() {
  local code
  code="$(curl --silent --max-time 10 --output "$BODY_FILE" --write-out '%{http_code}' "$@")" || code="000"
  echo "$code"
}

echo "smoke: waiting for $BASE_URL/health/ready"
code=000
for _ in $(seq 1 30); do
  code="$(status "$BASE_URL/health/ready")"
  [ "$code" = "200" ] && break
  sleep 2
done
[ "$code" = "200" ] || fail "API not ready after 60 s (last status $code)"

code="$(status "$BASE_URL/devices")"
[ "$code" = "401" ] || fail "request without API key returned $code, expected 401"

code="$(status -X POST "$BASE_URL/devices" \
  -H "x-api-key: $API_KEY" -H 'content-type: application/json' \
  -d "{\"deviceId\":\"$DEVICE_ID\",\"name\":\"Smoke test console\",\"firmwareVersion\":\"1.4.2\"}")"
[ "$code" = "201" ] || [ "$code" = "409" ] || fail "registering $DEVICE_ID returned $code: $(cat "$BODY_FILE")"

# Sets $newest to the time of the newest stored reading, empty if there is none.
newest=""
read_newest() {
  code="$(status -H "x-api-key: $API_KEY" "$BASE_URL/devices/$DEVICE_ID/telemetry?limit=1")"
  newest=""
  if [ "$code" = "200" ]; then
    newest="$(grep -o '"recordedAt":"[^"]*"' "$BODY_FILE" | head -1 | cut -d'"' -f4 || true)"
  fi
}

# The database outlives a release, so old readings prove nothing about it.
read_newest
[ "$code" = "200" ] || fail "reading telemetry of $DEVICE_ID returned $code: $(cat "$BODY_FILE")"
before="$newest"
echo "smoke: waiting for telemetry of $DEVICE_ID newer than ${before:-none}"
found=no
for _ in $(seq 1 15); do
  sleep 2
  read_newest
  if [ -n "$newest" ] && [ "$newest" != "$before" ]; then
    found=yes
    break
  fi
done
[ "$found" = "yes" ] || fail "no new telemetry for $DEVICE_ID after 30 s (last status $code: $(cat "$BODY_FILE"))"

# api is ready without telemetry (only this route degrades), so right after a
# release its gRPC channel may still be reconnecting: retry for up to 60 s.
echo "smoke: waiting for the aggregate of $DEVICE_ID"
for _ in $(seq 1 30); do
  code="$(status -H "x-api-key: $API_KEY" "$BASE_URL/devices/$DEVICE_ID/aggregate")"
  [ "$code" = "503" ] || break
  sleep 2
done
[ "$code" = "200" ] || fail "aggregate returned $code after 60 s: $(cat "$BODY_FILE")"
count="$(grep -o '"count":[0-9]*' "$BODY_FILE" | cut -d: -f2 || true)"
[ -n "$count" ] && [ "$count" -ge 1 ] || fail "aggregate count is '${count:-missing}', expected >= 1: $(cat "$BODY_FILE")"

echo "smoke: OK ($DEVICE_ID, $count readings aggregated)"
