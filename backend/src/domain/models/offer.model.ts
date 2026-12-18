import { MerchantModel } from './merchant.model';

export type OfferStatus = 'ACTIVE' | 'SOLD_OUT' | 'EXPIRED' | 'ARCHIVED';

export interface OfferModel {
  id: string;
  merchant: MerchantModel;
  name: string;
  description: string | null;
  photoUrl: string | null;
  normalPrice: number;
  discountPrice: number;
  totalStock: number;
  availableStock: number;
  pickupStart: Date;
  pickupEnd: Date;
  status: OfferStatus;
}
