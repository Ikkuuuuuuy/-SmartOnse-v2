'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { ArrowRight, ChevronDown, ChevronUp, ShieldCheck, ExternalLink } from 'lucide-react';

export default function PrivacyConsentModal() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [showSummary, setShowSummary] = useState(true);
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    if (user) {
      const consentKey = `smartonse_privacy_consent_${user.id || user.email}`;
      const hasConsented = localStorage.getItem(consentKey);
      if (!hasConsented) {
        setIsOpen(true);
        setAgreed(false);
      } else {
        setIsOpen(false);
      }
    } else {
      setIsOpen(false);
    }
  }, [user]);

  // Do NOT block the user if they are currently viewing the /privacy or /terms page
  if (!isOpen || !user || pathname === '/privacy' || pathname === '/terms') {
    return null;
  }

  const handleConsent = () => {
    if (!agreed) return;
    const consentKey = `smartonse_privacy_consent_${user.id || user.email}`;
    localStorage.setItem(consentKey, JSON.stringify({
      timestamp: new Date().toISOString(),
      user: user.email,
      law: 'R.A. 10173',
      agreed: true,
    }));
    setIsOpen(false);
  };

  const handleDecline = () => {
    logout();
    setIsOpen(false);
  };

  const roleDisplay = user.roleTitle || user.role.toUpperCase();

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-sm font-sans animate-in fade-in duration-150">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-modal-title"
        className="bg-white dark:bg-[#0E1B33] rounded-3xl sm:rounded-[2rem] max-w-xl w-full max-h-[90vh] shadow-2xl border border-slate-200 dark:border-blue-900/60 overflow-hidden relative flex flex-col animate-in zoom-in-95 duration-150 text-slate-800 dark:text-slate-200"
      >

        {/* Civic Navy & Emerald Trust Header (Non-error informational palette) */}
        <div className="bg-gradient-to-r from-slate-900 via-[#0F172A] to-emerald-950 px-6 sm:px-7 py-5 sm:py-6 text-white shadow-sm text-center sm:text-left shrink-0">
          <div className="text-xs font-semibold tracking-widest text-emerald-300 uppercase">
            Republic of the Philippines &bull; R.A. 10173
          </div>
          <h2 id="privacy-modal-title" className="text-xl sm:text-2xl font-extrabold tracking-tight mt-1">
            Data Privacy Advisory &amp; Consent
          </h2>
          <p className="text-sm text-slate-200 font-normal mt-1">
            Barangay Onse Digital E-Governance Website
          </p>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-7 space-y-5 text-sm sm:text-[15px] leading-relaxed overflow-y-auto custom-scrollbar">

          {/* Welcome User Banner (Neutral Blue/Emerald Trust Styling — No Red) */}
          <div className="px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-sm text-slate-800 dark:text-slate-100 flex flex-wrap items-center justify-between gap-2">
            <span>
              Signed in as <strong className="text-slate-900 dark:text-white">{user.name}</strong>{' '}
              (<span className="text-emerald-700 dark:text-emerald-300 font-semibold">{roleDisplay}</span>)
            </span>
            <span className="text-xs font-bold bg-emerald-100 dark:bg-emerald-900/70 text-emerald-900 dark:text-emerald-200 px-2.5 py-1 rounded-full shrink-0">
              R.A. 10173
            </span>
          </div>

          <p className="text-[15px] leading-7 text-slate-700 dark:text-slate-200">
            Barangay Onse protects your personal identity records in accordance with the{' '}
            <strong className="font-semibold text-slate-900 dark:text-white">Data Privacy Act of 2012 (R.A. 10173)</strong>. Your submitted data is securely processed solely for official resident services, clearances, and community welfare.
          </p>

          {/* Expandable "See Summary" Toggle (Neutral Slate/Blue — No Red) */}
          <div className="rounded-2xl border border-slate-200 dark:border-blue-900/50 bg-slate-50 dark:bg-[#152747]/60 overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => setShowSummary(!showSummary)}
              aria-expanded={showSummary}
              className="w-full px-4 py-3.5 flex items-center justify-between text-sm font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1a3158] transition cursor-pointer"
            >
              <span className="flex items-center gap-2 text-blue-800 dark:text-blue-200">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Privacy Summary &amp; Highlights</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-300">
                <span>{showSummary ? 'Hide' : 'Show'}</span>
                {showSummary ? <ChevronUp className="w-4 h-4 text-slate-500 dark:text-slate-300" /> : <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-300" />}
              </span>
            </button>

            {showSummary && (
              <div className="px-4 pb-4 pt-3 border-t border-slate-200 dark:border-blue-900/40 space-y-3 text-sm leading-6 text-slate-700 dark:text-slate-200 animate-in fade-in duration-150">
                <div className="flex items-start gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 mt-2 shrink-0" />
                  <span>
                    <strong className="font-semibold text-slate-900 dark:text-white">1. Data Collected:</strong>{' '}
                    Legal name, address, contact details, and uploaded verification IDs.
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 mt-2 shrink-0" />
                  <span>
                    <strong className="font-semibold text-slate-900 dark:text-white">2. Lawful Purpose:</strong>{' '}
                    Document issuance (Clearance, Residency, Indigency) and community welfare (R.A. 7160).
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 mt-2 shrink-0" />
                  <span>
                    <strong className="font-semibold text-slate-900 dark:text-white">3. Security Vault:</strong>{' '}
                    Encrypted storage with strict role-based access; no commercial third-party sharing.
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 mt-2 shrink-0" />
                  <span>
                    <strong className="font-semibold text-slate-900 dark:text-white">4. Resident Rights:</strong>{' '}
                    Inquire, update, or dispute data anytime via{' '}
                    <code className="font-semibold text-blue-700 dark:text-blue-300">privacy@onse.gov.ph</code>.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Quick link to full policy page */}
          <div className="px-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#152747]/40 border border-slate-200 dark:border-blue-900/40 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-slate-700 dark:text-slate-300 font-medium">View entire legal manual:</span>
            <Link
              href="/privacy"
              className="text-blue-700 dark:text-blue-300 font-semibold hover:underline inline-flex items-center gap-1.5"
            >
              <span>Read Full Privacy Policy</span>
              <ExternalLink className="w-4 h-4" />
            </Link>
          </div>

          {/* Consent Checkbox (Emerald/Slate Trust Styling — No Red) */}
          <div
            className={`p-4 rounded-2xl border transition-colors ${
              agreed
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
                : 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 hover:border-emerald-400'
            }`}
          >
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="w-5 h-5 accent-emerald-600 rounded cursor-pointer shrink-0"
              />
              <span className="text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                I have read and agree to the Data Privacy Terms &amp; Conditions.
              </span>
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 sm:px-7 py-4 bg-slate-50 dark:bg-[#080E1A] border-t border-slate-200 dark:border-blue-900/50 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={handleDecline}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white dark:bg-[#0E1B33] border border-slate-300 dark:border-blue-900/50 hover:bg-slate-100 dark:hover:bg-[#152747] text-slate-700 dark:text-slate-200 font-semibold text-sm transition cursor-pointer"
          >
            Decline
          </button>

          <button
            type="button"
            onClick={handleConsent}
            disabled={!agreed}
            className={`min-h-[44px] px-6 py-2.5 rounded-xl font-bold text-sm transition shadow-sm flex items-center gap-2 ${
              agreed
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-900/20 cursor-pointer'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
            }`}
          >
            <span>Agree &amp; Proceed</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

      </div>
    </div>
  );
}
