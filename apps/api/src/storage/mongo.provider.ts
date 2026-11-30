import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
// mongoose is CommonJS: only its default export is reachable from ESM at runtime.
import mongoose from 'mongoose';
import type { Connection } from 'mongoose';
import { CONFIG } from '../config.js';
import type { Config } from '../config.js';
import { connectWithRetry } from './connect-with-retry.js';

export const DATABASE_NAME = 'devicecloud';
const RETRY_DELAY_MS = 3000;

/**
 * Owns the MongoDB connection. Mongoose reconnects by itself after the first
 * successful connection but gives up if the first attempt fails, so the first
 * attempt is retried here, in the background, while the service reports
 * not-ready.
 */
@Injectable()
export class MongoProvider implements OnModuleInit, OnModuleDestroy {
  readonly connection: Connection = mongoose.createConnection();
  private readonly logger = new Logger(MongoProvider.name);
  private readonly shutdown = new AbortController();

  constructor(@Inject(CONFIG) private readonly config: Config) {}

  onModuleInit(): void {
    // Without a listener, a later connection error would be an unhandled 'error' event.
    this.connection.on('error', (error: Error) => this.logger.warn(`MongoDB error: ${error.message}`));
    void connectWithRetry(
      () => this.connection.openUri(this.config.mongodbUri, { dbName: DATABASE_NAME, serverSelectionTimeoutMS: 5000 }),
      {
        delayMs: RETRY_DELAY_MS,
        signal: this.shutdown.signal,
        onFailure: (error, attempt) => this.logger.warn(`MongoDB connect attempt ${attempt} failed: ${error.message}`),
      },
    ).then((connected) => connected && this.logger.log('connected to MongoDB'));
  }

  async onModuleDestroy(): Promise<void> {
    this.shutdown.abort();
    await this.connection.close();
  }
}
