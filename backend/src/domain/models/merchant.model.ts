export type MerchantStatus = 'ACTIVE' | 'INACTIVE';

export interface MerchantModel {
  id: string;
  name: string;
  locationName: string;
  status: MerchantStatus;
}
