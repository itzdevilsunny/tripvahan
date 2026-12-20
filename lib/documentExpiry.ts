export type DocumentComplianceStatus = "valid" | "expiring_soon" | "expired";
export type ExpiryAlertWindow = "none" | "30d" | "7d" | "expired";

export interface DocumentExpiryInput {
  id: string;
  operator_id: string;
  vehicle_id?: string | null;
  doc_type: string;
  title?: string | null;
  status?: string | null;
  expiry_date?: string | null;
  alert_30d_sent_at?: string | null;
  alert_7d_sent_at?: string | null;
  expired_alert_sent_at?: string | null;
}

export interface DocumentExpiryEvaluation {
  id: string;
  operator_id: string;
  vehicle_id: string | null;
  doc_type: string;
  title: string;
  days_remaining: number | null;
  compliance_status: DocumentComplianceStatus;
  alert_window: ExpiryAlertWindow;
  should_alert: boolean;
  alert_field: "alert_30d_sent_at" | "alert_7d_sent_at" | "expired_alert_sent_at" | null;
}

export const REQUIRED_COMPLIANCE_DOC_TYPES = new Set([
  "commercial_rc",
  "tourist_permit",
  "fitness_cert",
  "commercial_insurance",
  "puc_cert",
]);

/**
 * Pure classification helper for document expiry windows (30d, 7d, expired)
 * and alert deduplication using *_sent_at timestamps.
 */
export function evaluateDocumentExpiry(
  doc: DocumentExpiryInput,
  now: Date = new Date()
): DocumentExpiryEvaluation {
  const baseTitle = doc.title || doc.doc_type;

  if (!doc.expiry_date) {
    return {
      id: doc.id,
      operator_id: doc.operator_id,
      vehicle_id: doc.vehicle_id || null,
      doc_type: doc.doc_type,
      title: baseTitle,
      days_remaining: null,
      compliance_status: "valid",
      alert_window: "none",
      should_alert: false,
      alert_field: null,
    };
  }

  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const expiry = new Date(doc.expiry_date);
  if (Number.isNaN(expiry.getTime())) {
    return {
      id: doc.id,
      operator_id: doc.operator_id,
      vehicle_id: doc.vehicle_id || null,
      doc_type: doc.doc_type,
      title: baseTitle,
      days_remaining: null,
      compliance_status: "valid",
      alert_window: "none",
      should_alert: false,
      alert_field: null,
    };
  }

  const expiryUtc = Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth(), expiry.getUTCDate());
  const daysRemaining = Math.floor((expiryUtc - todayUtc) / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    const alreadySent = Boolean(doc.expired_alert_sent_at);
    return {
      id: doc.id,
      operator_id: doc.operator_id,
      vehicle_id: doc.vehicle_id || null,
      doc_type: doc.doc_type,
      title: baseTitle,
      days_remaining: daysRemaining,
      compliance_status: "expired",
      alert_window: "expired",
      should_alert: !alreadySent,
      alert_field: "expired_alert_sent_at",
    };
  }

  if (daysRemaining <= 7) {
    const alreadySent = Boolean(doc.alert_7d_sent_at);
    return {
      id: doc.id,
      operator_id: doc.operator_id,
      vehicle_id: doc.vehicle_id || null,
      doc_type: doc.doc_type,
      title: baseTitle,
      days_remaining: daysRemaining,
      compliance_status: "expiring_soon",
      alert_window: "7d",
      should_alert: !alreadySent,
      alert_field: "alert_7d_sent_at",
    };
  }

  if (daysRemaining <= 30) {
    const alreadySent = Boolean(doc.alert_30d_sent_at);
    return {
      id: doc.id,
      operator_id: doc.operator_id,
      vehicle_id: doc.vehicle_id || null,
      doc_type: doc.doc_type,
      title: baseTitle,
      days_remaining: daysRemaining,
      compliance_status: "expiring_soon",
      alert_window: "30d",
      should_alert: !alreadySent,
      alert_field: "alert_30d_sent_at",
    };
  }

  return {
    id: doc.id,
    operator_id: doc.operator_id,
    vehicle_id: doc.vehicle_id || null,
    doc_type: doc.doc_type,
    title: baseTitle,
    days_remaining: daysRemaining,
    compliance_status: "valid",
    alert_window: "none",
    should_alert: false,
    alert_field: null,
  };
}

/**
 * Determine which vehicle IDs / operator IDs should be suspended because
 * of expired required compliance documents.
 */
export function computeSuspensionTargets(
  evaluations: DocumentExpiryEvaluation[]
): {
  suspendedVehicleReasons: Map<string, string[]>;
  suspendedOperatorReasons: Map<string, string[]>;
} {
  const suspendedVehicleReasons = new Map<string, string[]>();
  const suspendedOperatorReasons = new Map<string, string[]>();

  for (const ev of evaluations) {
    if (ev.compliance_status !== "expired") continue;
    if (!REQUIRED_COMPLIANCE_DOC_TYPES.has(ev.doc_type)) continue;

    const reason = `${ev.title} expired`;
    if (ev.vehicle_id) {
      const list = suspendedVehicleReasons.get(ev.vehicle_id) || [];
      list.push(reason);
      suspendedVehicleReasons.set(ev.vehicle_id, list);
    } else {
      const list = suspendedOperatorReasons.get(ev.operator_id) || [];
      list.push(reason);
      suspendedOperatorReasons.set(ev.operator_id, list);
    }
  }

  return { suspendedVehicleReasons, suspendedOperatorReasons };
}
