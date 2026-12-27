import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { JobsService } from './jobs.service.js';
import { Cron } from '@nestjs/schedule';

const timeZone = 'Asia/Manila';

@Injectable()
export class JobsCron implements OnApplicationBootstrap {
  private readonly logger = new Logger(JobsCron.name);

  constructor(private readonly jobs: JobsService) {}

  async onApplicationBootstrap() {
    try {
      const now = new Date();
      await this.jobs.runGeneration(now);
      const manilaHour = (now.getUTCHours() + 8) % 24;
      if (manilaHour >= 18) await this.jobs.runUnconfirmed(now);
    } catch (error) {
      this.logger.error('Boot catch-up jobs failed', error);
    }
  }

  @Cron('15 0 * * *', { timeZone })
  generation() {
    return this.jobs.runGeneration(new Date());
  }

  @Cron('0 18 * * *', { timeZone })
  reminders() {
    return this.jobs.runReminders(new Date());
  }

  @Cron('*/15 * * * *', { timeZone })
  unconfirmed() {
    return this.jobs.runUnconfirmed(new Date());
  }
}
