import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiUnavailableError, loadDevices } from './api-client';

const DEVICE = { deviceId: 'console-001', name: 'One', firmwareVersion: '1.4.2', registeredAt: '2026-12-01T00:00:00.000Z' };
const READING = { deviceId: 'console-001', temperatureC: 40, batteryPct: 90, firmwareVersion: '1.4.2', recordedAt: '2027-01-01T00:00:00.000Z' };

let stop: (() => void) | undefined;
afterEach(() => stop?.());

/** A real HTTP server that answers like the API and rejects a wrong key. */
async function api(routes: Record<string, [status: number, body: unknown]>): Promise<string> {
  const server = createServer((request, response) => {
    const [status, body] = request.headers['x-api-key'] === 'secret' ? (routes[request.url ?? ''] ?? [404, {}]) : [401, {}];
    response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  stop = () => server.close();
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('loadDevices', () => {
  it('returns the devices with the latest reading of each', async () => {
    const apiUrl = await api({
      '/devices': [200, [DEVICE]],
      '/devices/console-001/telemetry/latest': [200, READING],
    });
    expect(await loadDevices({ apiUrl, apiKey: 'secret' })).toEqual({
      devices: [DEVICE],
      latest: { 'console-001': READING },
    });
  });

  it('returns null for a device that has no telemetry yet', async () => {
    const apiUrl = await api({ '/devices': [200, [DEVICE]] });
    expect((await loadDevices({ apiUrl, apiKey: 'secret' })).latest).toEqual({ 'console-001': null });
  });

  it.each([429, 500])('reports the API as unavailable when it answers %i', async (status) => {
    const apiUrl = await api({
      '/devices': [200, [DEVICE]],
      '/devices/console-001/telemetry/latest': [status, {}],
    });
    await expect(loadDevices({ apiUrl, apiKey: 'secret' })).rejects.toThrow(ApiUnavailableError);
  });

  it('reports the API as unavailable when the key is wrong', async () => {
    const apiUrl = await api({ '/devices': [200, []] });
    await expect(loadDevices({ apiUrl, apiKey: 'wrong' })).rejects.toThrow(ApiUnavailableError);
  });

  it('reports the API as unavailable when nothing listens', async () => {
    const apiUrl = await api({});
    stop?.();
    await expect(loadDevices({ apiUrl, apiKey: 'secret' })).rejects.toThrow(ApiUnavailableError);
  });
});
