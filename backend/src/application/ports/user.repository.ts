import type { UserModel, UserRole } from '../../domain/models/user.model';

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');

export interface UserRepository {
  findByEmail(email: string): Promise<UserModel | null>;
  findAccount(id: string, role: UserRole): Promise<UserModel | null>;
  createStudent(account: NewStudent): Promise<UserModel>;
  updateProfile(
    id: string,
    role: UserRole,
    version: number,
    changes: ProfileChanges,
  ): Promise<UserModel>;
}

export type NewStudent = Pick<
  UserModel,
  'displayName' | 'email' | 'passwordHash'
>;
export type ProfileChanges = Partial<NewStudent>;
