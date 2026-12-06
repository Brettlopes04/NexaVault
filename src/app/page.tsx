import { getCurrentUser } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { ClientHome } from '@/components/ClientHome';

// Force dynamic so every request gets real session cookie state
export const dynamic = 'force-dynamic';

export default async function Page() {
  let initialUser: any | null = null;

  try {
    const session = await getCurrentUser();
    if (session) {
      const dbUser = await prisma.user.findUnique({
        where: { id: session.userId },
        select: {
          id: true,
          email: true,
          name: true,
          image: true,
          emailVerified: true,
          status: true,
          role: true,
          usedStorageBytes: true,
          storageQuotaBytes: true,
          createdAt: true,
        },
      });

      if (dbUser) {
        initialUser = {
          ...dbUser,
          usedStorageBytes: Number(dbUser.usedStorageBytes),
          storageQuotaBytes: Number(dbUser.storageQuotaBytes),
        };
      }
    }
  } catch (err) {
    console.error('Error in Page server auth check:', err);
  }

  return <ClientHome initialUser={initialUser} />;
}
