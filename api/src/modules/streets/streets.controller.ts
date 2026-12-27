import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Query,
} from '@nestjs/common';
import { StreetsService } from './streets.service.js';
import {
  type CreateStreetInput,
  type UpdateStreetInput,
  StreetResponse,
  createStreetSchema,
  updateStreetSchema,
} from './streets.schema.js';

@Controller('streets')
export class StreetsController {
  constructor(private readonly streets: StreetsService) {}

  @Get()
  async findAll(
    @Query('barangayId') barangayId?: number,
  ): Promise<StreetResponse[]> {
    return this.streets.findAll(barangayId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body({ schema: createStreetSchema }) body: CreateStreetInput,
  ): Promise<StreetResponse> {
    return this.streets.create(body);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body({ schema: updateStreetSchema }) body: UpdateStreetInput,
  ): Promise<StreetResponse> {
    return this.streets.update(Number(id), body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string): Promise<void> {
    return this.streets.remove(Number(id));
  }
}
