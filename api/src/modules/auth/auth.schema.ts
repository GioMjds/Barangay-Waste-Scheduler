import z from 'zod';

export const userRoleSchema = z.enum(['OFFICIAL', 'COLLECTOR']);

export const authUserSchema = z.object({
  id: z.number().int().positive(),
  barangayId: z.number().int().positive(),
  role: userRoleSchema,
});

export const loginSchema = z
  .object({
    email: z.email(),
    password: z
      .string()
      .min(1)
      .refine((password) => Buffer.byteLength(password, 'utf8') <= 72, {
        message: 'Password is too long.',
      }),
  })
  .strict();

export const loginResponseSchema = z.object({
  accessToken: z.string().min(1),
});

export type LoginInput = z.infer<typeof loginSchema>;

export type UserRole = z.infer<typeof userRoleSchema>;
