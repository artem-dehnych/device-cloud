import type { Device, RegisterDevice } from './device.js';

export class DuplicateDeviceError extends Error {
  constructor(readonly deviceId: string) {
    super(`device ${deviceId} already exists`);
  }
}

export interface DeviceStore {
  /** Throws DuplicateDeviceError when the id is taken. */
  create(input: RegisterDevice): Promise<Device>;
  findAll(): Promise<Device[]>;
  findById(deviceId: string): Promise<Device | null>;
}

export const DEVICE_STORE = Symbol('DEVICE_STORE');
