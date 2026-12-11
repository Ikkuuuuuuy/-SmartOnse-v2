import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { canAccessModule } from '@/lib/rbac';
import { sendStatusUpdateEmail } from '@/lib/mailer';
import { calculatePickupDeadline } from '@/lib/tracking';
import { formatPhCompactDateTime } from '@/lib/ph-time';
import { createNotification, getStatusNotificationCopy } from '@/lib/notifications';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// GET /api/admin/requests - Fetch all clearance requests from database
export async function GET(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || !canAccessModule(sessionUser.role, 'requests')) {
      return NextResponse.json(
        { error: 'Unauthorized: Administrative access required.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const auditFor = searchParams.get('auditFor');
    if (auditFor) {
      const logs = await prisma.auditLog.findMany({
        where: {
          details: { contains: auditFor },
        },
        orderBy: { timestamp: 'asc' },
        take: 50,
      });

      return NextResponse.json(
        {
          success: true,
          logs: logs.map((l) => ({
            id: l.id,
            action: l.action,
            actor: l.actor,
            details: l.details,
            ip: l.ip || '127.0.0.1',
            timestamp: formatPhCompactDateTime(l.timestamp),
          })),
        },
        { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate' } }
      );
    }

    const statusFilter = searchParams.get('status');
    const sortParam = searchParams.get('sort');
    const sortOrder = sortParam === 'desc' ? 'desc' : 'asc'; // Default: FIFO (First-In, First-Out)

    const whereClause: Record<string, unknown> = {};
    if (statusFilter && statusFilter !== 'ALL') {
      whereClause.status = statusFilter;
    }

    const requests = await prisma.documentRequest.findMany({
      where: whereClause,
      include: {
        documentType: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
          },
        },
      },
      orderBy: {
        createdAt: sortOrder,
      },
    });

    const formattedRequests = requests.map((r) => {
      const dateStr = formatPhCompactDateTime(r.createdAt);
      const finishedDate =
        r.completedAt ||
        r.rejectedAt ||
        (r.status === 'COMPLETED' || r.status === 'REJECTED' ? r.updatedAt : null);

      return {
        id: r.id,
        trackingNumber: r.trackingNumber,
        userId: r.userId,
        fullName: r.fullName,
        documentType: r.documentType.name,
        documentTypeCode: r.documentType.code,
        processingDays: r.documentType.processingDays,
        fee: r.documentType.fee,
        status: r.status,
        purpose: r.purpose,
        address: r.address,
        contactNumber: r.contactNumber,
        email: r.email,
        remarks: r.remarks,
        pickupDate: r.pickupDate ? r.pickupDate.toISOString() : null,
        createdAt: dateStr,
        createdAtIso: r.createdAt.toISOString(),
        processingAt: r.processingAt ? formatPhCompactDateTime(r.processingAt) : null,
        readyAt: r.readyAt ? formatPhCompactDateTime(r.readyAt) : null,
        completedAt: r.completedAt ? formatPhCompactDateTime(r.completedAt) : null,
        rejectedAt: r.rejectedAt ? formatPhCompactDateTime(r.rejectedAt) : null,
        finishedAt: finishedDate ? formatPhCompactDateTime(finishedDate) : null,
      };
    });

    return NextResponse.json(
      {
        success: true,
        requests: formattedRequests,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch admin requests';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH /api/admin/requests - Update request status, remarks, or pickup date
export async function PATCH(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || !canAccessModule(sessionUser.role, 'requests')) {
      return NextResponse.json(
        { error: 'Unauthorized: Administrative access required.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { id, trackingNumber, status, remarks, pickupDate } = body;

    if (!id && !trackingNumber) {
      return NextResponse.json({ error: 'Request id or trackingNumber is required' }, { status: 400 });
    }

    const updateData: Record<string, unknown> = {};
    if (status) {
      updateData.status = status;
      const now = new Date();
      if (status === 'PROCESSING') {
        updateData.processingAt = now;
      } else if (status === 'READY_FOR_PICKUP') {
        updateData.readyAt = now;
        if (!pickupDate) {
          updateData.pickupDate = calculatePickupDeadline(now, 5);
        }
      } else if (status === 'COMPLETED') {
        updateData.completedAt = now;
      } else if (status === 'REJECTED') {
        updateData.rejectedAt = now;
      }
    }
    if (remarks !== undefined) updateData.remarks = remarks;
    if (pickupDate !== undefined) updateData.pickupDate = pickupDate ? new Date(pickupDate) : null;

    let updated;
    if (id) {
      updated = await prisma.documentRequest.update({
        where: { id },
        data: updateData,
        include: { documentType: true, user: true },
      });
    } else {
      updated = await prisma.documentRequest.update({
        where: { trackingNumber },
        data: updateData,
        include: { documentType: true, user: true },
      });
    }

    // Write real Audit Log entry for the action
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
    await prisma.auditLog.create({
      data: {
        action: `REQUEST_STATUS_${updated.status}`,
        actor: `${sessionUser.name} (${sessionUser.role})`,
        details: `Updated request ${updated.trackingNumber} (${updated.documentType.name}) for ${updated.fullName} to status "${updated.status}". Remarks: ${updated.remarks || 'None'}`,
        ip,
      },
    });

    // Create real-time in-app notification for the resident when status changes
    if (status && updated.userId) {
      const notifCopy = getStatusNotificationCopy({
        status: updated.status,
        trackingNumber: updated.trackingNumber,
        documentType: updated.documentType.name,
        remarks: updated.remarks,
      });
      await createNotification({
        title: notifCopy.title,
        description: notifCopy.description,
        type: notifCopy.type,
        targetRole: 'resident',
        targetUserId: updated.userId,
        href: `/track?code=${encodeURIComponent(updated.trackingNumber)}`,
      });
    }

    // Send SMTP status update email to applicant (awaited so serverless runtime completes SMTP before returning)
    const recipientEmail = updated.email || updated.user?.email;
    let emailSent = false;
    if (recipientEmail && status) {
      try {
        const emailResult = await sendStatusUpdateEmail({
          to: recipientEmail,
          recipientName: updated.fullName,
          trackingNumber: updated.trackingNumber,
          documentType: updated.documentType.name,
          status: updated.status,
          remarks: updated.remarks || undefined,
          pickupDate: updated.pickupDate || undefined,
        });
        emailSent = Boolean(emailResult?.realSent);
      } catch (emailErr) {
        console.error('[SMTP Status Update Email Error]:', emailErr);
      }
    }

    return NextResponse.json({
      success: true,
      emailSent,
      request: {
        id: updated.id,
        trackingNumber: updated.trackingNumber,
        fullName: updated.fullName,
        documentType: updated.documentType.name,
        fee: updated.documentType.fee,
        status: updated.status,
        remarks: updated.remarks,
        pickupDate: updated.pickupDate,
        processingAt: updated.processingAt ? formatPhCompactDateTime(updated.processingAt) : null,
        readyAt: updated.readyAt ? formatPhCompactDateTime(updated.readyAt) : null,
        completedAt: updated.completedAt ? formatPhCompactDateTime(updated.completedAt) : null,
        rejectedAt: updated.rejectedAt ? formatPhCompactDateTime(updated.rejectedAt) : null,
        finishedAt: updated.completedAt
          ? formatPhCompactDateTime(updated.completedAt)
          : updated.rejectedAt
          ? formatPhCompactDateTime(updated.rejectedAt)
          : null,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update clearance request';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/admin/requests - Remove clearance request
export async function DELETE(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser || !canAccessModule(sessionUser.role, 'requests')) {
      return NextResponse.json(
        { error: 'Unauthorized: Administrative access required.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Request id is required.' }, { status: 400 });
    }

    const deleted = await prisma.documentRequest.delete({ where: { id } });

    // Write real Audit Log entry for the deletion
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
    await prisma.auditLog.create({
      data: {
        action: 'REQUEST_DELETED',
        actor: `${sessionUser.name} (${sessionUser.role})`,
        details: `Deleted clearance request ${deleted.trackingNumber} (${deleted.fullName})`,
        ip,
      },
    });

    return NextResponse.json({ success: true, message: 'Clearance request removed successfully!' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to delete clearance request';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

