import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface AgentPresence {
  agent_id: string;
  display_name: string | null;
  status: "online" | "away" | "offline";
  active_chats_count: number;
  max_concurrent_chats: number;
  last_heartbeat_at: string;
}

export function useAgentPresence(active: boolean) {
  const { user } = useAuth();
  const [me, setMe] = useState<AgentPresence | null>(null);
  const [agents, setAgents] = useState<AgentPresence[]>([]);
  const [status, setStatus] = useState<"online" | "away" | "offline">("offline");

  // heartbeat
  useEffect(() => {
    if (!active || !user) return;
    let cancelled = false;
    const beat = async (s: typeof status) => {
      const { data } = await supabase.rpc("support_agent_heartbeat", {
        _status: s,
        _display_name: user.user_metadata?.full_name || user.email,
      });
      if (!cancelled && data) setMe(data as any);
    };
    beat(status);
    const t = setInterval(() => beat(status), 25000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [active, user, status]);

  // mark offline on unload
  useEffect(() => {
    if (!active) return;
    const handler = () => {
      navigator.sendBeacon?.(
        `${(import.meta as any).env.VITE_SUPABASE_URL}/rest/v1/rpc/support_agent_heartbeat`,
      );
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [active]);

  // load all agents + realtime
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const fetchAgents = async () => {
      const { data } = await supabase.from("support_agent_presence").select("*");
      if (!cancelled && data) setAgents(data as any);
    };
    fetchAgents();
    const channel = supabase
      .channel("support-agents")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_agent_presence" }, fetchAgents)
      .subscribe();
    const t = setInterval(fetchAgents, 30000);
    return () => {
      cancelled = true;
      clearInterval(t);
      supabase.removeChannel(channel);
    };
  }, [active]);

  return { me, agents, status, setStatus };
}

export interface LiveChatSession {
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
  last_message_at: string;
  restaurants?: { name: string } | null;
}

export function useLiveChatBoard(active: boolean) {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<LiveChatSession[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("support_chat_sessions")
      .select("*, restaurants(name)")
      .in("status", ["waiting", "active"])
      .order("started_at", { ascending: true });
    if (error) {
      console.error("[useLiveChatBoard] embed failed, fallback:", error);
      const { data: plain } = await supabase
        .from("support_chat_sessions")
        .select("*")
        .in("status", ["waiting", "active"])
        .order("started_at", { ascending: true });
      const ids = Array.from(new Set((plain || []).map((s: any) => s.restaurant_id))).filter(Boolean);
      let nameMap = new Map<string, string>();
      if (ids.length) {
        const { data: rests } = await supabase
          .from("restaurants")
          .select("id, name")
          .in("id", ids as string[]);
        nameMap = new Map((rests || []).map((r: any) => [r.id, r.name]));
      }
      setSessions(((plain || []) as any[]).map((s) => ({ ...s, restaurants: { name: nameMap.get(s.restaurant_id) || "—" } })));
    } else {
      setSessions((data as any) || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!active) return;
    refresh();
    const channel = supabase
      .channel("support-board")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_chat_sessions" }, refresh)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [active, refresh]);

  const claimNext = useCallback(async () => {
    const { data, error } = await supabase.rpc("claim_next_support_chat");
    if (error) throw error;
    return data;
  }, []);

  const claimSession = useCallback(async (sessionId: string) => {
    const { data, error } = await supabase.rpc("claim_support_chat" as any, {
      _session_id: sessionId,
    });
    if (error) throw error;
    await refresh();
    return data;
  }, [refresh]);

  const queue = sessions.filter((s) => s.status === "waiting");
  const mine = sessions.filter((s) => s.status === "active" && s.assigned_agent_id === user?.id);

  return { queue, mine, loading, refresh, claimNext, claimSession };
}

export function useLiveChatConversation(sessionId: string | null) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<any[]>([]);
  const [session, setSession] = useState<LiveChatSession | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setMessages([]);
      setSession(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const [{ data: msgs }, { data: sess }] = await Promise.all([
        supabase.from("support_chat_messages").select("*").eq("session_id", sessionId).order("created_at"),
        supabase.from("support_chat_sessions").select("*, restaurants(name)").eq("id", sessionId).maybeSingle(),
      ]);
      if (cancelled) return;
      setMessages(msgs || []);
      setSession((sess as any) || null);
    })();

    const channel = supabase
      .channel(`live-conv-${sessionId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "support_chat_messages", filter: `session_id=eq.${sessionId}` },
        (payload) => {
          setMessages((prev) =>
            prev.some((m) => m.id === (payload.new as any).id) ? prev : [...prev, payload.new]
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "support_chat_sessions", filter: `id=eq.${sessionId}` },
        (payload) => setSession((prev) => ({ ...(prev || {} as any), ...(payload.new as any) }))
      )
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [sessionId]);

  const sendAgent = useCallback(async (text: string, attachment?: { url: string; type: string; name: string; size: number } | null) => {
    if (!sessionId || !user) return;
    const trimmed = text.trim();
    if (!trimmed && !attachment) return;
    const { error } = await supabase.from("support_chat_messages").insert({
      session_id: sessionId,
      author_id: user.id,
      author_role: "agent",
      message: trimmed || (attachment ? `📎 ${attachment.name}` : ""),
      attachment_url: attachment?.url ?? null,
      attachment_type: attachment?.type ?? null,
      attachment_name: attachment?.name ?? null,
      attachment_size: attachment?.size ?? null,
    } as any);
    if (error) throw error;
  }, [sessionId, user]);

  const endChat = useCallback(async (rating?: number, comment?: string) => {
    if (!sessionId) return;
    const { error } = await supabase.rpc("end_support_chat", {
      _session_id: sessionId,
      _rating: rating ?? null,
      _comment: comment ?? null,
    });
    if (error) throw error;
  }, [sessionId]);

  return { messages, session, sendAgent, endChat };
}