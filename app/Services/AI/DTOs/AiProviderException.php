<?php

namespace App\Services\AI\DTOs;

use RuntimeException;

class AiProviderException extends RuntimeException
{
    public const CAT_AUTH = 'auth_error';
    public const CAT_RATE_LIMIT = 'rate_limit';
    public const CAT_TIMEOUT = 'timeout';
    public const CAT_SERVER = 'server_error';
    public const CAT_NETWORK = 'network_error';
    public const CAT_INVALID_REQUEST = 'invalid_request';
    public const CAT_CAPABILITY = 'capability_unsupported';
    public const CAT_QUOTA = 'quota_exceeded';
    public const CAT_SECURITY = 'security_blocked';
    public const CAT_DISABLED = 'feature_disabled';
    public const CAT_NO_PROVIDER = 'no_provider_available';

    public function __construct(
        string $message,
        public readonly string $category = self::CAT_SERVER,
        public readonly ?int $httpStatus = null,
        public readonly bool $eligibleForFallback = false,
        ?\Throwable $previous = null,
        public readonly ?string $limitType = null,
        public readonly ?string $resetHint = null,
        public readonly ?string $actionHint = null,
    ) {
        parent::__construct($message, $httpStatus ?? 0, $previous);
    }

    public static function isFallbackEligibleCategory(string $category): bool
    {
        return in_array($category, [
            self::CAT_RATE_LIMIT,
            self::CAT_TIMEOUT,
            self::CAT_SERVER,
            self::CAT_NETWORK,
        ], true);
    }

    public function isLimitationError(): bool
    {
        return $this->limitType !== null
            || in_array($this->category, [self::CAT_QUOTA, self::CAT_RATE_LIMIT, self::CAT_AUTH], true);
    }

    /**
     * Build a safe, localized, user-facing payload for JSON and SSE error responses.
     *
     * @return array{
     *   code: string,
     *   status: int,
     *   is_limitation: bool,
     *   limit_type: ?string,
     *   title: string,
     *   message: string,
     *   reset_hint: ?string,
     *   action_hint: ?string
     * }
     */
    public function toClientPayload(string $language = 'en'): array
    {
        $lang = in_array($language, ['ar', 'bn'], true) ? $language : 'en';
        $effectiveLimit = $this->limitType ?: match ($this->category) {
            self::CAT_RATE_LIMIT => 'provider_quota_exceeded',
            self::CAT_AUTH => 'provider_auth_expired',
            self::CAT_QUOTA => 'quota_exceeded',
            default => null,
        };

        $title = match ($effectiveLimit) {
            'daily_chat_limit' => match ($lang) {
                'ar' => 'تم الوصول إلى الحد اليومي للمحادثات',
                'bn' => 'আজকের চ্যাট সীমা পূর্ণ হয়েছে',
                default => "Today's Chat Limit Reached",
            },
            'guest_daily_limit' => match ($lang) {
                'ar' => 'انتهى الحد اليومي للزوار',
                'bn' => 'অতিথি দৈনিক সীমা পূর্ণ হয়েছে',
                default => 'Guest Daily Limit Reached',
            },
            'customer_daily_limit' => match ($lang) {
                'ar' => 'انتهى الحد اليومي لحسابك',
                'bn' => 'আপনার দৈনিক AI সীমা পূর্ণ হয়েছে',
                default => 'Daily Account Limit Reached',
            },
            'daily_token_limit', 'daily_request_limit', 'monthly_request_limit', 'monthly_budget_limit', 'feature_daily_limit', 'feature_monthly_limit', 'provider_limit_reached' => match ($lang) {
                'ar' => 'تم الوصول إلى حد الاستخدام المتاح (الرموز/الحصة)',
                'bn' => 'AI টোকেন বা ব্যবহারের সীমা পূর্ণ হয়েছে',
                default => 'AI Token / Usage Limit Reached',
            },
            'provider_quota_exceeded' => match ($lang) {
                'ar' => 'تم استهلاك حصة مزود الذكاء الاصطناعي مؤقتاً',
                'bn' => 'AI প্রোভাইডারের টোকেন কোটা সাময়িকভাবে শেষ',
                default => 'AI Provider Token Quota Reached',
            },
            'provider_auth_expired' => match ($lang) {
                'ar' => 'انتهت صلاحية رمز مزود الذكاء الاصطناعي',
                'bn' => 'AI প্রোভাইডার টোকেনের মেয়াদ শেষ হয়েছে',
                default => 'AI Provider Token Expired',
            },
            'guest_token_expired' => match ($lang) {
                'ar' => 'انتهت صلاحية جلسة المحادثة الذكية',
                'bn' => 'AI চ্যাট সেশনের মেয়াদ শেষ হয়েছে',
                default => 'AI Chat Session Expired',
            },
            'session_expired' => match ($lang) {
                'ar' => 'انتهت صلاحية جلسة تسجيل الدخول',
                'bn' => 'সাইন-ইন সেশনের মেয়াদ শেষ হয়েছে',
                default => 'Sign-In Session Expired',
            },
            default => match ($lang) {
                'ar' => 'تنبيه المساعد الذكي',
                'bn' => 'AI অ্যাসিস্ট্যান্ট নোটিশ',
                default => 'AI Assistant Notice',
            },
        };

        $localizedMessage = match ($effectiveLimit) {
            'daily_chat_limit' => match ($lang) {
                'ar' => 'لقد وصلت إلى الحد الأقصى للمحادثات اليوم. سيتم تجديد الحد تلقائياً غداً، ويمكنك الاستمرار في تصفح قطع الغيار مباشرة.',
                'bn' => 'আজকের চ্যাট সীমা পূর্ণ হয়েছে। আগামীকাল আপনার সীমা আবার রিসেট হবে।',
                default => "Today's chat limit is reached. Your daily chat limit will reset automatically tomorrow.",
            },
            'guest_daily_limit' => match ($lang) {
                'ar' => 'لقد وصلت إلى الحد اليومي المجاني للزوار في مساعد سبير جيت الذكي. يرجى تسجيل الدخول للمتابعة أو المحاولة غداً.',
                'bn' => 'আপনার অতিথি দৈনিক AI সীমা শেষ হয়েছে। চালিয়ে যেতে অনুগ্রহ করে সাইন ইন করুন অথবা আগামীকাল আবার চেষ্টা করুন।',
                default => 'You have reached the guest daily AI usage limit. Please sign in to continue or try again tomorrow.',
            },
            'customer_daily_limit' => match ($lang) {
                'ar' => 'لقد استهلكت الحد اليومي المخصص لحسابك في مساعد سبير جيت الذكي. سيتم تجديد الحصة تلقائياً غداً.',
                'bn' => 'আপনার অ্যাকাউন্টের দৈনিক AI ব্যবহারের সীমা পূর্ণ হয়েছে। আগামীকাল আপনার কোটা স্বয়ংক্রিয়ভাবে রিসেট হবে।',
                default => 'You have reached your daily AI assistant request limit. Your quota will reset automatically tomorrow.',
            },
            'daily_token_limit' => match ($lang) {
                'ar' => 'تم الوصول إلى الحد اليومي لرموز الذكاء الاصطناعي (Token Limit) على المنصة. يرجى المحاولة غداً أو استخدام البحث المباشر في سبير جيت.',
                'bn' => 'প্ল্যাটফর্মের দৈনিক AI টোকেন সীমা শেষ হয়েছে। অনুগ্রহ করে আগামীকাল চেষ্টা করুন অথবা সরাসরি ecomerceNext সার্চ ব্যবহার করুন।',
                default => 'The platform daily AI token quota has been reached. Please try again tomorrow or use standard ecomerceNext catalog search.',
            },
            'daily_request_limit', 'feature_daily_limit' => match ($lang) {
                'ar' => 'تم الوصول إلى الحد اليومي لطلبات المساعد الذكي. سيتم تجديد الحصة غداً، ويمكنك الاستمرار باستخدام البحث والمقارنة المباشرة في سبير جيت.',
                'bn' => 'দৈনিক AI অনুরোধের সীমা পূর্ণ হয়েছে। আগামীকাল আবার চেষ্টা করুন অথবা সরাসরি ecomerceNext ক্যাটালগ সার্চ ব্যবহার করুন।',
                default => 'The daily AI request limit has been reached. Quota resets tomorrow — standard ecomerceNext search and comparison remain available.',
            },
            'monthly_request_limit', 'monthly_budget_limit', 'feature_monthly_limit', 'provider_limit_reached' => match ($lang) {
                'ar' => 'تم الوصول إلى حد الحصة الشهرية لخدمة الذكاء الاصطناعي حالياً. يرجى التواصل مع الإدارة أو استخدام البحث المباشر لقطع الغيار.',
                'bn' => 'মাসিক AI ব্যবহারের সীমা বা বাজেট পূর্ণ হয়েছে। অনুগ্রহ করে সাপোর্টে যোগাযোগ করুন অথবা সরাসরি ecomerceNext সার্চ ব্যবহার করুন।',
                default => 'The monthly AI usage or budget limit has been reached. Please try again next cycle or use standard ecomerceNext parts search.',
            },
            'provider_quota_exceeded' => match ($lang) {
                'ar' => 'انتهت حصة الرموز (Tokens) لدى مزود الذكاء الاصطناعي مؤقتاً بسبب ضغط الاستخدام. يرجى المحاولة مرة أخرى بعد قليل.',
                'bn' => 'AI প্রোভাইডারের টোকেন কোটা বা রেট লিমিট সাময়িকভাবে পূর্ণ হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
                default => 'The AI provider token quota or rate limit is temporarily exhausted. Please wait a moment and retry.',
            },
            'provider_auth_expired' => match ($lang) {
                'ar' => 'انتهت صلاحية رمز الاتصال بمزود الذكاء الاصطناعي. يرجى من مسؤول النظام تحديث مفتاح API من لوحة إدارة الذكاء الاصطناعي.',
                'bn' => 'AI প্রোভাইডারের API টোকেনের মেয়াদ শেষ বা অনুমোদিত নয়। অনুগ্রহ করে অ্যাডমিন প্যানেল থেকে API কী আপডেট করুন।',
                default => 'The configured AI provider API token has expired or is unauthorized. Please contact the administrator to refresh the provider key.',
            },
            'guest_token_expired' => match ($lang) {
                'ar' => 'انتهت صلاحية رمز جلسة المحادثة أو أنها تنتمي لجلسة أخرى. يرجى بدء محادثة جديدة أو تسجيل الدخول للمتابعة.',
                'bn' => 'আপনার AI চ্যাট সেশন টোকেনের মেয়াদ শেষ হয়েছে বা এটি অন্য সেশনের। চালিয়ে যেতে নতুন চ্যাট শুরু করুন অথবা সাইন ইন করুন।',
                default => 'Your AI chat session token has expired or no longer matches. Start a new chat or sign in to continue.',
            },
            'session_expired' => match ($lang) {
                'ar' => 'انتهت صلاحية جلسة تسجيل الدخول الخاصة بك. يرجى تسجيل الدخول مرة أخرى لمتابعة المحادثة.',
                'bn' => 'আপনার অ্যাকাউন্ট সেশন টোকেনের মেয়াদ শেষ হয়েছে। চালিয়ে যেতে অনুগ্রহ করে আবার সাইন ইন করুন।',
                default => 'Your sign-in session token has expired. Please sign in again to continue using the ecomerceNext AI Assistant.',
            },
            default => $this->getMessage(),
        };

        $resetHint = $this->resetHint ?: match ($effectiveLimit) {
            'guest_daily_limit', 'customer_daily_limit', 'daily_token_limit', 'daily_request_limit', 'feature_daily_limit' => 'resets_tomorrow',
            'monthly_request_limit', 'monthly_budget_limit', 'feature_monthly_limit', 'provider_limit_reached' => 'resets_next_month',
            'provider_quota_exceeded' => 'retry_shortly',
            'provider_auth_expired' => 'admin_key_refresh',
            'guest_token_expired' => 'start_new_session',
            'session_expired' => 'sign_in_again',
            default => null,
        };

        $actionHint = $this->actionHint ?: match ($effectiveLimit) {
            'guest_daily_limit', 'session_expired' => 'sign_in',
            'guest_token_expired' => 'new_session',
            'provider_quota_exceeded' => 'retry',
            'provider_auth_expired' => 'contact_support',
            default => 'use_catalog_search',
        };

        return [
            'code' => $this->category,
            'status' => $this->httpStatus ?: 503,
            'is_limitation' => $this->isLimitationError(),
            'limit_type' => $effectiveLimit,
            'title' => $title,
            'message' => $localizedMessage,
            'reset_hint' => $resetHint,
            'action_hint' => $actionHint,
        ];
    }
}
