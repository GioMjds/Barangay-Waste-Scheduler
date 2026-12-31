import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ACCESS_TOKEN_COOKIE } from './auth.constants.js';
import type { AuthenticatedRequest } from './auth.types.js';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service.js';
import { authUserSchema } from './auth.schema.js';

interface AccessTokenPayload {
  sub?: unknown;
}

const cookieExtractor = (request: AuthenticatedRequest): string | null => {
  const token = request.cookies?.[ACCESS_TOKEN_COOKIE];
  return typeof token === 'string' ? token : null;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors<AuthenticatedRequest>([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        cookieExtractor,
      ]),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: AccessTokenPayload) {
    if (
      typeof payload.sub !== 'number' ||
      !Number.isSafeInteger(payload.sub) ||
      payload.sub < 1
    ) {
      throw new UnauthorizedException();
    }

    const user = await this.prisma.db.orm.public.User.where({
      id: payload.sub,
    }).first();

    if (!user || user.active === false) {
      throw new UnauthorizedException();
    }

    return authUserSchema.parse({
      id: user.id,
      barangayId: user.barangayId,
      role: user.role,
    });
  }
}
