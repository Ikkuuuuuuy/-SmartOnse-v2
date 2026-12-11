/**
 * SmartOnse ARTA (Anti-Red Tape Authority) Classification Utility
 * Compliant with Republic Act No. 11032 (Ease of Doing Business and
 * Efficient Government Service Delivery Act of 2018) & Barangay Citizen's Charter.
 */

export type ArtaClassification =
  | 'Simple Transaction'
  | 'Complex Transaction'
  | 'Highly Technical Transaction';

export interface ArtaClassificationInfo {
  classification: ArtaClassification;
  classificationFil: string;
  processingDays: number;
  standardSla: string;
  standardSlaFil: string;
  turnaroundDisplay: string;
  turnaroundDisplayFil: string;
  statutoryLimit: string;
  clientType: string;
}

/**
 * Safely parses numeric working days from strings like:
 * - "Simple Transaction (1 Working Day)" -> 1
 * - "1 Business Day" / "24 Hours" / "Same Day" -> 1
 * - "Complex Transaction (2 Working Days)" -> 2
 */
export function parseProcessingDays(turnaroundOrDays?: number | string | null): number {
  if (typeof turnaroundOrDays === 'number' && Number.isFinite(turnaroundOrDays)) {
    return Math.max(1, Math.round(turnaroundOrDays));
  }
  const raw = String(turnaroundOrDays || '').toLowerCase();
  if (!raw || raw.includes('same day') || raw.includes('24 hour') || raw.includes('within 1') || raw.includes('1 working') || raw.includes('1 business')) {
    return 1;
  }
  // Match explicit "(N Working Day(s))" or "N Business Day(s)" before any "Max X" suffix
  const cleanBeforeMax = raw.split(/max|arta limit|ra 11032|r\.a\. 11032/i)[0] || raw;
  const match = cleanBeforeMax.match(/(\d+)\s*(?:-\s*\d+)?\s*(?:working|business)?\s*day/i);
  if (match) {
    return Math.max(1, parseInt(match[1], 10));
  }
  return 1;
}

/**
 * Classifies a barangay service/document based on ARTA (R.A. 11032) Barangay Citizen's Charter:
 * - Simple Transaction: Ministerial actions (up to 3 working days max under RA 11032; 1 Working Day at Brgy. Onse)
 * - Complex Transaction: Requests requiring inspection/permit validation (up to 7 working days max under RA 11032)
 * - Highly Technical Transaction: Specialized legal/technical cases (up to 20 working days max)
 */
export function classifyArtaTransaction(
  turnaroundOrDays?: number | string | null,
  codeOrTitle?: string | null
): ArtaClassificationInfo {
  const rawStr = String(turnaroundOrDays || '').toLowerCase();
  const idLower = String(codeOrTitle || '').toLowerCase();
  const days = parseProcessingDays(turnaroundOrDays);

  let classification: ArtaClassification;
  let statutoryLimit: string;
  let classificationFil: string;

  if (rawStr.includes('highly technical') || days > 7) {
    classification = 'Highly Technical Transaction';
    classificationFil = 'Highly Technical Transaction';
    statutoryLimit = 'ARTA R.A. 11032: Max 20 Working Days';
  } else if (
    rawStr.includes('complex') ||
    days > 3 ||
    (days >= 2 && (idLower.includes('business') || idLower.includes('commercial') || idLower.includes('blotter') || idLower.includes('lupon')))
  ) {
    classification = 'Complex Transaction';
    classificationFil = 'Complex Transaction';
    statutoryLimit = 'ARTA R.A. 11032: Max 7 Working Days';
  } else {
    classification = 'Simple Transaction';
    classificationFil = 'Simple Transaction (Simpleng Transaksyon)';
    statutoryLimit = 'ARTA R.A. 11032: Max 3 Working Days';
  }

  const standardSla = days === 1 ? '1 Working Day' : `${days} Working Days`;
  const standardSlaFil = days === 1 ? '1 Araw ng Trabaho' : `${days} Araw ng Trabaho`;

  const clientType =
    idLower.includes('business') || idLower.includes('commercial')
      ? 'G2B (Government-to-Business)'
      : 'G2C (Government-to-Citizen)';

  return {
    classification,
    classificationFil,
    processingDays: days,
    standardSla,
    standardSlaFil,
    turnaroundDisplay: `${classification} (${standardSla})`,
    turnaroundDisplayFil: `${classification} (${standardSlaFil})`,
    statutoryLimit,
    clientType,
  };
}

export type ArtaSlaStatus = 'ON_TRACK' | 'DUE_SOON' | 'OVERDUE' | 'DONE';

export interface ArtaSlaEvaluation {
  status: ArtaSlaStatus;
  label: string;
  detail: string;
  deadlineIso: string;
  remainingHours: number;
  isUrgent: boolean;
  isOneDaySla: boolean;
}

const PH_OFFSET_MS = 8 * 60 * 60 * 1000;

/**
 * Adds N working days (Mon-Fri in PHT) and sets deadline to 5:00 PM PHT (end of barangay office hours).
 */
export function addWorkingDaysPh(startDate: Date, workingDays: number): Date {
  const days = Math.max(1, Math.round(workingDays));
  const phClock = new Date(startDate.getTime() + PH_OFFSET_MS);
  let added = 0;

  while (added < days) {
    phClock.setUTCDate(phClock.getUTCDate() + 1);
    const day = phClock.getUTCDay();
    if (day !== 0 && day !== 6) {
      added++;
    }
  }

  phClock.setUTCHours(17, 0, 0, 0);
  return new Date(phClock.getTime() - PH_OFFSET_MS);
}

/**
 * Counts actual barangay office working hours (Mon-Fri, 08:00 AM - 05:00 PM PHT)
 * between two timestamps, completely exempting Saturdays, Sundays, and after-hours.
 */
export function getWorkingHoursBetweenPh(start: Date, end: Date): number {
  if (end <= start) return 0;
  const startPhMs = start.getTime() + PH_OFFSET_MS;
  const endPhMs = end.getTime() + PH_OFFSET_MS;
  const DAY_MS = 24 * 60 * 60 * 1000;

  const firstDay = Math.floor(startPhMs / DAY_MS);
  const lastDay = Math.floor(endPhMs / DAY_MS);
  let totalMs = 0;

  for (let d = firstDay; d <= lastDay; d++) {
    const dayStartPh = d * DAY_MS;
    const dow = new Date(dayStartPh).getUTCDay();
    if (dow === 0 || dow === 6) continue; // Exempt Saturday & Sunday

    const officeOpen = dayStartPh + 8 * 60 * 60 * 1000;  // 08:00 AM PHT
    const officeClose = dayStartPh + 17 * 60 * 60 * 1000; // 05:00 PM PHT

    const overlapStart = Math.max(startPhMs, officeOpen);
    const overlapEnd = Math.min(endPhMs, officeClose);
    if (overlapEnd > overlapStart) {
      totalMs += overlapEnd - overlapStart;
    }
  }

  return totalMs / (1000 * 60 * 60);
}

function formatWorkingDuration(totalWorkHours: number): string {
  const abs = Math.round(Math.abs(totalWorkHours));
  if (abs <= 0) return '0h';
  if (abs < 9) return `${abs}h`;
  const workDays = Math.floor(abs / 9);
  const remHours = abs % 9;
  return remHours > 0 ? `${workDays}d ${remHours}h` : `${workDays}d`;
}

function formatDeadlineDayLabel(deadline: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    weekday: 'short',
    hour: 'numeric',
    hour12: true,
  }).format(deadline);
}

/**
 * Evaluates Barangay Onse SLA status for a certificate request in Philippine Time:
 * - Uses Mon-Fri 8:00 AM - 5:00 PM PHT office hours (Saturday & Sunday are completely exempted).
 * - Shows an Amber Warning while within the 1-working-day window or < 9 working hours past cutoff.
 * - Marks Red ARTA Overdue only once >= 9 working hours (1 full business day) past the target cutoff.
 */
export function evaluateArtaSla(params: {
  createdAt: Date | string;
  status: string;
  processingDays?: number | null;
  now?: Date;
}): ArtaSlaEvaluation {
  const created = typeof params.createdAt === 'string' ? new Date(params.createdAt) : params.createdAt;
  const safeCreated = isNaN(created.getTime()) ? new Date() : created;
  const targetDays = Math.max(1, params.processingDays ?? 1);

  const targetDeadline = addWorkingDaysPh(safeCreated, targetDays);
  const now = params.now ?? new Date();
  const isOneDaySla = targetDays === 1;
  const deadlineShort = formatDeadlineDayLabel(targetDeadline);

  if (params.status === 'COMPLETED' || params.status === 'READY_FOR_PICKUP' || params.status === 'REJECTED') {
    return {
      status: 'DONE',
      label:
        params.status === 'COMPLETED'
          ? 'Completed'
          : params.status === 'READY_FOR_PICKUP'
          ? 'Ready • SLA Met'
          : 'Closed (Rejected)',
      detail: `${targetDays}-working-day SLA`,
      deadlineIso: targetDeadline.toISOString(),
      remainingHours: 0,
      isUrgent: false,
      isOneDaySla,
    };
  }

  if (now > targetDeadline) {
    const pastWorkHours = getWorkingHoursBetweenPh(targetDeadline, now);
    const pastLabel = formatWorkingDuration(pastWorkHours);

    if (pastWorkHours < 9) {
      return {
        status: 'DUE_SOON',
        label:
          pastWorkHours < 1
            ? `${isOneDaySla ? '1-Day Warning' : 'SLA Warning'} • Weekend Paused`
            : `${isOneDaySla ? '1-Day Warning' : 'SLA Warning'} (${pastLabel})`,
        detail: `Target was ${deadlineShort} • Sat/Sun exempted`,
        deadlineIso: targetDeadline.toISOString(),
        remainingHours: -pastWorkHours,
        isUrgent: true,
        isOneDaySla,
      };
    }

    return {
      status: 'OVERDUE',
      label: `ARTA Overdue (${pastLabel})`,
      detail: `Exceeded ${targetDays}-working-day SLA (Sat/Sun exempted)`,
      deadlineIso: targetDeadline.toISOString(),
      remainingHours: -pastWorkHours,
      isUrgent: true,
      isOneDaySla,
    };
  }

  const leftWorkHours = getWorkingHoursBetweenPh(now, targetDeadline);
  const leftLabel = formatWorkingDuration(leftWorkHours);
  if (isOneDaySla || leftWorkHours <= 9) {
    return {
      status: 'DUE_SOON',
      label: isOneDaySla
        ? `1-Day SLA • Due ${deadlineShort}`
        : `Due ${deadlineShort} (${leftLabel} work)`,
      detail: `${targetDays}-working-day SLA (${leftLabel} office hours left, Sat/Sun exempted)`,
      deadlineIso: targetDeadline.toISOString(),
      remainingHours: leftWorkHours,
      isUrgent: true,
      isOneDaySla,
    };
  }

  return {
    status: 'ON_TRACK',
    label: `On Track • Due ${deadlineShort}`,
    detail: `${targetDays}-working-day SLA (${leftLabel} office hours left, Sat/Sun exempted)`,
    deadlineIso: targetDeadline.toISOString(),
    remainingHours: leftWorkHours,
    isUrgent: false,
    isOneDaySla,
  };
}
