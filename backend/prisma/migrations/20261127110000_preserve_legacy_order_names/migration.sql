UPDATE "Order" AS existing
SET "productName" = offer."name"
FROM "FoodOffer" AS offer
WHERE existing."foodOfferId" = offer."id"
  AND existing."productName" IS NULL;
