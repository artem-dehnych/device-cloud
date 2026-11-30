import { Module } from '@nestjs/common';
import { CONFIG, Config, loadConfig } from './config.js';
import { TelemetryGrpcController } from './grpc/telemetry.grpc.controller.js';
import { HealthController, READINESS, Readiness } from './health/health.controller.js';
import { IngestConsumer } from './ingest/ingest.consumer.js';
import { IngestService, TELEMETRY_WRITER } from './ingest/ingest.service.js';
import { MongoProvider } from './storage/mongo.provider.js';
import { MONGO_CONNECTION, TelemetryRepository } from './storage/telemetry.repository.js';
import { TELEMETRY_COLLECTION, TELEMETRY_MODEL, TelemetryRecordSchema } from './storage/telemetry.schema.js';

const config = loadConfig();

@Module({
  controllers: [TelemetryGrpcController, HealthController],
  providers: [
    { provide: CONFIG, useValue: config },
    MongoProvider,
    { provide: MONGO_CONNECTION, inject: [MongoProvider], useFactory: (mongo: MongoProvider) => mongo.connection },
    {
      provide: TELEMETRY_MODEL,
      inject: [MongoProvider],
      useFactory: (mongo: MongoProvider) =>
        mongo.connection.model(TELEMETRY_MODEL, TelemetryRecordSchema, TELEMETRY_COLLECTION),
    },
    TelemetryRepository,
    { provide: TELEMETRY_WRITER, useExisting: TelemetryRepository },
    IngestService,
    IngestConsumer,
    {
      provide: READINESS,
      inject: [CONFIG, TelemetryRepository, IngestConsumer],
      useFactory: (cfg: Config, repository: TelemetryRepository, consumer: IngestConsumer): Readiness => ({
        failReadiness: cfg.failReadiness,
        probes: [
          { name: 'mongodb', isHealthy: () => repository.isConnected() },
          { name: 'rabbitmq', isHealthy: () => consumer.isConnected() },
        ],
      }),
    },
  ],
})
export class AppModule {}
