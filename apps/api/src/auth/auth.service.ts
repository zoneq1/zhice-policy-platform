import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import { LoginDto, RegisterDto } from './auth.dto';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'member';
  createdAt?: string;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: 'admin' | 'member';
  created_at: string;
}

interface JwtPayload {
  sub: string;
  email: string;
  role: 'admin' | 'member';
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto): Promise<{ token: string; user: PublicUser }> {
    const row = this.db.get<UserRow>('SELECT * FROM users WHERE email = ?', dto.email.trim().toLowerCase());
    if (!row || !(await compare(dto.password, row.password_hash))) {
      throw new UnauthorizedException('邮箱或密码不正确');
    }
    return { token: await this.sign(row), user: this.toPublic(row) };
  }

  async register(dto: RegisterDto): Promise<{ token: string; user: PublicUser }> {
    const email = dto.email.trim().toLowerCase();
    const existing = this.db.get<{ id: string }>('SELECT id FROM users WHERE email = ?', email);
    if (existing) throw new ConflictException('该邮箱已注册，可直接登录');

    const row: UserRow = {
      id: randomUUID(),
      email,
      name: dto.name.trim(),
      password_hash: await hash(dto.password, 10),
      role: 'member',
      created_at: new Date().toISOString(),
    };
    this.db.run(
      'INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      row.id,
      row.email,
      row.name,
      row.password_hash,
      row.role,
      row.created_at,
    );
    return { token: await this.sign(row), user: this.toPublic(row) };
  }

  findPublicById(id: string): PublicUser | undefined {
    const row = this.db.get<UserRow>('SELECT * FROM users WHERE id = ?', id);
    return row ? this.toPublic(row) : undefined;
  }

  private async sign(row: UserRow): Promise<string> {
    const payload: JwtPayload = { sub: row.id, email: row.email, role: row.role };
    return this.jwt.signAsync(payload);
  }

  private toPublic(row: UserRow): PublicUser {
    return { id: row.id, name: row.name, email: row.email, role: row.role, createdAt: row.created_at };
  }
}
