'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { formatPhDateTime } from '@/lib/ph-time';
import { formatMobileNoHyphens } from '@/lib/phone';
import { broadcastDocSync } from '@/lib/realtimeSync';
import { 
  FileText, 
  CheckCircle2, 
  ShieldCheck, 
  ArrowRight, 
  Lock, 
  Plus, 
  Minus, 
  Calculator, 
  Receipt, 
  Clock, 
  Building2, 
  AlertTriangle,
  ExternalLink,
  Printer
} from 'lucide-react';

interface CertificateType {
  code: string;
  name: string;
  fee: string;
  time: string;
  artaClassification?: string;
  description?: string;
}

const getMaxCopiesForDoc = (code: string) => (code === 'FIRST_TIME_JOBSEEKER' ? 1 : 3);

const DOC_TYPES: CertificateType[] = [
  { code: 'BRGY_CLEARANCE', name: 'Barangay Clearance', fee: '₱50.00', time: 'Simple Transaction (1 Working Day)', artaClassification: 'Simple Transaction', description: 'General clearance for employment, postal ID, bank, or NBI application.' },
  { code: 'CERT_RESIDENCY', name: 'Certificate of Residency', fee: '₱30.00', time: 'Simple Transaction (1 Working Day)', artaClassification: 'Simple Transaction', description: 'Official verification that you are a bonafide resident of Barangay Onse.' },
  { code: 'CERT_INDIGENCY', name: 'Certificate of Indigency', fee: 'FREE', time: 'Simple Transaction (1 Working Day)', artaClassification: 'Simple Transaction', description: 'Fee-exempted certificate for hospital financial assistance, DSWD, and scholarships.' },
  { code: 'FIRST_TIME_JOBSEEKER', name: 'First-Time Jobseeker Certificate', fee: 'FREE (R.A. 11261)', time: 'Simple Transaction (1 Working Day)', artaClassification: 'Simple Transaction', description: 'Statutory fee exemption for pre-employment requirements under RA 11261.' },
  { code: 'BUSINESS_CLEARANCE', name: 'Barangay Business Clearance', fee: '₱250.00', time: 'Complex Transaction (2 Working Days)', artaClassification: 'Complex Transaction', description: 'Commercial clearance endorsement for San Juan City Hall business permit.' },
];

const DOC_PURPOSES_MAP: Record<string, string[]> = {
  BRGY_CLEARANCE: [
    'Local Employment',
    'NBI Clearance Application',
    'Police Clearance Application',
    'Postal ID Application',
    'Government ID Application',
    'Bank Account Opening',
    'Bank Loan Application',
    'Passport Application',
    "Driver's License Application (LTO)",
    'Board Examination Requirement',
  ],
  CERT_RESIDENCY: [
    'Bank Account Opening',
    'School Enrollment',
    'School Transfer Application',
    'Scholarship Application',
    'Meralco Electric Connection',
    'Maynilad Water Connection',
    'Voter Registration',
    'Employment Verification',
  ],
  CERT_INDIGENCY: [
    'Medical Assistance',
    'Hospital Bill Assistance (Malasakit Center)',
    'DSWD AICS Financial Assistance',
    'Educational Financial Assistance',
    'Scholarship Application',
    'Burial Assistance',
    'Free Legal Assistance (PAO)',
    'Senior Citizen Financial Assistance',
    'PWD Financial Assistance',
  ],
  FIRST_TIME_JOBSEEKER: [
    'First-Time Local Employment (R.A. 11261)',
    'First-Time NBI Clearance Fee Waiver',
    'First-Time Police Clearance Fee Waiver',
    'Government Job Application',
  ],
  BUSINESS_CLEARANCE: [
    'New Business Permit Application',
    'Business Permit Renewal',
    'DTI Business Registration',
    'SEC Business Registration',
    'Sari-Sari Store Operation',
  ],
};

function parseFee(feeStr: string): number {
  if (feeStr.toUpperCase().includes('FREE')) return 0;
  const num = parseFloat(feeStr.replace(/[^0-9.]/g, ''));
  return isNaN(num) ? 0 : num;
}

function resolveDocTypeCode(typeParam: string | null, available = DOC_TYPES): string {
  if (!typeParam) return available[0]?.code || 'BRGY_CLEARANCE';
  const param = typeParam.trim().toLowerCase();

  const matchByCode = available.find((d) => d.code.toLowerCase() === param);
  if (matchByCode) return matchByCode.code;

  const matchByName = available.find((d) => {
    const dName = d.name.toLowerCase();
    return (
      dName === param ||
      dName.includes(param) ||
      param.includes(dName) ||
      (param.includes('jobseeker') && d.code === 'FIRST_TIME_JOBSEEKER') ||
      (param.includes('indigency') && d.code === 'CERT_INDIGENCY') ||
      (param.includes('residency') && d.code === 'CERT_RESIDENCY') ||
      (param.includes('business') && d.code === 'BUSINESS_CLEARANCE') ||
      (param.includes('clearance') && d.code === 'BRGY_CLEARANCE')
    );
  });

  return matchByName ? matchByName.code : (available[0]?.code || 'BRGY_CLEARANCE');
}

interface SubmittedRequestResult {
  id: string;
  trackingNumber: string;
  documentType: string;
  documentTypeCode: string;
  fee: number;
  copyNumber: number;
  totalCopies: number;
}

interface SubmissionSuccessData {
  trackingNumbers: string[];
  requests: SubmittedRequestResult[];
  totalCopies: number;
  totalFee: number;
  totalFeeDisplay: string;
  filedAtPh?: string;
  breakdown: Array<{
    code: string;
    name: string;
    copies: number;
    unitFee: number;
    subtotal: number;
    isFree: boolean;
  }>;
}

function RequestContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, updateUser, isLoading } = useAuth();

  const [availableDocTypes, setAvailableDocTypes] = useState<CertificateType[]>(DOC_TYPES);

  // Multi-Document selection state: Record<documentCode, copiesCount>
  // Initialized with query param document code (or Barangay Clearance) with 1 copy
  const [selectedItems, setSelectedItems] = useState<Record<string, number>>(() => {
    const initialCode = resolveDocTypeCode(searchParams.get('type'));
    return { [initialCode]: 1 };
  });

  const [fullName, setFullName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [selectedPurposes, setSelectedPurposes] = useState<Record<string, string>>({});
  const [customPurposes, setCustomPurposes] = useState<Record<string, string>>({});

  const selectedDocEntries = useMemo(() => {
    return Object.entries(selectedItems)
      .filter(([, count]) => count > 0)
      .map(([code, copies]) => ({
        code,
        copies,
        doc: DOC_TYPES.find((d) => d.code === code),
      }));
  }, [selectedItems]);

  const getResolvedPurposeForCode = (code: string): string => {
    const chosen = selectedPurposes[code] || '';
    if (chosen === 'OTHERS') {
      return (customPurposes[code] || '').trim();
    }
    return chosen.trim();
  };
  const [civilStatus, setCivilStatus] = useState('Single');
  const [years, setYears] = useState('2');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Submission success result
  const [successData, setSuccessData] = useState<SubmissionSuccessData | null>(null);
  const [phClock, setPhClock] = useState<string>(() => formatPhDateTime(new Date()));

  useEffect(() => {
    const timer = setInterval(() => {
      setPhClock(formatPhDateTime(new Date()));
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  // Dynamically load active certificate types from database
  useEffect(() => {
    async function loadActiveCertificates() {
      try {
        const res = await fetch('/api/services');
        if (res.ok) {
          const data = await res.json();
          if (data.certificates && data.certificates.length > 0) {
            setAvailableDocTypes(data.certificates);
          }
        }
      } catch {
        // Fallback initialized
      }
    }
    loadActiveCertificates();
  }, []);

  // Require Login / Auto-Redirect for Non-Registered Users
  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login?redirect=/portal/request');
    }
  }, [user, isLoading, router]);

  // Autofill verified citizen details from active session
  useEffect(() => {
    if (user) {
      setFullName(user.name || '');
      setEmail(user.email || '');
      setContactNumber(formatMobileNoHyphens(user.phone || ''));
      setAddress(user.address || 'Lt. Artiaga St., Barangay Onse, San Juan City');
    }
  }, [user]);

  // Live check when resident account is pending admin verification so it unlocks immediately without refresh
  useEffect(() => {
    if (!user || user.isVerified !== false) return;
    const checkVerification = async () => {
      try {
        const res = await fetch('/api/profile', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data?.user?.isVerified) {
            updateUser({ isVerified: true, roleTitle: 'Verified Resident' });
          }
        }
      } catch {
        // Ignore transient network errors
      }
    };
    checkVerification();
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        checkVerification();
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [user, updateUser]);

  // Handlers for copy counter and selection
  const handleToggleItem = (code: string) => {
    setSelectedItems((prev) => {
      const next = { ...prev };
      if (next[code]) {
        delete next[code];
      } else {
        setErrorMessage(null);
        next[code] = 1;
      }
      return next;
    });
  };

  const handleIncrementCopies = (code: string) => {
    const maxCopies = getMaxCopiesForDoc(code);
    setSelectedItems((prev) => {
      const current = prev[code] || 0;
      if (current >= maxCopies) {
        setErrorMessage(
          code === 'FIRST_TIME_JOBSEEKER'
            ? 'Legal Limit (R.A. 11261): First-Time Jobseeker Certificate is strictly limited to 1 free copy only.'
            : 'Policy Limit: Maximum of 3 copies allowed per document type.'
        );
        return prev;
      }
      setErrorMessage(null);
      return { ...prev, [code]: current + 1 };
    });
  };

  const handleDecrementCopies = (code: string) => {
    setSelectedItems((prev) => {
      const current = prev[code] || 0;
      if (current <= 1) {
        const next = { ...prev };
        delete next[code];
        return next;
      }
      return { ...prev, [code]: current - 1 };
    });
  };

  // Live computation of totals and itemized breakdown
  const computation = useMemo(() => {
    const itemsList: Array<{
      code: string;
      name: string;
      copies: number;
      unitFee: number;
      subtotal: number;
      isFree: boolean;
      feeDisplay: string;
    }> = [];

    let totalAmount = 0;
    let totalCopiesCount = 0;

    Object.entries(selectedItems).forEach(([code, copies]) => {
      if (copies <= 0) return;
      const doc = availableDocTypes.find((d) => d.code === code);
      if (!doc) return;

      const unitFee = parseFee(doc.fee);
      const subtotal = unitFee * copies;
      totalAmount += subtotal;
      totalCopiesCount += copies;

      itemsList.push({
        code: doc.code,
        name: doc.name,
        copies,
        unitFee,
        subtotal,
        isFree: unitFee === 0,
        feeDisplay: doc.fee,
      });
    });

    return {
      itemsList,
      totalAmount,
      totalCopiesCount,
      totalFeeDisplay: totalAmount === 0 ? 'FREE' : `₱${totalAmount.toFixed(2)}`,
    };
  }, [selectedItems, availableDocTypes]);

  if (isLoading || !user) {
    return (
      <div className="pt-40 pb-20 bg-[#FDF8F6] dark:bg-[#070D18] text-slate-900 dark:text-slate-100 min-h-screen flex flex-col items-center justify-center font-sans transition-colors duration-200">
        <div className="w-14 h-14 rounded-2xl bg-[#9C2007] text-white flex items-center justify-center font-black text-xl animate-pulse shadow-lg">
          O
        </div>
        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-4 uppercase tracking-widest">
          Securing Session &bull; Redirecting to Login...
        </p>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (computation.totalCopiesCount === 0) {
      setErrorMessage('Please select at least one document and specify the number of copies.');
      return;
    }

    for (const entry of selectedDocEntries) {
      const pVal = getResolvedPurposeForCode(entry.code);
      if (!pVal) {
        const docLabel = entry.doc?.name || entry.code;
        setErrorMessage(
          selectedPurposes[entry.code] === 'OTHERS'
            ? `Please specify your custom purpose for ${docLabel}.`
            : `Please select a purpose of request for ${docLabel}.`
        );
        return;
      }
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const itemsPayload = selectedDocEntries.map(({ code, copies }) => ({
        documentTypeCode: code,
        copies,
        purpose: getResolvedPurposeForCode(code) || 'Official Document Application',
      }));

      const fallbackSummaryPurpose =
        itemsPayload.map((it) => it.purpose).filter(Boolean).join('; ') || 'Official Document Application';

      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: itemsPayload,
          fullName: user?.name || fullName || 'Citizen Applicant',
          contactNumber: formatMobileNoHyphens(contactNumber || user?.phone || ''),
          email: user?.email || email || '',
          address: user?.address || address || 'Barangay Onse, San Juan City',
          purpose: fallbackSummaryPurpose,
          civilStatus,
          yearsOfResidency: Number(years) || 1,
          userId: user?.id || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit document application');
      }

      setSuccessData(data);
      broadcastDocSync({
        type: 'NEW_REQUEST',
        trackingNumber: data.trackingNumbers?.[0],
        status: 'PENDING',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error submitting request';
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  // ==============================================================
  // Success Screen (Receipt & Sequential Tracking Number List)
  // ==============================================================
  if (successData) {
    return (
      <div className="py-20 pt-36 bg-[#FDF8F6] dark:bg-[#070D18] text-slate-900 dark:text-slate-100 min-h-screen px-4 font-sans transition-colors duration-200">
        <div className="max-w-2xl mx-auto bg-white dark:bg-[#0E1B33] rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-blue-900/50 shadow-2xl space-y-6 animate-in zoom-in-95">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
              Applications Successfully Filed!
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-lg mx-auto">
              Your requested documents have been assigned official sequential tracking codes and are queued for desk intake and verification.
            </p>
          </div>

          {/* Sequential Tracking Numbers Registry List */}
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
              Official Sequential Tracking Codes ({successData.totalCopies} Copies Issued):
            </span>
            <div className="divide-y divide-slate-100 dark:divide-blue-900/40 rounded-2xl bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-blue-900/40 overflow-hidden">
              {successData.requests.map((r, idx) => (
                <div key={r.trackingNumber} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-white dark:bg-[#152747] font-mono font-bold text-[10px] flex items-center justify-center text-slate-500 border border-slate-200 dark:border-blue-900/40">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="font-mono font-black text-sm text-[#9C2007] dark:text-rose-400">
                        {r.trackingNumber}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        {r.documentType} {r.totalCopies > 1 ? `(Copy ${r.copyNumber} of ${r.totalCopies})` : ''}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/track?trackingNumber=${r.trackingNumber}`}
                    className="px-3 py-1.5 bg-[#9C2007] hover:bg-[#8B1A05] text-white rounded-lg font-bold text-[11px] uppercase transition flex items-center gap-1 shadow-xs"
                  >
                    <span>Track</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              ))}
            </div>
          </div>

          {/* Payment & Fee Summary Receipt Box */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-[#0B1528] border border-slate-200 dark:border-blue-900/50 space-y-3">
            <div className="flex justify-between items-center text-xs font-bold border-b border-slate-200 dark:border-blue-900/40 pb-2">
              <span className="uppercase text-slate-500">Document Breakdown</span>
              <span className="uppercase text-slate-500">Subtotal</span>
            </div>

            <div className="space-y-1.5 text-xs">
              {successData.breakdown.map((item) => (
                <div key={item.code} className="flex justify-between items-center">
                  <span className="text-slate-800 dark:text-slate-200">
                    {item.name} &times; {item.copies} {item.copies === 1 ? 'copy' : 'copies'}
                  </span>
                  <span className="font-mono font-bold">
                    {item.isFree ? (
                      <span className="text-purple-600 dark:text-purple-400">FREE</span>
                    ) : (
                      `₱${item.subtotal.toFixed(2)}`
                    )}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-blue-900/40 flex justify-between items-center text-sm font-black">
              <span className="uppercase text-slate-900 dark:text-white">Total Payment Due:</span>
              <span className="font-mono text-base text-[#9C2007] dark:text-rose-400">
                {successData.totalFeeDisplay}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              * Payment is collected upon claiming at Window 2 (exact amount preferred). Free certificates (R.A. 11261 and Indigency) require zero payment.
            </p>
            <div className="pt-2 border-t border-slate-200 dark:border-blue-900/40 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
              <span className="font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Filed Timestamp (Philippines Time):</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {successData.filedAtPh || formatPhDateTime(new Date())}
              </span>
            </div>
          </div>

          {/* Pickup Deadline & Office Hours Advisory */}
          <div className="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs space-y-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span className="font-bold text-emerald-900 dark:text-emerald-300 uppercase tracking-wider text-[11px]">
                Claiming Instructions &amp; Pickup Deadline
              </span>
            </div>
            <p className="text-emerald-800 dark:text-emerald-300 text-[11px] leading-relaxed">
              Once your status reaches <strong>READY FOR PICKUP</strong>, you have <strong>five (5) business days</strong> to claim your document at <strong>Window 2, Barangay Onse Hall</strong> (Monday to Friday, 8:00 AM – 5:00 PM). Please bring 1 valid government ID.
            </p>
          </div>

          {/* Action Links */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Link
              href={`/track?trackingNumber=${successData.trackingNumbers[0]}`}
              className="flex-1 py-3 bg-[#9C2007] hover:bg-[#8B1A05] text-white rounded-xl font-bold text-xs uppercase text-center shadow-md transition"
            >
              Track Applications
            </Link>
            <button
              type="button"
              onClick={() => {
                setSuccessData(null);
                setSelectedPurposes({});
                setCustomPurposes({});
                setSelectedItems({ BRGY_CLEARANCE: 1 });
              }}
              className="flex-1 py-3 bg-slate-100 dark:bg-[#152747] hover:bg-slate-200 dark:hover:bg-[#1C335C] text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs uppercase cursor-pointer transition text-center"
            >
              File Another Request
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==============================================================
  // Main Request Application Form
  // ==============================================================
  return (
    <div className="pt-32 md:pt-40 pb-20 bg-[#FDF8F6] dark:bg-[#070D18] text-slate-900 dark:text-slate-100 min-h-screen font-sans transition-colors duration-200">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="text-center space-y-2">
          <span className="text-xs font-black uppercase tracking-widest text-[#9C2007] dark:text-rose-400 bg-[#9C2007]/10 dark:bg-rose-950/60 px-3.5 py-1 rounded-full border border-[#9C2007]/20 dark:border-rose-900/40">
            Citizen E-Services &bull; R.A. 11032
          </span>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
            Request Certificates
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
            Select one or multiple certificates, specify the number of copies needed, and view live fee calculations before filing.
          </p>
        </div>

        {/* Verified vs Pending Verification Resident Indicator */}
        {user.isVerified === false ? (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-black uppercase tracking-wider text-amber-900 dark:text-amber-300">
                  Account Pending Barangay Admin Verification
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300/90 leading-relaxed">
                  Welcome, <strong>{user.name}</strong>! You can browse all SmartOnse portal pages, announcements, and transparency records right away. Online certificate requests will automatically unlock as soon as the Barangay Desk Officer verifies your registration and ID.
                </p>
              </div>
            </div>
            <Link
              href="/"
              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] uppercase tracking-wider transition shrink-0 text-center"
            >
              Browse Portal &rarr;
            </Link>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <p className="font-bold text-emerald-900 dark:text-emerald-300">
                  Logged in as <strong className="text-slate-900 dark:text-white">{user.name}</strong> ({user.roleTitle || user.role.toUpperCase()})
                </p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Verified Citizen Session &bull; Auto-filled details</p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-[#0E1B33] border border-emerald-200 dark:border-emerald-800/60 font-mono text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                <Clock className="w-3 h-3" /> {phClock}
              </span>
              <Link href="/profile" className="text-[11px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-400 hover:underline shrink-0">
                Edit Info &rarr;
              </Link>
            </div>
          </div>
        )}

        {/* Policy Notice */}
        <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 flex items-start gap-3 text-xs text-blue-900 dark:text-blue-300">
          <AlertTriangle className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-[11px] leading-relaxed">
            <p className="font-bold uppercase tracking-wider text-blue-950 dark:text-blue-200">
              Policy:
            </p>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>
                <strong>Per-Document Copy Limit:</strong> You may request up to <strong>3 copies max per document type</strong> for standard certificates (Clearance, Residency, Indigency, Business Clearance).
              </li>
              <li>
                <strong>First-Time Jobseeker (R.A. 11261):</strong> Strictly limited to <strong>1 free copy only</strong> (once in a lifetime).
              </li>
              <li>
                <strong>Specific Purpose &amp; RBI Verification:</strong> Every selected certificate requires a specific stated purpose and is verified against the Barangay Registry of Inhabitants (RBI).
              </li>
            </ul>
          </div>
        </div>

        {errorMessage && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 text-xs font-medium">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="bg-white dark:bg-[#0E1B33] rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-blue-900/50 shadow-sm space-y-6 text-xs transition-colors">
          
          {/* 1. Multi-Clearance Selector with Copy Counter */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <label className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                1. Select Certificates &amp; Number of Copies *
              </label>
              <span className="text-[11px] font-bold text-[#9C2007] dark:text-rose-400">
                {selectedDocEntries.length} {selectedDocEntries.length === 1 ? 'Document' : 'Documents'} • {computation.totalCopiesCount}{' '}
                {computation.totalCopiesCount === 1 ? 'Copy' : 'Copies'} Selected
              </span>
            </div>

            <div className="space-y-2.5">
              {availableDocTypes.map((type) => {
                const copies = selectedItems[type.code] || 0;
                const isSelected = copies > 0;
                const maxCopies = getMaxCopiesForDoc(type.code);
                const unitFee = parseFee(type.fee);
                const subtotal = unitFee * copies;

                return (
                  <div
                    key={type.code}
                    className={`p-4 rounded-2xl border transition-all ${
                      isSelected
                        ? 'border-[#9C2007] dark:border-rose-500 bg-[#9C2007]/5 dark:bg-rose-950/20 ring-1 ring-[#9C2007]/20 dark:ring-rose-500/20'
                        : 'border-slate-200 dark:border-blue-900/40 bg-white dark:bg-[#152747] hover:border-slate-300 dark:hover:border-blue-700/60'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Left: Checkbox & Info */}
                      <div className="flex items-start gap-3 flex-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleItem(type.code)}
                          className="mt-1 w-4 h-4 rounded text-[#9C2007] focus:ring-[#9C2007] cursor-pointer"
                        />
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white text-sm">
                              {type.name}
                            </span>
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded ${
                                unitFee === 0
                                  ? 'bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300'
                                  : 'bg-slate-100 dark:bg-[#0E1B33] text-[#9C2007] dark:text-rose-400'
                              }`}
                            >
                              {type.fee}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                (type.artaClassification || (type.code === 'BUSINESS_CLEARANCE' ? 'Complex Transaction' : 'Simple Transaction')) === 'Simple Transaction'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                                  : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/50'
                              }`}
                            >
                              {type.time || 'Simple Transaction (1 Working Day)'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {type.description || `ARTA Classification: ${type.time}`}{' '}
                            <span className="font-semibold text-slate-600 dark:text-slate-300">
                              • {maxCopies === 1 ? 'Max 1 copy (R.A. 11261)' : 'Max 3 copies'}
                            </span>
                          </p>
                        </div>
                      </div>

                      {/* Right: Quantity Counter & Subtotal */}
                      {isSelected ? (
                        <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-blue-900/40">
                          {/* Stepper */}
                          <div className="flex items-center border border-slate-200 dark:border-blue-900/60 rounded-xl overflow-hidden bg-white dark:bg-[#0E1B33]">
                            <button
                              type="button"
                              onClick={() => handleDecrementCopies(type.code)}
                              className="px-2.5 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#152747] transition cursor-pointer"
                              title="Decrease copies"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-3 py-1 font-mono font-black text-xs text-slate-900 dark:text-white min-w-[28px] text-center">
                              {copies}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleIncrementCopies(type.code)}
                              disabled={copies >= maxCopies}
                              className="px-2.5 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#152747] transition cursor-pointer disabled:opacity-30"
                              title={`Increase copies (Max ${maxCopies})`}
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          {/* Subtotal */}
                          <div className="text-right min-w-[70px]">
                            <span className="text-[9px] uppercase font-bold text-slate-400 block">Subtotal</span>
                            <span className="font-mono font-black text-xs text-slate-900 dark:text-white">
                              {unitFee === 0 ? 'FREE' : `₱${subtotal.toFixed(2)}`}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleItem(type.code)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#0E1B33] hover:bg-[#9C2007] hover:text-white text-slate-700 dark:text-slate-300 font-bold text-[11px] uppercase transition cursor-pointer self-start sm:self-center"
                        >
                          + Select
                        </button>
                      )}
                    </div>
                    {type.code === 'FIRST_TIME_JOBSEEKER' && isSelected && (
                      <div className="mt-3 pt-3 border-t border-[#9C2007]/15 dark:border-rose-500/20 text-[11px] text-slate-700 dark:text-slate-300 space-y-1.5 leading-relaxed">
                        <p className="font-bold text-[#9C2007] dark:text-rose-400 uppercase tracking-wide text-[10px]">
                          R.A. 11261 Eligibility, Requirements &amp; Copy Ruling
                        </p>
                        <ul className="list-disc pl-4 space-y-1">
                          <li>
                            <strong>Eligibility:</strong> Must be a <strong>Filipino citizen</strong> looking for work for the very first time (no prior formal employment locally or abroad), a Barangay Onse resident for at least <strong>6 months</strong>, and <strong>not</strong> a JobStart (R.A. 10869) or similar fee-exemption beneficiary.
                          </li>
                          <li>
                            <strong>What to Bring to the Barangay Hall:</strong> <strong>1–2 valid government-issued IDs</strong> showing your current Barangay Onse address (or <strong>PSA Birth Certificate + school/photo ID</strong> for fresh graduates), and sign the <strong>Oath of Undertaking</strong> in front of a barangay official (no notarization required).
                          </li>
                          <li>
                            <strong>If You Need Multiple Copies:</strong> R.A. 11261 strictly covers <strong>1 free copy</strong> per covered government document once in a lifetime (extra copies of the same document are charged the regular fee). If submitting to multiple agencies (e.g., NBI, Police, PSA), ask the Barangay Hall to stamp and sign photocopies as <strong>Certified True Copies (CTC)</strong>, use photocopies for agencies that only inspect the original, or explain upfront to the Barangay Secretary if multiple agencies require dry-sealed originals.
                          </li>
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Live Calculation Receipt Summary */}
          {computation.itemsList.length > 0 && (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-[#0B1528] border border-slate-200 dark:border-blue-900/50 space-y-3">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold uppercase text-[11px]">
                <Receipt className="w-4 h-4 text-[#9C2007] dark:text-rose-400" />
                <span>Live Fee Computation &amp; Summary</span>
              </div>

              <div className="space-y-1.5 text-xs divide-y divide-slate-100 dark:divide-blue-900/30">
                {computation.itemsList.map((item) => (
                  <div key={item.code} className="pt-1.5 first:pt-0 flex justify-between items-center">
                    <span className="text-slate-700 dark:text-slate-300">
                      {item.name} &times; <strong>{item.copies} {item.copies === 1 ? 'copy' : 'copies'}</strong>
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {item.isFree ? (
                        <span className="text-purple-600 dark:text-purple-400 font-black">FREE (Waived)</span>
                      ) : (
                        `₱${item.subtotal.toFixed(2)}`
                      )}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2.5 border-t-2 border-slate-200 dark:border-blue-900/60 flex justify-between items-center text-sm font-black">
                <span className="uppercase text-slate-900 dark:text-white">
                  Total Payment ({computation.totalCopiesCount} {computation.totalCopiesCount === 1 ? 'Certificate' : 'Certificates'}):
                </span>
                <span className="font-mono text-base text-[#9C2007] dark:text-rose-400">
                  {computation.totalFeeDisplay}
                </span>
              </div>
            </div>
          )}

          {/* 3. Applicant Verified Details */}
          <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-blue-900/40">
            <div className="flex items-center justify-between">
              <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                <span>2. Applicant Verified Details</span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-blue-950 text-slate-500 dark:text-blue-300 text-[10px] font-bold border border-slate-200 dark:border-blue-800 flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5 text-slate-400 dark:text-slate-500" /> Read-Only
                </span>
              </h3>
              <Link href="/profile" className="text-[11px] font-bold text-[#9C2007] dark:text-rose-400 hover:underline">
                Update in Profile &rarr;
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1 sm:col-span-2">
                <div className="flex justify-between items-center">
                  <label className="font-bold text-slate-700 dark:text-slate-300 uppercase text-xs">Full Name *</label>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" /> Locked
                  </span>
                </div>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={fullName}
                  placeholder="Juan Dela Cruz"
                  className="w-full px-3.5 py-2.5 bg-slate-100/90 dark:bg-[#0B1528] border border-slate-200 dark:border-blue-900/40 rounded-xl text-slate-600 dark:text-slate-300 font-medium cursor-not-allowed select-none opacity-90 shadow-2xs"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="font-bold text-slate-700 dark:text-slate-300 uppercase text-xs">Mobile Number *</label>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" /> Locked
                  </span>
                </div>
                <input
                  type="tel"
                  readOnly
                  disabled
                  value={contactNumber}
                  placeholder="09171234567 or +63 9171234567"
                  className="w-full px-3.5 py-2.5 bg-slate-100/90 dark:bg-[#0B1528] border border-slate-200 dark:border-blue-900/40 rounded-xl font-mono text-slate-600 dark:text-slate-300 font-medium cursor-not-allowed select-none opacity-90 shadow-2xs"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="font-bold text-slate-700 dark:text-slate-300 uppercase text-xs">Email Address</label>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" /> Locked
                  </span>
                </div>
                <input
                  type="email"
                  readOnly
                  disabled
                  value={email}
                  placeholder="juan@onse.ph"
                  className="w-full px-3.5 py-2.5 bg-slate-100/90 dark:bg-[#0B1528] border border-slate-200 dark:border-blue-900/40 rounded-xl text-slate-600 dark:text-slate-300 font-mono font-medium cursor-not-allowed select-none opacity-90 shadow-2xs"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <div className="flex justify-between items-center">
                  <label className="font-bold text-slate-700 dark:text-slate-300 uppercase text-xs">Address in Barangay Onse *</label>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" /> Locked
                  </span>
                </div>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={address}
                  placeholder="124 Gomez St., Barangay Onse, San Juan City"
                  className="w-full px-3.5 py-2.5 bg-slate-100/90 dark:bg-[#0B1528] border border-slate-200 dark:border-blue-900/40 rounded-xl text-slate-600 dark:text-slate-300 font-medium cursor-not-allowed select-none opacity-90 shadow-2xs"
                />
              </div>

              <div className="space-y-3 sm:col-span-2">
                <label className="font-bold text-slate-700 dark:text-slate-300 uppercase block">
                  Purpose of Request * ({selectedDocEntries.length}{' '}
                  {selectedDocEntries.length === 1 ? 'Certificate' : 'Certificates'})
                </label>

                {selectedDocEntries.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 italic p-3 rounded-xl bg-slate-50 dark:bg-[#152747] border border-slate-200 dark:border-blue-900/40">
                    Select at least one certificate above to choose its purpose.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedDocEntries.map(({ code, copies, doc }) => {
                      const options = DOC_PURPOSES_MAP[code] || DOC_PURPOSES_MAP.BRGY_CLEARANCE;
                      const chosen = selectedPurposes[code] || '';
                      return (
                        <div
                          key={code}
                          className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-[#152747]/70 border border-slate-200 dark:border-blue-900/40 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black text-slate-900 dark:text-white">
                              {doc?.name || code}
                            </span>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white dark:bg-[#0E1B33] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-blue-900/40">
                              {copies} {copies === 1 ? 'copy' : 'copies'}
                            </span>
                          </div>

                          <select
                            required
                            value={chosen}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSelectedPurposes((prev) => ({ ...prev, [code]: val }));
                              if (val !== 'OTHERS') {
                                setCustomPurposes((prev) => {
                                  const next = { ...prev };
                                  delete next[code];
                                  return next;
                                });
                              }
                            }}
                            className="w-full px-3.5 py-2.5 bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-blue-900/50 rounded-xl focus:ring-1 focus:ring-[#9C2007] text-slate-900 dark:text-white cursor-pointer"
                          >
                            <option value="">-- Select Purpose for {doc?.name || code} --</option>
                            {options.map((item) => (
                              <option key={item} value={item}>
                                {item}
                              </option>
                            ))}
                            <option value="OTHERS">Others (Specify purpose below)</option>
                          </select>

                          {chosen === 'OTHERS' && (
                            <textarea
                              required
                              rows={2}
                              value={customPurposes[code] || ''}
                              onChange={(e) =>
                                setCustomPurposes((prev) => ({ ...prev, [code]: e.target.value }))
                              }
                              placeholder={`Specify purpose for ${doc?.name || code}...`}
                              className="w-full px-3.5 py-2.5 bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-blue-900/50 rounded-xl focus:ring-1 focus:ring-[#9C2007] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || computation.totalCopiesCount === 0 || user.isVerified === false}
            className="w-full py-3.5 rounded-xl bg-[#9C2007] hover:bg-[#8B1A05] text-white font-black uppercase tracking-wider shadow-md shadow-[#9C2007]/20 transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>
              {user.isVerified === false
                ? 'Locked Until Admin Verifies Your Account'
                : loading
                ? 'Processing Applications...'
                : `Submit Request (${computation.totalCopiesCount} ${computation.totalCopiesCount === 1 ? 'Copy' : 'Copies'} • ${computation.totalFeeDisplay})`}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}

export default function RequestPage() {
  return (
    <Suspense fallback={<div className="py-40 text-center text-xs text-slate-500">Loading form...</div>}>
      <RequestContent />
    </Suspense>
  );
}
