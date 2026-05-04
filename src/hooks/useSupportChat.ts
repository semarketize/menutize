import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useRestaurant } from "@/hooks/useRestaurant";

export interface ChatSession {
  id: string;
  restaurant_id: string;
  created_by: string;
  assigned_agent_id: string | null;
  subject: string | null;
  status: "waiting" | "active" | "ended";
  started_at: string;
  assigned_at: string | null;
  ended_at: string | null;
  wait_seconds: number | null;
  rating: number | null;
  rating_comment: string | null;
  last_message_at: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  author_id: string | null;
  author_role: "admin" | "agent" | "system";
  message: string;
  read_at: string | null;
  created_at: string;
  attachment_url?: string | null;
  attachment_type?: string | null;
  attachment_name?: string | null;
  attachment_size?: number | null;
}

export interface QueueStatus {
  agents_online: number;
  avg_wait_seconds: number;
  waiting_total: number;
  position: number | null;
}

export function useSupportChat(enabled: boolean) {
  const { user } = useAuth();
  const { restaurant } = useRestaurant() as any;
  const [session, setSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [queueStatus, setQueueStatus] = useState<QueueStatus | null>(null);
  const [agentName, setAgentName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshQueue = useCallback(async (sid?: string | null) => {
    const { data } = await supabase.rpc("get_support_queue_status", {
      _session_id: sid ?? null,
    });
    if (data) setQueueStatus(data as any);
  }, []);

  // load existing open session
  useEffect(() => {
    if (!enabled || !user || !restaurant?.id) return;
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from("support_chat_sessions")
        .select("*")
        .eq("restaurant_id", restaurant.id)
        .eq("created_by", user.id)
        .in("status", ["waiting", "active"])
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data) setSession(data as any);
      setLoading(false);
      refreshQueue(data?.id);
    })();
  }, [enabled, user, restaurant?.id, refreshQueue]);

  // load messages + realtime
  useEffect(() => {
    if (!session?.id) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("support_chat_messages")
        .select("*")
        .eq("session_id", session.id)
        .order("created_at", { ascending: true });
      if (!cancelled && data) setMessages(data as any);
    })();

    const channel = supabase
      .channel(`support-chat-${session.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "support_chat_messages", filter: `session_id=eq.${session.id}` },
        (payload) => {
          setMessages((prev) => {
            if (prev.some((m) => m.id === (payload.new as any).id)) return prev;
            return [...prev, payload.new as any];
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "support_chat_sessions", filter: `id=eq.${session.id}` },
        (payload) => {
          setSession(payload.new as any);
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [session?.id]);

  // poll queue status while waiting
  useEffect(() => {
    if (!session || session.status !== "waiting") return;
    const t = setInterval(() => refreshQueue(session.id), 5000);
    return () => clearInterval(t);
  }, [session, refreshQueue]);

  // load agent name
  useEffect(() => {
    if (!session?.assigned_agent_id) {
      setAgentName(null);
      return;
    }
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", session.assigned_agent_id!)
        .maybeSingle();
      setAgentName((data as any)?.full_name || "Atendente");
    })();
  }, [session?.assigned_agent_id]);

  const startChat = useCallback(async (subject?: string) => {
    if (!restaurant?.id) return;
    setLoading(true);
    const { data, error } = await supabase.rpc("start_support_chat", {
      _restaurant_id: restaurant.id,
      _subject: subject || null,
    });
    setLoading(false);
    if (error) throw error;
    setSession(data as any);
    refreshQueue((data as any)?.id);
  }, [restaurant?.id, refreshQueue]);

  const sendMessage = useCallback(async (text: string, attachment?: { url: string; type: string; name: string; size: number } | null) => {
    if (!session || !user) return;
    const trimmed = text.trim();
    if (!trimmed && !attachment) return;
    const { error } = await supabase.from("support_chat_messages").insert({
      session_id: session.id,
      author_id: user.id,
      author_role: "admin",
      message: trimmed || (attachment ? `📎 ${attachment.name}` : ""),
      attachment_url: attachment?.url ?? null,
      attachment_type: attachment?.type ?? null,
      attachment_name: attachment?.name ?? null,
      attachment_size: attachment?.size ?? null,
    } as any);
    if (error) throw error;
  }, [session, user]);

  const endChat = useCallback(async (rating?: number, comment?: string) => {
    if (!session) return;
    const { error } = await supabase.rpc("end_support_chat", {
      _session_id: session.id,
      _rating: rating ?? null,
      _comment: comment ?? null,
    });
    if (error) throw error;
    setSession(null);
    setMessages([]);
  }, [session]);

  return { session, messages, queueStatus, agentName, loading, startChat, sendMessage, endChat };
}

export function useSupportAgentsAvailability(enabled: boolean) {
  const [data, setData] = useState<{ agents_online: number; avg_wait_seconds: number } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const fetchIt = async () => {
      const { data } = await supabase.rpc("get_support_agents_online");
      if (!cancelled && data) setData(data as any);
    };
    fetchIt();
    const t = setInterval(fetchIt, 15000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [enabled]);
  return data;
}