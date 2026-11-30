import 'reflect-metadata';
import { join } from 'node:path';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module.js';
import { CONFIG, Config } from './config.js';
import { GRPC_PACKAGE } from './grpc/telemetry.grpc.controller.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get<Config>(CONFIG);

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: GRPC_PACKAGE,
      // dist/main.js -> repository root /proto
      protoPath: process.env.PROTO_PATH ?? join(import.meta.dirname, '../../../proto/telemetry.proto'),
      url: `0.0.0.0:${config.grpcPort}`,
      loader: { longs: Number },
    },
  });

  app.enableShutdownHooks();
  await app.startAllMicroservices();
  await app.listen(config.port, '0.0.0.0');
  new Logger('bootstrap').log(`telemetry: http :${config.port}, grpc :${config.grpcPort}`);
}

void bootstrap();
