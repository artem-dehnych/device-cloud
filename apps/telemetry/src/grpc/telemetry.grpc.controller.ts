import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { DeviceAggregate, TelemetryRepository } from '../storage/telemetry.repository.js';

export const GRPC_PACKAGE = 'devicecloud.telemetry.v1';

@Controller()
export class TelemetryGrpcController {
  constructor(private readonly repository: TelemetryRepository) {}

  // Field names are camelCase here: the proto loader converts device_id <-> deviceId.
  @GrpcMethod('TelemetryService', 'GetDeviceAggregate')
  getDeviceAggregate(request: { deviceId: string }): Promise<DeviceAggregate> {
    return this.repository.aggregate(request.deviceId);
  }
}
