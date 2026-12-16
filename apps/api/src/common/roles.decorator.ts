import { SetMetadata } from '@nestjs/common';

export type UserRole = 'admin' | 'member';
export const ROLES_KEY = 'zhice_roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
