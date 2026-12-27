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
} from '@nestjs/common';
import { StreetsService } from './streets.service.js';
import {
  type CreateStreetInput,
  type UpdateStreetInput,
  StreetResponse,
  createStreetSchema,
  updateStreetSchema,
} from './streets.schema.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';

@Roles('OFFICIAL')
@Controller('streets')
export class StreetsController {
  constructor(private readonly streets: StreetsService) {}

  @Get()
  async findAll(@CurrentUser() user: AuthUser): Promise<StreetResponse[]> {
    return this.streets.findAll(user.barangayId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createStreetSchema }) body: CreateStreetInput,
  ): Promise<StreetResponse> {
    return this.streets.create(user.barangayId, body);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: updateStreetSchema }) body: UpdateStreetInput,
  ): Promise<StreetResponse> {
    return this.streets.update(user.barangayId, Number(id), body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ): Promise<void> {
    return this.streets.remove(user.barangayId, Number(id));
  }
}
