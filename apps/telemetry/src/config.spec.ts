import { loadConfig } from './config.js';

const env = { MONGODB_URI: 'mongodb://mongo:27017/devicecloud', RABBITMQ_URL: 'amqp://rabbitmq:5672' };

describe('loadConfig', () => {
  it('applies the default ports', () => {
    expect(loadConfig(env)).toEqual({
      mongodbUri: env.MONGODB_URI,
      rabbitmqUrl: env.RABBITMQ_URL,
      port: 3001,
      grpcPort: 50051,
      failReadiness: false,
    });
  });

  it('reads overrides', () => {
    const config = loadConfig({ ...env, PORT: '4001', GRPC_PORT: '50052', FAIL_READINESS: 'true' });
    expect(config).toMatchObject({ port: 4001, grpcPort: 50052, failReadiness: true });
  });

  it.each(['MONGODB_URI', 'RABBITMQ_URL'])('refuses to start without %s', (name) => {
    expect(() => loadConfig({ ...env, [name]: '' })).toThrow(`${name} is required`);
  });

  it('refuses a port that is not a number', () => {
    expect(() => loadConfig({ ...env, PORT: 'abc' })).toThrow('PORT must be a port number');
  });
});
