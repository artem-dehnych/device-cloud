---
name: change-queue-consumer
description: Use when an issue changes how apps/telemetry consumes, validates or stores RabbitMQ messages.
---

# Change the queue consumer

Messages arrive on the topic exchange `telemetry` with the key
`device.<deviceId>.telemetry`, in the durable queue `telemetry.ingest`.

## Where things go

- Message shape and limits: `apps/telemetry/src/ingest/telemetry-message.ts`
  (`parseTelemetryMessage`). This is the only place that validates a message.
- Decision per message: `ingest.service.ts` returns `ack`, `retry` or `dead-letter`.
- Talking to the broker: `ingest.consumer.ts` (`settle`). Keep it free of rules.
- Storage: `apps/telemetry/src/storage`.

## The outcomes, which must stay true

| Situation | Outcome |
|---|---|
| Valid and stored | `ack` |
| Invalid message | `dead-letter` at once: it would fail forever |
| Storage failed, attempts left | `retry`: a copy goes back to the queue with the next `x-attempts` |
| Storage failed `MAX_ATTEMPTS` times | `dead-letter`, with the reason in `x-dead-letter-reason` |

The original is acknowledged only after the broker confirms the copy, and always
on the channel that delivered it: after a reconnect its delivery tag belongs to
another message. A handler never throws.

## Tests you must write first

- `telemetry-message.spec.ts`: the new field or limit, with its boundary values
  and a case just outside each boundary.
- `ingest.service.spec.ts`: the outcome for the new situation.
- `ingest.consumer.spec.ts` only if the ack/nack calls themselves change, and
  `ingest.consumer.reconnect.spec.ts` if the channel handling does.

## A change to the message shape touches more than the consumer

The simulator (`apps/device-simulator/src/reading.ts`), the stored schema
(`storage/telemetry.schema.ts`) and the API's `Reading` type
(`apps/api/src/telemetry/telemetry.ports.ts`) describe the same message. A new
field must be optional on the way in, because devices in the field keep
sending the old shape.

## Common mistakes

- Retrying an invalid message, or retrying without a limit.
- Making a new field required and so rejecting every existing device.
- Changing the queue or exchange name: the deployed simulator still uses the old one.
