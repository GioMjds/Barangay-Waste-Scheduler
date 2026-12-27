import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { type RuleInput, ruleSchema, type RuleOutput } from './rules.schema.js';
import { RulesService } from './rules.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';

@Roles('OFFICIAL')
@Controller('rules')
export class RulesController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query('streetId') streetId?: number,
    @Query('active') active?: boolean,
  ): Promise<RuleOutput[]> {
    return this.rules.findAll(user.barangayId, streetId, active);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: ruleSchema }) body: RuleInput,
  ): Promise<RuleOutput> {
    return this.rules.create(user.barangayId, body);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: ruleSchema }) body: RuleInput,
  ): Promise<RuleOutput> {
    return this.rules.update(user.barangayId, Number(id), body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ): Promise<void> {
    return this.rules.remove(user.barangayId, Number(id));
  }
}
