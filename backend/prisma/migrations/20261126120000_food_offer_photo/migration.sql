CREATE TABLE "FoodOfferPhoto" (
  "foodOfferId" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "bytes" BYTEA NOT NULL,
  CONSTRAINT "FoodOfferPhoto_pkey" PRIMARY KEY ("foodOfferId"),
  CONSTRAINT "FoodOfferPhoto_foodOfferId_fkey" FOREIGN KEY ("foodOfferId")
    REFERENCES "FoodOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
