import { Module } from '@nestjs/common';
import { ReportsService } from './reports.service.js';
import { ReportsController } from './reports.controller.js';
import { ClockService } from '../../common/time/clock.service.js';

@Module({
  controllers: [ReportsController],
  providers: [ReportsService, ClockService],
  exports: [ReportsService],
})
export class ReportsModule {}
