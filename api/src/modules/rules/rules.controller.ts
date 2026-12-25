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

@Controller('rules')
export class RulesController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  async findAll(
    @Query('streetId') streetId?: number,
    @Query('active') active?: boolean,
  ): Promise<RuleOutput[]> {
    return this.rules.findAll(streetId, active);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body({ schema: ruleSchema }) body: RuleInput,
  ): Promise<RuleOutput> {
    return this.rules.create(body);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body({ schema: ruleSchema }) body: RuleInput,
  ): Promise<RuleOutput> {
    return this.rules.update(Number(id), body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string): Promise<void> {
    return this.rules.remove(Number(id));
  }
}
