import { WebSocketGateway } from '@nestjs/websockets';
import { NotificationsService } from './notifications.service.js';

@WebSocketGateway()
export class NotificationsGateway {
  constructor(private readonly notificationsService: NotificationsService) {}
}
