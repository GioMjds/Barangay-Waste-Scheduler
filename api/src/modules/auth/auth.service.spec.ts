import bcrypt from 'bcrypt';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { JwtStrategy } from './jwt.strategy.js';

const PASSWORD = 'correct-horse-password';

function fakePrismaWith(user: Record<string, unknown> | null) {
  return {
    db: {
      orm: {
        public: {
          User: {
            where: () => ({
              first: async () => user,
            }),
          },
        },
      },
    },
  };
}

describe('inactive accounts (auth)', () => {
  it('rejects login for a deactivated user with the generic message', async () => {
    const passwordHash = await bcrypt.hash(PASSWORD, 4);
    const service = new AuthService(
      fakePrismaWith({
        id: 1,
        email: 'off@example.test',
        passwordHash,
        role: 'OFFICIAL',
        barangayId: 10,
        active: false,
      }) as never,
      { signAsync: async () => 'token' } as never,
    );

    await expect(
      service.login({ email: 'off@example.test', password: PASSWORD }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('allows login for an active user', async () => {
    const passwordHash = await bcrypt.hash(PASSWORD, 4);
    const service = new AuthService(
      fakePrismaWith({
        id: 1,
        email: 'on@example.test',
        passwordHash,
        role: 'OFFICIAL',
        barangayId: 10,
        active: true,
      }) as never,
      { signAsync: async () => 'signed-token' } as never,
    );

    const result = await service.login({
      email: 'on@example.test',
      password: PASSWORD,
    });
    expect(result.accessToken).toBe('signed-token');
    expect(result.user).toEqual({ id: 1, barangayId: 10, role: 'OFFICIAL' });
  });

  it('rejects a still-valid token when the account has been deactivated', async () => {
    const strategy = new JwtStrategy(
      { getOrThrow: () => 'test-secret-that-is-at-least-32-characters' } as never,
      fakePrismaWith({
        id: 1,
        email: 'off@example.test',
        passwordHash: 'x',
        role: 'OFFICIAL',
        barangayId: 10,
        active: false,
      }) as never,
    );

    await expect(strategy.validate({ sub: 1 })).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('still accepts tokens for active users (and legacy rows without the flag)', async () => {
    const active = new JwtStrategy(
      { getOrThrow: () => 'test-secret-that-is-at-least-32-characters' } as never,
      fakePrismaWith({
        id: 2,
        email: 'on@example.test',
        passwordHash: 'x',
        role: 'COLLECTOR',
        barangayId: 10,
        active: true,
      }) as never,
    );
    await expect(active.validate({ sub: 2 })).resolves.toEqual({
      id: 2,
      barangayId: 10,
      role: 'COLLECTOR',
    });

    const legacy = new JwtStrategy(
      { getOrThrow: () => 'test-secret-that-is-at-least-32-characters' } as never,
      fakePrismaWith({
        id: 3,
        email: 'legacy@example.test',
        passwordHash: 'x',
        role: 'OFFICIAL',
        barangayId: 10,
      }) as never,
    );
    await expect(legacy.validate({ sub: 3 })).resolves.toMatchObject({
      id: 3,
    });
  });
});
