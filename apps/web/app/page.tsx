import { Suspense } from 'react';
import { connection } from 'next/server';
import { ApiUnavailableError, loadDevices } from '../lib/api-client';
import { toDeviceRows } from '../lib/device-rows';
import type { DeviceRow } from '../lib/device-rows';

const STATUS: Record<DeviceRow['status'], { label: string; className: string }> = {
  online: { label: 'Online', className: 'bg-green-100 text-green-900 dark:bg-green-900 dark:text-green-100' },
  stale: { label: 'Stale', className: 'bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100' },
  'no-data': { label: 'No data', className: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100' },
};

/** Null when the API cannot answer. The key is read on the server only. */
async function loadRows(): Promise<DeviceRow[] | null> {
  try {
    const { devices, latest } = await loadDevices({
      apiUrl: process.env.API_URL ?? 'http://localhost:3000',
      apiKey: process.env.API_KEY ?? '',
    });
    return toDeviceRows(devices, latest, new Date());
  } catch (error) {
    if (error instanceof ApiUnavailableError) {
      console.error(error);
      return null;
    }
    throw error;
  }
}

async function DeviceTable() {
  await connection(); // fresh data and runtime configuration on every request
  const rows = await loadRows();

  if (!rows) {
    return <p role="alert">API is unavailable</p>;
  }
  if (rows.length === 0) {
    return <p>No devices registered yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-zinc-300 dark:border-zinc-700">
          <tr>
            {['Device', 'Name', 'Firmware', 'Temperature', 'Battery', 'Last seen (UTC)', 'Status'].map((title) => (
              <th key={title} scope="col" className="py-2 pr-6 font-medium">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.deviceId} className="border-b border-zinc-200 dark:border-zinc-800">
              <td className="py-2 pr-6 font-mono">{row.deviceId}</td>
              <td className="py-2 pr-6">{row.name}</td>
              <td className="py-2 pr-6">{row.firmwareVersion}</td>
              <td className="py-2 pr-6 tabular-nums">{row.temperatureC === null ? '—' : `${row.temperatureC.toFixed(1)} °C`}</td>
              <td className="py-2 pr-6 tabular-nums">{row.batteryPct === null ? '—' : `${Math.round(row.batteryPct)}%`}</td>
              <td className="py-2 pr-6 tabular-nums">{row.lastSeen?.slice(0, 19).replace('T', ' ') ?? '—'}</td>
              <td className="py-2 pr-6">
                <span className={`rounded px-2 py-0.5 ${STATUS[row.status].className}`}>{STATUS[row.status].label}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl p-8">
      <h1 className="mb-6 text-2xl font-semibold">Devices</h1>
      <Suspense fallback={<p>Loading devices…</p>}>
        <DeviceTable />
      </Suspense>
    </main>
  );
}
