import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = 'admin@nexavault.local';
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (!existingUser) {
    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash('password123', salt);

    const user = await prisma.user.create({
      data: {
        email,
        name: 'Demo Admin',
        passwordHash,
        role: 'ADMIN',
      },
    });

    console.log('✔ Seeded default admin account:', user.email);
  } else {
    console.log('✔ Default admin account already exists:', existingUser.email);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
