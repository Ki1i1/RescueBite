import type { Request } from 'express';
import type { TokenPayload } from '../../application/ports/token.service';

export interface AuthenticatedRequest extends Request {
  user: TokenPayload;
}
