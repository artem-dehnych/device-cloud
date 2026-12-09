---
name: add-grpc-method
description: Use when an issue asks for a new or changed gRPC method between apps/api and apps/telemetry.
---

# Add a gRPC method

The contract is `proto/telemetry.proto`, package `devicecloud.telemetry.v1`.
`apps/telemetry` serves it; `apps/api` is the only client.

## Order of work

1. Contract: add the rpc and its messages to `proto/telemetry.proto`. Only add
   fields and methods. Never renumber or reuse a field number, never change a
   field's type: the two services are deployed one after the other.
2. Server: a handler in `apps/telemetry/src/grpc/telemetry.grpc.controller.ts`
   that calls the repository in `apps/telemetry/src/storage`.
3. Client: a method on the port in `apps/api/src/telemetry/telemetry.ports.ts`,
   implemented in `telemetry-grpc.client.ts`.
4. REST: if the issue exposes it over HTTP, follow the add-rest-endpoint skill.

## Tests you must write first

- `telemetry.grpc.controller.spec.ts`: the handler against a fake repository,
  including the empty case (a device with no telemetry).
- `telemetry-grpc.client.spec.ts`: the mapping of the reply, and that a
  transport error or a missed deadline becomes `TelemetryUnavailableError`.
- An HTTP case in `apps/api/test/app.e2e-spec.ts` when a route is added:
  the unavailable case must return 503 `{ "message": "telemetry service unavailable" }`.

## Conventions

- Every client call carries the 2000 ms deadline already used in the client.
- The API never fails with 500 because telemetry is down; it answers 503.
- Timestamps cross the wire as ISO 8601 strings; an absent value is an empty
  string in the proto and `null` in the REST reply.

## Common mistakes

- Changing the proto in a way an older server or client cannot read.
- Forgetting that both Dockerfiles copy `proto/`; a renamed file breaks the images.
- Letting a gRPC error escape as an unhandled rejection.
