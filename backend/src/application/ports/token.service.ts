import {
  publicUser,
  type UserModel,
  type UserRole,
} from '../../domain/models/user.model';

export const TOKEN_SERVICE = Symbol('TOKEN_SERVICE');

export interface TokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  credentialVersion?: number;
}

export function issueUserSession(user: UserModel, tokens: TokenService) {
  return {
    accessToken: tokens.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
      credentialVersion: user.credentialVersion,
    }),
    user: publicUser(user),
  };
}

export interface TokenService {
  sign(payload: TokenPayload): string;
}
