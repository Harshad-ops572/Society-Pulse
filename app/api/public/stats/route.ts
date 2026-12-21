import { NextResponse } from 'next/server';
import { getSettings } from '@/lib/dataStore';
import { getActiveComplaints, getResolvedComplaints } from '@/lib/data/complaints';
import { isPlaceholderPhone } from '@/lib/validators';
import { connectDB } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();
    const [activeComplaints, resolvedComplaints, settings] = await Promise.all([
      getActiveComplaints(),
      getResolvedComplaints({}, true),
      getSettings(),
    ]);

    // 1. Strictly active complaints
    const activeIssues = activeComplaints.length;

    // 2. Counts by category over active complaints only
    const validCategories = [
      'water',
      'lift',
      'parking',
      'noise',
      'cleaning',
      'electrical',
      'security',
      'other',
    ] as const;

    const countsByCategory: Record<string, number> = {
      water: 0,
      lift: 0,
      parking: 0,
      noise: 0,
      cleaning: 0,
      electrical: 0,
      security: 0,
      other: 0,
    };

    for (const c of activeComplaints) {
      const cat = c.category && (validCategories as readonly string[]).includes(c.category)
        ? c.category
        : 'other';
      countsByCategory[cat] = (countsByCategory[cat] || 0) + 1;
    }

    // 3. Resolved this month
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const resolvedThisMonthComplaints = resolvedComplaints.filter((c) => {
      const rDate = c.resolvedAt ? new Date(c.resolvedAt) : new Date(c.updatedAt);
      return rDate >= startOfMonth;
    });
    const resolvedThisMonth = resolvedThisMonthComplaints.length;

    // 4. Average resolution time (hours)
    let totalHours = 0;
    let countWithDuration = 0;
    for (const c of resolvedComplaints) {
      if (c.resolvedAt && c.createdAt) {
        const diffMs = new Date(c.resolvedAt).getTime() - new Date(c.createdAt).getTime();
        const hrs = diffMs / (1000 * 60 * 60);
        if (hrs > 0) {
          totalHours += hrs;
          countWithDuration++;
        }
      }
    }
    const avgResolutionHours =
      countWithDuration > 0 ? Math.round(totalHours / countWithDuration) : null;

    // 5. Satisfaction percentage (strictly computed from real ratings across all tickets)
    const allComplaints = [...activeComplaints, ...resolvedComplaints];
    let ratingsCount = 0;
    let positiveRatings = 0;
    for (const c of allComplaints) {
      if (typeof c.satisfactionRating === 'number' && c.satisfactionRating > 0) {
        ratingsCount++;
        if (c.satisfactionRating >= 4) positiveRatings++;
      } else if (c.residentConfirmed !== null && c.residentConfirmed !== undefined) {
        ratingsCount++;
        if (c.residentConfirmed === true) positiveRatings++;
      }
    }
    const satisfactionPercent =
      ratingsCount > 0 ? Math.round((positiveRatings / ratingsCount) * 100) : null;

    // 6. Demo data flags
    const demoCount = allComplaints.filter((c) => c.isDemo === true).length;
    const isDemoData = allComplaints.length > 0 && demoCount === allComplaints.length;
    const hasDemoData = demoCount > 0;

    // 7. Helpline numbers: only expose real configured numbers from Settings
    const helpline = Array.isArray(settings?.helpline)
      ? settings.helpline
          .filter((entry) => entry && !isPlaceholderPhone(entry.phone))
          .map((entry) => ({
            name: entry.name.trim(),
            role: entry.role.trim(),
            phone: entry.phone.trim(),
          }))
      : [];

    return NextResponse.json(
      {
        success: true,
        activeIssues,
        resolvedThisMonth,
        avgResolutionHours,
        satisfactionPercent,
        countsByCategory,
        isDemoData,
        hasDemoData,
        demoCount,
        helpline,
        totalComplaints: allComplaints.length,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=30',
        },
      }
    );
  } catch (err) {
    console.error('Public stats error:', err);
    return NextResponse.json(
      { error: 'Failed to compute public statistics' },
      { status: 500 }
    );
  }
}
