export interface Config {
  mongodbUri: string;
  apiKey: string;
  telemetryGrpcUrl: string;
  port: number;
  failReadiness: boolean;
}

type Env = Record<string, string | undefined>;

const required = (env: Env, name: string): string => {
  const value = env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
};

const port = (env: Env, name: string, fallback: number): number => {
  const raw = env[name];
  if (raw === undefined || raw === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${name} must be a port number`);
  }
  return value;
};

export function loadConfig(env: Env = process.env): Config {
  return {
    mongodbUri: required(env, 'MONGODB_URI'),
    apiKey: required(env, 'API_KEY'),
    telemetryGrpcUrl: env.TELEMETRY_GRPC_URL || 'telemetry:50051',
    port: port(env, 'PORT', 3000),
    failReadiness: env.FAIL_READINESS === 'true',
  };
}

export const CONFIG = Symbol('CONFIG');
