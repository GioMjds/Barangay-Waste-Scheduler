import { Module } from '@nestjs/common';
import { StreetsService } from './streets.service.js';
import { StreetsController } from './streets.controller.js';

@Module({
  controllers: [StreetsController],
  providers: [StreetsService],
})
export class StreetsModule {}
