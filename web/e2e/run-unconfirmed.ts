import { PrismaService } from '../../api/src/database/prisma.service.ts';
import { GenerationService } from '../../api/src/modules/pickups/generation.service.ts';
import { JobsService } from '../../api/src/modules/notifications/jobs.service.ts';
import {
  WebPushSender,
  type PushSender,
} from '../../api/src/modules/notifications/push-sender.ts';

const nowIso = process.argv[2];
const now = nowIso ? new Date(nowIso) : new Date(NaN);
if (Number.isNaN(now.getTime())) {
  throw new Error('usage: run-unconfirmed.ts <ISO instant>');
}

const prisma = new PrismaService();
const fakeSender: PushSender = {
  async send() {
    return 'ok';
  },
};
const sender =
  process.env['PUSH_REAL'] === '1' ? new WebPushSender() : fakeSender;
const jobs = new JobsService(prisma, sender, new GenerationService(prisma));

try {
  await jobs.runUnconfirmed(now);
  console.log(JSON.stringify({ ranAt: now.toISOString() }));
} finally {
  await prisma.onModuleDestroy();
}
