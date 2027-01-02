"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  GitCompare,
  History,
  Loader2,
  LogIn,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { AiMarkdownText } from "@/components/ai/AiMarkdownText";
import { AiProductCard } from "@/components/ai/AiProductCard";
import { AiSafetyBanner } from "@/components/ai/AiSafetyBanner";
import { Badge, Button } from "@/components/ui/primitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { useAiAssistantStore, type AiLaunchContext } from "@/stores/useAiAssistantStore";
import type { ApiResponse } from "@/types";
import type { AiConversationRecord, AiLimitationNotice, AiMessageRecord } from "@/types/ai";
import { tr } from "@/lib/i18n";

class StructuredAiLimitationError extends Error {
  notice: AiLimitationNotice;
  constructor(notice: AiLimitationNotice) {
    super(notice.message);
    this.name = "StructuredAiLimitationError";
    this.notice = notice;
  }
}

interface AiAssistantWorkspaceProps {
  compact?: boolean;
  entrySource?: string;
  initialContext?: AiLaunchContext | null;
}

export function AiAssistantWorkspace({
  compact = false,
  entrySource = "assistant_page",
  initialContext = null,
}: AiAssistantWorkspaceProps) {
  const { bootstrap, user, isArabic, isAiEnabled, isAiFeatureEnabled } = useApp();
  const { guestToken, setGuestToken, consumePendingContext } = useAiAssistantStore();

  const supportedLanguages = bootstrap?.ai?.supported_languages || ["en", "bn", "ar"];
  const [lang, setLang] = useState<string>(isArabic ? "ar" : "en");
  const isRtl = lang === "ar";

  const [conversations, setConversations] = useState<AiConversationRecord[]>([]);
  const [activeConv, setActiveConv] = useState<AiConversationRecord | null>(null);
  const [messages, setMessages] = useState<AiMessageRecord[]>([]);
  const [showHistory, setShowHistory] = useState(!compact);
  const [showFilterBar, setShowFilterBar] = useState(false);

  // Shopping preference context (category, brand, budget)
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [brandFilter, setBrandFilter] = useState<string>("");
  const [maxPrice, setMaxPrice] = useState<string>("");
  const [city, setCity] = useState<string>("");
  const [focusProductId, setFocusProductId] = useState<number | null>(null);

  // Input, streaming, upload, voice
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [limitationNotice, setLimitationNotice] = useState<AiLimitationNotice | null>(null);
  const [chatQuota, setChatQuota] = useState<{
    limit: number;
    used: number;
    remaining: number | null;
    limit_reached: boolean;
  } | null>(null);

  const refreshChatQuota = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (guestToken) headers["X-AI-Guest-Token"] = guestToken;
      const res = await apiClient.get<{
        data?: { chat_quota?: { limit: number; used: number; remaining: number | null; limit_reached: boolean } };
      }>("/ai/status", { headers });
      if (res.data?.data?.chat_quota) {
        setChatQuota(res.data.data.chat_quota);
      }
    } catch {
      // ignore background quota check errors
    }
  }, [guestToken]);

  useEffect(() => {
    refreshChatQuota();
  }, [refreshChatQuota, messages.length]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [confirmedPartIds, setConfirmedPartIds] = useState<Record<number, boolean>>({});

  const buildLimitationFromPayload = useCallback(
    (raw: Record<string, unknown> | null | undefined, status?: number): AiLimitationNotice | null => {
      const nestedData =
        raw?.data && typeof raw.data === "object" ? (raw.data as Record<string, unknown>) : undefined;
      const nestedMeta =
        raw?.meta && typeof raw.meta === "object" ? (raw.meta as Record<string, unknown>) : undefined;
      const meta = nestedData || nestedMeta || raw;
      const limitType = typeof meta?.limit_type === "string" ? meta.limit_type : null;
      const isLimitation = Boolean(meta?.is_limitation) || Boolean(limitType) || status === 429 || status === 401 || status === 419;

      if (!isLimitation) return null;

      if (typeof meta?.title === "string" && typeof meta?.message === "string") {
        return {
          code: typeof meta.code === "string" ? meta.code : undefined,
          status: typeof meta.status === "number" ? meta.status : status,
          is_limitation: true,
          limit_type: limitType,
          title: meta.title,
          message: meta.message,
          reset_hint: typeof meta.reset_hint === "string" ? meta.reset_hint : null,
          action_hint: typeof meta.action_hint === "string" ? meta.action_hint : null,
        };
      }

      if (status === 401 || status === 419) {
        return {
          code: "auth_error",
          status,
          is_limitation: true,
          limit_type: "session_expired",
          title:
            lang === "ar"
              ? "انتهت صلاحية جلسة تسجيل الدخول"
              : lang === "bn"
              ? "সাইন-ইন সেশনের মেয়াদ শেষ"
              : "Session Token Expired",
          message:
            lang === "ar"
              ? "انتهت صلاحية رمز الجلسة الخاصة بك. يرجى تسجيل الدخول مجدداً أو بدء محادثة جديدة."
              : lang === "bn"
              ? "আপনার সেশন টোকেনের মেয়াদ শেষ হয়েছে। চালিয়ে যেতে আবার সাইন ইন করুন বা নতুন সেশন শুরু করুন।"
              : "Your session token has expired. Please sign in again or start a new AI session to continue.",
          reset_hint: "sign_in_again",
          action_hint: user ? "sign_in" : "new_session",
        };
      }

      if (status === 429) {
        return {
          code: "quota_exceeded",
          status: 429,
          is_limitation: true,
          limit_type: limitType || "provider_quota_exceeded",
          title:
            lang === "ar"
              ? "تم الوصول إلى حد الاستخدام (الرموز/الحصة)"
              : lang === "bn"
              ? "AI টোকেন বা ব্যবহারের সীমা পূর্ণ হয়েছে"
              : "AI Usage / Token Limit Reached",
          message:
            (typeof raw?.message === "string" && raw.message) ||
            (lang === "ar"
              ? "تم الوصول إلى حد الاستخدام المتاح حالياً. يرجى المحاولة لاحقاً أو استخدام البحث المباشر في سبير جيت."
              : lang === "bn"
              ? "বর্তমান AI টোকেন বা ব্যবহারের সীমা পূর্ণ হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন বা সরাসরি পার্টস সার্চ করুন।"
              : "The current AI token or request limit has been reached. Please retry shortly or browse ecomerceNext parts directly."),
          reset_hint: "retry_shortly",
          action_hint: "use_catalog_search",
        };
      }

      return null;
    },
    [lang, user]
  );

  const extractLimitationFromError = useCallback(
    (err: unknown): AiLimitationNotice | null => {
      if (err instanceof StructuredAiLimitationError) return err.notice;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const resp = (err as any)?.response;
      if (!resp) return null;
      return buildLimitationFromPayload(resp.data as Record<string, unknown>, resp.status);
    },
    [buildLimitationFromPayload]
  );

  const formatResetHint = (hint?: string | null): string | null => {
    if (!hint) return null;
    const labels: Record<string, { en: string; ar: string; bn: string }> = {
      resets_tomorrow: { en: "Resets tomorrow", ar: "يتجدد غداً", bn: "আগামীকাল রিসেট হবে" },
      resets_next_month: { en: "Resets next billing cycle", ar: "يتجدد الشهر القادم", bn: "পরবর্তী মাসে রিসেট হবে" },
      retry_shortly: { en: "Try again shortly", ar: "حاول مرة أخرى بعد قليل", bn: "কিছুক্ষণ পর চেষ্টা করুন" },
      start_new_session: { en: "Start a new chat", ar: "ابدأ محادثة جديدة", bn: "নতুন চ্যাট শুরু করুন" },
      sign_in_again: { en: "Sign in to continue", ar: "سجّل الدخول للمتابعة", bn: "সাইন ইন করে চালিয়ে যান" },
      admin_key_refresh: { en: "Admin key refresh needed", ar: "يتطلب تحديث مفتاح API", bn: "অ্যাডমিন API কী আপডেট প্রয়োজন" },
    };
    const item = labels[hint];
    if (!item) return null;
    return lang === "ar" ? item.ar : lang === "bn" ? item.bn : item.en;
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  const canPartsChat = isAiFeatureEnabled("ai_shopping_assistant") || isAiFeatureEnabled("ai_parts_assistant");
  const canImageId = isAiFeatureEnabled("ai_product_identification");
  const canVoice = isAiFeatureEnabled("ai_voice_assistant");

  const aiHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = {};
    if (!user && guestToken) {
      h["X-AI-Guest-Token"] = guestToken;
    }
    return h;
  }, [user, guestToken]);

  const loadConversations = useCallback(async () => {
    if (!isAiEnabled) return;
    try {
      const res = await apiClient.get<ApiResponse<{ conversations: AiConversationRecord[] }>>("/ai/conversations", {
        headers: aiHeaders(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        silentError: true,
      } as any);
      setConversations(res.data.data?.conversations || []);
    } catch {
      // ignore if guest has no token yet
    }
  }, [isAiEnabled, aiHeaders]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages, streamingText, sending]);

  // Apply launch context (from Product Page, Search, Homepage)
  useEffect(() => {
    const ctx = initialContext || consumePendingContext();
    if (!ctx) return;
    if (ctx.productId) setFocusProductId(ctx.productId);
    if (ctx.city) setCity(ctx.city);
    if (ctx.prompt) {
      setInput(ctx.prompt);
    }
  }, [initialContext, consumePendingContext]);

  const openConversation = async (uuid: string) => {
    try {
      setLimitationNotice(null);
      const res = await apiClient.get<
        ApiResponse<{ conversation: AiConversationRecord; messages: AiMessageRecord[] }>
      >(`/ai/conversations/${uuid}`, { headers: aiHeaders() });
      setActiveConv(res.data.data.conversation);
      setMessages(res.data.data.messages || []);
      const s = res.data.data.conversation.context_json?.shopping;
      if (s) {
        if (s.category) setCategoryFilter(String(s.category));
        if (s.brand) setBrandFilter(String(s.brand));
        if (s.max_price != null) setMaxPrice(String(s.max_price));
      }
      if (res.data.data.conversation.context_json?.city) {
        setCity(res.data.data.conversation.context_json.city);
      }
    } catch (err) {
      const lim = extractLimitationFromError(err);
      if (lim) {
        setLimitationNotice(lim);
      } else {
        notify.error(getApiErrorMessage(err, tr("Failed to load conversation")));
      }
    }
  };

  const startNewChat = () => {
    setActiveConv(null);
    setMessages([]);
    setStreamingText("");
    setLastFailedPrompt(null);
    setLimitationNotice(null);
  };

  const deleteConversation = async (uuid: string) => {
    try {
      await apiClient.delete(`/ai/conversations/${uuid}`, { headers: aiHeaders() });
      setConversations((prev) => prev.filter((c) => c.uuid !== uuid));
      if (activeConv?.uuid === uuid) startNewChat();
    } catch (err) {
      notify.error(getApiErrorMessage(err, tr("Could not delete conversation")));
    }
  };

  const ensureConversation = async (): Promise<{ conv: AiConversationRecord; token: string | null }> => {
    if (activeConv) return { conv: activeConv, token: guestToken };

    const res = await apiClient.post<
      ApiResponse<{ conversation: AiConversationRecord; guest_token: string | null }>
    >(
      "/ai/conversations",
      {
        language: lang,
        entry_source: entrySource,
        city: city.trim() || null,
        product_id: focusProductId,
        category: categoryFilter.trim() || null,
        brand: brandFilter.trim() || null,
        max_price: maxPrice ? Number(maxPrice) : null,
      },
      { headers: aiHeaders() }
    );

    const conv = res.data.data.conversation;
    const newToken = res.data.data.guest_token || guestToken;
    if (!user && newToken && newToken !== guestToken) {
      setGuestToken(newToken);
    }
    setActiveConv(conv);
    setConversations((prev) => [conv, ...prev]);
    return { conv, token: newToken };
  };

  const speakIfEnabled = (text: string) => {
    if (!speakReplies || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.slice(0, 600));
      utter.lang = lang === "ar" ? "ar-SA" : lang === "bn" ? "bn-BD" : "en-US";
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis errors
    }
  };

  const handleSend = async (overrideText?: string) => {
    const textToSend = (overrideText ?? input).trim();
    if (sending) return;

    // Image identification flow
    if (selectedFile && canImageId) {
      setSending(true);
      setLastFailedPrompt(null);
      setLimitationNotice(null);
      try {
        const { conv, token } = await ensureConversation();
        const fd = new FormData();
        fd.append("image", selectedFile);
        if (textToSend) fd.append("note", textToSend);
        fd.append("language", lang);
        fd.append("conversation_uuid", conv.uuid);
        if (categoryFilter.trim()) fd.append("category", categoryFilter.trim());
        if (brandFilter.trim()) fd.append("brand", brandFilter.trim());

        const headers: Record<string, string> = { "Content-Type": "multipart/form-data" };
        if (!user && token) headers["X-AI-Guest-Token"] = token;

        await apiClient.post("/ai/identify-image", fd, { headers });
        setSelectedFile(null);
        setFilePreview(null);
        setInput("");
        await openConversation(conv.uuid);
        notify.success(tr("Image analyzed. Review matching catalog products."));
      } catch (err) {
        const lim = extractLimitationFromError(err);
        if (lim) {
          setLimitationNotice(lim);
        } else {
          notify.error(getApiErrorMessage(err, tr("Image identification failed")));
        }
      } finally {
        setSending(false);
      }
      return;
    }

    if (!textToSend) return;

    setSending(true);
    setInput("");
    setStreamingText("");
    setLastFailedPrompt(null);
    setLimitationNotice(null);

    const optimisticUser: AiMessageRecord = {
      id: Date.now(),
      conversation_id: activeConv?.id || 0,
      role: "user",
      content: textToSend,
      language: lang,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const { conv, token } = await ensureConversation();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        "X-Requested-With": "XMLHttpRequest",
        "X-App-Language": lang === "ar" ? "sa" : lang,
      };
      if (!user && token) headers["X-AI-Guest-Token"] = token;

      // Extract XSRF token from cookie for Sanctum stateful streaming POST
      const xsrfMatch =
        typeof document !== "undefined" ? document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/) : null;
      if (xsrfMatch?.[1]) {
        headers["X-XSRF-TOKEN"] = decodeURIComponent(xsrfMatch[1]);
      }

      const payload = {
        message: textToSend,
        language: lang,
        city: city.trim() || null,
        product_id: focusProductId,
        category: categoryFilter.trim() || null,
        brand: brandFilter.trim() || null,
        max_price: maxPrice ? Number(maxPrice) : null,
      };

      const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1";
      let completedViaStream = false;
      let skipJsonFallback = false;

      try {
        const resp = await fetch(`${apiBase}/ai/conversations/${conv.uuid}/messages/stream`, {
          method: "POST",
          headers,
          credentials: "include",
          body: JSON.stringify(payload),
        });

        if (!resp.ok) {
          let errBody: Record<string, unknown> | null = null;
          try {
            errBody = (await resp.json()) as Record<string, unknown>;
          } catch {
            errBody = null;
          }
          const lim = buildLimitationFromPayload(errBody, resp.status);
          if (lim) {
            skipJsonFallback = true;
            throw new StructuredAiLimitationError(lim);
          }
          if ([401, 403, 419, 429, 503].includes(resp.status)) {
            skipJsonFallback = true;
            throw new Error(
              (typeof errBody?.message === "string" && errBody.message) ||
                `AI request rejected (${resp.status})`
            );
          }
        }

        if (resp.ok && resp.body) {
          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let currentEvent = "";

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              if (line.startsWith("event:")) {
                currentEvent = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                const rawJson = line.slice(5).trim();
                if (!rawJson) continue;
                const parsed = JSON.parse(rawJson);
                if (currentEvent === "delta" && parsed.text) {
                  setStreamingText((prev) => prev + parsed.text);
                } else if (currentEvent === "done" && parsed.assistant_message) {
                  completedViaStream = true;
                  setStreamingText("");
                  setActiveConv(parsed.conversation);
                  setMessages((prev) => [
                    ...prev.filter((m) => m.id !== optimisticUser.id),
                    parsed.user_message,
                    parsed.assistant_message,
                  ]);
                  speakIfEnabled(parsed.assistant_message.content);
                } else if (currentEvent === "error") {
                  skipJsonFallback = true;
                  const lim = buildLimitationFromPayload(parsed, parsed.status);
                  if (lim) {
                    throw new StructuredAiLimitationError(lim);
                  }
                  throw new Error(parsed.message || "AI stream error");
                }
              }
            }
          }
        }
      } catch (streamErr) {
        // Never double-submit when SSE already returned a structured limitation/auth/quota/server error
        if (streamErr instanceof StructuredAiLimitationError || skipJsonFallback) {
          throw streamErr;
        }
        if (!completedViaStream) {
          // Graceful JSON fallback only when SSE stream transport was unavailable
          const res = await apiClient.post(
            `/ai/conversations/${conv.uuid}/messages`,
            payload,
            { headers: !user && token ? { "X-AI-Guest-Token": token } : {} }
          );
          const d = res.data.data;
          setStreamingText("");
          setActiveConv(d.conversation);
          setMessages((prev) => [
            ...prev.filter((m) => m.id !== optimisticUser.id),
            d.user_message,
            d.assistant_message,
          ]);
          speakIfEnabled(d.assistant_message.content);
          completedViaStream = true;
        } else {
          throw streamErr;
        }
      }

      if (completedViaStream) {
        loadConversations();
      }
    } catch (err) {
      setStreamingText("");
      setLastFailedPrompt(textToSend);
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      const lim = extractLimitationFromError(err);
      if (lim) {
        setLimitationNotice(lim);
      } else {
        notify.error(getApiErrorMessage(err, tr("AI assistant could not respond right now. Please retry.")));
      }
    } finally {
      setSending(false);
    }
  };

  const toggleVoiceInput = () => {
    if (typeof window === "undefined") return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      notify.warning(tr("Voice recognition is not supported in this browser."));
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = lang === "ar" ? "ar-SA" : lang === "bn" ? "bn-BD" : "en-US";
    rec.interimResults = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const onFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      notify.error(tr("Please select a JPEG, PNG, or WebP image."));
      return;
    }
    setSelectedFile(file);
    setFilePreview(URL.createObjectURL(file));
  };

  if (!isAiEnabled || !canPartsChat) {
    return (
      <div className="rounded-2xl border border-[#E2E5EC] bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[#666D7A]">
          <Bot className="h-6 w-6" />
        </div>
        <h2 className="mt-3 text-base font-bold text-[#111111]">
          {tr("AI Shopping Assistant is Currently Unavailable")}
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-[#666D7A]">
          {tr("The AI Shopping Assistant is currently disabled by the store administrator. Standard product search, smart comparison, bundles, and checkout remain fully active.")}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link href="/search">
            <Button size="sm">{tr("Browse Products")}</Button>
          </Link>
          <Link href="/bundles">
            <Button size="sm" variant="outline">
              {tr("Explore Bundles")}
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const starterPrompts =
    lang === "ar"
      ? [
          "أبحث عن أفضل المنتجات المتوفرة حالياً ضمن ميزانية مناسبة",
          "قارن بين المنتجات الأكثر مبيعاً من حيث السعر والضمان والتوفر",
          "أظهر لي الباقات والعروض المميزة المتوفرة في المتجر",
        ]
      : lang === "bn"
      ? [
          "১০,০০০ টাকার নিচে স্টকে থাকা সেরা পণ্যগুলো দেখাও",
          "জনপ্রিয় পণ্যগুলোর দাম, ওয়ারেন্টি ও ফিচার তুলনা করে বলো",
          "ডিসকাউন্ট ও বান্ডেল অফারে কী কী পণ্য পাওয়া যাচ্ছে?",
        ]
      : [
          "Show best-selling in-stock products within my budget",
          "Compare top products on price, warranty, and availability",
          "Find featured product bundles and wholesale deals",
        ];

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className={`flex overflow-hidden rounded-2xl border border-[#E2E5EC] bg-white shadow-sm ${
        compact ? "h-full flex-col" : "min-h-[680px] flex-col lg:flex-row"
      }`}
    >
      {/* Conversation History Sidebar */}
      {showHistory && !compact && (
        <aside className="flex w-full flex-col border-b border-[#E2E5EC] bg-[#F8F9FB] lg:w-64 lg:border-b-0 lg:border-e">
          <div className="flex items-center justify-between border-b border-[#E2E5EC] p-3.5">
            <span className="text-xs font-bold text-[#111111]">
              {tr("Conversations")}
            </span>
            <Button size="sm" variant="primary" onClick={startNewChat}>
              <Plus className="me-1 h-3.5 w-3.5" />
              {tr("New")}
            </Button>
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {conversations.length === 0 ? (
              <p className="p-3 text-center text-[11px] text-[#666D7A]">
                {tr("No saved conversations yet.")}
              </p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.uuid}
                  className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-xs transition-colors ${
                    activeConv?.uuid === c.uuid
                      ? "bg-[#111111] text-white"
                      : "text-[#181A1F] hover:bg-white"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => openConversation(c.uuid)}
                    className="min-w-0 flex-1 truncate text-start font-medium"
                  >
                    {c.title || (tr("Spare Parts Chat"))}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteConversation(c.uuid)}
                    className="opacity-60 hover:text-red-500 hover:opacity-100"
                    aria-label={tr("Delete conversation")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      {/* Main Chat Column */}
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Top Assistant Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5EC] bg-[#0E1015] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E31824] text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold">
                {tr("AI Shopping Assistant")}
              </div>
              <div className="text-[11px] text-slate-300">
                {tr("Live Catalog Search • Comparisons • Bundles • Real-Time Pricing & Stock")}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!compact && (
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold hover:bg-white/20"
              >
                <History className="inline h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFilterBar((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                categoryFilter || brandFilter || maxPrice ? "bg-emerald-600 text-white" : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{categoryFilter || brandFilter || maxPrice ? tr("Filters Active") : tr("Filters")}</span>
            </button>

            <div className="flex rounded-lg bg-white/10 p-0.5 text-[11px]">
              {supportedLanguages.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded-md px-2 py-0.5 font-semibold uppercase ${
                    lang === code ? "bg-[#E31824] text-white" : "text-slate-200 hover:text-white"
                  }`}
                >
                  {code === "ar" ? "عربي" : code === "bn" ? "বাংলা" : "EN"}
                </button>
              ))}
            </div>

            {canVoice && (
              <button
                type="button"
                onClick={() => setSpeakReplies((v) => !v)}
                title={tr("Toggle spoken replies")}
                className={`rounded-lg p-1.5 ${speakReplies ? "bg-[#E31824]" : "bg-white/10 hover:bg-white/20"}`}
              >
                {speakReplies ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Shopping Preference Filters */}
        {showFilterBar && (
          <div className="border-b border-[#E2E5EC] bg-[#F5F6F8] p-3 text-xs">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                placeholder={tr("Category (optional)")}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-lg border border-[#CBD1DC] bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder={tr("Brand (optional)")}
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="rounded-lg border border-[#CBD1DC] bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min={0}
                placeholder={tr("Max budget (optional)")}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="rounded-lg border border-[#CBD1DC] bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder={tr("Delivery city (optional)")}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="rounded-lg border border-[#CBD1DC] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-[#FAFBFC] p-4">
          {messages.length === 0 && !streamingText && (
            <div className="mx-auto max-w-2xl py-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111111] text-white">
                <Bot className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-base font-bold text-[#111111]">
                {tr("Ask about products, budgets, bundles, or comparisons")}
              </h3>
              <p className="mt-1 text-xs text-[#666D7A]">
                {tr("I search live catalog inventory, compare verified product specs and warranties, and suggest matching bundles based on real store data.")}
              </p>

              <div className="mt-5 grid gap-2 text-start sm:grid-cols-3">
                {starterPrompts.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    className="rounded-xl border border-[#E2E5EC] bg-white p-3 text-xs font-medium text-[#181A1F] shadow-xs transition-all hover:border-[#E31824] hover:shadow-sm"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            const isUser = msg.role === "user";
            const payload = msg.structured_payload_json;
            const safety = msg.safety_payload_json;
            const ident = payload?.identification;

            return (
              <div key={msg.id} className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[92%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-xs sm:max-w-[85%] ${
                    isUser
                      ? "bg-[#111111] text-white"
                      : "border border-[#E2E5EC] bg-white text-[#181A1F]"
                  }`}
                >
                  {safety?.triggered && (
                    <div className="mb-3">
                      <AiSafetyBanner safety={safety} />
                    </div>
                  )}

                  {isUser ? (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  ) : (
                    <AiMarkdownText content={msg.content} />
                  )}

                  {/* Available Capabilities Card (Out-of-scope / Help Guidance — zero product/garage clutter) */}
                  {payload?.available_capabilities && payload.available_capabilities.length > 0 && (
                    <div
                      data-testid="ai-capabilities-card"
                      className="mt-3 rounded-xl border border-[#E2E5EC] bg-[#F8F9FB] p-3"
                    >
                      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#111111]">
                        <Compass className="h-3.5 w-3.5 text-[#E31824]" />
                        <span>
                          {lang === "ar"
                            ? "ما يمكن لمساعد سبير جيت الذكي القيام به"
                            : lang === "bn"
                            ? tr("ecomerceNext AI আপনাকে যেভাবে সাহায্য করতে পারে")
                            : tr("What ecomerceNext AI Can Help You With")}
                        </span>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {payload.available_capabilities.map((cap) => (
                          <button
                            key={cap.key}
                            type="button"
                            onClick={() => handleSend(cap.example_prompt)}
                            className="rounded-lg border border-[#E2E5EC] bg-white p-2.5 text-start transition-colors hover:border-[#E31824]"
                          >
                            <div className="text-xs font-bold text-[#111111]">{cap.title}</div>
                            <div className="mt-0.5 text-[11px] text-[#666D7A]">{cap.description}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Output Max-Token Truncation Continuation Notice */}
                  {payload?.token_truncated && (
                    <div
                      data-testid="ai-token-truncated-notice"
                      className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900"
                    >
                      <span>
                        {payload.token_notice ||
                          (lang === "ar"
                            ? "تم اختصار الرد بسبب حد الرموز (Tokens)."
                            : lang === "bn"
                            ? "টোকেন সীমার কারণে উত্তরটি সংক্ষিপ্ত হয়েছে।"
                            : tr("This response reached the maximum token length."))}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleSend(
                            lang === "ar"
                              ? "أكمل الإجابة من حيث توقفت."
                              : lang === "bn"
                              ? "যেখানে শেষ করেছেন সেখান থেকে বাকি উত্তর দিন।"
                              : "Please continue from where you stopped."
                          )
                        }
                        className="rounded-lg bg-amber-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800"
                      >
                        {lang === "ar" ? "متابعة الإجابة" : lang === "bn" ? "বাকিটা দেখুন" : tr("Continue")}
                      </button>
                    </div>
                  )}

                  {/* Image Identification Confirmation Card */}
                  {ident && (
                    <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-blue-950">
                          {tr("Visual Product Identification Estimate")}
                        </span>
                        <div className="flex gap-1">
                          <Badge variant="info">{tr("Confidence:")}{" "}{ident.confidence}</Badge>
                          <Badge
                            variant={
                              ident.verification_status === "potential_catalog_match" ? "success" : "warning"
                            }
                          >
                            {ident.verification_status.replace(/_/g, " ")}
                          </Badge>
                        </div>
                      </div>
                      <div className="mt-2 grid gap-1 text-[11px] text-blue-950 sm:grid-cols-2">
                        <div>
                          <strong>{tr("Category:")}</strong> {ident.potential_category}
                        </div>
                        <div>
                          <strong>{tr("Product:")}</strong> {ident.potential_product_name || ident.potential_part_name}
                        </div>
                        {(ident.potential_brand || ident.potential_manufacturer) && (
                          <div>
                            <strong>{tr("Brand:")}</strong> {ident.potential_brand || ident.potential_manufacturer}
                          </div>
                        )}
                        {ident.visible_attributes && ident.visible_attributes.length > 0 && (
                          <div>
                            <strong>{tr("Attributes:")}</strong> {ident.visible_attributes.join(", ")}
                          </div>
                        )}
                      </div>
                      <p className="mt-1.5 text-[11px] text-blue-900/90">{ident.uncertainty_notes}</p>
                      {ident.requires_user_confirmation && !confirmedPartIds[msg.id] && (
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            onClick={() => {
                              const identifiedName = ident.potential_product_name || ident.potential_part_name;
                              setConfirmedPartIds((prev) => ({ ...prev, [msg.id]: true }));
                              handleSend(
                                `I confirm this looks like ${identifiedName}${
                                  ident.potential_brand ? ` by ${ident.potential_brand}` : ""
                                }. Show matching products, bundles, and alternatives in the catalog.`
                              );
                            }}
                          >
                            <CheckCircle2 className="me-1 h-3.5 w-3.5" />
                            {tr("Confirm Identified Product")}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Grounded Product Recommendations */}
                  {payload?.products && payload.products.length > 0 && (
                    <div className="mt-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[#666D7A]">
                          {tr("ecomerceNext Catalog Matches")} (
                          {payload.products.length})
                        </span>
                        {payload.compare_url && (
                          <Link
                            href={payload.compare_url}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E31824] hover:underline"
                          >
                            <GitCompare className="h-3.5 w-3.5" />
                            {tr("Compare Recommended Parts")}
                          </Link>
                        )}
                      </div>
                      <div className="grid gap-2.5">
                        {payload.products.map((prod) => (
                          <AiProductCard key={prod.id} product={prod} lang={lang} />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Follow-up suggestion chips */}
                  {payload?.follow_up_prompts && payload.follow_up_prompts.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#F0F2F6] pt-2.5">
                      {payload.follow_up_prompts.map((fp, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => handleSend(fp)}
                          className="rounded-full border border-[#E2E5EC] bg-[#F8F9FB] px-2.5 py-1 text-[11px] font-medium text-[#3F444E] hover:border-[#111111] hover:text-[#111111]"
                        >
                          {fp}
                        </button>
                      ))}
                    </div>
                  )}

                  {!isUser && msg.model_identifier && (
                    <div className="mt-2 flex items-center gap-2 text-[10px] text-[#9198A6]">
                      <span>{msg.provider_slug}</span>
                      <span>•</span>
                      <span className="font-mono">{msg.model_identifier}</span>
                      {msg.latency_ms ? <span>• {msg.latency_ms}ms</span> : null}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {streamingText && (
            <div className="flex items-start">
              <div className="max-w-[85%] rounded-2xl border border-[#E2E5EC] bg-white px-4 py-3 text-xs leading-relaxed text-[#181A1F] shadow-xs">
                <AiMarkdownText content={streamingText} />
                <span className="mt-1 inline-block h-2 w-2 animate-pulse rounded-full bg-[#E31824]" />
              </div>
            </div>
          )}

          {sending && !streamingText && (
            <div className="flex items-center gap-2 text-xs text-[#666D7A]">
              <Loader2 className="h-4 w-4 animate-spin text-[#E31824]" />
              <span>
                {tr("Checking safety rules & searching ecomerceNext catalog...")}
              </span>
            </div>
          )}

          {limitationNotice && !sending && (
            <div
              data-testid="ai-limitation-banner"
              role="alert"
              className="rounded-2xl border border-amber-300 bg-amber-50/90 p-3.5 text-xs text-amber-950 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-200/80 text-amber-900">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-amber-950">{limitationNotice.title}</span>
                      {formatResetHint(limitationNotice.reset_hint) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/70 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                          <Clock className="h-3 w-3" />
                          {formatResetHint(limitationNotice.reset_hint)}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-amber-900">{limitationNotice.message}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-1.5">
                      {limitationNotice.action_hint === "sign_in" && (
                        <Link href="/login">
                          <Button size="sm" variant="primary">
                            <LogIn className="me-1 h-3.5 w-3.5" />
                            {lang === "ar" ? "تسجيل الدخول" : lang === "bn" ? "সাইন ইন করুন" : tr("Sign In")}
                          </Button>
                        </Link>
                      )}
                      {limitationNotice.action_hint === "new_session" && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            setGuestToken(null);
                            startNewChat();
                          }}
                        >
                          <Plus className="me-1 h-3.5 w-3.5" />
                          {lang === "ar" ? "بدء جلسة جديدة" : lang === "bn" ? "নতুন সেশন শুরু করুন" : tr("Start New Session")}
                        </Button>
                      )}
                      {limitationNotice.action_hint === "retry" && lastFailedPrompt && (
                        <Button size="sm" variant="primary" onClick={() => handleSend(lastFailedPrompt)}>
                          <RotateCcw className="me-1 h-3.5 w-3.5" />
                          {lang === "ar" ? "إعادة المحاولة" : lang === "bn" ? "আবার চেষ্টা করুন" : tr("Retry")}
                        </Button>
                      )}
                      <Link href="/search">
                        <Button size="sm" variant="outline">
                          <Search className="me-1 h-3.5 w-3.5" />
                          {lang === "ar" ? "تصفح المنتجات" : lang === "bn" ? "পণ্য দেখুন" : tr("Browse Products")}
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLimitationNotice(null)}
                  aria-label={tr("Dismiss limitation notice")}
                  className="rounded-lg p-1 text-amber-800 hover:bg-amber-200/60"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {lastFailedPrompt && !limitationNotice && !sending && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <span>{tr("Last request failed.")}</span>
              <Button size="sm" variant="outline" onClick={() => handleSend(lastFailedPrompt)}>
                <RotateCcw className="me-1 h-3 w-3" /> {tr("Retry")}
              </Button>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Image Upload Preview */}
        {filePreview && selectedFile && (
          <div className="flex items-center justify-between gap-3 border-t border-[#E2E5EC] bg-[#F5F6F8] px-4 py-2 text-xs">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={filePreview} alt={tr("Upload preview")} className="h-12 w-12 rounded-lg border object-cover" />
              <div>
                <div className="font-semibold text-[#111111]">{selectedFile.name}</div>
                <div className="text-[11px] text-[#666D7A]">
                  {tr("Ready for AI Visual Product Search")}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedFile(null);
                setFilePreview(null);
              }}
              className="rounded-lg p-1 text-[#666D7A] hover:bg-white hover:text-red-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Daily Chat Quota Bar & Limit Reached Banner */}
        {chatQuota && chatQuota.limit > 0 && (
          <div
            data-testid={chatQuota.limit_reached ? "ai-daily-limit-reached" : "ai-daily-quota-bar"}
            className={`flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 text-[11px] font-semibold ${
              chatQuota.limit_reached
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-[#E2E5EC] bg-[#F8F9FB] text-[#3F444E]"
            }`}
          >
            {chatQuota.limit_reached ? (
              <span>
                {lang === "ar"
                  ? `تم الوصول إلى الحد اليومي للمحادثات (${chatQuota.used}/${chatQuota.limit}). يرجى المحاولة غداً.`
                  : lang === "bn"
                  ? `আজকের চ্যাট সীমা পূর্ণ হয়েছে (${chatQuota.used}/${chatQuota.limit})। অনুগ্রহ করে আগামীকাল আবার চেষ্টা করুন।`
                  : tr("Today's chat limit is reached ({used}/{limit}). Please try again tomorrow.", { used: chatQuota.used, limit: chatQuota.limit })}
              </span>
            ) : (
              <span>
                {lang === "ar"
                  ? `المتبقي اليوم: ${chatQuota.remaining} من ${chatQuota.limit} محادثات`
                  : lang === "bn"
                  ? `আজকে বাকি আছে: ${chatQuota.remaining} / ${chatQuota.limit}টি চ্যাট`
                  : tr("{remaining} of {limit} chats left today", { remaining: chatQuota.remaining, limit: chatQuota.limit })}
              </span>
            )}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (chatQuota?.limit_reached) return;
            handleSend();
          }}
          className="flex items-center gap-2 border-t border-[#E2E5EC] bg-white p-3"
        >
          {canImageId && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={onFileSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title={tr("Upload product or packaging photo for visual search")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E5EC] text-[#3F444E] hover:border-[#111111] hover:text-[#111111]"
              >
                <Camera className="h-4 w-4" />
              </button>
            </>
          )}

          {canVoice && (
            <button
              type="button"
              onClick={toggleVoiceInput}
              title={
                typeof window !== "undefined" &&
                Boolean(
                  (window as unknown as Record<string, unknown>).SpeechRecognition ||
                    (window as unknown as Record<string, unknown>).webkitSpeechRecognition
                )
                  ? tr("Browser Voice Dictation (Speech-to-Text)")
                  : tr("Browser voice dictation is not supported in this browser")
              }
              aria-label={tr("Browser Voice Dictation (Speech-to-Text)")}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                listening
                  ? "border-[#E31824] bg-[#E31824] text-white"
                  : "border-[#E2E5EC] text-[#3F444E] hover:border-[#111111]"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}

          <input
            type="text"
            value={input}
            disabled={Boolean(chatQuota?.limit_reached)}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              chatQuota?.limit_reached
                ? lang === "ar"
                  ? "تم الوصول إلى الحد اليومي للمحادثات اليوم..."
                  : lang === "bn"
                  ? "আজকের চ্যাট সীমা পূর্ণ হয়েছে..."
                  : tr("Today's chat limit is reached. Please come back tomorrow.")
                : selectedFile
                ? tr("Add optional note about this product photo and send...")
                : tr("Ask about products, specs, budgets, bundles, or alternatives...")
            }
            className="h-10 min-w-0 flex-1 rounded-xl border border-[#CBD1DC] bg-[#F8F9FB] px-3.5 text-xs text-[#111111] outline-none focus:border-[#111111] focus:bg-white disabled:cursor-not-allowed disabled:opacity-60"
          />

          <Button
            type="submit"
            size="sm"
            loading={sending}
            disabled={Boolean(chatQuota?.limit_reached)}
            className="h-10 px-4"
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
