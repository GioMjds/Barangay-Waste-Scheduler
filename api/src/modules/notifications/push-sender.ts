import { Injectable } from '@nestjs/common';
import { sendNotification } from 'web-push';

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushMessage = { title: string; body: string; url: string };

export abstract class PushSender {
  abstract send(sub: PushTarget, msg: PushMessage): Promise<'ok' | 'gone'>;
}

@Injectable()
export class WebPushSender extends PushSender {
  async send(sub: PushTarget, msg: PushMessage): Promise<'ok' | 'gone'> {
    try {
      await sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify(msg),
        {
          TTL: 12 * 60 * 60,
          timeout: 10_000,
          vapidDetails: {
            subject: process.env.VAPID_SUBJECT!,
            publicKey: process.env.VAPID_PUBLIC_KEY!,
            privateKey: process.env.VAPID_PRIVATE_KEY!,
          },
        },
      );

      return 'ok';
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return 'gone';
      throw error;
    }
  }
}
