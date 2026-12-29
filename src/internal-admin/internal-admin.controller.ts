import {
  Body,
  Controller,
  Headers,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import {
  UpdateOrganizationStatusDto,
  UpdateUserStatusDto,
} from './dto/update-status.dto';
import { InternalServiceKeyGuard } from './guards/internal-service-key.guard';
import { InternalAdminService } from './internal-admin.service';

@ApiExcludeController()
@Public()
@UseGuards(InternalServiceKeyGuard)
@Controller({ path: 'internal/admin', version: '1' })
export class InternalAdminController {
  constructor(private readonly internalAdminService: InternalAdminService) {}

  @Patch('organizations/:id/status')
  updateOrganizationStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrganizationStatusDto,
    @Headers('x-actor-admin-id') actorAdminId?: string,
  ) {
    return this.internalAdminService.updateOrganizationStatus(
      id,
      dto,
      actorAdminId,
    );
  }

  @Patch('users/:id/status')
  updateUserStatus(
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
    @Headers('x-actor-admin-id') actorAdminId?: string,
  ) {
    return this.internalAdminService.updateUserStatus(id, dto, actorAdminId);
  }
}
