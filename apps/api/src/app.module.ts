import { Module } from '@nestjs/common';
import { HttpModule } from './http.module.js';
import { InfrastructureModule } from './infrastructure.module.js';

@Module({ imports: [InfrastructureModule, HttpModule] })
export class AppModule {}
