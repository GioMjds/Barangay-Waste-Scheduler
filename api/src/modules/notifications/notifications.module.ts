import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';
import { NotificationsGateway } from './notifications.gateway.js';

@Module({
  providers: [NotificationsGateway, NotificationsService],
})
export class NotificationsModule {}
