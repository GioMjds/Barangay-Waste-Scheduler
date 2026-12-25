import { Controller } from '@nestjs/common';
import { PickupsService } from './pickups.service.js';

@Controller('pickups')
export class PickupsController {
  constructor(private readonly pickupsService: PickupsService) {}
}
