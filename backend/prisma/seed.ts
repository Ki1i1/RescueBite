import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const admin = await prisma.user.upsert({
    where: { email: 'admin@rescuebite.id' },
    update: {},
    create: {
      email: 'admin@rescuebite.id',
      passwordHash: await bcrypt.hash('admin123', 10),
      role: 'ADMIN',
    },
  });

  const seller = await prisma.user.upsert({
    where: { email: 'seller@rescuebite.id' },
    update: {},
    create: {
      email: 'seller@rescuebite.id',
      passwordHash: await bcrypt.hash('seller123', 10),
      role: 'SELLER',
    },
  });

  const student = await prisma.user.upsert({
    where: { email: 'student@rescuebite.id' },
    update: {},
    create: {
      email: 'student@rescuebite.id',
      passwordHash: await bcrypt.hash('student123', 10),
      role: 'STUDENT',
    },
  });

  const merchant = await prisma.merchant.upsert({
    where: { ownerId: seller.id },
    update: {},
    create: {
      ownerId: seller.id,
      name: 'Kantin Teknik',
      locationName: 'Kantin Teknik Lantai 1',
      status: 'ACTIVE',
    },
  });

  const existingOffer = await prisma.foodOffer.findFirst({
    where: { merchantId: merchant.id, name: 'Nasi Ayam Geprek' },
  });

  if (!existingOffer) {
    await prisma.foodOffer.create({
      data: {
        merchantId: merchant.id,
        name: 'Nasi Ayam Geprek',
        description: 'Makanan surplus siang ini, masih layak konsumsi.',
        photoUrl: null,
        normalPrice: 15000,
        discountPrice: 8000,
        totalStock: 3,
        availableStock: 3,
        pickupStart: new Date(),
        pickupEnd: new Date(Date.now() + 3 * 60 * 60 * 1000),
        status: 'ACTIVE',
      },
    });
  }

  console.log('Seed selesai.');
  console.log('ADMIN   :', admin.email);
  console.log('SELLER  :', seller.email, '| userId:', seller.id);
  console.log('STUDENT :', student.email, '| userId:', student.id);
  console.log('MERCHANT:', merchant.name, '| merchantId:', merchant.id);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });