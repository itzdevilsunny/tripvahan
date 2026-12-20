import { isServerSupabaseConfigured, serverSupabase } from "@/lib/supabaseServer";
import { NotificationItem, UserRole } from "@/lib/types";

export interface EmitNotificationInput {
  recipient_user_id: string;
  recipient_role?: UserRole;
  title: string;
  message: string;
  event_type: string;
  entity_type?: NotificationItem["entity_type"];
  entity_id?: string | null;
}

/**
 * Best-effort server-side notification emitter backed strictly by PostgreSQL.
 * Never fabricates in-memory records and never fails the caller's already-committed
 * atomic marketplace transaction if the notifications table has not been migrated yet.
 */
export async function emitNotifications(items: EmitNotificationInput[]): Promise<void> {
  if (!isServerSupabaseConfigured || items.length === 0) return;

  const validItems = items.filter((item) => Boolean(item.recipient_user_id));
  if (validItems.length === 0) return;

  const now = new Date().toISOString();
  const rows = validItems.map((item, idx) => ({
    id: `ntf_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 8)}`,
    recipient_user_id: item.recipient_user_id,
    recipient_role: item.recipient_role || null,
    title: item.title,
    message: item.message,
    event_type: item.event_type,
    entity_type: item.entity_type || null,
    entity_id: item.entity_id || null,
    read_at: null,
    created_at: now,
  }));

  try {
    const { error } = await serverSupabase.from("notifications").insert(rows);
    if (error) {
      console.warn("[notifications] emit failed:", error.code || error.message);
    }
  } catch (err: any) {
    console.warn("[notifications] emit exception:", err?.message || err);
  }
}

export async function emitNotification(item: EmitNotificationInput): Promise<void> {
  return emitNotifications([item]);
}

/**
 * Notify all platform administrators (e.g., when an operator submits a document for review).
 */
export async function emitAdminNotifications(
  input: Omit<EmitNotificationInput, "recipient_user_id" | "recipient_role">
): Promise<void> {
  if (!isServerSupabaseConfigured) return;

  try {
    const { data: admins, error } = await serverSupabase
      .from("profiles")
      .select("id")
      .eq("role", "admin");

    if (error || !admins || admins.length === 0) return;

    await emitNotifications(
      admins.map((admin) => ({
        ...input,
        recipient_user_id: admin.id,
        recipient_role: "admin",
      }))
    );
  } catch (err: any) {
    console.warn("[notifications] admin fan-out exception:", err?.message || err);
  }
}
