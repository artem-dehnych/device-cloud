export interface Config {
  mongodbUri: string;
  rabbitmqUrl: string;
  port: number;
  grpcPort: number;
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
    rabbitmqUrl: required(env, 'RABBITMQ_URL'),
    port: port(env, 'PORT', 3001),
    grpcPort: port(env, 'GRPC_PORT', 50051),
    failReadiness: env.FAIL_READINESS === 'true',
  };
}

export const CONFIG = Symbol('CONFIG');
