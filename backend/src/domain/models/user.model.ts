export type UserRole = 'STUDENT' | 'SELLER' | 'ADMIN';

export interface UserModel {
  id: string;
  email: string;
  displayName: string | null;
  passwordHash: string;
  credentialVersion: number;
  role: UserRole;
}

export function publicUser(user: UserModel) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    displayName: user.displayName,
  };
}
