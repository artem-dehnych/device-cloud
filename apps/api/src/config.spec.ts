import { loadConfig } from './config.js';

const env = { MONGODB_URI: 'mongodb://mongo:27017', API_KEY: 'secret' };

describe('loadConfig', () => {
  it('applies the defaults', () => {
    expect(loadConfig(env)).toEqual({
      mongodbUri: 'mongodb://mongo:27017',
      apiKey: 'secret',
      telemetryGrpcUrl: 'telemetry:50051',
      port: 3000,
      failReadiness: false,
    });
  });

  it('reads overrides', () => {
    const config = loadConfig({ ...env, TELEMETRY_GRPC_URL: 'localhost:50999', PORT: '4000', FAIL_READINESS: 'true' });
    expect(config).toMatchObject({ telemetryGrpcUrl: 'localhost:50999', port: 4000, failReadiness: true });
  });

  it.each(['MONGODB_URI', 'API_KEY'])('refuses to start without %s', (name) => {
    expect(() => loadConfig({ ...env, [name]: '' })).toThrow(`${name} is required`);
  });
});
