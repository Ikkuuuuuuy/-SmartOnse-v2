import { NextResponse } from 'next/server';
import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { normalizeRole } from '@/lib/rbac';
import { comparePassword, createSessionToken, createMfaToken, createTrustedDeviceToken, isTrustedDevice, hashPassword, SESSION_COOKIE_NAME, DEVICE_COOKIE_NAME } from '@/lib/auth';
import { sendOtpEmail } from '@/lib/email';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { formatMobileNoHyphens } from '@/lib/phone';

const ROLE_DESTINATIONS: Record<string, string> = {
  super_admin: '/admin',
  barangay_captain: '/admin',
  barangay_councilor: '/admin/events',
  sk_chairperson: '/sk-programs',
  sk_councilor: '/sk-programs',
  staff: '/admin/requests',
  resident: '/portal/request',
};

const ROLE_TITLES: Record<string, string> = {
  super_admin: 'Super Admin',
  barangay_captain: 'Barangay Captain',
  barangay_councilor: 'Barangay Kagawad',
  sk_chairperson: 'SK Chairperson',
  sk_councilor: 'SK Kagawad',
  staff: 'Desk Staff',
  resident: 'Verified Resident',
};

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);

    // Apply Rate Limiting: Max 5 attempts per 60 seconds per IP
    const rateLimit = checkRateLimit(`login:${ip}`, { limit: 5, windowMs: 60 * 1000 });
    if (!rateLimit.success) {
      await prisma.auditLog.create({
        data: {
          action: 'LOGIN_RATE_LIMITED',
          actor: 'Unknown / Suspicious IP',
          details: `Excessive login attempts blocked by rate limiter.`,
          ip,
        },
      });

      return NextResponse.json(
        { error: 'Too many login attempts. Please wait 1 minute before trying again.' },
        {
          status: 429,
          headers: {
            'Retry-After': '60',
            'X-RateLimit-Limit': '5',
            'X-RateLimit-Remaining': '0',
          },
        }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { email, identifier, loginId, phone, password, trustDevice = true } = body;
    const rawIdentifier = (identifier || email || loginId || phone || '').trim();

    if (!rawIdentifier || !password || typeof rawIdentifier !== 'string' || typeof password !== 'string') {
      return NextResponse.json(
        { error: 'Valid mobile number or email address, and password are required.' },
        { status: 400 }
      );
    }

    if (rawIdentifier.length > 255 || password.length > 255) {
      return NextResponse.json(
        { error: 'Input exceeds maximum allowed length.' },
        { status: 400 }
      );
    }

    const cleanEmail = rawIdentifier.toLowerCase();
    const phoneDigits = rawIdentifier.replace(/\D/g, '');
    const phoneSearchList = [
      rawIdentifier,
      phoneDigits,
      phoneDigits.length === 11 ? `${phoneDigits.slice(0, 4)}-${phoneDigits.slice(4, 7)}-${phoneDigits.slice(7)}` : '',
      phoneDigits.length === 10 && phoneDigits.startsWith('9') ? `0${phoneDigits}` : '',
      phoneDigits.length === 12 && phoneDigits.startsWith('639') ? `0${phoneDigits.slice(2)}` : '',
    ].filter(Boolean);

    // Support signing in via either Email OR Mobile Phone
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: cleanEmail },
          { phone: { in: phoneSearchList } },
        ],
      },
    });

    if (!user || !user.password) {
      return NextResponse.json(
        { error: 'Invalid mobile number/email or password.' },
        { status: 401 }
      );
    }

    const isMatch = await comparePassword(password, user.password);
    if (!isMatch) {
      const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
      await prisma.auditLog.create({
        data: {
          action: 'LOGIN_FAILED',
          actor: user.email || user.phone || rawIdentifier,
          details: 'Failed login attempt: incorrect password.',
          ip,
        },
      });

      return NextResponse.json(
        { error: 'Invalid mobile number/email or password.' },
        { status: 401 }
      );
    }

    // Auto-upgrade legacy plaintext password to secure bcrypt hash if needed
    if (!user.password.startsWith('$2a$') && !user.password.startsWith('$2b$')) {
      const newHash = await hashPassword(password);
      await prisma.user.update({
        where: { id: user.id },
        data: { password: newHash },
      });
    }

    // Allow unverified residents to log in and browse the portal immediately
    // (Document requests remain restricted until admin verification)
    const isUserVerified = Boolean(user.isVerified);

    // Adaptive Security (New Device Detection) & Two-Factor Authentication
    const cookieHeader = req.headers.get('cookie') || '';
    const deviceCookie = cookieHeader
      .split(';')
      .find((c) => c.trim().startsWith(`${DEVICE_COOKIE_NAME}=`))
      ?.split('=')[1]?.trim();

    const isRecognized = await isTrustedDevice(deviceCookie, user.id);
    const isNewDevice = !isRecognized;

    // Challenge with Email OTP if 2FA is explicitly enabled OR if login is from a new/unrecognized device (and user has email configured)
    if ((user.mfaEnabled || isNewDevice) && user.email) {
      const otp = crypto.randomInt(100000, 999999).toString();
      const mfaOtpExpiry = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

      await prisma.user.update({
        where: { id: user.id },
        data: { mfaOtp: otp, mfaOtpExpiry },
      });

      const purpose = isNewDevice && !user.mfaEnabled
        ? 'New Device Sign-In Security Verification'
        : 'Two-Factor Authentication Login';

      await sendOtpEmail({
        to: user.email,
        name: user.name,
        otp,
        purpose,
      });

      const mfaToken = await createMfaToken(user.id, user.email);

      const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
      await prisma.auditLog.create({
        data: {
          action: isNewDevice ? 'NEW_DEVICE_OTP_ISSUED' : 'MFA_CHALLENGE_ISSUED',
          actor: `${user.name} (${user.email})`,
          details: isNewDevice
            ? `New unrecognized device detected. 6-digit OTP verification code dispatched to email.`
            : `2FA verification code dispatched to email address.`,
          ip,
        },
      });

      return NextResponse.json({
        success: true,
        mfaRequired: true,
        mfaToken,
        email: user.email,
        isNewDevice,
        message: isNewDevice
          ? 'New device detected. A 6-digit verification code has been dispatched to your registered email.'
          : 'A 6-digit verification code has been sent to your registered email address.',
      });
    }

    const role = normalizeRole(user.role);
    const destination = ROLE_DESTINATIONS[role] || '/portal/request';
    const roleTitle = ROLE_TITLES[role] || 'Citizen';
    const userIdentifier = user.email || user.phone || 'Resident';

    const cleanUserPhone = formatMobileNoHyphens(user.phone) || undefined;

    const sessionPayload = {
      id: user.id,
      name: user.name,
      email: userIdentifier,
      phone: cleanUserPhone,
      role,
      roleTitle,
      destination: isUserVerified ? destination : '/',
      isVerified: isUserVerified,
    };

    const token = await createSessionToken(sessionPayload);

    const response = NextResponse.json({
      success: true,
      user: {
        ...sessionPayload,
        isVerified: isUserVerified,
        avatarUrl: user.avatarUrl || null,
        phone: cleanUserPhone || null,
        address: user.address || null,
      },
    });

    // Set secure httpOnly session cookie
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    // Refresh trusted device token (60 days) if enabled
    if (trustDevice) {
      const deviceToken = await createTrustedDeviceToken(user.id);
      response.cookies.set(DEVICE_COOKIE_NAME, deviceToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 60, // 60 days
      });
    }

    // Write real Audit Log for successful authentication
    await prisma.auditLog.create({
      data: {
        action: 'USER_LOGIN',
        actor: `${user.name} (${userIdentifier})`,
        details: `Citizen signed in successfully with role "${roleTitle}".`,
        ip,
      },
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
