#!/usr/bin/env bash
# Tells whether the GKE cluster exists. The cluster is created for a demo and
# destroyed afterwards, so "no cluster" is a normal state, not an error.
#
# Usage: scripts/cluster-exists.sh <project> <zone> <cluster>
# Exit code: 0 the cluster exists, 3 it does not, 1 the check itself failed.
set -uo pipefail

if [ "$#" -ne 3 ]; then
  echo "usage: $0 <project> <zone> <cluster>" >&2
  exit 1
fi

if output="$(gcloud container clusters describe "$3" --project "$1" --zone "$2" --format='value(status)' 2>&1)"; then
  echo "cluster $3: $output"
  exit 0
fi

case "$output" in
  *NOT_FOUND* | *"Not found"* | *"not found"* | *"code=404"*)
    echo "cluster $3: does not exist"
    exit 3
    ;;
esac

echo "cluster-exists: could not check: $output" >&2
exit 1
