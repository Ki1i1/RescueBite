ALTER TABLE "Order" ADD COLUMN "requestKey" TEXT, ADD COLUMN "productName" TEXT, ADD COLUMN "unitPrice" INTEGER;
ALTER TABLE "FoodOffer" ADD COLUMN "foodSafeConfirmedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "Order_studentId_requestKey_key" ON "Order"("studentId", "requestKey");
CREATE UNIQUE INDEX "Order_pickupCode_key" ON "Order"("pickupCode");
CREATE INDEX "Order_merchantId_createdAt_idx" ON "Order"("merchantId", "createdAt");
CREATE INDEX "Order_studentId_createdAt_idx" ON "Order"("studentId", "createdAt");
