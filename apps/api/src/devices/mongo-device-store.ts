import type { Collection, Connection } from 'mongoose';
import { DuplicateDeviceError } from './device-store.js';
import type { DeviceStore } from './device-store.js';
import type { Device, RegisterDevice } from './device.js';

interface DeviceDocument {
  deviceId: string;
  name: string;
  firmwareVersion: string;
  registeredAt: Date;
}

const DUPLICATE_KEY = 11000;

const toDevice = (document: DeviceDocument): Device => ({
  deviceId: document.deviceId,
  name: document.name,
  firmwareVersion: document.firmwareVersion,
  registeredAt: document.registeredAt.toISOString(),
});

export class MongoDeviceStore implements DeviceStore {
  constructor(private readonly connection: Connection) {}

  private get devices(): Collection<DeviceDocument> {
    return this.connection.collection<DeviceDocument>('devices');
  }

  /** The unique index is what makes duplicate registration fail atomically. */
  async ensureIndexes(): Promise<void> {
    await this.devices.createIndex({ deviceId: 1 }, { unique: true });
  }

  async create(input: RegisterDevice): Promise<Device> {
    const document: DeviceDocument = { ...input, registeredAt: new Date() };
    try {
      // Copy: insertOne adds _id to the object it is given.
      await this.devices.insertOne({ ...document });
    } catch (error) {
      if ((error as { code?: number }).code === DUPLICATE_KEY) {
        throw new DuplicateDeviceError(input.deviceId);
      }
      throw error;
    }
    return toDevice(document);
  }

  async findAll(): Promise<Device[]> {
    const documents = await this.devices.find({}, { projection: { _id: 0 } }).sort({ deviceId: 1 }).toArray();
    return documents.map(toDevice);
  }

  async findById(deviceId: string): Promise<Device | null> {
    const document = await this.devices.findOne({ deviceId }, { projection: { _id: 0 } });
    return document ? toDevice(document) : null;
  }
}
