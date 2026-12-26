import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { PublicService } from './public.service.js';
import { Throttle } from '@nestjs/throttler';
import { ReportsService } from '../reports/reports.service.js';
import {
  type CreateReportInput,
  createReportSchema,
} from '../reports/report.schema.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';
import { Public } from '../../common/decorators/public.decorator.js';

@Controller('public')
export class PublicController {
  constructor(
    private readonly publicService: PublicService,
    private readonly reports: ReportsService,
  ) {}

  @Public()
  @Get('barangays')
  @HttpCode(HttpStatus.OK)
  findBarangays() {
    return this.publicService.findBarangays();
  }

  @Public()
  @Get('barangays/:id/streets')
  @HttpCode(HttpStatus.OK)
  findStreets(@Param('id', ParseIdPipe) id: number) {
    return this.publicService.findStreets(id);
  }

  @Public()
  @Get('streets/:id/pickups')
  @HttpCode(HttpStatus.OK)
  findPickups(@Param('id', ParseIdPipe) id: number) {
    return this.publicService.findPickups(id);
  }

  @Public()
  @Post('pickups/:id/reports')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  report(
    @Param('id', ParseIdPipe) id: number,
    @Body({ schema: createReportSchema }) body: CreateReportInput,
  ) {
    return this.reports.create(id, body);
  }
}
