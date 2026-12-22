import { NextRequest, NextResponse } from 'next/server';
import { getSettings } from '@/lib/dataStore';
import { archiveOldResolvedComplaints, deleteOldResolvedComplaints } from '@/lib/data/complaints';
import { verifyCronRequest } from '@/lib/cronAuth';
import { connectDB } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const auth = verifyCronRequest(req);
    if (!auth.authorized) {
      return auth.response!;
    }

    await connectDB();
    const settings = await getSettings();

    const archiveDays =
      Number(process.env.RESOLVED_ARCHIVE_DAYS) || settings.resolvedArchiveDays || 30;
    const archivedCount = await archiveOldResolvedComplaints(archiveDays);

    let deletedCount = 0;
    let attachmentCount = 0;
    const deleteDays =
      Number(process.env.RESOLVED_DELETE_AFTER_DAYS) || settings.resolvedDeleteAfterDays;

    if (deleteDays && deleteDays > 0) {
      const deleteRes = await deleteOldResolvedComplaints(deleteDays, {
        name: 'System Cron (Data Lifecycle)',
        role: 'admin',
      });
      deletedCount = deleteRes.deletedCount;
      attachmentCount = deleteRes.attachmentCount;
    }

    return NextResponse.json({
      success: true,
      archivedCount,
      archiveDays,
      deletedCount,
      attachmentCount,
      deleteDays: deleteDays || 'disabled',
    });
  } catch (err) {
    console.error('Cron cleanup error:', err);
    return NextResponse.json({ error: 'Failed to run data cleanup cron' }, { status: 500 });
  }
}
