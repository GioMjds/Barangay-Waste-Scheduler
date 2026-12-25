import type { NodeRequest } from '@nestjs/platform-node';
import type { authUserSchema } from './auth.schema.js';
import type { z } from 'zod';

export type AuthUser = z.infer<typeof authUserSchema>;

export interface LoginResult {
  accessToken: string;
  user: AuthUser;
}

export interface AuthenticatedRequest extends NodeRequest {
  cookies?: Record<string, unknown>;
  user: AuthUser;
}
