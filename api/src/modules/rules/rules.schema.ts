import z from 'zod';

export const ruleSchema = z
  .object({
    streetId: z.number().int().positive(),
    wasteType: z.enum(['BIODEGRADABLE', 'RECYCLABLE', 'RESIDUAL', 'SPECIAL']),
    weekdays: z.array(z.number().int().min(0).max(6)).nonempty(),
    startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
    endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
    collectedBy: z.enum(['BARANGAY', 'CITY']),
  })
  .refine((rule) => rule.startTime < rule.endTime, {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  });

export type RuleInput = z.infer<typeof ruleSchema>;

export const ruleResponseSchema = z.object({
  id: z.number().int().positive(),
  streetId: z.number().int().positive(),
  wasteType: z.enum(['BIODEGRADABLE', 'RECYCLABLE', 'RESIDUAL', 'SPECIAL']),
  weekdays: z.array(z.number().int().min(0).max(6)),
  startTime: z.string().transform((value) => value.slice(0, 5)),
  endTime: z.string().transform((value) => value.slice(0, 5)),
  collectedBy: z.enum(['BARANGAY', 'CITY']),
  active: z.boolean(),
  updatedAt: z.date().transform((date) => date.toISOString()),
});

export type RuleOutput = z.infer<typeof ruleResponseSchema>;
