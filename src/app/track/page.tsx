'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import TablePagination from '@/components/ui/TablePagination';
import { formatPhDateTime } from '@/lib/ph-time';
import { subscribeDocSync } from '@/lib/realtimeSync';
import { 
  Search, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Calendar, 
  User, 
  FileText, 
  ArrowRight, 
  PlusCircle, 
  Filter, 
  X,
  XCircle,
  HelpCircle,
  MessageSquare,
  Building2,
  RefreshCw
} from 'lucide-react';
import { calculatePickupDeadline, formatPickupDeadline } from '@/lib/tracking';

interface TrackedDocument {
  id: string;
  trackingNumber: string;
  fullName: string;
  documentType: string;
  documentTypeCode: string;
  fee: number;
  purpose: string;
  address: string;
  contactNumber: string;
  email?: string;
  status: 'PENDING' | 'PROCESSING' | 'READY_FOR_PICKUP' | 'COMPLETED' | 'REJECTED';
  remarks?: string | null;
  pickupDate?: string | null;
  createdAt: string;
  updatedAt?: string;
  processingAt?: string | null;
  readyAt?: string | null;
  completedAt?: string | null;
  rejectedAt?: string | null;
  auditTrail?: {
    id: string;
    action: string;
    actor: string;
    details: string;
    timestamp: string;
  }[];
}

function TrackContent() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const isFil = language === 'fil';
  const urlCodeParam = searchParams.get('trackingNumber') || searchParams.get('code') || '';
  const [trackingNumber, setTrackingNumber] = useState(urlCodeParam);
  const [docData, setDocData] = useState<TrackedDocument | null>(null);
  const [userRequests, setUserRequests] = useState<TrackedDocument[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [liveUpdateNotice, setLiveUpdateNotice] = useState<string | null>(null);

  // Refs for stable background polling without stale closures
  const activeCodeRef = useRef<string>(urlCodeParam);
  const docDataRef = useRef<TrackedDocument | null>(null);
  const statusMapRef = useRef<Record<string, string>>({});

  useEffect(() => {
    docDataRef.current = docData;
    if (docData?.trackingNumber) {
      activeCodeRef.current = docData.trackingNumber;
    }
  }, [docData]);

  const deadlineText = useMemo(() => {
    if (docData?.pickupDate) {
      return formatPickupDeadline(docData.pickupDate);
    }
    if (docData?.createdAt) {
      const calculated = calculatePickupDeadline(new Date(docData.createdAt), 5);
      return formatPickupDeadline(calculated);
    }
    return 'Within 5 business days';
  }, [docData]);

  // Table Filtering & Pagination State
  const [tableSearchTerm, setTableSearchTerm] = useState('');
  const [tableStatusFilter, setTableStatusFilter] = useState('ALL');
  const [tableCurrentPage, setTableCurrentPage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(5);

  const announceStatusChange = useCallback((code: string, fromStatus: string | undefined, toStatus: string) => {
    if (!fromStatus || fromStatus === toStatus) return;
    const formatS = (s: string) => s.replace(/_/g, ' ');
    setLiveUpdateNotice(`Real-Time Update: ${code} moved from ${formatS(fromStatus)} to ${formatS(toStatus)}`);
    setTimeout(() => setLiveUpdateNotice(null), 7000);
  }, []);

  const handleSearch = useCallback(async (code?: string, options?: { silent?: boolean }) => {
    const val = (code !== undefined ? code : activeCodeRef.current || trackingNumber).trim().toUpperCase();
    if (!val) return;
    activeCodeRef.current = val;

    if (!options?.silent) {
      setIsLoading(true);
      setErrorMsg(null);
    }

    try {
      const res = await fetch(`/api/documents?trackingNumber=${encodeURIComponent(val)}&_ts=${Date.now()}`, {
        cache: 'no-store',
      });
      const data = await res.json();

      if (!res.ok || !data.success || !data.request) {
        if (!options?.silent) {
          setDocData(null);
          setErrorMsg(`No certificate request found for tracking code "${val}". Please double check your code or file a new request.`);
        }
      } else {
        const nextDoc = data.request as TrackedDocument;
        const prevStatus =
          statusMapRef.current[nextDoc.trackingNumber] ??
          (docDataRef.current?.trackingNumber === nextDoc.trackingNumber ? docDataRef.current.status : undefined);
        if (prevStatus && prevStatus !== nextDoc.status) {
          announceStatusChange(nextDoc.trackingNumber, prevStatus, nextDoc.status);
        }
        statusMapRef.current[nextDoc.trackingNumber] = nextDoc.status;
        setDocData(nextDoc);
        setUserRequests((prev) =>
          prev.map((item) =>
            item.trackingNumber === nextDoc.trackingNumber
              ? { ...item, status: nextDoc.status, remarks: nextDoc.remarks, updatedAt: nextDoc.updatedAt, pickupDate: nextDoc.pickupDate }
              : item
          )
        );
        setLastSyncedAt(new Date().toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
    } catch {
      if (!options?.silent) {
        setDocData(null);
        setErrorMsg('Failed to look up certificate tracking. Please try again.');
      }
    } finally {
      if (!options?.silent) {
        setIsLoading(false);
      }
    }
  }, [trackingNumber, announceStatusChange]);

  const fetchUserRequests = useCallback(async (options?: { silent?: boolean; autoSelectFirst?: boolean }) => {
    if (!user?.id) return;
    try {
      const res = await fetch(`/api/documents?userId=${encodeURIComponent(user.id)}&_ts=${Date.now()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.requests)) {
        const incoming = data.requests as TrackedDocument[];
        for (const req of incoming) {
          const prevStatus = statusMapRef.current[req.trackingNumber];
          if (prevStatus && prevStatus !== req.status) {
            announceStatusChange(req.trackingNumber, prevStatus, req.status);
          }
          statusMapRef.current[req.trackingNumber] = req.status;
        }
        setUserRequests(incoming);
        setLastSyncedAt(new Date().toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', second: '2-digit' }));

        if (options?.autoSelectFirst && !urlCodeParam && incoming.length > 0 && !docDataRef.current) {
          const firstCode = incoming[0].trackingNumber;
          setTrackingNumber(firstCode);
          activeCodeRef.current = firstCode;
          handleSearch(firstCode);
        }
      }
    } catch {
      // Silent ignore during background sync
    }
  }, [user?.id, urlCodeParam, handleSearch, announceStatusChange]);

  // Initial load for logged-in resident + URL query param
  useEffect(() => {
    if (user?.id) {
      fetchUserRequests({ autoSelectFirst: true });
    }
  }, [user?.id, fetchUserRequests]);

  useEffect(() => {
    if (urlCodeParam) {
      setTrackingNumber(urlCodeParam);
      activeCodeRef.current = urlCodeParam;
      handleSearch(urlCodeParam);
    } else if (!user) {
      activeCodeRef.current = 'ONSE-2026-8891';
      handleSearch('ONSE-2026-8891');
    }
  }, [urlCodeParam, user, handleSearch]);

  // Real-time auto-sync loop (polls every 3s while tab is visible + instant BroadcastChannel + window focus)
  useEffect(() => {
    const syncNow = () => {
      if (user?.id) {
        fetchUserRequests({ silent: true });
      }
      if (activeCodeRef.current) {
        handleSearch(activeCodeRef.current, { silent: true });
      }
    };

    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncNow();
      }
    }, 3000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };

    window.addEventListener('focus', syncNow);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    const unsubscribeSync = subscribeDocSync(() => {
      syncNow();
    });

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', syncNow);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      unsubscribeSync();
    };
  }, [user?.id, fetchUserRequests, handleSearch]);

  const getStepStatus = (step: number) => {
    if (!docData) return 'upcoming';
    const status = docData.status;

    if (status === 'REJECTED') {
      if (step === 1) return 'completed';
      if (step === 2) return 'rejected';
      return 'upcoming';
    }

    if (step === 1) return 'completed'; // Received
    if (step === 2) return ['PROCESSING', 'READY_FOR_PICKUP', 'COMPLETED'].includes(status) ? 'completed' : 'active';
    if (step === 3) return ['READY_FOR_PICKUP', 'COMPLETED'].includes(status) ? 'completed' : 'upcoming';
    if (step === 4) return status === 'COMPLETED' ? 'completed' : 'upcoming';

    return 'upcoming';
  };

  // Table Filtering & Pagination
  const filteredUserRequests = useMemo(() => {
    return userRequests.filter((req) => {
      const matchesStatus = tableStatusFilter === 'ALL' || req.status === tableStatusFilter;
      const q = tableSearchTerm.toLowerCase().trim();
      const matchesSearch =
        !q ||
        req.trackingNumber.toLowerCase().includes(q) ||
        req.documentType.toLowerCase().includes(q) ||
        (req.purpose && req.purpose.toLowerCase().includes(q));
      return matchesStatus && matchesSearch;
    });
  }, [userRequests, tableSearchTerm, tableStatusFilter]);

  const paginatedUserRequests = useMemo(() => {
    const startIndex = (tableCurrentPage - 1) * tablePageSize;
    return filteredUserRequests.slice(startIndex, startIndex + tablePageSize);
  }, [filteredUserRequests, tableCurrentPage, tablePageSize]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <span className="px-2.5 py-1 bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/40 text-[10px] font-black rounded-full uppercase whitespace-nowrap inline-block">PENDING REVIEW</span>;
      case 'PROCESSING':
        return <span className="px-2.5 py-1 bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border border-blue-300 dark:border-blue-800/40 text-[10px] font-black rounded-full uppercase whitespace-nowrap inline-block">PROCESSING</span>;
      case 'READY_FOR_PICKUP':
        return <span className="px-2.5 py-1 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/40 text-[10px] font-black rounded-full uppercase whitespace-nowrap inline-block">READY FOR PICKUP</span>;
      case 'COMPLETED':
        return <span className="px-2.5 py-1 bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 border border-purple-300 dark:border-purple-800/40 text-[10px] font-black rounded-full uppercase whitespace-nowrap inline-block">COMPLETED &amp; RELEASED</span>;
      case 'REJECTED':
        return <span className="px-2.5 py-1 bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800/40 text-[10px] font-black rounded-full uppercase whitespace-nowrap inline-block">REJECTED</span>;
      default:
        return <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-[10px] font-black rounded-full uppercase whitespace-nowrap inline-block">{status}</span>;
    }
  };

  return (
    <div className="pt-32 md:pt-40 pb-20 bg-[#FDF8F6] dark:bg-[#070D18] text-slate-900 dark:text-slate-100 min-h-screen transition-colors duration-200">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">

        <div className="text-center space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-black uppercase tracking-widest text-[#9C2007] dark:text-rose-400 bg-[#9C2007]/10 dark:bg-rose-950/60 px-3 py-1 rounded-full">
              {isFil ? 'Real-Time na Pagsubaybay • Sentral na Rehistro' : 'Real-Time Tracking • Central Registry'}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-3 py-1 rounded-full">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live Auto-Sync{lastSyncedAt ? ` • ${lastSyncedAt}` : ''}</span>
            </span>
          </div>
          <h1 className="text-4xl font-black text-slate-900 dark:text-white uppercase">
            {t('track.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {t('track.subtitle')}
          </p>
        </div>

        {/* Real-Time Status Transition Toast */}
        {liveUpdateNotice && (
          <div className="p-4 rounded-2xl bg-emerald-600 text-white shadow-xl flex items-center justify-between gap-3 text-xs font-bold animate-in slide-in-from-top-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{liveUpdateNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setLiveUpdateNotice(null)}
              className="p-1 rounded-lg hover:bg-white/20 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Logged in Resident's Requested Documents - Paginated Table with Filters */}
        {user && (
          <div className="bg-white dark:bg-[#0E1B33] rounded-3xl p-6 sm:p-7 border border-slate-200 dark:border-blue-900/50 shadow-sm space-y-5">
            {/* Card Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-blue-900/40">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#9C2007] dark:text-rose-400" />
                  <span>Your Certificate Requests</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Updates automatically in real time — select any application below to inspect details.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    fetchUserRequests({ silent: true });
                    if (activeCodeRef.current) handleSearch(activeCodeRef.current, { silent: true });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-[#152747] hover:bg-slate-200 dark:hover:bg-[#1C335C] text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold uppercase tracking-wider transition cursor-pointer"
                  title="Force instant sync now"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Sync Now</span>
                </button>
                <Link
                  href="/portal/request"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#9C2007] hover:bg-[#8B1A05] text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-sm transition shrink-0"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Request for Certificate</span>
                </Link>
              </div>
            </div>

            {/* Filters Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Search Bar */}
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tableSearchTerm}
                  onChange={(e) => {
                    setTableSearchTerm(e.target.value);
                    setTableCurrentPage(1);
                  }}
                  placeholder="Search tracking code, type, purpose..."
                  className="w-full pl-10 pr-8 py-2 bg-slate-50 dark:bg-[#080E1A] border border-slate-200 dark:border-blue-900/60 rounded-xl text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:ring-1 focus:ring-[#9C2007]"
                />
                {tableSearchTerm && (
                  <button
                    onClick={() => {
                      setTableSearchTerm('');
                      setTableCurrentPage(1);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-2">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Status:</span>
                <select
                  value={tableStatusFilter}
                  onChange={(e) => {
                    setTableStatusFilter(e.target.value);
                    setTableCurrentPage(1);
                  }}
                  className="px-3 py-1.5 bg-slate-50 dark:bg-[#080E1A] border border-slate-200 dark:border-blue-900/60 rounded-xl text-xs font-bold text-slate-900 dark:text-white cursor-pointer outline-none focus:ring-1 focus:ring-[#9C2007]"
                >
                  <option value="ALL">All Statuses ({userRequests.length})</option>
                  <option value="PENDING">Pending Review</option>
                  <option value="PROCESSING">Processing</option>
                  <option value="READY_FOR_PICKUP">Ready for Pickup</option>
                  <option value="COMPLETED">Completed &amp; Released</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>
            </div>

            {/* Requested Documents Table */}
            {userRequests.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">You haven&apos;t filed any certificate requests yet.</p>
                <Link
                  href="/portal/request"
                  className="text-xs font-bold text-[#9C2007] dark:text-rose-400 hover:underline inline-block"
                >
                  Request for Certificate &rarr;
                </Link>
              </div>
            ) : filteredUserRequests.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No certificate requests match your search or status filter.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="overflow-x-auto rounded-2xl border border-slate-100 dark:border-blue-900/40">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-[#080E1A] text-slate-400 uppercase tracking-wider text-[10px] font-bold border-b border-slate-100 dark:border-blue-900/40">
                      <tr>
                        <th className="py-3 px-4">Tracking Code</th>
                        <th className="py-3 px-4">Certificate Type</th>
                        <th className="py-3 px-4">Purpose</th>
                        <th className="py-3 px-4">Date Filed</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-blue-950/40 font-medium text-slate-700 dark:text-slate-300">
                      {paginatedUserRequests.map((req) => {
                        const isCurrent = docData?.trackingNumber === req.trackingNumber;
                        return (
                          <tr
                            key={req.id || req.trackingNumber}
                            className={`transition-colors ${
                              isCurrent
                                ? 'bg-rose-50/70 dark:bg-rose-950/40 font-bold'
                                : 'hover:bg-slate-50/80 dark:hover:bg-[#152747]/60'
                            }`}
                          >
                            <td className="py-3.5 px-4 font-mono font-black text-[#9C2007] dark:text-rose-400 text-xs">
                              {req.trackingNumber}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">
                              {req.documentType}
                            </td>
                            <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 max-w-[180px] truncate" title={req.purpose}>
                              {req.purpose}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatPhDateTime(req.createdAt)}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {getStatusBadge(req.status)}
                              {req.status === 'REJECTED' && req.remarks && (
                                <div className="mt-1 text-[10px] text-rose-600 dark:text-rose-400 font-medium max-w-[200px] truncate" title={req.remarks}>
                                  <span className="font-bold">Reason:</span> &ldquo;{req.remarks}&rdquo;
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setTrackingNumber(req.trackingNumber);
                                  handleSearch(req.trackingNumber);
                                }}
                                className={`px-3 py-1.5 rounded-xl font-bold text-[11px] transition inline-flex items-center gap-1.5 cursor-pointer uppercase tracking-wider ${
                                  isCurrent
                                    ? 'bg-[#9C2007] text-white shadow-xs'
                                    : 'bg-slate-100 dark:bg-[#080E1A] hover:bg-[#9C2007] text-slate-700 dark:text-slate-300 hover:text-white'
                                }`}
                              >
                                <span>{isCurrent ? 'Viewing' : 'Track'}</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Table Pagination */}
                <TablePagination
                  currentPage={tableCurrentPage}
                  totalItems={filteredUserRequests.length}
                  pageSize={tablePageSize}
                  onPageChange={(p) => setTableCurrentPage(p)}
                  onPageSizeChange={(s) => {
                    setTablePageSize(s);
                    setTableCurrentPage(1);
                  }}
                  pageSizeOptions={[5, 10, 15]}
                />
              </div>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch();
          }}
          className="bg-white dark:bg-[#0E1B33] rounded-2xl p-2.5 border border-slate-200 dark:border-blue-900/50 shadow-sm flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              placeholder="e.g. ONSE-2026-8891"
              className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-[#152747] border border-slate-200 dark:border-blue-900/40 rounded-xl text-xs sm:text-sm font-mono font-bold text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="px-6 py-2.5 bg-[#9C2007] hover:bg-[#8B1A05] text-white font-bold text-xs uppercase rounded-xl cursor-pointer transition disabled:opacity-50"
          >
            {isLoading ? 'Searching...' : 'Track'}
          </button>
        </form>

        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-start gap-3 text-xs text-rose-800 dark:text-rose-300">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Tracking Lookup Notice</p>
              <p>{errorMsg}</p>
            </div>
          </div>
        )}

        {docData && (
          <div className="bg-white dark:bg-[#0E1B33] rounded-3xl border border-slate-200 dark:border-blue-900/50 shadow-sm overflow-hidden space-y-6">
            <div className="bg-slate-950 dark:bg-[#050B14] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Official Tracking Code</span>
                <h3 className="text-2xl font-black font-mono tracking-tight">{docData.trackingNumber}</h3>
                <p className="text-xs text-slate-300 font-semibold mt-0.5">{docData.documentType}</p>
              </div>
              <div>
                {getStatusBadge(docData.status)}
              </div>
            </div>

            {/* Prominent Rejection & Feedback Notice for Rejected Certificates */}
            {docData.status === 'REJECTED' && (
              <div className="mx-6 p-6 rounded-3xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-800/80 shadow-md space-y-4 animate-in zoom-in-95">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-rose-600/30">
                    <XCircle className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700">
                      Application Rejected
                    </div>
                    <h4 className="text-lg font-black uppercase text-rose-950 dark:text-rose-100">
                      Request for Certificate Rejected
                    </h4>
                    <p className="text-xs text-rose-800 dark:text-rose-300">
                      Your application for <strong className="font-bold">{docData.documentType}</strong> (Tracking #{docData.trackingNumber}) could not be approved by desk officers.
                    </p>
                  </div>
                </div>

                {/* The Reason / Feedback Section */}
                <div className="p-4 rounded-2xl bg-white dark:bg-[#0B1528] border border-rose-200 dark:border-rose-900/50 shadow-inner space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    Official Feedback &amp; Reason for Rejection:
                  </span>
                  <p className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed pl-1">
                    &ldquo;{docData.remarks || 'Application did not meet verification criteria or lacked required documentation. Please contact the barangay hall for details.'}&rdquo;
                  </p>
                </div>

                {/* Corrective Actions / Next Steps */}
                <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs border-t border-rose-200 dark:border-rose-900/40">
                  <div className="text-rose-900 dark:text-rose-300 text-[11px] font-medium flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>You may address the feedback noted above and submit a new request, or visit Window 2 at Barangay Hall.</span>
                  </div>
                  <Link
                    href={`/portal/request?type=${docData.documentTypeCode || ''}`}
                    className="px-4 py-2 bg-[#9C2007] hover:bg-[#8B1A05] text-white rounded-xl font-bold text-xs uppercase tracking-wider text-center shrink-0 shadow-md transition"
                  >
                    Submit New Request &rarr;
                  </Link>
                </div>
              </div>
            )}

            {/* Ready for Pickup Notice & Claim Deadline Advisory */}
            {docData.status === 'READY_FOR_PICKUP' && (
              <div className="mx-6 p-6 rounded-3xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-300 dark:border-emerald-800/80 shadow-md space-y-4 animate-in zoom-in-95">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-emerald-600/30">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700">
                      Document Ready for Pickup
                    </div>
                    <h4 className="text-lg font-black uppercase text-emerald-950 dark:text-emerald-100">
                      Signed, Dry-Sealed &amp; Ready for Claiming
                    </h4>
                    <p className="text-xs text-emerald-800 dark:text-emerald-300">
                      Your <strong className="font-bold">{docData.documentType}</strong> is complete and waiting for you at Window 2, Barangay Onse Hall.
                    </p>
                  </div>
                </div>

                {/* Pickup Deadline & Office Hours Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B1528] border border-emerald-200 dark:border-emerald-900/50 space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Claiming Deadline (5 Business Days):
                    </span>
                    <p className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
                      {deadlineText}
                    </p>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      Documents unclaimed after 5 business days will be archived.
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B1528] border border-emerald-200 dark:border-emerald-900/50 space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      Office Hours &amp; Location:
                    </span>
                    <p className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
                      Monday to Friday, 8:00 AM – 5:00 PM
                    </p>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      Window 2, Ground Floor, Barangay Onse Hall (Closed on weekends &amp; holidays)
                    </span>
                  </div>
                </div>

                {/* Requirements to Bring */}
                <div className="p-4 rounded-2xl bg-white/80 dark:bg-[#0B1528]/80 border border-emerald-200/80 dark:border-emerald-900/40 text-xs space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    What to Bring for Claiming:
                  </span>
                  <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300 list-disc list-inside">
                    <li>1 Valid Government-issued Photo ID (PhilSys ID, Driver&apos;s License, Passport, Postal ID)</li>
                    <li>Official Tracking Code: <strong className="font-mono text-[#9C2007] dark:text-rose-400">{docData.trackingNumber}</strong></li>
                    <li>Fee: <strong>{docData.fee === 0 ? 'FREE / Waived (No payment needed)' : `₱${docData.fee.toFixed(2)} exact payment`}</strong></li>
                    <li>If representative: Authorization Letter signed by applicant + valid IDs of both applicant &amp; representative</li>
                  </ul>
                </div>
              </div>
            )}

            {/* Processing State Advisory */}
            {docData.status === 'PROCESSING' && (
              <div className="mx-6 p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 text-xs space-y-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span className="font-bold uppercase tracking-wider text-blue-900 dark:text-blue-300 text-[11px]">
                    Step Instructions: Document Under Verification &amp; Seal Preparation
                  </span>
                </div>
                <p className="text-blue-800 dark:text-blue-300 leading-relaxed text-[11px]">
                  Your request is being reviewed by desk officers and validated against the Barangay Registry of Inhabitants (RBI). No action is needed from you right now. Please keep your contact phone active if any clarification is needed.
                </p>
              </div>
            )}

            {/* Pending State Advisory */}
            {docData.status === 'PENDING' && (
              <div className="mx-6 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs space-y-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span className="font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300 text-[11px]">
                    Step Instructions: Application Received &amp; Queued for Intake
                  </span>
                </div>
                <p className="text-amber-800 dark:text-amber-300 leading-relaxed text-[11px]">
                  Your application has been received into the queue and is pending intake by desk officers during barangay office hours (Mon-Fri, 8:00 AM - 5:00 PM).
                </p>
              </div>
            )}

            {/* Completed State Advisory */}
            {docData.status === 'COMPLETED' && (
              <div className="mx-6 p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-900/60 text-xs space-y-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span className="font-bold uppercase tracking-wider text-purple-900 dark:text-purple-300 text-[11px]">
                    Step Instructions: Certificate Officially Claimed &amp; Released
                  </span>
                </div>
                <p className="text-purple-800 dark:text-purple-300 leading-relaxed text-[11px]">
                  This certificate has been completed and released to the applicant. The dry seal has been affixed and this record is permanently logged for verification.
                </p>
              </div>
            )}

            {/* 4 Step Progress Flow */}
            <div className="px-6 py-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[11px]">
                <div
                  className={`p-3 rounded-xl border font-bold transition ${
                    getStepStatus(1) === 'completed'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                      : 'bg-slate-50 dark:bg-[#152747] border-slate-200 dark:border-blue-900/40 text-slate-400'
                  }`}
                >
                  1. Received
                </div>
                <div
                  className={`p-3 rounded-xl border font-bold transition ${
                    getStepStatus(2) === 'rejected'
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800/60 text-rose-800 dark:text-rose-300 ring-2 ring-rose-500/20'
                      : getStepStatus(2) === 'completed'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                      : getStepStatus(2) === 'active'
                      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800/60 text-blue-800 dark:text-blue-300 ring-2 ring-blue-400/20'
                      : 'bg-slate-50 dark:bg-[#152747] border-slate-200 dark:border-blue-900/40 text-slate-400'
                  }`}
                >
                  {getStepStatus(2) === 'rejected' ? '2. Rejected' : '2. Processing'}
                </div>
                <div
                  className={`p-3 rounded-xl border font-bold transition ${
                    getStepStatus(3) === 'completed'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 ring-2 ring-emerald-400/20'
                      : 'bg-slate-50 dark:bg-[#152747] border-slate-200 dark:border-blue-900/40 text-slate-400'
                  }`}
                >
                  3. Ready for Pickup
                </div>
                <div
                  className={`p-3 rounded-xl border font-bold transition ${
                    getStepStatus(4) === 'completed'
                      ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-300 dark:border-purple-800/60 text-purple-800 dark:text-purple-300'
                      : 'bg-slate-50 dark:bg-[#152747] border-slate-200 dark:border-blue-900/40 text-slate-400'
                  }`}
                >
                  4. Completed
                </div>
              </div>
            </div>

            {/* Certificate Details Table */}
            <div className="mx-6 p-4 rounded-2xl bg-slate-50 dark:bg-[#152747] border border-slate-200 dark:border-blue-900/40 text-xs space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Applicant Name</span>
                  <p className="font-bold text-slate-800 dark:text-slate-100">{docData.fullName}</p>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Official Fee</span>
                  <p className="font-bold text-[#9C2007] dark:text-rose-400">
                    {docData.fee === 0 ? 'FREE' : `₱${docData.fee.toFixed(2)}`}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Purpose</span>
                  <p className="text-slate-700 dark:text-slate-200 font-medium">{docData.purpose}</p>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Date &amp; Time Filed</span>
                  <p className="text-slate-700 dark:text-slate-200 font-medium">
                    {formatPhDateTime(docData.createdAt)}
                  </p>
                </div>
                {docData.status === 'COMPLETED' && (
                  <div>
                    <span className="text-purple-600 dark:text-purple-400 font-bold uppercase text-[10px]">Date &amp; Time Released / Picked Up</span>
                    <p className="text-purple-700 dark:text-purple-300 font-bold">
                      {formatPhDateTime(docData.updatedAt || docData.createdAt)}
                    </p>
                  </div>
                )}
                {docData.status === 'READY_FOR_PICKUP' && (
                  <div>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold uppercase text-[10px]">Ready for Pickup Since</span>
                    <p className="text-emerald-700 dark:text-emerald-300 font-bold">
                      {formatPhDateTime(docData.updatedAt || docData.createdAt)}
                    </p>
                  </div>
                )}
                {(docData.status === 'PROCESSING' || docData.status === 'REJECTED') && (
                  <div>
                    <span className="text-slate-400 font-bold uppercase text-[10px]">
                      {docData.status === 'REJECTED' ? 'Date & Time Rejected' : 'Last Status Update'}
                    </span>
                    <p className="text-slate-700 dark:text-slate-200 font-medium">
                      {formatPhDateTime(docData.updatedAt || docData.createdAt)}
                    </p>
                  </div>
                )}
              </div>

              {docData.remarks && (
                <div className={`pt-3 border-t ${docData.status === 'REJECTED' ? 'border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/30 -mx-4 -mb-4 p-4 rounded-b-2xl' : 'border-slate-200 dark:border-blue-900/40'}`}>
                  <span className={`font-bold uppercase text-[10px] flex items-center gap-1.5 ${docData.status === 'REJECTED' ? 'text-rose-700 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'}`}>
                    <MessageSquare className="w-3.5 h-3.5" />
                    {docData.status === 'REJECTED' ? 'Official Rejection Feedback / Reason:' : 'Desk Officer Remarks:'}
                  </span>
                  <p className={`${docData.status === 'REJECTED' ? 'text-rose-900 dark:text-rose-200 font-semibold' : 'text-slate-600 dark:text-slate-300 italic'} mt-0.5`}>
                    &ldquo;{docData.remarks}&rdquo;
                  </p>
                </div>
              )}
            </div>

            {/* Certificate Audit Trail & Lifecycle Timestamps */}
            <div className="mx-6 mb-5 p-4 rounded-2xl bg-slate-50 dark:bg-[#080E1A] border border-slate-200/80 dark:border-blue-900/40 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#9C2007] dark:text-rose-400" />
                  <span>{isFil ? 'Certificate Audit Trail & Timestamps' : 'Certificate Audit Trail & Lifecycle'}</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400">Asia/Manila (PHT)</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#0E1B33] border border-slate-200/70 dark:border-blue-900/40">
                  <p className="text-[10px] font-bold uppercase text-slate-400">1. Received</p>
                  <p className="text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                    {formatPhDateTime(docData.createdAt)}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#0E1B33] border border-slate-200/70 dark:border-blue-900/40">
                  <p className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400">2. Processing</p>
                  <p className="text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                    {docData.processingAt ? formatPhDateTime(docData.processingAt) : '—'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#0E1B33] border border-slate-200/70 dark:border-blue-900/40">
                  <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">3. Ready Pickup</p>
                  <p className="text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                    {docData.readyAt ? formatPhDateTime(docData.readyAt) : '—'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#0E1B33] border border-slate-200/70 dark:border-blue-900/40">
                  <p className="text-[10px] font-bold uppercase text-purple-700 dark:text-purple-400">
                    4. {docData.status === 'REJECTED' ? 'Rejected' : 'Completed'}
                  </p>
                  <p className="text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                    {docData.completedAt
                      ? formatPhDateTime(docData.completedAt)
                      : docData.rejectedAt
                      ? formatPhDateTime(docData.rejectedAt)
                      : docData.status === 'COMPLETED' || docData.status === 'REJECTED'
                      ? formatPhDateTime(docData.updatedAt || docData.createdAt)
                      : '—'}
                  </p>
                </div>
              </div>

              {docData.auditTrail && docData.auditTrail.length > 0 && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-blue-900/40 space-y-2.5">
                  {docData.auditTrail.map((log) => (
                    <div key={log.id} className="flex items-start gap-2.5 text-xs">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300">
                            {log.action.replace(/_/g, ' ')}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {formatPhDateTime(log.timestamp)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-700 dark:text-slate-300">{log.details}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          Processed by: <strong className="text-slate-700 dark:text-slate-300">{log.actor}</strong>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-6 pb-6 border-t border-slate-100 dark:border-blue-900/40 pt-4 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs">
              <div>
                <Link
                  href={`/verify/${docData.trackingNumber}`}
                  className="text-[#9C2007] dark:text-rose-400 font-bold flex items-center gap-1.5 hover:underline"
                >
                  <FileText className="w-4 h-4" /> View Digital Verification Record
                </Link>
                <p className="text-[10px] text-slate-400">Click to check civil registry authenticity</p>
              </div>
              <span className="text-slate-400 text-[11px] text-center sm:text-right">
                Barangay Hall Window 2 &bull; Mon-Fri 8:00 AM - 5:00 PM
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-xs text-slate-500">Loading tracker...</div>}>
      <TrackContent />
    </Suspense>
  );
}
