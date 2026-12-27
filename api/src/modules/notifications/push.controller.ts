import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import z from 'zod';

const subscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(256),
    auth: z.string().min(1).max(256),
  }),
});

type SubscriptionInput = z.infer<typeof subscriptionSchema>;

@Controller('push')
export class PushController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('subscriptions')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles('OFFICIAL', 'COLLECTOR')
  async subscribe(
    @CurrentUser() user: AuthUser,
    @Body({ schema: subscriptionSchema }) body: SubscriptionInput,
  ): Promise<void> {
    const data = { userId: user.id, ...body.keys };
    await this.prisma.db.orm.public.PushSubscription.upsert({
      create: { endpoint: body.endpoint, ...data },
      update: data,
      conflictOn: ['endpoint'],
    });
  }
}
