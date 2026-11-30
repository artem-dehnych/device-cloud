import { connect } from 'amqp-connection-manager';
import type { ConfirmChannel } from 'amqplib';
import { nextReading } from './reading.js';
import type { Reading } from './reading.js';

const EXCHANGE = 'telemetry';

const rabbitmqUrl = process.env.RABBITMQ_URL;
if (!rabbitmqUrl) {
  throw new Error('RABBITMQ_URL is required');
}
const deviceIds = (process.env.DEVICE_IDS || 'console-001,console-002')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);
const intervalMs = Number(process.env.INTERVAL_MS || 2000);
if (!Number.isInteger(intervalMs) || intervalMs < 100) {
  throw new Error('INTERVAL_MS must be an integer of at least 100');
}

// The connection manager reconnects by itself; a broker outage never crashes the simulator.
const connection = connect([rabbitmqUrl]);
connection.on('connect', () => console.log('simulator: connected to RabbitMQ'));
connection.on('disconnect', ({ err }) => console.warn(`simulator: disconnected: ${err?.message}`));
connection.on('connectFailed', ({ err }) => console.warn(`simulator: connect failed: ${err?.message}`));

const channel = connection.createChannel({
  setup: (ch: ConfirmChannel) => ch.assertExchange(EXCHANGE, 'topic', { durable: true }),
});

const last = new Map<string, Reading>();

const tick = (): void => {
  if (!connection.isConnected()) {
    // Skip instead of queueing: a real device would drop readings it cannot send.
    return;
  }
  const now = new Date();
  for (const deviceId of deviceIds) {
    const reading = nextReading(last.get(deviceId) ?? null, deviceId, now);
    last.set(deviceId, reading);
    channel
      .publish(EXCHANGE, `device.${deviceId}.telemetry`, Buffer.from(JSON.stringify(reading)), {
        persistent: true,
        contentType: 'application/json',
      })
      .catch((error: Error) => console.warn(`simulator: publish failed: ${error.message}`));
  }
};

const timer = setInterval(tick, intervalMs);
console.log(`simulator: ${deviceIds.join(', ')} every ${intervalMs} ms`);

const shutdown = async (): Promise<void> => {
  clearInterval(timer);
  await channel.close();
  await connection.close();
};
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
