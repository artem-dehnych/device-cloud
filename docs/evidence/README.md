# Evidence from the first run on GKE

Excerpts of the GitHub Actions logs from 2026-12-28 to 2027-01-01, when the platform was
created, released to, rolled back on and destroyed with a real GKE cluster. Each file names
the run it comes from; the full logs are on the run pages.

| File | What it shows |
|---|---|
| `01-platform-apply.txt` | `infra.yml` creates the network, the GKE cluster and the registry. The plan is checked against the approved one before apply |
| `02-cluster-apply.txt` | `infra.yml` creates the namespace, the secrets, MongoDB and RabbitMQ |
| `03-first-release.txt` | The first release: three services rolled out, the smoke test passes end to end (RabbitMQ, MongoDB, gRPC) |
| `04-rollback-demo.txt` | A release whose `api` pods never become ready is rolled back to the previous revision |
| `05-insufficient-cpu.txt` | A release that did not fit on two `e2-medium` nodes, with the scheduler events that showed the cause (fixed in #17 and #18) |
| `06-release-rate-limit.txt` | The release of the rate limit written by the agent (#15, #16) |
| `07-release-dlq.txt` | The release of the dead-letter queue written by the agent (#20, #21) |
| `08-destroy.txt` | `infra.yml` destroys both stacks, the cluster stack first |

What went wrong on the way, and the fixes, are in #14, #17, #18 and #19.
