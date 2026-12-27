import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PickupsModule } from '../pickups/pickups.module.js';
import { JobsService } from './jobs.service.js';
import { JobsCron } from './jobs.cron.js';
import { PushSender, WebPushSender } from './push-sender.js';
import { PushController } from './push.controller.js';

@Module({
  imports: [ScheduleModule.forRoot(), PickupsModule],
  controllers: [PushController],
  providers: [
    JobsService,
    JobsCron,
    { provide: PushSender, useClass: WebPushSender },
  ],
})
export class NotificationsModule {}
