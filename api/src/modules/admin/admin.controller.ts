import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { AdminService } from './admin.service.js';
import {
  auditQuerySchema,
  rangeExceptionsSchema,
  schedulePreviewQuerySchema,
  type AuditQuery,
  type RangeExceptionsInput,
  type SchedulePreviewQuery,
} from './admin.schema.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';

@Roles('OFFICIAL')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('audit')
  @HttpCode(HttpStatus.OK)
  audit(
    @CurrentUser() user: AuthUser,
    @Query({ schema: auditQuerySchema }) query: AuditQuery,
  ) {
    return this.admin.listAudit(user.barangayId, query);
  }

  @Get('schedule/preview')
  @HttpCode(HttpStatus.OK)
  preview(
    @CurrentUser() user: AuthUser,
    @Query({ schema: schedulePreviewQuerySchema }) query: SchedulePreviewQuery,
  ) {
    return this.admin.previewSchedule(user.barangayId, query.from, query.to);
  }

  @Post('pickups/range-exceptions')
  @HttpCode(HttpStatus.OK)
  rangeExceptions(
    @CurrentUser() user: AuthUser,
    @Body({ schema: rangeExceptionsSchema }) body: RangeExceptionsInput,
  ) {
    return this.admin.applyRangeExceptions(user, body, new Date());
  }
}
