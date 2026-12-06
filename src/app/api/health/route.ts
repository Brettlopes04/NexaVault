import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getStorageProvider } from '@/lib/storage';

export async function GET() {
  const healthStatus: any = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    services: {
      database: 'down',
      storage: 'down',
    },
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    healthStatus.services.database = 'up';
  } catch (err: any) {
    healthStatus.status = 'degraded';
    healthStatus.services.database_error = err.message;
  }

  try {
    const storage = getStorageProvider();
    const isLocalOrUp = storage ? true : false;
    if (isLocalOrUp) {
      healthStatus.services.storage = 'up';
    }
  } catch (err: any) {
    healthStatus.status = 'degraded';
    healthStatus.services.storage_error = err.message;
  }

  const statusCode = healthStatus.status === 'ok' ? 200 : 503;
  return NextResponse.json(healthStatus, { status: statusCode });
}
