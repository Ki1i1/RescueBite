import { OfferModel } from '../../domain/models/offer.model';
import { OrderModel } from '../../domain/models/order.model';

export const OFFER_REPOSITORY = Symbol('OFFER_REPOSITORY');

export interface SellerDashboardSummary {
  activeProducts: number;
  incomingOrders: number;
  soldToday: number;
  revenueToday: number;
  foodRescuedToday: number;
}

export interface SellerDashboardData {
  merchant: { id: string; name: string; locationName: string; status: string };
  summary: SellerDashboardSummary;
  products: OfferModel[];
  orders: OrderModel[];
}

export interface OfferRepository {
  createOfferForSeller(
    sellerId: string,
    input: CreateOfferInput,
  ): Promise<OfferModel>;
  updateOfferForSeller(
    sellerId: string,
    id: string,
    changes: UpdateOfferInput,
  ): Promise<OfferModel>;
  archiveOfferForSeller(
    sellerId: string,
    id: string,
  ): Promise<{ id: string; status: 'ARCHIVED' }>;
  getActiveOffers(): Promise<OfferModel[]>;
  getOfferById(id: string): Promise<OfferModel | null>;
  getOfferPhoto(id: string): Promise<OfferPhoto | null>;
  getSellerDashboard(sellerId: string): Promise<SellerDashboardData>;
}

export type UpdateOfferInput = Partial<Omit<CreateOfferInput, 'photoUrl'>> & {
  foodSafe?: boolean;
  removePhoto?: boolean;
};

export interface OfferPhoto {
  contentType: string;
  bytes: Uint8Array<ArrayBuffer>;
}

export interface CreateOfferInput {
  name: string;
  description: string;
  photoUrl: string | null;
  photo?: OfferPhoto;
  normalPrice: number;
  discountPrice: number;
  totalStock: number;
  pickupStart: Date;
  pickupEnd: Date;
}
