import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { GenerationService } from './generation.service.js';
import { PickupsService } from './pickups.service.js';
import {
  fromSchema,
  listPickupsSchema,
  type ListPickupsQuery,
} from './pickups.schema.js';
import { todayInManila } from '../../common/utils/schedule.js';

@Controller('pickups')
export class PickupsController {
  constructor(
    private readonly generation: GenerationService,
    private readonly pickups: PickupsService,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  list(@Query({ schema: listPickupsSchema }) query: ListPickupsQuery) {
    return this.pickups.list(query);
  }

  @Post('generate/:ruleId')
  @HttpCode(HttpStatus.OK)
  generate(
    @Param('ruleId', ParseIntPipe) ruleId: number,
    @Query('from', { schema: fromSchema }) from?: string,
  ) {
    return this.generation.generate(ruleId, from ?? todayInManila(new Date()));
  }
}
