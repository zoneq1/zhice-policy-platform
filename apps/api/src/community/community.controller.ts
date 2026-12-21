import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { CommunityService } from './community.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @Get('notifications')
  notifications() {
    return this.community.notifications();
  }

  @Post('notifications/read-all')
  readAll() {
    return this.community.markAllRead();
  }

  @Post('notifications/:id/read')
  read(@Param('id') id: string) {
    return this.community.markRead(id);
  }

  @Get('audit-logs')
  @UseGuards(RolesGuard)
  @Roles('admin')
  auditLogs() {
    return this.community.auditLogs();
  }
}
