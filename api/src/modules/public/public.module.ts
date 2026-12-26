import { Module } from '@nestjs/common';
import { PublicService } from './public.service.js';
import { PublicController } from './public.controller.js';
import { ReportsModule } from '../reports/reports.module.js';
import { ClockService } from '../../common/time/clock.service.js';

@Module({
  imports: [ReportsModule],
  controllers: [PublicController],
  providers: [PublicService, ClockService],
})
export class PublicModule {}
