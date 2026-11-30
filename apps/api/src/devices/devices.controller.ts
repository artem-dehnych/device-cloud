import { BadRequestException, Body, ConflictException, Controller, Get, Inject, NotFoundException, Param, Post } from '@nestjs/common';
import { DEVICE_STORE, DuplicateDeviceError } from './device-store.js';
import type { DeviceStore } from './device-store.js';
import { parseRegisterDevice } from './device.js';
import type { Device } from './device.js';

@Controller('devices')
export class DevicesController {
  constructor(@Inject(DEVICE_STORE) private readonly devices: DeviceStore) {}

  @Post()
  async register(@Body() body: unknown): Promise<Device> {
    const parsed = parseRegisterDevice(body);
    if (!parsed.ok) {
      throw new BadRequestException(parsed.errors);
    }
    try {
      return await this.devices.create(parsed.value);
    } catch (error) {
      if (error instanceof DuplicateDeviceError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

  @Get()
  list(): Promise<Device[]> {
    return this.devices.findAll();
  }

  @Get(':id')
  async get(@Param('id') id: string): Promise<Device> {
    const device = await this.devices.findById(id);
    if (!device) {
      throw new NotFoundException(`device ${id} not found`);
    }
    return device;
  }
}
