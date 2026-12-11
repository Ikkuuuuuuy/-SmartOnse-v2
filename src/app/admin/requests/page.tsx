'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  FileText,
  Printer,
  CheckCircle2,
  Search,
  X,
  QrCode,
  Filter,
  RefreshCw,
  Trash2,
  Clock,
  AlertTriangle,
  XCircle,
  MessageSquare,
  MoreVertical,
  History,
  ShieldAlert,
  BellRing,
  Eye,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import TablePagination from '@/components/ui/TablePagination';
import TableSortHeader from '@/components/ui/TableSortHeader';
import QRCodeImage from '@/components/ui/QRCodeImage';
import { broadcastDocSync, subscribeDocSync } from '@/lib/realtimeSync';
import { evaluateArtaSla } from '@/lib/arta';

export interface ClearanceRequest {
  id: string;
  trackingNumber: string;
  userId?: string | null;
  fullName: string;
  documentType: string;
  processingDays?: number;
  fee: number;
  status: 'PENDING' | 'PROCESSING' | 'READY_FOR_PICKUP' | 'COMPLETED' | 'REJECTED';
  purpose: string;
  address: string;
  contactNumber: string;
  createdAt: string;
  createdAtIso?: string;
  processingAt?: string | null;
  readyAt?: string | null;
  completedAt?: string | null;
  rejectedAt?: string | null;
  finishedAt?: string | null;
  remarks?: string | null;
  pickupDate?: string | null;
}

interface CertificateAuditEntry {
  id: string;
  action: string;
  actor: string;
  details: string;
  ip: string;
  timestamp: string;
}

const PRESET_REJECTION_REASONS = [
  'Incomplete supporting requirements or invalid identification submitted.',
  'Applicant residency could not be verified in Barangay Onse Registry (RBI).',
  'Discrepancy found in applicant personal details and official records.',
  'Derogatory record or unresolved Lupong Tagapamayapa case pending.',
  'Commercial clearance requires DTI/SEC business registration and lease contract.',
  'Duplicate request is already currently active under another tracking code.',
];

const INITIAL_REQUESTS: ClearanceRequest[] = [];
/*
const DEPRECATED_MOCK_REQUESTS: ClearanceRequest[] = [
  {
    id: '1',
    trackingNumber: 'ONSE-2026-9045',
    fullName: 'Roberto Mendoza',
    documentType: 'Certificate of Residency',
    fee: 30.0,
    status: 'PENDING',
    purpose: 'Opening Bank Account',
    address: '88 Onse Compound, San Juan City',
    contactNumber: '09183456789',
    createdAt: '2026-08-28 14:30',
  },
  {
    id: '2',
    trackingNumber: 'ONSE-2026-9012',
    fullName: 'Maria Clara Santos',
    documentType: 'Certificate of Indigency',
    fee: 0.0,
    status: 'PROCESSING',
    purpose: 'Medical and Hospital Assistance',
    address: '45 Blumentritt St., Barangay Onse, San Juan City',
    contactNumber: '09172345678',
    createdAt: '2026-08-27 11:15',
  },
  {
    id: '3',
    trackingNumber: 'ONSE-2026-8891',
    fullName: 'Juan Dela Cruz',
    documentType: 'Barangay Clearance',
    fee: 50.0,
    status: 'READY_FOR_PICKUP',
    purpose: 'Local Employment Application',
    address: '124 Gomez St., Barangay Onse, San Juan City',
    contactNumber: '09171234567',
    createdAt: '2026-08-27 09:40',
  },
  {
    id: '4',
    trackingNumber: 'ONSE-2026-8840',
    fullName: 'Danilo A. Florano',
    documentType: 'First Time Jobseeker Certificate',
    fee: 0.0,
    status: 'COMPLETED',
    purpose: 'BPO Job Application (R.A. 11261)',
    address: '55 A. Luna St., Barangay Onse',
    contactNumber: '09201119988',
    createdAt: '2026-08-26 16:20',
  },
  {
    id: '5',
    trackingNumber: 'ONSE-2026-8815',
    fullName: 'Crisostomo Ibarra',
    documentType: 'Barangay Business Clearance',
    fee: 250.0,
    status: 'READY_FOR_PICKUP',
    purpose: 'Bakery Business Permit Renewal',
    address: '12 N. Domingo St., Barangay Onse',
    contactNumber: '09194445566',
    createdAt: '2026-08-26 13:05',
  },
  {
    id: '6',
    trackingNumber: 'ONSE-2026-8790',
    fullName: 'Elias Salome',
    documentType: 'Barangay Clearance',
    fee: 50.0,
    status: 'PROCESSING',
    purpose: 'Philippine Passport Renewal',
    address: '204 F. Manalo St., Barangay Onse',
    contactNumber: '09153337711',
    createdAt: '2026-08-25 15:45',
  },
  {
    id: '7',
    trackingNumber: 'ONSE-2026-8755',
    fullName: 'Sisa Tiago',
    documentType: 'Certificate of Indigency',
    fee: 0.0,
    status: 'READY_FOR_PICKUP',
    purpose: 'DSWD AICS Financial Assistance',
    address: '77 Lt. Artiaga St., Barangay Onse',
    contactNumber: '09162228844',
    createdAt: '2026-08-25 10:10',
  },
  {
    id: '8',
    trackingNumber: 'ONSE-2026-8720',
    fullName: 'Basilio M. Evangelista',
    documentType: 'Certificate of Residency',
    fee: 30.0,
    status: 'COMPLETED',
    purpose: 'School Scholarship Requirement',
    address: '109 Gomez St., Barangay Onse',
    contactNumber: '09223334455',
    createdAt: '2026-08-24 14:15',
  },
  {
    id: '9',
    trackingNumber: 'ONSE-2026-8692',
    fullName: 'Crispin M. Evangelista',
    documentType: 'First Time Jobseeker Certificate',
    fee: 0.0,
    status: 'COMPLETED',
    purpose: 'Entry Level IT Trainee (R.A. 11261)',
    address: '109 Gomez St., Barangay Onse',
    contactNumber: '09223334456',
    createdAt: '2026-08-24 11:20',
  },
  {
    id: '10',
    trackingNumber: 'ONSE-2026-8650',
    fullName: 'Paulita Gomez',
    documentType: 'Barangay Clearance',
    fee: 50.0,
    status: 'PENDING',
    purpose: 'Postal ID Application',
    address: '33 J.V. Panganiban St., Barangay Onse',
    contactNumber: '09175556677',
    createdAt: '2026-08-23 16:50',
  },
  {
    id: '11',
    trackingNumber: 'ONSE-2026-8622',
    fullName: 'Isagani R. Villanueva',
    documentType: 'Barangay Clearance',
    fee: 50.0,
    status: 'PROCESSING',
    purpose: 'TIN ID Registration',
    address: '15 Onse Compound, San Juan City',
    contactNumber: '09186667788',
    createdAt: '2026-08-23 10:35',
  },
  {
    id: '12',
    trackingNumber: 'ONSE-2026-8590',
    fullName: 'Donya Victorina Delos Reyes',
    documentType: 'Barangay Business Clearance',
    fee: 250.0,
    status: 'REJECTED',
    remarks: 'Lacked DTI Business Name Registration and Commercial Lease Contract proof.',
    purpose: 'Commercial Space Sublease Permit',
    address: '60 Blumentritt St., Barangay Onse',
    contactNumber: '09197778899',
    createdAt: '2026-08-22 17:00',
  },
  {
    id: '13',
    trackingNumber: 'ONSE-2026-8565',
    fullName: 'Tiburcio De Espadaña',
    documentType: 'Certificate of Residency',
    fee: 30.0,
    status: 'COMPLETED',
    purpose: 'Senior Citizen OSCA Registration',
    address: '60 Blumentritt St., Barangay Onse',
    contactNumber: '09208889900',
    createdAt: '2026-08-22 13:40',
  },
  {
    id: '14',
    trackingNumber: 'ONSE-2026-8530',
    fullName: 'Padre Florentino Santos',
    documentType: 'Barangay Clearance',
    fee: 50.0,
    status: 'COMPLETED',
    purpose: 'Legal Affidavit of Guardianship',
    address: '18 N. Domingo St., Barangay Onse',
    contactNumber: '09179990011',
    createdAt: '2026-08-21 09:15',
  },
  {
    id: '15',
    trackingNumber: 'ONSE-2026-8501',
    fullName: 'Simoun Ibarra',
    documentType: 'Barangay Business Clearance',
    fee: 250.0,
    status: 'COMPLETED',
    purpose: 'Jewelry & Gem Trading Shop',
    address: '22 Lt. Artiaga St., Barangay Onse',
    contactNumber: '09181112233',
    createdAt: '2026-08-20 15:25',
  },
  // --- Page 2 items ---
  {
    id: '16',
    trackingNumber: 'ONSE-2026-8480',
    fullName: 'Placido Penitente',
    documentType: 'Certificate of Indigency',
    fee: 0.0,
    status: 'COMPLETED',
    purpose: 'Hospital Confinement Medical Waiver',
    address: '92 A. Luna St., Barangay Onse',
    contactNumber: '09192223344',
    createdAt: '2026-08-19 14:10',
  },
  {
    id: '17',
    trackingNumber: 'ONSE-2026-8452',
    fullName: 'Juli De Dios',
    documentType: 'First Time Jobseeker Certificate',
    fee: 0.0,
    status: 'COMPLETED',
    purpose: 'Nursing Attendant Trainee (R.A. 11261)',
    address: '41 Gomez St., Barangay Onse',
    contactNumber: '09203334455',
    createdAt: '2026-08-18 11:30',
  },
  {
    id: '18',
    trackingNumber: 'ONSE-2026-8420',
    fullName: 'Kabesang Tales',
    documentType: 'Certificate of Residency',
    fee: 30.0,
    status: 'COMPLETED',
    purpose: 'Property Ownership Verification Documentation',
    address: '41 Gomez St., Barangay Onse',
    contactNumber: '09214445566',
    createdAt: '2026-08-17 16:45',
  },
  {
    id: '19',
    trackingNumber: 'ONSE-2026-8395',
    fullName: 'Tandang Selo',
    documentType: 'Certificate of Indigency',
    fee: 0.0,
    status: 'COMPLETED',
    purpose: 'Dialysis Treatment Subsidy',
    address: '41 Gomez St., Barangay Onse',
    contactNumber: '09225556677',
    createdAt: '2026-08-16 10:00',
  },
  {
    id: '20',
    trackingNumber: 'ONSE-2026-8360',
    fullName: 'Macaraig San Pedro',
    documentType: 'Certificate of Residency',
    fee: 30.0,
    status: 'COMPLETED',
    purpose: 'Driver License Application (LTO)',
    address: '112 F. Manalo St., Barangay Onse',
    contactNumber: '09236667788',
    createdAt: '2026-08-15 15:10',
  },
  {
    id: '21',
    trackingNumber: 'ONSE-2026-8325',
    fullName: 'Sandoval Rivera',
    documentType: 'Barangay Clearance',
    fee: 50.0,
    status: 'COMPLETED',
    purpose: 'Civil Service Examination Requirement',
    address: '78 J.V. Panganiban St., Barangay Onse',
    contactNumber: '09247778899',
    createdAt: '2026-08-14 09:25',
  },
  {
    id: '22',
    trackingNumber: 'ONSE-2026-8290',
    fullName: 'Pecson Alcantara',
    documentType: 'Barangay Clearance',
    fee: 50.0,
    status: 'COMPLETED',
    purpose: 'NBI Clearance Renewal Supporting Doc',
    address: '5 Blumentritt St., Barangay Onse',
    contactNumber: '09258889900',
    createdAt: '2026-08-13 14:00',
  },
];
*/

export default function AdminRequestsPage() {
  const [requests, setRequests] = useState<ClearanceRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortField, setSortField] = useState('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc'); // Default: FIFO (First-In, First-Out: Oldest First)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [selectedRequest, setSelectedRequest] = useState<ClearanceRequest | null>(null);

  // Rejection Feedback Modal State
  const [rejectModalRequest, setRejectModalRequest] = useState<ClearanceRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionError, setRejectionError] = useState<string | null>(null);
  const [isSubmittingRejection, setIsSubmittingRejection] = useState(false);

  // Row Action Dropdown Menu State
  const [activeActionMenuId, setActiveActionMenuId] = useState<string | null>(null);

  // ARTA Warning Pop-up State
  const [showArtaPopup, setShowArtaPopup] = useState(false);
  const [artaPopupDismissed, setArtaPopupDismissed] = useState(false);

  // Certificate Detail View State (Replaces table when viewing a single request)
  const [viewDetailRequest, setViewDetailRequest] = useState<ClearanceRequest | null>(null);
  const [pendingViewCode, setPendingViewCode] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<CertificateAuditEntry[]>([]);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.action-menu-container')) {
        setActiveActionMenuId(null);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const fetchRequests = async (options?: { silent?: boolean }) => {
    if (!options?.silent) setIsLoading(true);
    try {
      const res = await fetch(`/api/admin/requests?sort=asc&_ts=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.requests)) {
        setRequests(data.requests);
      }
    } catch (err) {
      console.error('Failed to fetch requests from API:', err);
    } finally {
      if (!options?.silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const search = params.get('search');
      const status = params.get('status');
      const viewCode = params.get('view');
      if (search) setSearchTerm(search);
      if (status) setStatusFilter(status);
      if (viewCode) setPendingViewCode(viewCode);
    }

    // Real-time auto-sync of admin request queue (5s visible polling + BroadcastChannel + focus)
    const syncSilent = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchRequests({ silent: true });
      }
    };
    const interval = setInterval(syncSilent, 5000);
    window.addEventListener('focus', syncSilent);
    const unsubscribeSync = subscribeDocSync(() => fetchRequests({ silent: true }));

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', syncSilent);
      unsubscribeSync();
    };
  }, []);

  const updateStatus = async (id: string, newStatus: any, remarks?: string) => {
    // Find target request before optimistic update
    const target = requests.find((r) => r.id === id) || (selectedRequest?.id === id ? selectedRequest : null);

    // Optimistic UI update
    setRequests((prev) =>
      prev.map((r) =>
        r.id === id
          ? { ...r, status: newStatus, ...(remarks !== undefined ? { remarks } : {}) }
          : r
      )
    );
    if (selectedRequest && selectedRequest.id === id) {
      setSelectedRequest((prev) =>
        prev
          ? { ...prev, status: newStatus, ...(remarks !== undefined ? { remarks } : {}) }
          : null
      );
    }

    try {
      const payload: Record<string, any> = { id, status: newStatus };
      if (remarks !== undefined) payload.remarks = remarks;
      const res = await fetch('/api/admin/requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const resData = await res.json().catch(() => null);
        if (resData?.request) {
          const patchFields = {
            status: resData.request.status,
            remarks: resData.request.remarks,
            pickupDate: resData.request.pickupDate,
            processingAt: resData.request.processingAt,
            readyAt: resData.request.readyAt,
            completedAt: resData.request.completedAt,
            rejectedAt: resData.request.rejectedAt,
            finishedAt: resData.request.finishedAt,
          };
          setRequests((prev) =>
            prev.map((r) => (r.id === id ? { ...r, ...patchFields } : r))
          );
          if (viewDetailRequest && viewDetailRequest.id === id) {
            setViewDetailRequest((prev) => (prev ? { ...prev, ...patchFields } : null));
            fetchAuditLogsFor(target?.trackingNumber || viewDetailRequest.trackingNumber);
          }
        }
        // Notify all open resident /track tabs and notification bells in real time
        broadcastDocSync({
          type: 'STATUS_UPDATED',
          trackingNumber: target?.trackingNumber,
          status: newStatus,
        });
      }
    } catch (err) {
      console.error('Failed to persist status change:', err);
    }
  };

  const handleStatusSelect = (r: ClearanceRequest, newStatus: string) => {
    if (newStatus === 'REJECTED') {
      setRejectModalRequest(r);
      setRejectionReason(r.remarks || '');
      setRejectionError(null);
    } else {
      updateStatus(r.id, newStatus);
    }
  };

  const handleConfirmRejection = async () => {
    if (!rejectModalRequest) return;
    const trimmed = rejectionReason.trim();
    if (!trimmed) {
      setRejectionError('Please provide a specific message or feedback explaining why this certificate request is rejected.');
      return;
    }

    setIsSubmittingRejection(true);
    try {
      await updateStatus(rejectModalRequest.id, 'REJECTED', trimmed);
      setRejectModalRequest(null);
      setRejectionReason('');
      setRejectionError(null);
    } catch (err) {
      console.error('Failed to reject request:', err);
      setRejectionError('An error occurred while saving rejection feedback.');
    } finally {
      setIsSubmittingRejection(false);
    }
  };

  // Official Receipt Number input for certificate footer (OR No: _________)
  const [orNumber, setOrNumber] = useState<string>('');

  const getOrdinalDay = (day: number) => {
    if (day > 3 && day < 21) return `${day}th`;
    switch (day % 10) {
      case 1:
        return `${day}st`;
      case 2:
        return `${day}nd`;
      case 3:
        return `${day}rd`;
      default:
        return `${day}th`;
    }
  };

  const getCertificateBody = (req: ClearanceRequest) => {
    const typeLower = req.documentType.toLowerCase();
    const purpose = req.purpose || 'General Legal Requirement';

    if (typeLower.includes('residency')) {
      return {
        heading: 'C E R T I F I C A T E',
        secondParagraph: `This certification is issued upon request of aforementioned for verification of residency as a requirement for ${purpose}.`,
      };
    }
    if (typeLower.includes('indigency')) {
      return {
        heading: 'C E R T I F I C A T E   O F   I N D I G E N C Y',
        secondParagraph: `This certification is issued upon request of aforementioned to certify that he/she belongs to an indigent family in this barangay, as a requirement for ${purpose}.`,
      };
    }
    if (typeLower.includes('jobseeker')) {
      return {
        heading: 'C E R T I F I C A T E',
        secondParagraph: `This certification is issued upon request of aforementioned pursuant to Republic Act No. 11261 (First Time Jobseekers Assistance Act) as a requirement for ${purpose}.`,
      };
    }
    if (typeLower.includes('business')) {
      return {
        heading: 'B A R A N G A Y   B U S I N E S S   C L E A R A N C E',
        secondParagraph: `This certification is issued upon request of aforementioned for verification of business operation and barangay endorsement as a requirement for ${purpose}.`,
      };
    }
    return {
      heading: 'C E R T I F I C A T E',
      secondParagraph: `This certification is issued upon request of aforementioned for verification of residency and good standing as a requirement for ${purpose}.`,
    };
  };

  const handlePrint = () => {
    if (!selectedRequest || typeof window === 'undefined') return;
    const nowPh = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila' }));
    const ordinalDay = getOrdinalDay(nowPh.getDate());
    const monthYear = nowPh.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const certInfo = getCertificateBody(selectedRequest);
    const cleanAddr = selectedRequest.address.replace(/,?\s*Barangay Onse.*$/i, '').trim();

    const printWin = window.open('', '_blank', 'width=850,height=1100');
    if (!printWin) {
      window.print();
      return;
    }

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Certificate - ${selectedRequest.fullName} (${selectedRequest.trackingNumber})</title>
          <style>
            @page { size: 8.5in 11in; margin: 0; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            html, body {
              width: 8.5in;
              height: 11in;
              margin: 0;
              padding: 0;
              font-family: Arial, Helvetica, sans-serif;
              color: #111111;
              background: #ffffff;
            }
            .cert-page {
              position: relative;
              width: 8.5in;
              height: 11in;
              background-image: url('/images/barangay-onse-letterhead.jpg');
              background-size: 100% 100%;
              background-repeat: no-repeat;
              background-position: center;
              padding: 2.55in 1.05in 1.35in 1.05in;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
            }
            .cert-title {
              text-align: center;
              font-size: 20px;
              font-weight: 800;
              letter-spacing: 0.22em;
              text-decoration: underline;
              text-underline-offset: 5px;
              margin: 8px 0 36px 0;
              color: #111111;
            }
            .cert-body p {
              font-size: 15.5px;
              line-height: 1.55;
              margin: 0 0 26px 0;
              text-indent: 0.65in;
              text-align: left;
              color: #111111;
            }
            .cert-body strong {
              font-weight: 800;
            }
            .sig-row {
              display: flex;
              justify-content: flex-end;
              margin-top: 38px;
              padding-right: 0.25in;
            }
            .sig-block {
              text-align: left;
              min-width: 220px;
            }
            .sig-script {
              font-family: 'Brush Script MT', 'Segoe Script', 'Lucida Handwriting', cursive;
              font-size: 32px;
              color: #111111;
              line-height: 1;
              margin-bottom: -4px;
              padding-left: 4px;
            }
            .sig-name {
              font-size: 15px;
              font-weight: 800;
              letter-spacing: 0.03em;
              color: #111111;
              text-transform: uppercase;
            }
            .sig-role {
              font-size: 13px;
              color: #222222;
              line-height: 1.3;
            }
            .footer-or {
              margin-top: auto;
              padding-left: 0.15in;
              padding-bottom: 0.35in;
              font-size: 12px;
              font-weight: 700;
              line-height: 1.35;
              color: #111111;
            }
            .or-line {
              display: inline-block;
              min-width: 145px;
              border-bottom: 1.5px solid #111111;
              padding: 0 4px;
              font-family: 'Courier New', monospace;
            }
          </style>
        </head>
        <body>
          <div class="cert-page">
            <div>
              <div class="cert-title">${certInfo.heading}</div>
              <div class="cert-body">
                <p>
                  This is to certify that <strong>${selectedRequest.fullName.toUpperCase()}</strong>,
                  is a resident of ${cleanAddr}, Barangay Onse, City of San Juan Metro Manila.
                </p>
                <p>
                  ${certInfo.secondParagraph}
                </p>
                <p>
                  Given this ${ordinalDay} day of ${monthYear} at the Barangay Onse Hall, City of San Juan Metro Manila.
                </p>
              </div>

              <div class="sig-row">
                <div class="sig-block">
                  <div style="height: 36px;"></div>
                  <div class="sig-name">ROBERTO B. ALBA</div>
                  <div class="sig-role">Punong Barangay</div>
                  <div class="sig-role">Barangay Onse SJMM</div>
                </div>
              </div>
            </div>

            <div class="footer-or">
              <div>OR No: <span class="or-line">${orNumber || ''}</span></div>
              <div>Valid within 6 months after Issuance</div>
              <div>Not valid without Brgy. Onse seal</div>
            </div>
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.focus();
                window.print();
              }, 300);
            };
          </script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  const handleDeleteRequest = async (id: string, trackingNumber: string) => {
    if (!window.confirm(`Are you sure you want to remove request ${trackingNumber}?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/requests?id=${id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRequests((prev) => prev.filter((r) => r.id !== id));
      } else {
        alert(data.error || 'Failed to delete request.');
      }
    } catch (err) {
      console.error('Failed to delete request:', err);
      alert('An error occurred while deleting request.');
    }
  };

  // Sort handler
  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'createdAt' ? 'asc' : 'desc');
    }
    setCurrentPage(1);
  };

  const urgentArtaRequests = useMemo(() => {
    return requests
      .map((r) => ({
        request: r,
        sla: evaluateArtaSla({
          createdAt: r.createdAtIso || r.createdAt,
          status: r.status,
          processingDays: r.processingDays,
        }),
      }))
      .filter((item) => item.sla.isUrgent);
  }, [requests]);

  useEffect(() => {
    if (!isLoading && urgentArtaRequests.length > 0 && !artaPopupDismissed) {
      setShowArtaPopup(true);
    }
  }, [isLoading, urgentArtaRequests.length, artaPopupDismissed]);

  const fetchAuditLogsFor = async (trackingNumber: string) => {
    setLoadingAuditLogs(true);
    try {
      const res = await fetch(`/api/admin/requests?auditFor=${encodeURIComponent(trackingNumber)}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.logs)) {
        setAuditLogs(data.logs);
      }
    } catch {
      // Ignore transient network error
    } finally {
      setLoadingAuditLogs(false);
    }
  };

  const openRequestDetailView = (req: ClearanceRequest) => {
    setViewDetailRequest(req);
    setAuditLogs([]);
    fetchAuditLogsFor(req.trackingNumber);
  };

  useEffect(() => {
    if (pendingViewCode && requests.length > 0) {
      const matched = requests.find(
        (r) => r.trackingNumber.toLowerCase() === pendingViewCode.toLowerCase() || r.id === pendingViewCode
      );
      if (matched) {
        openRequestDetailView(matched);
        setPendingViewCode(null);
      }
    }
  }, [pendingViewCode, requests]);

  // Filtering + Sorting (Active queue oldest-first on top; Completed/Rejected archived at bottom)
  const processedRequests = useMemo(() => {
    const isFinished = (status: string) => status === 'COMPLETED' || status === 'REJECTED';

    return requests
      .filter((r) => {
        const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
        const q = searchTerm.toLowerCase();
        const matchesSearch =
          r.trackingNumber.toLowerCase().includes(q) ||
          r.fullName.toLowerCase().includes(q) ||
          r.documentType.toLowerCase().includes(q) ||
          r.purpose.toLowerCase().includes(q) ||
          r.address.toLowerCase().includes(q);
        return matchesStatus && matchesSearch;
      })
      .sort((a: any, b: any) => {
        if (sortField === 'createdAt') {
          const finA = isFinished(a.status) ? 1 : 0;
          const finB = isFinished(b.status) ? 1 : 0;
          if (finA !== finB) return finA - finB;

          const timeA = new Date(a.createdAtIso || a.createdAt).getTime();
          const timeB = new Date(b.createdAtIso || b.createdAt).getTime();
          return sortDirection === 'asc' ? timeA - timeB : timeB - timeA;
        }

        let valA = a[sortField];
        let valB = b[sortField];

        if (typeof valA === 'string') valA = valA.toLowerCase();
        if (typeof valB === 'string') valB = valB.toLowerCase();

        if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
  }, [requests, searchTerm, statusFilter, sortField, sortDirection]);

  // Paginated items
  const paginatedRequests = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return processedRequests.slice(startIndex, startIndex + pageSize);
  }, [processedRequests, currentPage, pageSize]);

  const detailSla = viewDetailRequest
    ? evaluateArtaSla({
      createdAt: viewDetailRequest.createdAtIso || viewDetailRequest.createdAt,
      status: viewDetailRequest.status,
      processingDays: viewDetailRequest.processingDays,
    })
    : null;

  const getDetailStepState = (step: number, status: ClearanceRequest['status']) => {
    if (status === 'REJECTED') {
      if (step === 1) return 'done';
      if (step === 2) return 'rejected';
      return 'upcoming';
    }
    const rank =
      status === 'COMPLETED'
        ? 4
        : status === 'READY_FOR_PICKUP'
          ? 3
          : status === 'PROCESSING'
            ? 2
            : 1;
    if (step < rank || (step === 4 && status === 'COMPLETED')) return 'done';
    if (step === rank) return 'active';
    return 'upcoming';
  };

  return (
    <div className="space-y-6 font-sans text-slate-800 dark:text-slate-100">
      {viewDetailRequest && detailSla ? (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Top Action & Breadcrumb Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-[#0B1528] p-6 rounded-3xl border border-slate-200/80 dark:border-blue-900/40 shadow-xs">
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setViewDetailRequest(null)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-[#9C2007] dark:hover:text-rose-400 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to list</span>
              </button>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight font-mono">
                {viewDetailRequest.trackingNumber}
              </h1>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${viewDetailRequest.status === 'READY_FOR_PICKUP'
                      ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40'
                      : viewDetailRequest.status === 'PROCESSING'
                        ? 'bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800/40'
                        : viewDetailRequest.status === 'COMPLETED'
                          ? 'bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800/40'
                          : viewDetailRequest.status === 'REJECTED'
                            ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/40'
                            : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/40'
                    }`}
                >
                  &bull; {viewDetailRequest.status.replace(/_/g, ' ')}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-[#0E1B33] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-blue-900/40">
                  {viewDetailRequest.documentType}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${detailSla.status === 'OVERDUE'
                      ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                      : detailSla.status === 'DUE_SOON'
                        ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                        : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                    }`}
                >
                  {detailSla.label}
                </span>
              </div>
            </div>

            {/* Right Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              {viewDetailRequest.status === 'PENDING' && (
                <>
                  <button
                    type="button"
                    onClick={() => updateStatus(viewDetailRequest.id, 'PROCESSING')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                    <span>Accept &amp; Move to Processing</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusSelect(viewDetailRequest, 'REJECTED')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold transition cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Reject</span>
                  </button>
                </>
              )}
              {viewDetailRequest.status === 'PROCESSING' && (
                <>
                  <button
                    type="button"
                    onClick={() => updateStatus(viewDetailRequest.id, 'READY_FOR_PICKUP')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                    <span>Mark Ready for Pickup</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusSelect(viewDetailRequest, 'REJECTED')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold transition cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Reject</span>
                  </button>
                </>
              )}
              {viewDetailRequest.status === 'READY_FOR_PICKUP' && (
                <button
                  type="button"
                  onClick={() => updateStatus(viewDetailRequest.id, 'COMPLETED')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Mark Completed (Claimed)</span>
                </button>
              )}
              {viewDetailRequest.status !== 'REJECTED' && (
                <button
                  type="button"
                  onClick={() => setSelectedRequest(viewDetailRequest)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0E1B33] hover:bg-slate-200 dark:hover:bg-[#152747] text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-blue-900/50 text-xs font-bold transition cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-[#9C2007] dark:text-rose-400" />
                  <span>Print Certificate</span>
                </button>
              )}
            </div>
          </div>

          {/* Certificate Process Track (4-Step Horizontal Stepper) */}
          <div className="bg-white dark:bg-[#0B1528] p-6 sm:p-8 rounded-3xl border border-slate-200/80 dark:border-blue-900/40 shadow-xs space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                Certificate Process Track &mdash; {viewDetailRequest.trackingNumber}
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {detailSla.detail}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 relative">
              {[
                { step: 1, title: 'Pending (Filed)', time: viewDetailRequest.createdAt },
                {
                  step: 2,
                  title: viewDetailRequest.status === 'REJECTED' ? 'Rejected' : 'Processing',
                  time:
                    viewDetailRequest.status === 'REJECTED'
                      ? viewDetailRequest.rejectedAt || viewDetailRequest.finishedAt
                      : viewDetailRequest.processingAt,
                },
                { step: 3, title: 'Ready for Pickup', time: viewDetailRequest.readyAt },
                {
                  step: 4,
                  title: 'Completed',
                  time:
                    viewDetailRequest.completedAt ||
                    (viewDetailRequest.status === 'COMPLETED' ? viewDetailRequest.finishedAt : null),
                },
              ].map((s) => {
                const state = getDetailStepState(s.step, viewDetailRequest.status);
                return (
                  <div
                    key={s.step}
                    className={`p-4 rounded-2xl border transition ${state === 'done'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                        : state === 'active'
                          ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700'
                          : state === 'rejected'
                            ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                            : 'bg-slate-50 dark:bg-[#0E1B33]/60 border-slate-200/70 dark:border-blue-900/40 opacity-75'
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${state === 'done'
                            ? 'bg-emerald-600 text-white'
                            : state === 'active'
                              ? 'bg-amber-500 text-white ring-4 ring-amber-200 dark:ring-amber-900/40'
                              : state === 'rejected'
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                      >
                        {state === 'done' ? '✓' : state === 'rejected' ? '✕' : s.step}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900 dark:text-white truncate">{s.title}</p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {s.time ? `${s.time} PHT` : 'Awaiting'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2-Column Information Cards: Request Details (Left) & Approval History & Audit Trail (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Card: Request Details */}
            <div className="bg-white dark:bg-[#0B1528] p-6 sm:p-8 rounded-3xl border border-slate-200/80 dark:border-blue-900/40 shadow-xs space-y-4">
              <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider border-b border-slate-100 dark:border-blue-900/40 pb-3">
                Request Details
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-blue-900/40 text-xs">
                {[
                  { label: 'Tracking Number', value: viewDetailRequest.trackingNumber, mono: true },
                  { label: 'Applicant Name', value: viewDetailRequest.fullName, bold: true },
                  { label: 'Certificate Type', value: viewDetailRequest.documentType, bold: true },
                  { label: 'Purpose', value: viewDetailRequest.purpose },
                  { label: 'Residential Address', value: viewDetailRequest.address },
                  {
                    label: 'Contact Number',
                    value:
                      viewDetailRequest.contactNumber && viewDetailRequest.contactNumber !== 'Unprovided'
                        ? viewDetailRequest.contactNumber
                        : '—',
                    mono: true,
                  },
                  {
                    label: 'Certificate Fee',
                    value: viewDetailRequest.fee === 0 ? 'FREE' : `₱${viewDetailRequest.fee.toFixed(2)}`,
                    bold: true,
                  },
                  { label: 'Filed Date (PHT)', value: `${viewDetailRequest.createdAt} PHT`, mono: true },
                  {
                    label: 'Finished Date (PHT)',
                    value: viewDetailRequest.finishedAt ? `${viewDetailRequest.finishedAt} PHT` : 'In Progress / Not Yet Finished',
                    mono: Boolean(viewDetailRequest.finishedAt),
                  },
                  { label: 'ARTA SLA Status', value: `${detailSla.label} (${detailSla.detail})` },
                  ...(viewDetailRequest.remarks ? [{ label: 'Remarks / Feedback', value: viewDetailRequest.remarks }] : []),
                ].map((row) => (
                  <div key={row.label} className="py-3 flex items-start justify-between gap-4">
                    <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">{row.label}</span>
                    <span
                      className={`text-right text-slate-900 dark:text-white ${row.mono ? 'font-mono font-bold' : row.bold ? 'font-bold' : 'font-medium'
                        }`}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Card: Approval History & Audit Trail */}
            <div className="bg-white dark:bg-[#0B1528] p-6 sm:p-8 rounded-3xl border border-slate-200/80 dark:border-blue-900/40 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-blue-900/40 pb-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Approval History &amp; Audit Trail
                </h3>
                <span className="text-[11px] font-mono text-slate-400">Asia/Manila (PHT)</span>
              </div>

              {loadingAuditLogs ? (
                <p className="text-xs text-slate-500 py-8 text-center">Loading audit trail...</p>
              ) : auditLogs.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-[#0E1B33] border border-slate-200 dark:border-blue-900/40 text-center space-y-1">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Filed on {viewDetailRequest.createdAt} PHT
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No status transitions recorded in the audit log yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="flex items-start gap-3">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 mt-1.5 shrink-0 ring-4 ring-amber-100 dark:ring-amber-950/60" />
                      <div className="space-y-1 min-w-0 flex-1">
                        <span className="inline-block text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300">
                          {log.action.replace(/_/g, ' ')}
                        </span>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {log.actor} &bull; {log.timestamp} PHT
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                          {log.details}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#0B1528] p-6 rounded-3xl border border-slate-200/80 dark:border-blue-900/40 shadow-xs transition-colors">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 rounded-full inline-flex items-center">
                  FIFO Priority Queue • Oldest First
                </span>
                <span className="text-[10px] font-bold text-slate-400">&bull;</span>
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Barangay Onse</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
                Certificate Requests Queue
              </h1>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => fetchRequests()}
                disabled={isLoading}
                className="px-3.5 py-2 bg-slate-50 dark:bg-[#0E1B33] hover:bg-slate-100 dark:hover:bg-[#152747] border border-slate-200 dark:border-blue-900/40 rounded-2xl text-xs font-bold text-slate-600 dark:text-slate-300 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Refresh requests from database"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#9C2007] dark:text-rose-400 ${isLoading ? 'animate-spin' : ''}`} />
                <span>{isLoading ? 'Syncing...' : 'Refresh'}</span>
              </button>
              <div className="px-4 py-2 bg-slate-50 dark:bg-[#0E1B33] border border-slate-200 dark:border-blue-900/40 rounded-2xl text-xs font-bold text-slate-600 dark:text-slate-300">
                Total Requests: <strong className="text-slate-900 dark:text-white">{requests.length}</strong>
              </div>
            </div>
          </div>

          {/* ARTA R.A. 11032 Warning Banner when 1-Day SLA or Overdue requests exist */}
          {urgentArtaRequests.length > 0 && (
            <div className="rounded-3xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/35 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-amber-900 dark:text-amber-200">
                    ARTA R.A. 11032 Compliance Alert &bull; {urgentArtaRequests.length}{' '}
                    {urgentArtaRequests.length === 1 ? 'Request Needs' : 'Requests Need'} Action
                  </p>
                  <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5">
                    {urgentArtaRequests.filter((i) => i.sla.status === 'OVERDUE').length} overdue and{' '}
                    {urgentArtaRequests.filter((i) => i.sla.status === 'DUE_SOON').length} within the 1-working-day SLA window.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowArtaPopup(true)}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-[#0E1B33] text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 hover:bg-amber-100 text-xs font-black uppercase tracking-wider transition cursor-pointer"
                >
                  View Urgent List
                </button>
              </div>
            </div>
          )}

          {/* Main Table Card */}
          <div className="bg-white dark:bg-[#0B1528] rounded-3xl p-6 sm:p-8 border border-slate-200/80 dark:border-blue-900/40 shadow-xs space-y-6">
            {/* Search, Filter & Controls Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              {/* Search Input */}
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search by tracking code, applicant name, purpose, or address..."
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-[#0E1B33] border border-slate-200 dark:border-blue-900/60 rounded-2xl text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-1 focus:ring-[#9C2007] outline-none"
                />
                {searchTerm && (
                  <button
                    onClick={() => {
                      setSearchTerm('');
                      setCurrentPage(1);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Status Filter Dropdown & Quick Actions */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <Filter className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Status:</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="px-3 py-2 bg-slate-50 dark:bg-[#0E1B33] border border-slate-200 dark:border-blue-900/60 rounded-xl text-xs font-bold text-slate-900 dark:text-white cursor-pointer outline-none focus:ring-1 focus:ring-[#9C2007]"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="PENDING">Pending</option>
                    <option value="PROCESSING">Processing</option>
                    <option value="READY_FOR_PICKUP">Ready for Pickup</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                </div>

              </div>
            </div>

            {/* Requests Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#080E1A] text-slate-400 uppercase tracking-wider text-[10px] font-bold border-b border-slate-100 dark:border-blue-900/40">
                  <tr>
                    <TableSortHeader
                      field="trackingNumber"
                      currentField={sortField}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                      label="Tracking Code"
                    />
                    <TableSortHeader
                      field="fullName"
                      currentField={sortField}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                      label="Applicant"
                    />
                    <TableSortHeader
                      field="documentType"
                      currentField={sortField}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                      label="Certificate Type"
                    />
                    <TableSortHeader
                      field="purpose"
                      currentField={sortField}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                      label="Purpose"
                    />
                    <TableSortHeader
                      field="fee"
                      currentField={sortField}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                      label="Fee"
                    />
                    <TableSortHeader
                      field="createdAt"
                      currentField={sortField}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                      label="Filed (PHT)"
                    />
                    <th className="py-3 px-4">Finished (PHT)</th>
                    <th className="py-3 px-4">ARTA SLA</th>
                    <TableSortHeader
                      field="status"
                      currentField={sortField}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                      label="Status"
                    />
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-blue-950/40 font-medium text-slate-700 dark:text-slate-300">
                  {paginatedRequests.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400">
                        No certificate requests found matching your filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedRequests.map((r) => {
                      const sla = evaluateArtaSla({
                        createdAt: r.createdAtIso || r.createdAt,
                        status: r.status,
                        processingDays: r.processingDays,
                      });
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-[#0E1B33]/60 transition">
                          <td className="py-3.5 px-4 font-mono font-bold text-[#9C2007] dark:text-rose-400">
                            {r.trackingNumber}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900 dark:text-white">{r.fullName}</div>
                            <div className="text-[10px] text-slate-400">
                              {r.contactNumber && r.contactNumber !== 'Unprovided' && r.contactNumber.trim() !== ''
                                ? r.contactNumber
                                : '—'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-200">{r.documentType}</td>
                          <td className="py-3.5 px-4 max-w-xs truncate text-slate-500 dark:text-slate-400" title={r.purpose}>
                            {r.purpose}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-slate-100">
                            {r.fee === 0 ? 'FREE' : `₱${r.fee.toFixed(2)}`}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {r.createdAt}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {r.finishedAt ? (
                              <span className={r.status === 'REJECTED' ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                                {r.finishedAt}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              title={sla.detail}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wide border ${sla.status === 'OVERDUE'
                                  ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800 animate-pulse'
                                  : sla.status === 'DUE_SOON'
                                    ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                                    : sla.status === 'ON_TRACK'
                                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                            >
                              {sla.status === 'OVERDUE' && <AlertTriangle className="w-3 h-3 shrink-0" />}
                              {sla.status === 'DUE_SOON' && <Clock className="w-3 h-3 shrink-0" />}
                              <span>{sla.label}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div>
                              <select
                                value={r.status}
                                onChange={(e) => handleStatusSelect(r, e.target.value)}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap inline-block ${r.status === 'READY_FOR_PICKUP'
                                    ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40'
                                    : r.status === 'PROCESSING'
                                      ? 'bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800/40'
                                      : r.status === 'COMPLETED'
                                        ? 'bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800/40'
                                        : r.status === 'REJECTED'
                                          ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/40'
                                          : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/40'
                                  } cursor-pointer outline-none`}
                              >
                                <option value="PENDING">PENDING</option>
                                <option value="PROCESSING">PROCESSING</option>
                                <option value="READY_FOR_PICKUP">READY FOR PICKUP</option>
                                <option value="COMPLETED">COMPLETED</option>
                                <option value="REJECTED">REJECTED</option>
                              </select>

                              {/* If rejected, show rejection feedback pill and edit button */}
                              {r.status === 'REJECTED' && (
                                <div className="mt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectModalRequest(r);
                                      setRejectionReason(r.remarks || '');
                                      setRejectionError(null);
                                    }}
                                    className="text-[10px] text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded-md border border-rose-200 dark:border-rose-900/50 hover:bg-rose-100 dark:hover:bg-rose-900/80 transition"
                                    title={r.remarks ? `Rejection feedback: "${r.remarks}" (Click to view/edit)` : 'Click to add rejection feedback'}
                                  >
                                    <MessageSquare className="w-3 h-3 shrink-0" />
                                    <span className="truncate max-w-[130px]">
                                      {r.remarks ? r.remarks : 'Add reason'}
                                    </span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="relative inline-block text-left action-menu-container">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveActionMenuId(activeActionMenuId === r.id ? null : r.id);
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#132342] transition cursor-pointer"
                                title="Actions menu"
                              >
                                <MoreVertical className="w-4 h-4" />
                              </button>

                              {activeActionMenuId === r.id && (
                                <div
                                  className="absolute right-0 mt-1 w-48 rounded-xl bg-white dark:bg-[#0E1B33] border border-slate-200 dark:border-blue-900/60 shadow-xl py-1 z-30 animate-in fade-in zoom-in-95 duration-100"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {/* Print Option - STRICTLY DISABLED IF REJECTED */}
                                  {r.status !== 'REJECTED' ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveActionMenuId(null);
                                        setSelectedRequest(r);
                                      }}
                                      className="w-full text-left px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#162746] hover:text-[#9C2007] dark:hover:text-rose-400 flex items-center gap-2.5 transition cursor-pointer"
                                    >
                                      <Printer className="w-4 h-4 text-[#9C2007] dark:text-rose-400" />
                                      <span>Print Certificate</span>
                                    </button>
                                  ) : (
                                    <div
                                      className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-400 dark:text-slate-600 flex items-center gap-2.5 cursor-not-allowed opacity-60"
                                      title="Printing is disabled because this certificate request has been rejected."
                                    >
                                      <Printer className="w-4 h-4" />
                                      <span>Cannot Print (Rejected)</span>
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveActionMenuId(null);
                                      openRequestDetailView(r);
                                    }}
                                    className="w-full text-left px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#162746] hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-2.5 transition cursor-pointer"
                                  >
                                    <Eye className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                    <span>View</span>
                                  </button>

                                  <div className="h-px bg-slate-100 dark:bg-blue-900/40 my-1" />

                                  {/* Delete Option */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveActionMenuId(null);
                                      handleDeleteRequest(r.id, r.trackingNumber);
                                    }}
                                    className="w-full text-left px-3.5 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center gap-2.5 transition cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                    <span>Delete Request</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Reusable Pagination */}
            <TablePagination
              currentPage={currentPage}
              totalItems={processedRequests.length}
              pageSize={pageSize}
              onPageChange={(page) => setCurrentPage(page)}
              onPageSizeChange={(size) => setPageSize(size)}
            />
          </div>
        </>
      )}

      {/* PRINT CERTIFICATE MODAL */}
      {selectedRequest && (
        <div
          onClick={() => setSelectedRequest(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-start justify-center p-4 sm:p-6 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0B1528] rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-7 space-y-5 shadow-2xl border border-slate-200 dark:border-blue-900/50 my-auto"
          >
            <div className="sticky top-0 z-10 bg-white dark:bg-[#0B1528] pb-3 border-b border-slate-100 dark:border-blue-900/40 flex flex-wrap justify-between items-center gap-3 no-print">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedRequest(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#152747] hover:bg-slate-200 dark:hover:bg-[#1C335C] text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <h3 className="font-black text-slate-900 dark:text-white uppercase text-sm">
                  Printable Official Certificate
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {selectedRequest.status === 'REJECTED' ? (
                  <div className="px-3.5 py-2 bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 font-bold text-xs rounded-xl flex items-center gap-1.5 border border-rose-300 dark:border-rose-800/60 shadow-xs">
                    <XCircle className="w-4 h-4" /> Rejected (Printing Prohibited)
                  </div>
                ) : (
                  <button
                    onClick={handlePrint}
                    className="px-4 py-2 bg-[#9C2007] hover:bg-[#8B1A05] text-white rounded-xl font-bold text-xs uppercase flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <Printer className="w-4 h-4" /> Print / Save PDF
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedRequest(null)}
                  className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                  aria-label="Close certificate preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Official Barangay Onse Certificate Preview (Exact Match to Official Barangay Onse Letterhead) */}
            <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0E1B33] border border-slate-200 dark:border-blue-900/40 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700 dark:text-slate-300 uppercase text-[11px]">
                  Official Receipt (OR No.):
                </span>
                <input
                  type="text"
                  value={orNumber}
                  onChange={(e) => setOrNumber(e.target.value)}
                  placeholder="Leave blank for manual write-in or enter OR #"
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#152747] border border-slate-200 dark:border-blue-900/50 text-slate-900 dark:text-white text-xs w-64 outline-none focus:ring-1 focus:ring-[#9C2007]"
                />
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Tracking Ref: <strong className="font-mono text-[#9C2007] dark:text-rose-400">{selectedRequest.trackingNumber}</strong>
              </span>
            </div>

            {(() => {
              const nowPh = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila' }));
              const ordinalDay = getOrdinalDay(nowPh.getDate());
              const monthYear = nowPh.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
              const certInfo = getCertificateBody(selectedRequest);
              const cleanAddr = selectedRequest.address.replace(/,?\s*Barangay Onse.*$/i, '').trim();

              return (
                <div
                  className="relative mx-auto w-full max-w-[680px] aspect-[8.5/11] bg-white text-slate-900 shadow-2xl border border-slate-300 overflow-hidden flex flex-col justify-between"
                  style={{
                    backgroundImage: "url('/images/barangay-onse-letterhead.jpg')",
                    backgroundSize: '100% 100%',
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: 'center',
                    padding: '23% 12% 12% 12%',
                  }}
                >
                  <div>
                    {/* Certificate Title */}
                    <div className="text-center my-2 mb-7">
                      <h1 className="text-base sm:text-lg font-extrabold uppercase tracking-[0.22em] underline underline-offset-4 text-slate-900">
                        {certInfo.heading}
                      </h1>
                    </div>

                    {/* Indented Certificate Paragraphs matching official Barangay Onse format */}
                    <div className="space-y-5 text-xs sm:text-[13.5px] leading-relaxed text-slate-900">
                      <p className="indent-10">
                        This is to certify that <strong className="font-extrabold">{selectedRequest.fullName.toUpperCase()}</strong>,
                        is a resident of {cleanAddr}, Barangay Onse, City of San Juan Metro Manila.
                      </p>

                      <p className="indent-10">
                        {certInfo.secondParagraph}
                      </p>

                      <p className="indent-10">
                        Given this {ordinalDay} day of {monthYear} at the Barangay Onse Hall, City of San Juan Metro Manila.
                      </p>
                    </div>

                    {/* Right-aligned Punong Barangay Signature Block (Blank space for fresh signature) */}
                    <div className="mt-10 flex justify-end pr-4">
                      <div className="text-left min-w-[180px]">
                        <div className="h-8" />
                        <p className="font-extrabold text-xs sm:text-sm uppercase tracking-wide text-slate-900">
                          ROBERTO B. ALBA
                        </p>
                        <p className="text-[11px] sm:text-xs text-slate-800 leading-tight">
                          Punong Barangay
                        </p>
                        <p className="text-[11px] sm:text-xs text-slate-800 leading-tight">
                          Barangay Onse SJMM
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Bottom-left OR No. & Validity Block */}
                  <div className="pb-4 pl-2 text-[10px] sm:text-[11px] font-bold text-slate-900 leading-snug">
                    <div>
                      OR No:{' '}
                      <span className="inline-block min-w-[120px] border-b border-slate-900 px-1 font-mono">
                        {orNumber}
                      </span>
                    </div>
                    <div>Valid within 6 months after Issuance</div>
                    <div>Not valid without Brgy. Onse seal</div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* REJECTION FEEDBACK MODAL */}
      {rejectModalRequest && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#0B1528] rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-2xl border border-rose-200 dark:border-rose-900/50 my-8 animate-in zoom-in-95">
            {/* Modal Header */}
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <XCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white uppercase text-base">
                    Reject Certificate Request
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Provide feedback explaining why this request cannot be approved.
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setRejectModalRequest(null);
                  setRejectionReason('');
                  setRejectionError(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Target Application Summary */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0E1B33] border border-slate-200 dark:border-blue-900/40 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold uppercase text-[10px]">Applicant:</span>
                <span className="font-bold text-slate-900 dark:text-white">{rejectModalRequest.fullName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold uppercase text-[10px]">Certificate:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{rejectModalRequest.documentType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold uppercase text-[10px]">Tracking Code:</span>
                <span className="font-mono font-bold text-[#9C2007] dark:text-rose-400">{rejectModalRequest.trackingNumber}</span>
              </div>
            </div>

            {/* Presets */}
            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Quick Preset Reasons (Click to use):
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_REJECTION_REASONS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setRejectionReason(preset);
                      if (rejectionError) setRejectionError(null);
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-medium bg-slate-100 dark:bg-[#152747] hover:bg-rose-50 hover:text-[#9C2007] dark:hover:bg-rose-950/40 dark:hover:text-rose-300 border border-slate-200 dark:border-blue-900/40 text-slate-700 dark:text-slate-300 transition text-left cursor-pointer"
                  >
                    &bull; {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Rejection Message & Feedback Input */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Resident Feedback Message *
                </label>
                <span className="text-[10px] text-slate-400 font-mono">
                  {rejectionReason.length} characters
                </span>
              </div>
              <textarea
                rows={3}
                value={rejectionReason}
                onChange={(e) => {
                  setRejectionReason(e.target.value);
                  if (rejectionError) setRejectionError(null);
                }}
                placeholder="State the clear reason why the certificate request was rejected..."
                className="w-full p-3.5 bg-slate-50 dark:bg-[#0E1B33] border border-slate-200 dark:border-blue-900/50 rounded-2xl text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:ring-1 focus:ring-rose-500 transition resize-none"
              />
              {rejectionError && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {rejectionError}
                </p>
              )}
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                This message will be visible to the applicant on their tracking timeline and sent as an in-app notification.
              </p>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-blue-900/40">
              <button
                type="button"
                onClick={() => {
                  setRejectModalRequest(null);
                  setRejectionReason('');
                  setRejectionError(null);
                }}
                disabled={isSubmittingRejection}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-blue-900/40 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#152747] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRejection}
                disabled={isSubmittingRejection || !rejectionReason.trim()}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md shadow-rose-900/20 transition cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                <span>{isSubmittingRejection ? 'Rejecting...' : 'Confirm Rejection'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ARTA R.A. 11032 Warning Pop-Up Modal */}
      {showArtaPopup && urgentArtaRequests.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0B1528] rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-amber-300 dark:border-amber-800/60 space-y-5 animate-in zoom-in-95">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <BellRing className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight">
                    ARTA Compliance Warning
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    R.A. 11032 (Ease of Doing Business) &bull; 1-Day / SLA Alert
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowArtaPopup(false);
                  setArtaPopupDismissed(true);
                }}
                className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-[#152747] text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
              {urgentArtaRequests.slice(0, 8).map(({ request, sla }) => (
                <div
                  key={request.id}
                  className="p-3 rounded-2xl border border-slate-200 dark:border-blue-900/40 bg-slate-50 dark:bg-[#0E1B33] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono font-bold text-[#9C2007] dark:text-rose-400 truncate">
                      {request.trackingNumber} &bull; {request.fullName}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {request.documentType} ({request.status.replace(/_/g, ' ')})
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase shrink-0 ${sla.status === 'OVERDUE'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                      }`}
                  >
                    {sla.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-blue-900/40">
              <button
                type="button"
                onClick={() => {
                  setShowArtaPopup(false);
                  setArtaPopupDismissed(true);
                }}
                className="px-5 py-2.5 bg-[#9C2007] hover:bg-[#8B1A05] text-white rounded-xl font-bold text-xs uppercase tracking-wider shadow-md transition cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
