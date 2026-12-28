#!/usr/bin/env bash
# The Terraform half of .github/workflows/infra.yml.
#
# Usage: scripts/infra-plan.sh show|apply
#   show   plan every stack, print the plans to the run summary and record a
#          digest of each. Changes nothing.
#   apply  plan every stack again and apply it, but only if its plan is the
#          one whose digest was recorded by `show`, i.e. the one the owner read.
#
# Environment:
#   ACTION            plan | apply | destroy
#   STACKS            stack names in the order to process them
#   BUCKET_<stack>    state bucket of each stack
#   APPROVED_DIGESTS  for `apply`: "<stack>=<sha256> ..." as printed by `show`
#   TF_VAR_*          the stacks' variables
set -euo pipefail

MODE="${1:?usage: $0 show|apply}"
: "${ACTION:?}" "${STACKS:?}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/stdout}"
OUTPUT="${GITHUB_OUTPUT:-/dev/null}"

# Plans one stack into $dir/tfplan and prints the digest of its readable form.
# Sensitive values are masked by Terraform in that form.
plan_stack() {
  local stack="$1" dir="$ROOT/terraform/$1" bucket_var="BUCKET_$1"
  local flags=(-input=false -no-color -out=tfplan)
  if [ "$ACTION" = "destroy" ]; then flags+=(-destroy); fi

  terraform -chdir="$dir" init -input=false -no-color -backend-config="bucket=${!bucket_var}" > /dev/null
  terraform -chdir="$dir" plan "${flags[@]}" > /dev/null
  terraform -chdir="$dir" show -no-color tfplan > "$dir/plan.txt"
  sha256sum "$dir/plan.txt" | cut -d' ' -f1
}

digests=""
for stack in $STACKS; do
  echo "::group::$ACTION $stack"
  digest="$(plan_stack "$stack")"
  plan_file="$ROOT/terraform/$stack/plan.txt"
  cat "$plan_file"
  echo "::endgroup::"

  if [ "$MODE" = "show" ]; then
    digests="$digests $stack=$digest"
    {
      echo "### $ACTION \`$stack\`"
      echo
      grep -E '^(Plan:|No changes)' "$plan_file" || true
      echo
      echo '```'
      # The summary has a size limit; the full plan is in the job log.
      head -c 60000 "$plan_file"
      echo '```'
      echo "Plan digest: \`$digest\`"
      echo
    } >> "$SUMMARY"
    continue
  fi

  approved=""
  for pair in ${APPROVED_DIGESTS:-}; do
    if [ "${pair%%=*}" = "$stack" ]; then approved="${pair#*=}"; fi
  done
  if [ "$digest" != "$approved" ]; then
    echo "::error::the plan for $stack changed after it was shown (approved $approved, now $digest). Nothing was applied to it. Start the workflow again."
    exit 1
  fi
  echo "infra: plan for $stack matches the approved one, applying"
  terraform -chdir="$ROOT/terraform/$stack" apply -input=false -no-color tfplan
done

if [ "$MODE" = "show" ]; then
  echo "digests=${digests# }" >> "$OUTPUT"
fi
