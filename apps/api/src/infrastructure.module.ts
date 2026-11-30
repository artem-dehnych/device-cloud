import { join } from 'node:path';
import { Global, Logger, Module } from '@nestjs/common';
import { ClientProxyFactory, Transport } from '@nestjs/microservices';
import type { ClientGrpc } from '@nestjs/microservices';
// mongoose is CommonJS: only its default export is reachable from ESM at runtime.
import mongoose from 'mongoose';
import { CONFIG, loadConfig } from './config.js';
import type { Config } from './config.js';
import { DEVICE_STORE } from './devices/device-store.js';
import { MongoDeviceStore } from './devices/mongo-device-store.js';
import { READINESS } from './health/health.controller.js';
import type { Readiness } from './health/health.controller.js';
import { MongoProvider } from './storage/mongo.provider.js';
import { MongoTelemetryReader } from './telemetry/mongo-telemetry-reader.js';
import { TelemetryGrpcClient } from './telemetry/telemetry-grpc.client.js';
import type { TelemetryServiceClient } from './telemetry/telemetry-grpc.client.js';
import { TELEMETRY_AGGREGATES, TELEMETRY_READER } from './telemetry/telemetry.ports.js';

const GRPC_PACKAGE = 'devicecloud.telemetry.v1';
const tokens = [CONFIG, DEVICE_STORE, TELEMETRY_READER, TELEMETRY_AGGREGATES, READINESS];

/** The real adapters: MongoDB and the gRPC client of the telemetry service. */
@Global()
@Module({
  providers: [
    { provide: CONFIG, useFactory: () => loadConfig() },
    MongoProvider,
    {
      provide: DEVICE_STORE,
      inject: [MongoProvider],
      useFactory: (mongo: MongoProvider) => {
        const store = new MongoDeviceStore(mongo.connection);
        const logger = new Logger('MongoDeviceStore');
        // The unique index is what rejects duplicate device ids; create it on every (re)connect.
        mongo.connection.on('connected', () => {
          store.ensureIndexes().catch((error: Error) => logger.error(`could not create indexes: ${error.message}`));
        });
        return store;
      },
    },
    { provide: TELEMETRY_READER, inject: [MongoProvider], useFactory: (mongo: MongoProvider) => new MongoTelemetryReader(mongo.connection) },
    {
      provide: TELEMETRY_AGGREGATES,
      inject: [CONFIG],
      useFactory: (config: Config) => {
        const client = ClientProxyFactory.create({
          transport: Transport.GRPC,
          options: {
            package: GRPC_PACKAGE,
            // dist/infrastructure.module.js -> repository root /proto
            protoPath: process.env.PROTO_PATH ?? join(import.meta.dirname, '../../../proto/telemetry.proto'),
            url: config.telemetryGrpcUrl,
            loader: { longs: Number },
          },
        }) as unknown as ClientGrpc;
        return new TelemetryGrpcClient(client.getService<TelemetryServiceClient>('TelemetryService'));
      },
    },
    {
      provide: READINESS,
      inject: [CONFIG, MongoProvider],
      // The telemetry service is deliberately not a readiness dependency: when
      // it is down, only /aggregate degrades (503) and the rest keeps working.
      useFactory: (config: Config, mongo: MongoProvider): Readiness => ({
        failReadiness: config.failReadiness,
        probes: [
          { name: 'mongodb', isHealthy: () => mongo.connection.readyState === mongoose.ConnectionStates.connected },
        ],
      }),
    },
  ],
  exports: tokens,
})
export class InfrastructureModule {}
