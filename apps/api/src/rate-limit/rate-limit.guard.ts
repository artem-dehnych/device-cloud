import { CanActivate, ExecutionContext, HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC } from '../auth/api-key.guard.js';
import { RATE_LIMITER, RateLimiter } from './rate-limiter.js';

/**
 * Runs after ApiKeyGuard, so only requests with a valid key reach it and are
 * counted. Public routes (health) are never limited.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    @Inject(RATE_LIMITER) private readonly limiter: RateLimiter,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const http = context.switchToHttp();
    const key = String(http.getRequest().headers['x-api-key']);
    const decision = this.limiter.hit(key);
    if (!decision.allowed) {
      http.getResponse().setHeader('Retry-After', String(decision.retryAfterSeconds));
      throw new HttpException({ message: 'rate limit exceeded' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
