import {
  Controller,
  Get,
  Param,
  Patch,
  Req,
} from '@nestjs/common';
import { ReportsService } from './reports.service.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';

@Roles('OFFICIAL')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  findAll(@Req() req: AuthenticatedRequest) {
    return this.reports.findAll(req.user!.barangayId);
  }

  @Patch(':id/resolve')
  resolve(
    @Param('id', ParseIdPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.reports.resolve(id, req.user!.barangayId);
  }
}
