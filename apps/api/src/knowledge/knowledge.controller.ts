import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/auth-user';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CreateCategoryDto,
  CreateDocumentDto,
  ListDocumentsQueryDto,
  PublishDocumentDto,
  UpdateDocumentDto,
} from './knowledge.dto';
import { KnowledgeService } from './knowledge.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class KnowledgeController {
  constructor(private readonly knowledge: KnowledgeService) {}

  @Get('categories')
  categories() {
    return { items: this.knowledge.listCategories() };
  }

  @Post('categories')
  @UseGuards(RolesGuard)
  @Roles('admin')
  createCategory(@Body() dto: CreateCategoryDto) {
    return this.knowledge.createCategory(dto);
  }

  @Get('documents')
  documents(@Query() query: ListDocumentsQueryDto, @CurrentUser() user: AuthUser) {
    return { items: this.knowledge.listDocuments(query, user) };
  }

  @Post('documents')
  @UseGuards(RolesGuard)
  @Roles('admin')
  createDocument(@Body() dto: CreateDocumentDto, @CurrentUser() user: AuthUser) {
    return this.knowledge.createDocument(dto, user);
  }

  @Get('documents/:id')
  document(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.knowledge.getDocument(id, user);
  }

  @Patch('documents/:id')
  @UseGuards(RolesGuard)
  @Roles('admin')
  updateDocument(@Param('id') id: string, @Body() dto: UpdateDocumentDto, @CurrentUser() user: AuthUser) {
    return this.knowledge.updateDocument(id, dto, user);
  }

  @Post('documents/:id/publish')
  @UseGuards(RolesGuard)
  @Roles('admin')
  publish(@Param('id') id: string, @Body() dto: PublishDocumentDto, @CurrentUser() user: AuthUser) {
    return this.knowledge.publishDocument(id, dto.changeNote, user);
  }

  @Post('documents/:id/unpublish')
  @UseGuards(RolesGuard)
  @Roles('admin')
  unpublish(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.knowledge.unpublishDocument(id, user);
  }

  @Delete('documents/:id')
  @UseGuards(RolesGuard)
  @Roles('admin')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.knowledge.deleteDocument(id, user);
  }

  @Get('documents/:id/versions')
  versions(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    this.knowledge.getDocument(id, user);
    return { items: this.knowledge.listVersions(id) };
  }

  @Get('documents/:id/versions/:version')
  version(@Param('id') id: string, @Param('version') version: string, @CurrentUser() user: AuthUser) {
    this.knowledge.getDocument(id, user);
    return this.knowledge.getVersion(id, Number(version));
  }
}
