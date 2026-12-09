---
name: add-rest-endpoint
description: Use when an issue asks for a new or changed REST endpoint in apps/api.
---

# Add a REST endpoint

## Where things go

- Route: the controller for its resource, `apps/api/src/devices/devices.controller.ts`
  or `apps/api/src/telemetry/telemetry.controller.ts`. Controllers only parse,
  call a port and map errors to HTTP.
- Input rules: a plain parser next to the controller (see `parse-limit.ts`,
  `devices/device.ts`) that returns a value or a reason. No validation library.
- Data access: a method on a port (`devices/device-store.ts`,
  `telemetry/telemetry.ports.ts`), implemented by the Mongo adapter beside it.
  New ports are bound in `infrastructure.module.ts`.

## Tests you must write first

1. A unit spec for any new parser or rule, next to it as `*.spec.ts`.
2. HTTP cases in `apps/api/test/app.e2e-spec.ts`, which runs the real HTTP
   module against in-memory fakes of the ports. Extend the fake when you extend
   a port. Cover the success case, every error status in the issue, and a
   request without `x-api-key` (401).

## Conventions

- Every route needs the API key unless it is marked `@Public()`.
- An unknown device is 404, decided with `requireDevice` before anything else.
- Error bodies the issue spells out are returned exactly, for example
  `new NotFoundException({ message: 'no telemetry yet' })`.
- A static path segment must be declared so it cannot be captured by a
  parameter route of the same shape.

## Common mistakes

- Importing without the `.js` suffix, or importing an interface used in a
  constructor without `import type`. Both pass in the editor and fail at run time.
- Adding the method to the port but not to the fake in the HTTP test.
- Reading Mongo from the controller instead of through the port.
