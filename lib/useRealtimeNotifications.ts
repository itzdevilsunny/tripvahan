"use client";

import { useCallback, useEffect, useState } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { NotificationItem } from "@/lib/types";
import { useAuth } from "@/lib/authContext";
import { useToast } from "@/components/common/ToastProvider";

export interface UseRealtimeNotificationsOptions {
  enabled?: boolean;
}

export function useRealtimeNotifications(options: UseRealtimeNotificationsOptions = {}) {
  const { enabled = true } = options;
  const { user } = useAuth();
  const { showToast } = useToast();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getToken = useCallback(async () => {
    if (!isSupabaseConfigured) return null;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token || null;
  }, []);

  const refresh = useCallback(async () => {
    if (!enabled || !user || !isSupabaseConfigured) {
      setNotifications([]);
      setError(null);
      return;
    }

    setLoading(true);
    try {
      const token = await getToken();
      if (!token) {
        setNotifications([]);
        return;
      }

      const res = await fetch("/api/notifications", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error || "Unable to load notifications");
        return;
      }

      setError(null);
      setNotifications(Array.isArray(json.data) ? json.data : []);
    } catch (err: any) {
      setError(err?.message || "Network error loading notifications");
    } finally {
      setLoading(false);
    }
  }, [enabled, user, getToken]);

  useEffect(() => {
    if (!enabled || !user || !isSupabaseConfigured) {
      setNotifications([]);
      setError(null);
      return;
    }

    refresh();

    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_user_id=eq.${user.id}`,
        },
        (payload) => {
          const incoming = payload.new as NotificationItem;
          setNotifications((prev) => {
            if (prev.some((n) => n.id === incoming.id)) return prev;
            return [incoming, ...prev];
          });
          showToast(`${incoming.title}: ${incoming.message}`, "info");
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `recipient_user_id=eq.${user.id}`,
        },
        (payload) => {
          const updated = payload.new as NotificationItem;
          setNotifications((prev) =>
            prev.map((n) => (n.id === updated.id ? { ...n, ...updated } : n))
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [enabled, user, refresh, showToast]);

  const markAsRead = useCallback(
    async (id: string) => {
      const token = await getToken();
      if (!token) return;

      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id }),
      });

      if (res.ok) {
        const json = await res.json();
        const readAt = json?.data?.read_at || new Date().toISOString();
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, read_at: readAt } : n))
        );
      }
    },
    [getToken]
  );

  const markAllAsRead = useCallback(async () => {
    const token = await getToken();
    if (!token) return;

    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mark_all: true }),
    });

    if (res.ok) {
      const json = await res.json();
      const readAt = json?.read_at || new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.read_at ? n : { ...n, read_at: readAt }))
      );
    }
  }, [getToken]);

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  return {
    notifications,
    unreadCount,
    loading,
    error,
    markAsRead,
    markAllAsRead,
    refresh,
  };
}
