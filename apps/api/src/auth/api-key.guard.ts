import { timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, Inject, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CONFIG } from '../config.js';
import type { Config } from '../config.js';

export const IS_PUBLIC = 'isPublic';

/** Marks a controller or handler as reachable without an API key. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly expected: Buffer;

  constructor(
    @Inject(CONFIG) config: Config,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {
    this.expected = Buffer.from(config.apiKey);
  }

  canActivate(context: ExecutionContext): boolean {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const header: unknown = context.switchToHttp().getRequest().headers['x-api-key'];
    const provided = Buffer.from(typeof header === 'string' ? header : '');
    // timingSafeEqual throws on different lengths, so compare lengths first.
    if (provided.length !== this.expected.length || !timingSafeEqual(provided, this.expected)) {
      throw new UnauthorizedException('missing or invalid API key');
    }
    return true;
  }
}
