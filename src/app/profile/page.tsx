'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { formatMobileNoHyphens, sanitizeMobileInput, isValidPhilippineMobile } from '@/lib/phone';
import {
  User,
  ShieldCheck,
  KeyRound,
  FileText,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Download,
  Camera,
  Trash2,
  Loader2,
  Clock,
  ExternalLink,
} from 'lucide-react';

interface InhabitantRecord {
  rbiNumber: string;
  birthDate: string;
  sex: string;
  civilStatus: string;
  precinct: string | null;
  yearsOfResidency: number;
  householdRole: string;
  isRegisteredVoter: boolean;
  isPwd: boolean;
  isSeniorCitizen: boolean;
  is4psBeneficiary: boolean;
  isSoloParent: boolean;
  status: string;
}

interface ConsentSummary {
  consentType: string;
  granted: boolean;
  createdAt: string;
}

interface DocumentRequestRow {
  trackingNumber: string;
  documentType: string;
  createdAt: string;
  fee: number;
  status: string;
  remarks?: string | null;
}

interface ProfileFormState {
  phone_number: string;
  street: string;
  emergency_contact: string;
}

const PH_MOBILE_REGEX = /^(09\d{9}|\+639\d{9})$/;
const MAX_AVATAR_BYTES = 500 * 1024;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BO';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProfilePage() {
  const router = useRouter();
  const { user, isLoading, updateUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<'profile' | 'kyc' | 'security' | 'requests'>('profile');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [formData, setFormData] = useState<ProfileFormState>({
    phone_number: '',
    street: '',
    emergency_contact: '',
  });
  const [initialFormData, setInitialFormData] = useState<ProfileFormState>({
    phone_number: '',
    street: '',
    emergency_contact: '',
  });
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);

  const [profileMeta, setProfileMeta] = useState<{
    isVerified: boolean;
    createdAt: string | null;
    avatarUrl: string | null;
    inhabitant: InhabitantRecord | null;
    latestConsent: ConsentSummary | null;
  }>({
    isVerified: false,
    createdAt: null,
    avatarUrl: null,
    inhabitant: null,
    latestConsent: null,
  });

  // 2FA Security State
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [show2FASetup, setShow2FASetup] = useState(false);
  const [verify2FACode, setVerify2FACode] = useState('');
  const [loading2FA, setLoading2FA] = useState(false);

  // Password State
  const [passwords, setPasswords] = useState({
    current_password: '',
    password: '',
    password_confirmation: '',
  });
  const [showPassword, setShowPassword] = useState(false);

  // Document Requests State (no hardcoded mock entries)
  const [myRequests, setMyRequests] = useState<DocumentRequestRow[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  useEffect(() => {
    fetch('/api/profile/2fa')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setTwoFactorEnabled(Boolean(data.mfaEnabled));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    const loadProfile = async () => {
      try {
        const res = await fetch('/api/profile', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok || !data.success || !data.user || cancelled) return;

        const dbUser = data.user;
        const loadedForm: ProfileFormState = {
          phone_number: formatMobileNoHyphens(dbUser.phone),
          street: dbUser.address || '',
          emergency_contact: dbUser.emergencyContact || '',
        };

        setFormData(loadedForm);
        setInitialFormData(loadedForm);
        setProfileMeta({
          isVerified: Boolean(dbUser.isVerified),
          createdAt: dbUser.createdAt || null,
          avatarUrl: dbUser.avatarUrl || null,
          inhabitant: dbUser.inhabitant || null,
          latestConsent:
            Array.isArray(dbUser.consentRecords) && dbUser.consentRecords.length > 0
              ? dbUser.consentRecords[0]
              : null,
        });

        updateUser({
          name: dbUser.name,
          phone: dbUser.phone || undefined,
          address: dbUser.address || undefined,
          emergencyContact: dbUser.emergencyContact || undefined,
          avatarUrl: dbUser.avatarUrl || undefined,
          isVerified: Boolean(dbUser.isVerified),
        });
      } catch {
        // Fallback to cached context values if offline
      }
    };

    const loadRequests = async () => {
      setLoadingRequests(true);
      try {
        const res = await fetch(`/api/documents?userId=${encodeURIComponent(user.id)}`);
        const data = await res.json();
        if (!cancelled && data.success && Array.isArray(data.requests)) {
          setMyRequests(data.requests);
        }
      } catch {
        // Ignore transient network error
      } finally {
        if (!cancelled) setLoadingRequests(false);
      }
    };

    loadProfile();
    loadRequests();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (user && !initialFormData.phone_number && !initialFormData.street && !initialFormData.emergency_contact) {
      const fallback: ProfileFormState = {
        phone_number: formatMobileNoHyphens(user.phone),
        street: user.address || '',
        emergency_contact: user.emergencyContact || '',
      };
      setFormData(fallback);
      setInitialFormData(fallback);
      setProfileMeta((prev) => ({
        ...prev,
        isVerified: prev.isVerified || Boolean(user.isVerified),
        avatarUrl: prev.avatarUrl || user.avatarUrl || null,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login?redirect=/profile');
    }
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen bg-[#FDF8F6] dark:bg-[#070D18] text-slate-900 dark:text-slate-100 pt-40 pb-20 flex flex-col items-center justify-center font-sans transition-colors duration-200">
        <div className="w-14 h-14 rounded-2xl bg-[#9C2007] text-white flex items-center justify-center font-black text-xl animate-pulse shadow-lg">
          O
        </div>
        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-4 uppercase tracking-widest">
          Securing Session &bull; Redirecting to Login...
        </p>
      </div>
    );
  }

  const isDirty =
    formData.phone_number !== initialFormData.phone_number ||
    formData.street !== initialFormData.street ||
    formData.emergency_contact !== initialFormData.emergency_contact;

  const roleDisplay = user.roleTitle || user.role.replace(/_/g, ' ').toUpperCase();

  const showToast = (type: 'success' | 'error', msg: string) => {
    if (type === 'success') {
      setErrorMsg(null);
      setSuccessMsg(msg);
      setTimeout(() => setSuccessMsg(null), 4000);
    } else {
      setSuccessMsg(null);
      setErrorMsg(msg);
      setTimeout(() => setErrorMsg(null), 5000);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDirty || isSavingProfile) return;

    const cleanPhone = formatMobileNoHyphens(formData.phone_number);
    if (cleanPhone.length > 0 && !isValidPhilippineMobile(cleanPhone)) {
      showToast('error', 'Please enter a valid Philippine mobile number (e.g., 09171234567 or +63 9171234567).');
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          address: formData.street.trim(),
          emergencyContact: formData.emergency_contact.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update profile');
      }

      const savedForm: ProfileFormState = {
        phone_number: formatMobileNoHyphens(data.user?.phone),
        street: data.user?.address || '',
        emergency_contact: data.user?.emergencyContact || '',
      };

      setFormData(savedForm);
      setInitialFormData(savedForm);
      updateUser({
        phone: data.user?.phone || undefined,
        address: data.user?.address || undefined,
        emergencyContact: data.user?.emergencyContact || undefined,
      });
      showToast('success', 'Profile information updated and saved in the database successfully.');
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    if (!file.type.startsWith('image/')) {
      showToast('error', 'Please select a valid image file (PNG, JPG, or WebP).');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      showToast('error', 'Profile photo must be 500 KB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;

      setIsSavingAvatar(true);
      try {
        const res = await fetch('/api/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ avatarUrl: dataUrl }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to upload photo');
        }
        const savedAvatar = data.user?.avatarUrl || dataUrl;
        setProfileMeta((prev) => ({ ...prev, avatarUrl: savedAvatar }));
        updateUser({ avatarUrl: savedAvatar });
        showToast('success', 'Profile photo updated.');
      } catch (err: unknown) {
        showToast('error', err instanceof Error ? err.message : 'Failed to upload profile photo.');
      } finally {
        setIsSavingAvatar(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = async () => {
    if (!profileMeta.avatarUrl || isSavingAvatar) return;
    setIsSavingAvatar(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatarUrl: null }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to remove photo');
      }
      setProfileMeta((prev) => ({ ...prev, avatarUrl: null }));
      updateUser({ avatarUrl: undefined });
      showToast('success', 'Profile photo removed.');
    } catch (err: unknown) {
      showToast('error', err instanceof Error ? err.message : 'Failed to remove profile photo.');
    } finally {
      setIsSavingAvatar(false);
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (passwords.password !== passwords.password_confirmation) {
      setErrorMsg('New password and confirmation do not match.');
      return;
    }
    if (passwords.password.length < 8) {
      setErrorMsg('New password must be at least 8 characters long.');
      return;
    }

    try {
      const res = await fetch('/api/profile/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: passwords.current_password,
          newPassword: passwords.password,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || 'Failed to update password.');
        return;
      }

      setSuccessMsg('Your account password has been updated securely.');
      setPasswords({ current_password: '', password: '', password_confirmation: '' });
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch {
      setErrorMsg('Network error. Failed to update password.');
    }
  };

  const handleToggle2FA = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (twoFactorEnabled) {
      setLoading2FA(true);
      try {
        const res = await fetch('/api/profile/2fa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'DISABLE' }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setTwoFactorEnabled(false);
          setShow2FASetup(false);
          setSuccessMsg('Two-Factor Authentication has been disabled.');
          setTimeout(() => setSuccessMsg(null), 3000);
        } else {
          setErrorMsg(data.error || 'Failed to disable 2FA.');
        }
      } catch {
        setErrorMsg('Network error while disabling 2FA.');
      } finally {
        setLoading2FA(false);
      }
    } else {
      setLoading2FA(true);
      try {
        const res = await fetch('/api/profile/2fa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'REQUEST_ENABLE' }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setShow2FASetup(true);
          setSuccessMsg('A 6-digit verification code has been dispatched to your email.');
          setTimeout(() => setSuccessMsg(null), 4000);
        } else {
          setErrorMsg(data.error || 'Failed to initialize 2FA activation.');
        }
      } catch {
        setErrorMsg('Network error while requesting 2FA code.');
      } finally {
        setLoading2FA(false);
      }
    }
  };

  const handleConfirm2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (verify2FACode.trim().length !== 6) {
      setErrorMsg('Please enter the full 6-digit verification code.');
      return;
    }

    setLoading2FA(true);
    try {
      const res = await fetch('/api/profile/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CONFIRM_ENABLE', otp: verify2FACode.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTwoFactorEnabled(true);
        setShow2FASetup(false);
        setVerify2FACode('');
        setSuccessMsg('Two-Factor Authentication (Email OTP) is now successfully activated on your account!');
        setTimeout(() => setSuccessMsg(null), 4000);
      } else {
        setErrorMsg(data.error || 'Invalid verification code.');
      }
    } catch {
      setErrorMsg('Network error while confirming 2FA.');
    } finally {
      setLoading2FA(false);
    }
  };

  const inhabitant = profileMeta.inhabitant;
  const rbiBadges = inhabitant
    ? [
        inhabitant.isRegisteredVoter && 'Registered Voter',
        inhabitant.isSeniorCitizen && 'Senior Citizen',
        inhabitant.isPwd && 'PWD',
        inhabitant.isSoloParent && 'Solo Parent',
        inhabitant.is4psBeneficiary && '4Ps Beneficiary',
      ].filter((label): label is string => Boolean(label))
    : [];

  return (
    <div className="min-h-screen bg-[#FDF8F6] dark:bg-[#070D18] text-slate-900 dark:text-slate-100 pt-32 md:pt-40 pb-24 px-4 sm:px-6 lg:px-10 font-sans transition-colors duration-200">
      <div className="mx-auto max-w-5xl space-y-8">

        {/* Header Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full border border-slate-300 dark:border-blue-900/60 bg-white dark:bg-[#0E1B33] px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300 transition hover:border-[#9C2007]/40 hover:text-[#9C2007] dark:hover:text-rose-400 shadow-xs mb-3"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </Link>
            <p className="text-xs font-black uppercase tracking-[0.26em] text-[#9C2007] dark:text-rose-400">Account Center</p>
            <h1 className="mt-1 text-3xl md:text-5xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
              Account &amp; Profile Settings
            </h1>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap gap-2.5 border-b border-slate-200 dark:border-blue-900/40 pb-3.5">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-[#9C2007] text-white shadow-md shadow-red-900/20'
                : 'bg-white dark:bg-[#0E1B33] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-blue-900/40'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Personal Info</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('kyc')}
            className={`inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition cursor-pointer ${
              activeTab === 'kyc'
                ? 'bg-[#9C2007] text-white shadow-md shadow-red-900/20'
                : 'bg-white dark:bg-[#0E1B33] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-blue-900/40'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Identity Verification (KYC)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition cursor-pointer ${
              activeTab === 'security'
                ? 'bg-[#9C2007] text-white shadow-md shadow-red-900/20'
                : 'bg-white dark:bg-[#0E1B33] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-blue-900/40'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Security &amp; 2FA</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-[#9C2007] text-white shadow-md shadow-red-900/20'
                : 'bg-white dark:bg-[#0E1B33] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-blue-900/40'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Application History</span>
          </button>
        </div>

        {/* Toast Alerts */}
        {successMsg && (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-5 py-4 text-sm font-semibold text-emerald-800 dark:text-emerald-300 shadow-xs flex items-center gap-2.5 animate-in fade-in">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-5 py-4 text-sm font-semibold text-rose-800 dark:text-rose-300 shadow-xs flex items-center gap-2.5 animate-in fade-in">
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* TAB 1: PERSONAL INFO */}
        {activeTab === 'profile' && (
          <div className="space-y-6">
            <div className="rounded-3xl border border-slate-200/80 dark:border-blue-900/50 bg-white dark:bg-[#0E1B33] p-6 sm:p-10 shadow-xs space-y-7 transition-colors">
              {/* Avatar & Account Header Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-slate-100 dark:border-blue-900/40">
                <div className="flex items-center gap-4">
                  <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-gradient-to-br from-[#9C2007] to-rose-700 text-white flex items-center justify-center font-black text-xl sm:text-2xl shadow-md shrink-0 border-2 border-white dark:border-blue-900/60">
                    {profileMeta.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={profileMeta.avatarUrl} alt={user.name} className="w-full h-full object-cover" />
                    ) : (
                      <span>{getInitials(user.name)}</span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-tight">
                        {user.name}
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          profileMeta.isVerified
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60'
                        }`}
                      >
                        {profileMeta.isVerified ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Verified Account</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            <span>Pending Verification</span>
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                      {roleDisplay}
                      {profileMeta.createdAt && (
                        <span className="text-slate-400 dark:text-slate-500">
                          {' '}
                          &bull; Member since{' '}
                          {new Date(profileMeta.createdAt).toLocaleDateString('en-US', {
                            timeZone: 'Asia/Manila',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isSavingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#152747] hover:bg-slate-200 dark:hover:bg-[#1b325c] border border-slate-200 dark:border-blue-900/50 text-xs font-bold text-slate-800 dark:text-slate-100 transition cursor-pointer disabled:opacity-60"
                  >
                    {isSavingAvatar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                    <span>Upload Photo</span>
                  </button>
                  {profileMeta.avatarUrl && (
                    <button
                      type="button"
                      disabled={isSavingAvatar}
                      onClick={handleRemoveAvatar}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 border border-rose-200 dark:border-rose-900/50 text-xs font-bold text-rose-700 dark:text-rose-300 transition cursor-pointer disabled:opacity-60"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-lg font-black uppercase text-slate-900 dark:text-white">Profile Details</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Update your residential and contact information for official barangay records.
                </p>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-5 text-sm font-medium">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Locked Full Legal Name */}
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-xs">
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                      <span>Full Legal Name</span>
                    </label>
                    <input
                      type="text"
                      value={user.name.replace(/^Hon\.\s+/i, '')}
                      disabled
                      readOnly
                      className="w-full rounded-2xl border border-slate-200 dark:border-blue-900/40 bg-slate-100 dark:bg-[#0B1528] px-4 py-3.5 text-sm font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Verified legal name — contact the Barangay Desk Officer with a valid ID for corrections.
                    </p>
                  </div>

                  {/* Locked Email Address */}
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-xs">
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                      <span>Email Address</span>
                    </label>
                    <input
                      type="email"
                      value={user.email}
                      disabled
                      readOnly
                      className="w-full rounded-2xl border border-slate-200 dark:border-blue-900/40 bg-slate-100 dark:bg-[#0B1528] px-4 py-3.5 text-sm text-slate-600 dark:text-slate-300 cursor-not-allowed font-mono"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Primary login credential (contact desk officer to modify).
                    </p>
                  </div>

                  {/* Editable Mobile Number */}
                  <div className="space-y-1.5">
                    <label className="block font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-xs">
                      Mobile Phone Number
                    </label>
                    <input
                      type="tel"
                      value={formData.phone_number}
                      onChange={(e) => setFormData({ ...formData, phone_number: sanitizeMobileInput(e.target.value) })}
                      required
                      placeholder="09171234567 or +63 9171234567"
                      className="w-full rounded-2xl border border-slate-200 dark:border-blue-900/40 bg-slate-50 dark:bg-[#152747] px-4 py-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-[#9C2007] focus:ring-1 focus:ring-[#9C2007] font-mono"
                    />
                  </div>

                  {/* Balanced Account Role & Status Box */}
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-xs">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Account Role &amp; Status</span>
                    </label>
                    <div className="w-full rounded-2xl border border-slate-200 dark:border-blue-900/40 bg-slate-100 dark:bg-[#0B1528] px-4 py-3.5 text-sm text-slate-700 dark:text-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{roleDisplay}</span>
                      <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
                        {inhabitant?.rbiNumber ? inhabitant.rbiNumber : profileMeta.isVerified ? 'VERIFIED' : 'PENDING'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-xs">
                    Barangay Onse Residential Address
                  </label>
                  <input
                    type="text"
                    value={formData.street}
                    onChange={(e) => setFormData({ ...formData, street: e.target.value })}
                    required
                    placeholder="House No., Street, Brgy Onse, San Juan City"
                    className="w-full rounded-2xl border border-slate-200 dark:border-blue-900/40 bg-slate-50 dark:bg-[#152747] px-4 py-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-[#9C2007] focus:ring-1 focus:ring-[#9C2007]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-xs">
                    Emergency Contact Person &amp; Mobile
                  </label>
                  <input
                    type="text"
                    value={formData.emergency_contact}
                    onChange={(e) => setFormData({ ...formData, emergency_contact: e.target.value })}
                    placeholder="Full Name, Relationship & Mobile Number (e.g., Maria Alba - 09171234567)"
                    className="w-full rounded-2xl border border-slate-200 dark:border-blue-900/40 bg-slate-50 dark:bg-[#152747] px-4 py-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-[#9C2007] focus:ring-1 focus:ring-[#9C2007]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isDirty ? 'You have unsaved changes.' : 'All profile details are up to date.'}
                  </p>
                  <button
                    type="submit"
                    disabled={!isDirty || isSavingProfile}
                    className={`rounded-2xl px-8 py-3.5 text-xs font-black uppercase tracking-wider transition inline-flex items-center gap-2 ${
                      !isDirty || isSavingProfile
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                        : 'bg-[#9C2007] text-white shadow-md shadow-red-900/20 hover:bg-[#8B1A05] cursor-pointer'
                    }`}
                  >
                    {isSavingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{isSavingProfile ? 'Saving...' : 'Save Profile Information'}</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Read-Only RBI Registry Record Card */}
            {inhabitant && (
              <div className="rounded-3xl border border-slate-200/80 dark:border-blue-900/50 bg-white dark:bg-[#0E1B33] p-6 sm:p-8 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-black uppercase text-slate-900 dark:text-white">
                      Registry of Barangay Inhabitants (RBI) Record
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Read-only official census details maintained by the Barangay Secretary (Leila L. Kanseko).
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-[#152747] text-xs font-mono font-bold text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-blue-900/40 self-start sm:self-auto">
                    {inhabitant.rbiNumber}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#152747]/70 border border-slate-200/70 dark:border-blue-900/40">
                    <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Birthdate</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {new Date(inhabitant.birthDate).toLocaleDateString('en-US', {
                        timeZone: 'Asia/Manila',
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#152747]/70 border border-slate-200/70 dark:border-blue-900/40">
                    <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Sex</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{inhabitant.sex}</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#152747]/70 border border-slate-200/70 dark:border-blue-900/40">
                    <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Civil Status</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{inhabitant.civilStatus}</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#152747]/70 border border-slate-200/70 dark:border-blue-900/40">
                    <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Precinct</p>
                    <p className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                      {inhabitant.precinct || 'N/A'}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#152747]/70 border border-slate-200/70 dark:border-blue-900/40">
                    <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Residency</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {inhabitant.yearsOfResidency} {inhabitant.yearsOfResidency === 1 ? 'Year' : 'Years'}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#152747]/70 border border-slate-200/70 dark:border-blue-900/40">
                    <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Household Role</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{inhabitant.householdRole}</p>
                  </div>
                </div>

                {rbiBadges.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {rbiBadges.map((badge) => (
                      <span
                        key={badge}
                        className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50"
                      >
                        {badge}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* RA 10173 Privacy & Record Correction Notice */}
            <div className="rounded-3xl border border-slate-200/80 dark:border-blue-900/50 bg-white dark:bg-[#0E1B33] p-6 sm:p-7 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Data Privacy Act (R.A. 10173) &bull; Record Corrections</span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {profileMeta.latestConsent
                    ? `Consent recorded (${profileMeta.latestConsent.consentType}) on ${new Date(
                        profileMeta.latestConsent.createdAt
                      ).toLocaleDateString('en-US', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' })}. `
                    : ''}
                  Need to update your legal name or RBI civil status? Present a valid government ID at the Barangay Onse Desk Officer window.
                </p>
              </div>
              <Link
                href="/privacy"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-blue-900/50 bg-slate-50 dark:bg-[#152747] text-xs font-bold text-blue-700 dark:text-blue-300 hover:underline shrink-0 self-start sm:self-center"
              >
                <span>Privacy Policy</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}

        {/* TAB 2: KYC IDENTIFICATION */}
        {activeTab === 'kyc' && (
          <div className="rounded-3xl border border-slate-200/80 dark:border-blue-900/50 bg-white dark:bg-[#0E1B33] p-6 sm:p-10 shadow-xs space-y-6 transition-colors">
            <div>
              <h2 className="text-xl font-black uppercase text-slate-900 dark:text-white">Identity Verification (KYC)</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Account verification status and Barangay Onse Registry credential details.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {profileMeta.isVerified ? (
                <div className="p-6 bg-emerald-50/60 dark:bg-emerald-950/30 rounded-2xl border border-emerald-200 dark:border-emerald-800/50 space-y-3">
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-8 h-8 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div>
                      <h3 className="font-black text-base text-slate-900 dark:text-white">Verified Barangay Credential</h3>
                      <p className="text-xs text-emerald-700 dark:text-emerald-400 font-bold">
                        ✓ Verified Account &bull;{' '}
                        {inhabitant?.rbiNumber ? `RBI ${inhabitant.rbiNumber}` : `ID ${user.id.slice(0, 10).toUpperCase()}`}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    Your identity for <strong className="text-slate-900 dark:text-white">{user.name}</strong> has been validated against official Barangay Onse records. You are eligible for expedited document issuance.
                  </p>
                </div>
              ) : (
                <div className="p-6 bg-amber-50/70 dark:bg-amber-950/30 rounded-2xl border border-amber-200 dark:border-amber-800/50 space-y-3">
                  <div className="flex items-center gap-3">
                    <Clock className="w-8 h-8 text-amber-600 dark:text-amber-400 shrink-0" />
                    <div>
                      <h3 className="font-black text-base text-slate-900 dark:text-white">Verification Pending</h3>
                      <p className="text-xs text-amber-700 dark:text-amber-400 font-bold">
                        In-Person ID Check Required
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    Please bring one valid government-issued ID and proof of residency to Barangay Onse Hall (Mon–Fri, 8:00 AM–5:00 PM) so the Desk Officer can verify your account.
                  </p>
                </div>
              )}

              <div className="p-6 bg-slate-50 dark:bg-[#152747] rounded-2xl border border-slate-200/80 dark:border-blue-900/40 space-y-3">
                <div className="flex items-center gap-3">
                  <FileText className="w-8 h-8 text-[#9C2007] dark:text-rose-400 shrink-0" />
                  <div>
                    <h3 className="font-black text-base text-slate-900 dark:text-white">Registered Barangay Address</h3>
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      {profileMeta.isVerified ? '✓ Active Residency Record' : 'Submitted Residency Address'}
                    </p>
                  </div>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Address on file:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formData.street || 'No address recorded yet'}
                  </strong>
                  .
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SECURITY & 2FA */}
        {activeTab === 'security' && (
          <div className="space-y-6">
            {/* Password Update Card */}
            <div className="rounded-3xl border border-slate-200/80 dark:border-blue-900/50 bg-white dark:bg-[#0E1B33] p-6 sm:p-10 shadow-xs space-y-6 transition-colors">
              <div>
                <h2 className="text-xl font-black uppercase text-slate-900 dark:text-white">Change Password</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">Ensure your account uses a strong password with at least 8 characters.</p>
              </div>

              <form onSubmit={handlePasswordUpdate} className="space-y-5 text-sm">
                <div className="space-y-1.5">
                  <label className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-xs">Current Password</label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={passwords.current_password}
                    onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })}
                    required
                    placeholder="••••••••"
                    className="w-full rounded-2xl border border-slate-200 dark:border-blue-900/40 bg-slate-50 dark:bg-[#152747] px-4 py-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-[#9C2007] focus:ring-1 focus:ring-[#9C2007]"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <label className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-xs">New Password</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={passwords.password}
                      onChange={(e) => setPasswords({ ...passwords, password: e.target.value })}
                      required
                      placeholder="••••••••"
                      className="w-full rounded-2xl border border-slate-200 dark:border-blue-900/40 bg-slate-50 dark:bg-[#152747] px-4 py-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-[#9C2007] focus:ring-1 focus:ring-[#9C2007]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-xs">Confirm New Password</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={passwords.password_confirmation}
                      onChange={(e) => setPasswords({ ...passwords, password_confirmation: e.target.value })}
                      required
                      placeholder="••••••••"
                      className="w-full rounded-2xl border border-slate-200 dark:border-blue-900/40 bg-slate-50 dark:bg-[#152747] px-4 py-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-[#9C2007] focus:ring-1 focus:ring-[#9C2007]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    <span>{showPassword ? 'Hide Passwords' : 'Show Passwords'}</span>
                  </button>

                  <button
                    type="submit"
                    className="rounded-2xl bg-[#9C2007] px-8 py-3.5 text-xs font-black uppercase tracking-wider text-white shadow-md hover:bg-[#8B1A05] transition cursor-pointer"
                  >
                    Update Password
                  </button>
                </div>
              </form>
            </div>

            {/* 2FA Toggle Card */}
            <div className="rounded-3xl border border-slate-200/80 dark:border-blue-900/50 bg-white dark:bg-[#0E1B33] p-6 sm:p-10 shadow-xs space-y-6 transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h2 className="text-xl font-black uppercase text-slate-900 dark:text-white">Two-Factor Authentication (2FA)</h2>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                      twoFactorEnabled
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}>
                      {twoFactorEnabled ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Require a 6-digit verification code sent to your registered email address every time you sign in.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleToggle2FA}
                  disabled={loading2FA}
                  className={`px-5 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider transition cursor-pointer disabled:opacity-50 ${
                    twoFactorEnabled
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 hover:bg-rose-200'
                      : 'bg-[#9C2007] text-white hover:bg-[#8B1A05] shadow-md'
                  }`}
                >
                  {loading2FA ? 'Processing...' : twoFactorEnabled ? 'Disable 2FA' : 'Enable 2FA'}
                </button>
              </div>

              {show2FASetup && (
                <div className="p-6 bg-slate-50 dark:bg-[#152747] rounded-2xl border border-slate-200 dark:border-blue-900/40 space-y-4 text-sm animate-in zoom-in-95">
                  <p className="font-bold text-slate-800 dark:text-slate-200">
                    Enter the 6-digit confirmation code dispatched to your registered email to activate 2FA:
                  </p>
                  <form onSubmit={handleConfirm2FA} className="flex flex-col sm:flex-row gap-2 max-w-sm">
                    <input
                      type="text"
                      maxLength={6}
                      value={verify2FACode}
                      onChange={(e) => setVerify2FACode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-blue-900/60 bg-white dark:bg-[#0E1B33] text-slate-900 dark:text-white font-mono text-center text-sm font-bold tracking-widest outline-none focus:ring-1 focus:ring-[#9C2007]"
                    />
                    <button
                      type="submit"
                      disabled={loading2FA || verify2FACode.length !== 6}
                      className="px-5 py-2.5 rounded-xl bg-[#9C2007] text-white font-black text-xs uppercase cursor-pointer disabled:opacity-50"
                    >
                      {loading2FA ? 'Verifying...' : 'Verify & Enable'}
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* RA 10173 Citizen Data Portability & Rights Card */}
            <div className="rounded-3xl border border-slate-200/80 dark:border-blue-900/50 bg-white dark:bg-[#0E1B33] p-6 sm:p-8 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold uppercase tracking-wider border border-emerald-200 dark:border-emerald-800/40">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Republic Act No. 10173 Compliance
                  </div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">
                    Citizen Data Portability &amp; Privacy Rights
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xl leading-relaxed">
                    Under the Philippine Data Privacy Act of 2012, you hold the legal right to access, inspect, and export a complete digital copy of your personal data held in the Barangay Onse civil registry.
                  </p>
                </div>
                <a
                  href="/api/profile/export"
                  download
                  className="px-5 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition cursor-pointer shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Download My Data (JSON)</span>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: APPLICATION HISTORY */}
        {activeTab === 'requests' && (
          <div className="rounded-3xl border border-slate-200/80 dark:border-blue-900/50 bg-white dark:bg-[#0E1B33] p-6 sm:p-10 shadow-xs space-y-6 transition-colors">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-black uppercase text-slate-900 dark:text-white">Your Certificate Applications</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">Track and manage your submitted certificate requests.</p>
              </div>
              <Link
                href="/portal/request"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#9C2007] hover:bg-[#8B1A05] text-white font-black text-xs uppercase tracking-wider shadow-sm transition self-start sm:self-auto"
              >
                <FileText className="w-4 h-4" />
                <span>Request Document</span>
              </Link>
            </div>

            {loadingRequests ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-sm">
                <Loader2 className="w-6 h-6 animate-spin text-[#9C2007]" />
                <span>Loading certificate applications...</span>
              </div>
            ) : myRequests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-blue-900/50 bg-slate-50/70 dark:bg-[#152747]/40 p-10 text-center space-y-3">
                <FileText className="w-10 h-10 text-slate-400 mx-auto" />
                <h3 className="text-base font-black text-slate-900 dark:text-white">No certificate applications yet</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  When you submit a Barangay Clearance, Residency, or Indigency request, its live tracking status will appear here.
                </p>
                <div className="pt-2">
                  <Link
                    href="/portal/request"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#9C2007] hover:bg-[#8B1A05] text-white font-black text-xs uppercase tracking-wider shadow-md transition"
                  >
                    <span>Submit Your First Request</span>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-[#152747] text-slate-500 dark:text-slate-400 uppercase tracking-wider text-xs font-bold border-b border-slate-100 dark:border-blue-900/40">
                    <tr>
                      <th className="py-3 px-4">Tracking Code</th>
                      <th className="py-3 px-4">Certificate Type</th>
                      <th className="py-3 px-4">Date Filed</th>
                      <th className="py-3 px-4">Fee</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-blue-900/40 font-medium text-slate-700 dark:text-slate-200">
                    {myRequests.map((req) => (
                      <tr key={req.trackingNumber} className="hover:bg-slate-50/80 dark:hover:bg-[#152747]/60 transition">
                        <td className="py-3.5 px-4 font-mono font-bold text-[#9C2007] dark:text-rose-400">{req.trackingNumber}</td>
                        <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">{req.documentType}</td>
                        <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                          {new Date(req.createdAt).toLocaleDateString('en-US', {
                            timeZone: 'Asia/Manila',
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3.5 px-4 font-bold">{req.fee === 0 ? 'FREE' : `₱${req.fee.toFixed(2)}`}</td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase whitespace-nowrap ${
                              req.status === 'READY_FOR_PICKUP'
                                ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300'
                                : req.status === 'COMPLETED'
                                ? 'bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300'
                                : req.status === 'PROCESSING'
                                ? 'bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300'
                                : req.status === 'REJECTED'
                                ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-900/40'
                                : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {req.status === 'REJECTED' ? 'REJECTED' : req.status.replace(/_/g, ' ')}
                          </span>
                          {req.status === 'REJECTED' && req.remarks && (
                            <div className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium max-w-[200px] truncate" title={req.remarks}>
                              <span className="font-bold">Reason:</span> &ldquo;{req.remarks}&rdquo;
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <Link href={`/track?trackingNumber=${req.trackingNumber}`} className="text-[#9C2007] dark:text-rose-400 hover:underline font-bold">
                            View &rarr;
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
