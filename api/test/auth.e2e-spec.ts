import { Test } from '@nestjs/testing';
import {
  Controller,
  Get,
  RequestMethod,
  StandardSchemaValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { NodeAdapter } from '@nestjs/platform-node';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { PrismaService } from '../src/database/prisma.service.js';
import { Roles } from '../src/common/decorators/roles.decorator.js';

const TEST_PASSWORD = 'task-four-test-password';
const TEST_JWT_SECRET = 'task-four-test-jwt-secret-at-least-32-characters';

interface TestUser {
  id: number;
  email: string;
  passwordHash: string;
  role: 'OFFICIAL' | 'COLLECTOR';
  barangayId: number;
}

const users: TestUser[] = [];

const userTable = {
  where: (filter: Partial<TestUser>) => ({
    first: async () =>
      users.find((user) =>
        Object.entries(filter).every(
          ([key, value]) => user[key as keyof TestUser] === value,
        ),
      ) ?? null,
  }),
};

const prismaMock = {
  db: {
    orm: {
      public: {
        User: userTable,
      },
    },
  },
};

@Controller('auth-test')
class AuthRoleProbeController {
  @Get('official')
  @Roles('OFFICIAL')
  officialOnly() {
    return { ok: true };
  }
}

function cookiePair(setCookie: string | string[] | undefined): string {
  const header = Array.isArray(setCookie) ? setCookie[0] : setCookie;

  if (!header) {
    throw new Error('Expected Set-Cookie header');
  }

  return header.split(';', 1)[0]!;
}

describe('Auth (e2e)', () => {
  let app: Awaited<
    ReturnType<
      Awaited<
        ReturnType<
          (typeof import('@nestjs/testing'))['Test']['createTestingModule']
        >
      >['createNestApplication']
    >
  >;

  const originalJwtSecret = process.env.JWT_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalCorsOrigin = process.env.CORS_ORIGIN;

  beforeAll(async () => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.NODE_ENV = 'test';
    process.env.CORS_ORIGIN = 'http://localhost:5173';

    const passwordHash = await bcrypt.hash(TEST_PASSWORD, 4);

    users.push(
      {
        id: 101,
        email: 'official@example.test',
        passwordHash,
        role: 'OFFICIAL',
        barangayId: 10,
      },
      {
        id: 202,
        email: 'collector@example.test',
        passwordHash,
        role: 'COLLECTOR',
        barangayId: 20,
      },
    );

    const { AppModule } = await import('../src/app.module.js');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [AuthRoleProbeController],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication(new NodeAdapter());

    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    app.setGlobalPrefix('api', {
      exclude: [
        { path: 'health/live', method: RequestMethod.GET },
        { path: 'health/ready', method: RequestMethod.GET },
      ],
    });
    app.enableVersioning({
      type: VersioningType.URI,
      defaultVersion: '1',
    });

    await app.init();
  });

  afterAll(async () => {
    await app.close();

    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }

    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }

    if (originalCorsOrigin === undefined) {
      delete process.env.CORS_ORIGIN;
    } else {
      process.env.CORS_ORIGIN = originalCorsOrigin;
    }
  });

  it('logs in, returns a token, and sets an HTTP-only cookie', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'OFFICIAL@example.test', password: TEST_PASSWORD })
      .expect(200);

    expect(response.body).toEqual({
      accessToken: expect.any(String),
    });

    const cookies = response.headers['set-cookie'] as string[];
    const setCookie = cookies.join(';');

    expect(setCookie).toContain('access_token=');
    expect(setCookie).toMatch(/httponly/i);
    expect(setCookie).toMatch(/samesite=lax/i);
    expect(setCookie).toMatch(/path=\//i);
    expect(setCookie).toMatch(/max-age=43200/i);
  });

  it('returns the same unauthorized response for an unknown email and wrong password', async () => {
    const wrongPassword = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'official@example.test', password: 'wrong-password' })
      .expect(401);

    const unknownEmail = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'unknown@example.test', password: 'wrong-password' })
      .expect(401);

    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it('authenticates /me with the login cookie and returns only the safe identity', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'official@example.test', password: TEST_PASSWORD })
      .expect(200);

    const response = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookiePair(login.headers['set-cookie']))
      .expect(200);

    expect(response.body).toEqual({
      id: 101,
      barangayId: 10,
      role: 'OFFICIAL',
    });
  });

  it('authenticates /me with a bearer token', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'collector@example.test', password: TEST_PASSWORD })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200, {
        id: 202,
        barangayId: 20,
        role: 'COLLECTOR',
      });
  });

  it('rejects /me when no credentials are supplied', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });

  it('allows the required role and rejects other roles', async () => {
    const officialLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'official@example.test', password: TEST_PASSWORD })
      .expect(200);

    const collectorLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'collector@example.test', password: TEST_PASSWORD })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth-test/official')
      .set('Authorization', `Bearer ${officialLogin.body.accessToken}`)
      .expect(200, { ok: true });

    await request(app.getHttpServer())
      .get('/api/v1/auth-test/official')
      .set('Authorization', `Bearer ${collectorLogin.body.accessToken}`)
      .expect(403);
  });

  it('clears the cookie on logout without requiring authentication', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .expect(200);

    const setCookie = (response.headers['set-cookie'] as string[]).join(';');

    expect(setCookie).toContain('access_token=');
    expect(setCookie).toMatch(/expires=/i);
  });

  it('keeps the liveness endpoint public', async () => {
    await request(app.getHttpServer()).get('/health/live').expect(200);
  });
});
