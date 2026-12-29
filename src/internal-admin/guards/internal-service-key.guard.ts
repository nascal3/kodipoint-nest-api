import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

const MAX_SKEW_SECONDS = 60;

@Injectable()
export class InternalServiceKeyGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expectedKey = this.configService.get<string>(
      'CORE_INTERNAL_SERVICE_KEY',
    );
    if (!expectedKey) {
      throw new UnauthorizedException(
        'CORE_INTERNAL_SERVICE_KEY is not configured',
      );
    }

    const request = context.switchToHttp().getRequest<Request>();
    const providedKey = request.headers['x-internal-service-key'];
    const timestamp = request.headers['x-timestamp'];
    const signature = request.headers['x-signature'];

    if (
      typeof providedKey !== 'string' ||
      typeof timestamp !== 'string' ||
      typeof signature !== 'string'
    ) {
      throw new UnauthorizedException('Missing internal authentication headers');
    }

    const keyA = Buffer.from(providedKey);
    const keyB = Buffer.from(expectedKey);
    if (keyA.length !== keyB.length || !timingSafeEqual(keyA, keyB)) {
      throw new UnauthorizedException('Invalid internal service key');
    }

    const epoch = Number(timestamp);
    const now = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(epoch) || Math.abs(now - epoch) > MAX_SKEW_SECONDS) {
      throw new UnauthorizedException('Internal request timestamp expired');
    }

    const bodyString =
      request.body && Object.keys(request.body).length > 0
        ? JSON.stringify(request.body)
        : '';
    const expectedSig = createHmac('sha256', expectedKey)
      .update(`${timestamp}.${bodyString}`)
      .digest('hex');

    const sigA = Buffer.from(signature);
    const sigB = Buffer.from(expectedSig);
    if (sigA.length !== sigB.length || !timingSafeEqual(sigA, sigB)) {
      throw new UnauthorizedException('Invalid internal request signature');
    }

    return true;
  }
}
