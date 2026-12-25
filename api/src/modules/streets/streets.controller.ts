import { Controller } from '@nestjs/common';
import { StreetsService } from './streets.service.js';

@Controller('streets')
export class StreetsController {
  constructor(private readonly streetsService: StreetsService) {}
}
