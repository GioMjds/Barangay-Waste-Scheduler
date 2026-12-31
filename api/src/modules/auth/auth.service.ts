import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { PrismaService } from '../../database/prisma.service.js';
import { authUserSchema, type LoginInput } from './auth.schema.js';
import { type LoginResult } from './auth.types.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(input: LoginInput): Promise<LoginResult> {
    const email = input.email.trim().toLowerCase();
    const user = await this.prisma.db.orm.public.User.where({ email }).first();
    if (
      !user ||
      user.active === false ||
      !(await bcrypt.compare(input.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const safeUser = authUserSchema.parse({
      id: user.id,
      barangayId: user.barangayId,
      role: user.role,
    });

    const accessToken = await this.jwt.signAsync({ sub: safeUser.id });

    return {
      accessToken,
      user: safeUser,
    };
  }
}
