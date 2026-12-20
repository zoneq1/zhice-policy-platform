import { IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class AskDto {
  @IsString()
  @Length(2, 500, { message: '问题长度应为 2–500 个字符' })
  question!: string;

  @IsOptional()
  @IsString()
  conversationId?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;
}

export class FeedbackDto {
  @IsIn(['up', 'down', null])
  value!: 'up' | 'down' | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
