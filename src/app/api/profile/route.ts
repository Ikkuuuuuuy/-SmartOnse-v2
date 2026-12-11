import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { formatMobileNoHyphens, isValidPhilippineMobile } from '@/lib/phone';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const PH_MOBILE_REGEX = /^(09\d{9}|\+639\d{9})$/;
const MAX_AVATAR_URL_LENGTH = 700_000;

const profileSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  address: true,
  emergencyContact: true,
  avatarUrl: true,
  role: true,
  isVerified: true,
  createdAt: true,
  inhabitant: {
    select: {
      rbiNumber: true,
      birthDate: true,
      sex: true,
      civilStatus: true,
      precinct: true,
      yearsOfResidency: true,
      householdRole: true,
      isRegisteredVoter: true,
      isPwd: true,
      isSeniorCitizen: true,
      is4psBeneficiary: true,
      isSoloParent: true,
      status: true,
    },
  },
  consentRecords: {
    take: 1,
    orderBy: { createdAt: 'desc' as const },
    select: {
      consentType: true,
      granted: true,
      createdAt: true,
    },
  },
};

function isValidAvatarUrl(value: string): boolean {
  return (
    value.length <= MAX_AVATAR_URL_LENGTH &&
    (value.startsWith('data:image/') || value.startsWith('/') || value.startsWith('https://'))
  );
}

// GET /api/profile - Fetch live authenticated user profile, RBI link & consent status
export async function GET() {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: 'Unauthorized: Please sign in.' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: profileSelect,
    });

    if (!user) {
      return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    }

    return NextResponse.json(
      { success: true, user },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH /api/profile - Update editable profile fields (legal name is locked server-side)
export async function PATCH(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: 'Unauthorized: Please sign in.' }, { status: 401 });
    }

    const body = await req.json();
    const { phone, address, emergencyContact, avatarUrl } = body as {
      phone?: string | null;
      address?: string | null;
      emergencyContact?: string | null;
      avatarUrl?: string | null;
    };

    const updateData: {
      phone?: string | null;
      address?: string | null;
      emergencyContact?: string | null;
      avatarUrl?: string | null;
    } = {};
    const changedFields: string[] = [];

    if (phone !== undefined) {
      const cleanPhone = formatMobileNoHyphens(typeof phone === 'string' ? phone : '');
      if (cleanPhone.length > 0) {
        if (!isValidPhilippineMobile(cleanPhone)) {
          return NextResponse.json(
            { error: 'Please enter a valid Philippine mobile number (e.g., 09171234567 or +63 9171234567).' },
            { status: 400 }
          );
        }
        updateData.phone = cleanPhone;
      } else {
        updateData.phone = null;
      }
      changedFields.push('phone');
    }

    if (address !== undefined) {
      const trimmedAddress = typeof address === 'string' ? address.trim() : '';
      updateData.address = trimmedAddress.length > 0 ? trimmedAddress : null;
      changedFields.push('address');
    }

    if (emergencyContact !== undefined) {
      const trimmedEmergency = typeof emergencyContact === 'string' ? emergencyContact.trim() : '';
      updateData.emergencyContact = trimmedEmergency.length > 0 ? trimmedEmergency : null;
      changedFields.push('emergencyContact');
    }

    if (avatarUrl !== undefined) {
      if (avatarUrl === null || avatarUrl === '') {
        updateData.avatarUrl = null;
      } else if (typeof avatarUrl === 'string' && isValidAvatarUrl(avatarUrl.trim())) {
        updateData.avatarUrl = avatarUrl.trim();
      } else {
        return NextResponse.json(
          { error: 'Invalid or oversized profile photo (maximum 500KB image supported).' },
          { status: 400 }
        );
      }
      changedFields.push('avatarUrl');
    }

    if (changedFields.length === 0) {
      return NextResponse.json({ error: 'No editable profile fields were provided.' }, { status: 400 });
    }

    const updatedUser = await prisma.user.update({
      where: { id: sessionUser.id },
      data: updateData,
      select: profileSelect,
    });

    const forwardedFor = req.headers.get('x-forwarded-for');
    const clientIp = forwardedFor ? forwardedFor.split(',')[0].trim() : null;

    await prisma.auditLog.create({
      data: {
        action: 'PROFILE_UPDATED',
        details: `Updated profile fields: ${changedFields.join(', ')}`,
        actor: sessionUser.name || sessionUser.email || sessionUser.id,
        ip: clientIp,
      },
    });

    return NextResponse.json({
      success: true,
      user: updatedUser,
      message: 'Profile updated successfully!',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
