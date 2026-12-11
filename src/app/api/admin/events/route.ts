import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { isAdminUser } from '@/lib/rbac';
import { createNotification } from '@/lib/notifications';
import {
  getPhNowParts,
  phDateStart,
  phDateEnd,
  phMonthStart,
  phMonthEnd,
} from '@/lib/ph-time';

const MONTH_RE = /^\d{4}-\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/admin/events - List all community events with optional date/month/category/search filters
export async function GET(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || !isAdminUser(sessionUser.role)) {
      return NextResponse.json(
        { error: 'Unauthorized: Administrative access required.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const monthParam = (searchParams.get('month') || '').trim();
    const dateParam = (searchParams.get('date') || '').trim();
    const startDateParam = (searchParams.get('startDate') || '').trim();
    const endDateParam = (searchParams.get('endDate') || '').trim();
    const categoryParam = (searchParams.get('category') || '').trim();
    const searchParam = (searchParams.get('search') || '').trim();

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
    if (categoryParam && categoryParam.toUpperCase() !== 'ALL') {
      whereClause.category = { equals: categoryParam, mode: 'insensitive' };
    }
    if (searchParam) {
      whereClause.OR = [
        { title: { contains: searchParam, mode: 'insensitive' } },
        { location: { contains: searchParam, mode: 'insensitive' } },
        { description: { contains: searchParam, mode: 'insensitive' } },
      ];
    }

    const events = await prisma.event.findMany({
      where: whereClause,
      orderBy: { eventDate: 'desc' },
    });

    const formatted = events.map((evt) => {
      const d = new Date(evt.eventDate);
      const isPast = d.getTime() < Date.now();
      const dateStr = d.toLocaleDateString('en-US', {
        timeZone: 'Asia/Manila',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
      const timeStr = d.toLocaleTimeString('en-US', {
        timeZone: 'Asia/Manila',
        hour: '2-digit',
        minute: '2-digit',
      });

      return {
        id: evt.id,
        title: evt.title,
        date: dateStr,
        rawDate: getPhNowParts(d).dateStr,
        time: timeStr || '09:00 AM - 04:00 PM',
        location: evt.location,
        category: evt.category || 'General Assembly',
        attendees: '150+ Expected',
        status: isPast ? 'COMPLETED' : 'SCHEDULED',
        desc: evt.description,
        imageUrl: evt.imageUrl,
        isFeatured: evt.isFeatured,
      };
    });

    return NextResponse.json({ success: true, events: formatted });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch events';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/admin/events - Create new event
export async function POST(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || !isAdminUser(sessionUser.role)) {
      return NextResponse.json(
        { error: 'Unauthorized: Administrative access required.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { title, date, time, location, category, description } = body;

    if (!title || !location) {
      return NextResponse.json(
        { error: 'Title and location are required.' },
        { status: 400 }
      );
    }

    const eventDate = date ? new Date(date) : new Date();

    const newEvt = await prisma.event.create({
      data: {
        title: title.trim(),
        category: category || 'Community Activity',
        description: description ? description.trim() : `Community program: ${title.trim()}`,
        location: location.trim(),
        eventDate,
        imageUrl: '/images/barangay-onse-seal.png',
        isFeatured: false,
      },
    });

    const d = new Date(newEvt.eventDate);
    const dateStr = d.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });

    await createNotification({
      title: `New Barangay Event: ${newEvt.title}`,
      description: `${dateStr} at ${newEvt.location} (${newEvt.category}).`,
      type: 'event',
      targetRole: 'all',
      href: '/events',
    });

    return NextResponse.json({
      success: true,
      event: {
        id: newEvt.id,
        title: newEvt.title,
        date: dateStr,
        rawDate: newEvt.eventDate.toISOString().slice(0, 10),
        time: time || '09:00 AM - 12:00 PM',
        location: newEvt.location,
        category: newEvt.category,
        attendees: '0 Registered',
        status: 'SCHEDULED',
        desc: newEvt.description,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to create event';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
