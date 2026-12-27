import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { GenerationService } from './generation.service.js';
import { PickupsService } from './pickups.service.js';
import {
  applyExceptionsSchema,
  fromSchema,
  listPickupsSchema,
  updatePickupStatusSchema,
  type ApplyExceptionsInput,
  type ListPickupsQuery,
  type UpdatePickupStatusInput,
} from './pickups.schema.js';
import { todayInManila } from '../../common/utils/schedule.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';

@Controller('pickups')
export class PickupsController {
  constructor(
    private readonly generation: GenerationService,
    private readonly pickups: PickupsService,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @Roles('OFFICIAL', 'COLLECTOR')
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: listPickupsSchema }) query: ListPickupsQuery,
  ) {
    return this.pickups.list(user, query);
  }

  @Post('exceptions')
  @HttpCode(HttpStatus.OK)
  @Roles('OFFICIAL')
  exceptions(
    @CurrentUser() user: AuthUser,
    @Body({ schema: applyExceptionsSchema }) body: ApplyExceptionsInput,
  ) {
    return this.pickups.applyExceptions(user, body, new Date());
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.OK)
  @Roles('OFFICIAL', 'COLLECTOR')
  setStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updatePickupStatusSchema }) body: UpdatePickupStatusInput,
  ) {
    return this.pickups.setStatus(user, id, body, new Date());
  }

  @Roles('OFFICIAL')
  @Post('generate/:ruleId')
  @HttpCode(HttpStatus.OK)
  generate(
    @CurrentUser() user: AuthUser,
    @Param('ruleId', ParseIntPipe) ruleId: number,
    @Query('from', { schema: fromSchema }) from?: string,
  ) {
    return this.generation.generate(ruleId, from ?? todayInManila(new Date()), user.barangayId);
  }
}
