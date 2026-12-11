import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { canAccessModule, getModuleKeyForPath, isAdminUser, normalizeRole, ROLES } from '@/lib/rbac';
import { formatRelativePhTimestamp, createNotification } from '@/lib/notifications';

export const dynamic = 'force-dynamic';

function canViewNotificationHref(role: string, href?: string | null): boolean {
  if (!href || !href.startsWith('/admin')) return true;
  if (!isAdminUser(role)) return false;
  const moduleKey = getModuleKeyForPath(href);
  return !moduleKey || canAccessModule(role, moduleKey);
}

function buildNotificationWhere(sessionUser: { id: string; role: string }) {
  const canonical = normalizeRole(sessionUser.role);
  const roleLower = sessionUser.role.toLowerCase();

  if (canonical === ROLES.STAFF) {
    return {
      OR: [
        { targetUserId: sessionUser.id },
        { targetUserId: null, targetRole: { in: ['all', 'staff'] } },
        { targetUserId: null, targetRole: 'admin', type: 'request' },
      ],
    };
  }

  if (canonical === ROLES.SUPER_ADMIN || canonical === ROLES.BARANGAY_CAPTAIN) {
    return {
      OR: [
        { targetUserId: sessionUser.id },
        {
          targetUserId: null,
          targetRole: { in: ['all', 'admin', roleLower] },
          type: { not: 'request' },
        },
      ],
    };
  }

  if (canonical === ROLES.BARANGAY_COUNCILOR) {
    return {
      OR: [
        { targetUserId: sessionUser.id },
        {
          targetUserId: null,
          targetRole: { in: ['all', 'kagawad', 'barangay_councilor'] },
          type: { not: 'request' },
        },
      ],
    };
  }

  if (canonical === ROLES.SK_CHAIRPERSON || canonical === ROLES.SK_COUNCILOR) {
    return {
      OR: [
        { targetUserId: sessionUser.id },
        {
          targetUserId: null,
          targetRole: { in: ['all', 'sk', roleLower] },
          type: { not: 'request' },
        },
      ],
    };
  }

  return {
    OR: [
      { targetUserId: sessionUser.id },
      {
        targetUserId: null,
        targetRole: { in: ['all', 'resident'] },
        type: { not: 'request' },
      },
    ],
  };
}

// GET /api/notifications - Fetch real-time notifications for the logged-in user
export async function GET() {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ notifications: [], unreadCount: 0 });
    }

    const where = buildNotificationWhere(sessionUser);
    const items = await prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    const formatted = items
      .filter((n) => canViewNotificationHref(sessionUser.role, n.href))
      .map((n) => ({
        id: n.id,
        title: n.title,
        description: n.description,
        timestamp: formatRelativePhTimestamp(n.createdAt),
        createdAt: n.createdAt.toISOString(),
        type: n.type,
        targetRole: n.targetRole,
        targetUserId: n.targetUserId,
        href: n.href || undefined,
        read: n.read,
      }));

    return NextResponse.json({
      notifications: formatted,
      unreadCount: formatted.filter((n) => !n.read).length,
    });
  } catch (err) {
    console.error('[GET /api/notifications Error]:', err);
    return NextResponse.json({ notifications: [], unreadCount: 0 });
  }
}

// POST /api/notifications - Create a notification (for authenticated actions)
export async function POST(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { title, description, type, targetRole, targetUserId, href } = body;
    if (!title || !description) {
      return NextResponse.json({ error: 'Title and description are required' }, { status: 400 });
    }

    const resolvedTargetRole = targetRole || (isAdminUser(sessionUser.role) ? 'admin' : 'resident');
    const isBroadcastTarget = ['all', 'admin', 'staff', 'kagawad', 'sk'].includes(resolvedTargetRole);
    const resolvedTargetUserId =
      targetUserId !== undefined
        ? targetUserId
        : isBroadcastTarget
        ? null
        : sessionUser.id;

    const created = await createNotification({
      title,
      description,
      type: type || 'system',
      targetRole: resolvedTargetRole,
      targetUserId: resolvedTargetUserId,
      href,
    });

    return NextResponse.json({ success: true, notification: created });
  } catch (err) {
    console.error('[POST /api/notifications Error]:', err);
    return NextResponse.json({ error: 'Failed to create notification' }, { status: 500 });
  }
}

// PATCH /api/notifications - Mark one or all notifications as read
export async function PATCH(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { id, markAll } = body;
    const scopeWhere = buildNotificationWhere(sessionUser);

    if (markAll) {
      await prisma.notification.updateMany({
        where: { AND: [scopeWhere, { read: false }] },
        data: { read: true },
      });
    } else if (id) {
      await prisma.notification.updateMany({
        where: { AND: [scopeWhere, { id }] },
        data: { read: true },
      });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[PATCH /api/notifications Error]:', err);
    return NextResponse.json({ error: 'Failed to update notifications' }, { status: 500 });
  }
}

// DELETE /api/notifications - Delete one or clear all notifications in user scope
export async function DELETE(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const clearAll = searchParams.get('clearAll') === 'true';
    const scopeWhere = buildNotificationWhere(sessionUser);

    if (clearAll) {
      await prisma.notification.deleteMany({ where: scopeWhere });
    } else if (id) {
      await prisma.notification.deleteMany({
        where: { AND: [scopeWhere, { id }] },
      });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[DELETE /api/notifications Error]:', err);
    return NextResponse.json({ error: 'Failed to delete notification' }, { status: 500 });
  }
}
