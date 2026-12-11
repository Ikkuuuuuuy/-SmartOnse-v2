import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import {
  getPhNowParts,
  phDateStart,
  phDateEnd,
  phMonthStart,
  phMonthEnd,
} from '@/lib/ph-time';

export const dynamic = 'force-dynamic';

const MONTH_RE = /^\d{4}-\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/events - Public community events & announcements with optional date/month/category filters
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const monthParam = (searchParams.get('month') || '').trim();
    const dateParam = (searchParams.get('date') || '').trim();
    const startDateParam = (searchParams.get('startDate') || '').trim();
    const endDateParam = (searchParams.get('endDate') || '').trim();
    const categoryParam = (searchParams.get('category') || '').trim();

    const dateFilter: { gte?: Date; lte?: Date } = {};

    if (DATE_RE.test(dateParam)) {
      dateFilter.gte = phDateStart(dateParam);
      dateFilter.lte = phDateEnd(dateParam);
    } else if (MONTH_RE.test(monthParam)) {
      const [yearStr, monthStr] = monthParam.split('-');
      const year = parseInt(yearStr, 10);
      const month = parseInt(monthStr, 10);
      if (month >= 1 && month <= 12) {
        dateFilter.gte = phMonthStart(year, month);
        dateFilter.lte = phMonthEnd(year, month);
      }
    } else {
      if (DATE_RE.test(startDateParam)) {
        dateFilter.gte = phDateStart(startDateParam);
      }
      if (DATE_RE.test(endDateParam)) {
        dateFilter.lte = phDateEnd(endDateParam);
      }
    }

    const whereClause: Record<string, unknown> = {};
    if (dateFilter.gte || dateFilter.lte) {
      whereClause.eventDate = dateFilter;
    }

    if (categoryParam && categoryParam.toLowerCase() !== 'all') {
      const catLower = categoryParam.toLowerCase();
      if (catLower === 'sk') {
        whereClause.OR = [
          { category: { contains: 'sk', mode: 'insensitive' } },
          { category: { contains: 'youth', mode: 'insensitive' } },
          { title: { contains: 'sk ', mode: 'insensitive' } },
        ];
      } else if (catLower === 'barangay') {
        whereClause.NOT = {
          OR: [
            { category: { contains: 'sk', mode: 'insensitive' } },
            { category: { contains: 'youth', mode: 'insensitive' } },
            { title: { contains: 'sk ', mode: 'insensitive' } },
          ],
        };
      } else {
        whereClause.category = { equals: categoryParam, mode: 'insensitive' };
      }
    }

    const events = await prisma.event.findMany({
      where: whereClause,
      orderBy: { eventDate: 'asc' },
    });

    const formatted = events.map((evt) => {
      const d = new Date(evt.eventDate);
      const catLower = (evt.category || '').toLowerCase();
      const titleLower = (evt.title || '').toLowerCase();
      const isSkCategory =
        catLower.includes('sk') ||
        catLower.includes('youth') ||
        titleLower.includes('sk ');

      return {
        id: evt.id,
        title: evt.title,
        category: isSkCategory ? ('sk' as const) : ('barangay' as const),
        categoryLabel: evt.category || 'Barangay Council',
        content: evt.description,
        location: evt.location,
        event_date: getPhNowParts(d).dateStr,
        display_date: d.toLocaleDateString('en-US', {
          timeZone: 'Asia/Manila',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        }),
        time: d.toLocaleTimeString('en-US', {
          timeZone: 'Asia/Manila',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        }),
        isFeatured: evt.isFeatured,
      };
    });

    return NextResponse.json({ success: true, events: formatted });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch events';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
