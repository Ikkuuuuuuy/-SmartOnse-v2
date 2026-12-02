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
