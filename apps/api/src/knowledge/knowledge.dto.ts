import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';

export class CreateDocumentDto {
  @IsString()
  @Length(2, 80, { message: '制度标题长度应为 2–80 个字符' })
  title!: string;

  @IsString()
  categoryId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(220, { message: '摘要不能超过 220 个字符' })
  summary?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8, { message: '最多添加 8 个标签' })
  @IsString({ each: true })
  tags?: string[];

  @IsString()
  @Length(20, 100_000, { message: '制度正文至少需要 20 个字符' })
  content!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  changeNote?: string;
}

export class UpdateDocumentDto {
  @IsOptional()
  @IsString()
  @Length(2, 80, { message: '制度标题长度应为 2–80 个字符' })
  title?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(220, { message: '摘要不能超过 220 个字符' })
  summary?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8, { message: '最多添加 8 个标签' })
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  @Length(20, 100_000, { message: '制度正文至少需要 20 个字符' })
  content?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  changeNote?: string;
}

export class ListDocumentsQueryDto {
  @IsOptional()
  @IsIn(['draft', 'published'])
  status?: 'draft' | 'published';

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  keyword?: string;
}

export class PublishDocumentDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  changeNote?: string;
}

export class CreateCategoryDto {
  @IsString()
  @Length(2, 20, { message: '分类名称长度应为 2–20 个字符' })
  name!: string;

  @IsString()
  @Length(2, 60)
  description!: string;

  @IsOptional()
  @IsString()
  @Length(2, 30)
  accent?: string;
}
