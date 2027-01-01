export interface Device {
  deviceId: string;
  name: string;
  firmwareVersion: string;
  /** ISO 8601. */
  registeredAt: string;
}

export interface Reading {
  deviceId: string;
  temperatureC: number;
  batteryPct: number;
  firmwareVersion: string;
  /** ISO 8601. */
  recordedAt: string;
}

export interface ApiConfig {
  apiUrl: string;
  apiKey: string;
}

export class ApiUnavailableError extends Error {}

const TIMEOUT_MS = 5_000;

/** Returns null for a 404. Throws ApiUnavailableError for any other failure. */
async function get<T>({ apiUrl, apiKey }: ApiConfig, path: string): Promise<T | null> {
  try {
    const response = await fetch(`${apiUrl}${path}`, {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`status ${response.status}`);
    }
    return (await response.json()) as T;
  } catch (error) {
    throw new ApiUnavailableError(`GET ${path} failed`, { cause: error });
  }
}

/** All devices, and the newest reading of each (null when it has none yet). */
export async function loadDevices(
  config: ApiConfig,
): Promise<{ devices: Device[]; latest: Record<string, Reading | null> }> {
  const devices = (await get<Device[]>(config, '/devices')) ?? [];
  const latest = await Promise.all(
    devices.map(async ({ deviceId }) => {
      const reading = await get<Reading>(config, `/devices/${encodeURIComponent(deviceId)}/telemetry/latest`);
      return [deviceId, reading] as const;
    }),
  );
  return { devices, latest: Object.fromEntries(latest) };
}
