import { Module } from '@nestjs/common';
import { PickupsService } from './pickups.service.js';
import { PickupsController } from './pickups.controller.js';
import { GenerationService } from './generation.service.js';

@Module({
  controllers: [PickupsController],
  providers: [PickupsService, GenerationService],
  exports: [GenerationService],
})
export class PickupsModule {}
