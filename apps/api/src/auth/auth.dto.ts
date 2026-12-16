import { IsEmail, IsString, Length, Matches } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: '请输入有效的邮箱地址' })
  email!: string;

  @IsString()
  @Length(6, 72, { message: '密码长度应为 6–72 位' })
  password!: string;
}

export class RegisterDto {
  @IsString()
  @Length(2, 20, { message: '姓名长度应为 2–20 个字符' })
  name!: string;

  @IsEmail({}, { message: '请输入有效的邮箱地址' })
  email!: string;

  @IsString()
  @Length(8, 72, { message: '密码至少需要 8 位' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, { message: '密码需同时包含字母和数字' })
  password!: string;
}
