<?php

namespace App\Services\AI;

use App\Models\AI\AiFeatureSetting;

class AiDomainScopeService
{
    public const STATUS_IN_SCOPE = 'in_scope';
    public const STATUS_OUT_OF_SCOPE = 'out_of_scope';
    public const STATUS_GREETING_CAPABILITIES = 'greeting_capabilities';

    /**
     * Strong off-topic signals (EN / AR / BN) outside online commerce and shopping.
     *
     * @var array<int, string>
     */
    private const OFF_TOPIC_KEYWORDS = [
        'python', 'javascript', 'c++', 'sql query', 'linked list', 'algorithm', 'leetcode',
        'homework', 'write a poem', 'write a story', 'translate this poem',
        'برمجة', 'بايثون', 'جافاسكربت', 'واجب مدرسي', 'قصيدة', 'পাইথন', 'প্রোগ্রামিং', 'কবিতা',
        'fifa', 'world cup', 'football score', 'cricket score', 'ipl', 'champions league',
        'movie', 'netflix', 'song lyrics', 'video game', 'fortnite', 'pubg',
        'كأس العالم', 'مباراة', 'فيلم', 'مسلسل', 'বিশ্বকাপ', 'ক্রিকেট স্কোর',
        'bitcoin', 'crypto', 'ethereum', 'stock market', 'forex', 'trading signal',
        'بيتكوين', 'عملات رقمية', 'الأسهم', 'تداول', 'বিটকয়েন', 'শেয়ার বাজার', 'ক্রিপ্টো',
        'headache', 'fever', 'paracetamol', 'antibiotic', 'blood pressure', 'diabetes', 'symptoms of flu',
        'صداع', 'حمى', 'مضاد حيوي', 'ضغط الدم', 'মাথাব্যথা', 'জ্বর', 'ওষুধ',
        'president of', 'prime minister', 'election', 'politics', 'horoscope', 'zodiac', 'tell me a joke',
        'weather forecast', 'capital of ', 'dating advice', 'relationship advice',
        'الطقس اليوم', 'سياسة', 'انتخابات', 'نكتة', 'أبراج', 'আবহাওয়া', 'রাজনীতি', 'কৌতুক',
    ];

    /**
     * General multi-category eCommerce & marketplace signals (EN / AR / BN).
     *
     * @var array<int, string>
     */
    private const COMMERCE_KEYWORDS = [
        'product', 'products', 'item', 'items', 'buy', 'shop', 'shopping', 'order', 'orders', 'price', 'cost',
        'budget', 'under', 'below', 'cheap', 'affordable', 'discount', 'coupon', 'deal', 'flash deal', 'sale',
        'bundle', 'bundles', 'combo', 'kit', 'wholesale', 'b2b', 'bulk', 'rfq', 'quote', 'seller', 'vendor', 'brand',
        'category', 'compare', 'comparison', 'alternative', 'similar', 'recommend', 'recommendation', 'suggest',
        'stock', 'in stock', 'available', 'availability', 'variant', 'size', 'color', 'spec', 'specification',
        'warranty', 'return', 'refund', 'shipping', 'delivery', 'track', 'payment', 'cod', 'invoice', 'cart',
        'electronics', 'laptop', 'phone', 'mobile', 'headphone', 'earbuds', 'watch', 'chair', 'desk', 'furniture',
        'fashion', 'shirt', 'shoes', 'sneakers', 'jacket', 'bag', 'beauty', 'skincare', 'kitchen', 'home', 'sports',
        'منتج', 'منتجات', 'شراء', 'تسوق', 'طلب', 'سعر', 'خصم', 'كوبون', 'عرض', 'باقة', 'جملة', 'بائع', 'ماركة',
        'مقارنة', 'بديل', 'توصية', 'متوفر', 'مخزون', 'ضمان', 'استرجاع', 'شحن', 'توصيل', 'دفع', 'فاتورة',
        'পণ্য', 'প্রোডাক্ট', 'কিনতে', 'দাম', 'বাজেট', 'ডিসকাউন্ট', 'অফার', 'বান্ডেল', 'পাইকারি', 'বিক্রেতা',
        'তুলনা', 'স্টক', 'ওয়ারেন্টি', 'রিটার্ন', 'ডেলিভারি', 'শিপিং', 'পেমেন্ট', 'অর্ডার',
    ];

    /**
     * @var array<int, string>
     */
    private const GREETING_PATTERNS = [
        '/^(hi|hello|hey|good\s+(morning|afternoon|evening)|greetings|assalamu?\s*alaikum|salam|marhaba|hola)[\s!.,?]*$/iu',
        '/^(مرحبا|مرحباً|أهلا|أهلاً|اهلا|السلام\s+عليكم|هلا|صباح\s+الخير|مساء\s+الخير)[\s!.,؟?]*$/u',
        '/^(হ্যালো|হাই|সালাম|আসসালামু\s+আলাইকুম|নমস্কার)[\s!.,?]*$/u',
        '/^(what\s+can\s+you\s+do|how\s+can\s+you\s+help|who\s+are\s+you|help\s+me|your\s+capabilities|what\s+services\s+do\s+you\s+offer)[\s!.,?]*$/iu',
        '/^(ماذا\s+تستطيع\s+أن\s+تفعل|كيف\s+يمكنك\s+مساعدتي|كيف\s+تساعدني|من\s+أنت|مساعدة)[\s!.,؟?]*$/u',
        '/^(তুমি\s+কি\s+করতে\s+পারো|কিভাবে\s+সাহায্য\s+করতে\s+পারো|সাহায্য)[\s!.,?]*$/u',
    ];

    /**
     * @var array<int, string>
     */
    private const CONTEXTUAL_FOLLOWUP_PATTERNS = [
        '/^(yes|yeah|ok|okay|sure|thanks|thank\s+you|more\s+details|explain\s+more|show\s+alternatives|what\s+about\s+the\s+price|how\s+much|is\s+it\s+in\s+stock|check\s+that|continue|go\s+on)[\s!.,?]*$/iu',
        '/^(نعم|ايوه|طيب|حسنا|حسناً|شكرا|شكراً|كم\s+السعر|هل\s+متوفرة|التفاصيل|أكمل|المزيد)[\s!.,؟?]*$/u',
        '/^(হ্যাঁ|ঠিক\s+আছে|ধন্যবাদ|দাম\s+কত|স্টক\s+আছে|বিস্তারিত)[\s!.,?]*$/u',
    ];

    /**
     * @var array<int, string>
     */
    private const PRODUCT_SEARCH_SIGNALS = [
        'need', 'buy', 'looking for', 'search', 'find', 'price', 'cost', 'under', 'below', 'budget',
        'available', 'in stock', 'order', 'recommend', 'suggest', 'show me', 'alternative', 'compare',
        'bundle', 'wholesale', 'best', 'good', 'laptop', 'phone', 'watch', 'chair', 'shoes', 'headphone',
        'أحتاج', 'ابحث', 'أبحث', 'اريد', 'أريد', 'سعر', 'متوفر', 'منتج', 'منتجات', 'بديل', 'مقارنة', 'باقة',
        'দরকার', 'খুঁজছি', 'দাম', 'বাজেট', 'পণ্য', 'প্রোডাক্ট', 'কিনতে', 'বান্ডেল',
    ];

    public function __construct(
        private readonly AiConfigService $config,
    ) {}

    /**
     * @return array{
     *   status: string,
     *   in_scope: bool,
     *   skip_llm: bool,
     *   reason: string,
     *   needs_products: bool,
     *   reply: ?string,
     *   available_capabilities: array<int, array{key: string, title: string, description: string, example_prompt: string}>,
     *   follow_up_prompts: array<int, string>
     * }
     */
    public function evaluate(string $message, string $language = 'en', array $context = []): array
    {
        $lang = in_array($language, ['ar', 'bn'], true) ? $language : 'en';
        $trimmed = trim($message);
        $lower = mb_strtolower($trimmed);

        $capabilities = $this->getAvailableCapabilities($lang);
        $starterPrompts = $this->buildStarterPrompts($capabilities, $lang);

        if (!empty($context['safety_triggered'])) {
            return [
                'status' => self::STATUS_IN_SCOPE,
                'in_scope' => true,
                'skip_llm' => false,
                'reason' => 'safety_policy_notice',
                'needs_products' => false,
                'reply' => null,
                'available_capabilities' => [],
                'follow_up_prompts' => [],
            ];
        }

        foreach (self::GREETING_PATTERNS as $pattern) {
            if (preg_match($pattern, $trimmed)) {
                return [
                    'status' => self::STATUS_GREETING_CAPABILITIES,
                    'in_scope' => true,
                    'skip_llm' => true,
                    'reason' => 'greeting_or_capability_inquiry',
                    'needs_products' => false,
                    'reply' => $this->buildGreetingReply($capabilities, $lang),
                    'available_capabilities' => $capabilities,
                    'follow_up_prompts' => $starterPrompts,
                ];
            }
        }

        $validationEnabled = (bool) $this->config->getSetting('scope_validation_enabled', true);
        if (!$validationEnabled) {
            return [
                'status' => self::STATUS_IN_SCOPE,
                'in_scope' => true,
                'skip_llm' => false,
                'reason' => 'scope_validation_disabled',
                'needs_products' => $this->wantsProductSearch($lower, $context),
                'reply' => null,
                'available_capabilities' => [],
                'follow_up_prompts' => [],
            ];
        }

        $extraAllowed = $this->normalizeKeywordList($this->config->getSetting('scope_allowed_topics', []));
        $extraBlocked = $this->normalizeKeywordList($this->config->getSetting('scope_blocked_topics', []));

        $hasCommerceSignal = $this->containsAny($lower, array_merge(self::COMMERCE_KEYWORDS, $extraAllowed))
            || !empty($context['explicit_product_id'])
            || !empty($context['has_budget']);

        $hasOffTopicSignal = $this->containsAny($lower, array_merge(self::OFF_TOPIC_KEYWORDS, $extraBlocked));

        if ($hasOffTopicSignal && !$hasCommerceSignal) {
            return [
                'status' => self::STATUS_OUT_OF_SCOPE,
                'in_scope' => false,
                'skip_llm' => true,
                'reason' => 'matched_off_topic_domain',
                'needs_products' => false,
                'reply' => $this->buildPoliteRefusalReply($capabilities, $lang),
                'available_capabilities' => $capabilities,
                'follow_up_prompts' => $starterPrompts,
            ];
        }

        if (!$hasCommerceSignal && !empty($context['has_recent_context'])) {
            foreach (self::CONTEXTUAL_FOLLOWUP_PATTERNS as $p) {
                if (preg_match($p, $trimmed)) {
                    return [
                        'status' => self::STATUS_IN_SCOPE,
                        'in_scope' => true,
                        'skip_llm' => false,
                        'reason' => 'contextual_followup',
                        'needs_products' => $this->wantsProductSearch($lower, $context),
                        'reply' => null,
                        'available_capabilities' => [],
                        'follow_up_prompts' => [],
                    ];
                }
            }
        }

        return [
            'status' => self::STATUS_IN_SCOPE,
            'in_scope' => true,
            'skip_llm' => false,
            'reason' => $hasCommerceSignal ? 'commerce_query' : 'general_catalog_query',
            'needs_products' => $this->wantsProductSearch($lower, $context) || !$hasOffTopicSignal,
            'reply' => null,
            'available_capabilities' => [],
            'follow_up_prompts' => [],
        ];
    }

    /**
     * Dynamically reflect ONLY currently enabled AI modules so disabled capabilities are never advertised.
     *
     * @return array<int, array{key: string, title: string, description: string, example_prompt: string}>
     */
    public function getAvailableCapabilities(string $language = 'en'): array
    {
        $lang = in_array($language, ['ar', 'bn'], true) ? $language : 'en';
        $caps = [];

        if ($this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_SHOPPING_ASSISTANT)) {
            $caps[] = [
                'key' => AiFeatureSetting::FEATURE_SHOPPING_ASSISTANT,
                'title' => match ($lang) {
                    'ar' => 'البحث الذكي عن المنتجات والتوصيات',
                    'bn' => 'স্মার্ট প্রোডাক্ট খোঁজা ও সাজেশন',
                    default => 'Smart Product Search & Recommendations',
                },
                'description' => match ($lang) {
                    'ar' => 'ابحث حسب الفئة أو الماركة أو الميزانية وتحقق من التوفر والسعر الحقيقي.',
                    'bn' => 'ক্যাটাগরি, ব্র্যান্ড বা বাজেট অনুযায়ী আসল স্টক ও দামের পণ্য খুঁজুন।',
                    default => 'Find real in-stock products by budget, category, brand, or features.',
                },
                'example_prompt' => match ($lang) {
                    'ar' => 'أحتاج سماعات لاسلكية بميزانية مناسبة متوفرة حالياً',
                    'bn' => '১০,০০০ টাকার নিচে ভালো মানের অফিস চেয়ার দেখাও',
                    default => 'Find top-rated wireless headphones in stock under my budget',
                },
            ];
        }

        if ($this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_PRODUCT_COMPARISON)) {
            $caps[] = [
                'key' => AiFeatureSetting::FEATURE_PRODUCT_COMPARISON,
                'title' => match ($lang) {
                    'ar' => 'مقارنة المنتجات والمواصفات',
                    'bn' => 'প্রোডাক্ট তুলনা ও স্পেসিফিকেশন',
                    default => 'Side-by-Side Product Comparison',
                },
                'description' => match ($lang) {
                    'ar' => 'قارن بين المنتجات من حيث السعر والمواصفات والضمان والتوفر.',
                    'bn' => 'দাম, ব্র্যান্ড, ওয়ারেন্টি ও স্টক অনুযায়ী পণ্যের তুলনা করুন।',
                    default => 'Compare prices, brands, stock availability, sellers, and warranties objectively.',
                },
                'example_prompt' => match ($lang) {
                    'ar' => 'قارن بين أفضل المنتجات في هذه الفئة من حيث القيمة والضمان',
                    'bn' => 'এই দুইটি পণ্যের দাম ও ফিচার তুলনা করে বলো',
                    default => 'Compare two popular products on value, warranty, and stock',
                },
            ];
        }

        if ($this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_PRODUCT_COMPATIBILITY)) {
            $caps[] = [
                'key' => AiFeatureSetting::FEATURE_PRODUCT_COMPATIBILITY,
                'title' => match ($lang) {
                    'ar' => 'توافق الباقات والملحقات',
                    'bn' => 'বান্ডেল ও প্রোডাক্ট কম্প্যাটিবিলিটি',
                    default => 'Bundle & Accessory Compatibility',
                },
                'description' => match ($lang) {
                    'ar' => 'اكتشف الباقات والمنتجات المكملة المتوافقة مع اختيارك.',
                    'bn' => 'আপনার পছন্দের পণ্যের সাথে মানানসই বান্ডেল ও এক্সেসরিজ জানুন।',
                    default => 'Discover compatible product bundles and complementary catalog items.',
                },
                'example_prompt' => match ($lang) {
                    'ar' => 'ما هي الباقات أو الملحقات المتوافقة مع هذا المنتج؟',
                    'bn' => 'এই পণ্যের সাথে কোন বান্ডেল বা এক্সেসরিজ মানাবে?',
                    default => 'Show verified bundles or complementary accessories for this product',
                },
            ];
        }

        if ($this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_PRODUCT_IDENTIFICATION)) {
            $caps[] = [
                'key' => AiFeatureSetting::FEATURE_PRODUCT_IDENTIFICATION,
                'title' => match ($lang) {
                    'ar' => 'البحث بالصور',
                    'bn' => 'ছবি দিয়ে পণ্য খোঁজা',
                    default => 'Visual Product Search',
                },
                'description' => match ($lang) {
                    'ar' => 'ارفع صورة منتج للبحث عن منتجات مشابهة في المتجر.',
                    'bn' => 'পণ্যের ছবি আপলোড করে স্টোরে মিল থাকা পণ্য খুঁজুন।',
                    default => 'Upload a product photo to find matching items in the store catalog.',
                },
                'example_prompt' => match ($lang) {
                    'ar' => 'ارفع صورة المنتج للبحث عن بدائل متوفرة',
                    'bn' => 'ছবি আপলোড করে কাছাকাছি পণ্য খুঁজে নাও',
                    default => 'Upload an image to discover similar catalog products',
                },
            ];
        }

        return $caps;
    }

    private function buildGreetingReply(array $capabilities, string $lang): string
    {
        $intro = match ($lang) {
            'ar' => 'مرحباً بك! أنا مساعد التسوق الذكي. يمكنني مساعدتك في العثور على المنتجات ومقارنتها والتحقق من التوفر والعروض الحالية:',
            'bn' => 'স্বাগতম! আমি আপনার AI শপিং অ্যাসিস্ট্যান্ট। বাজেট, ক্যাটাগরি ও স্টক অনুযায়ী সঠিক পণ্য খুঁজে পেতে আমি আপনাকে সাহায্য করতে পারি:',
            default => 'Hello! I am your AI Shopping Assistant. Here is how I can help you shop smarter using live store catalog data:',
        };

        $lines = array_map(fn (array $c) => '- **' . $c['title'] . '**: ' . $c['description'], $capabilities);
        return $intro . (!empty($lines) ? ("\n\n" . implode("\n", $lines)) : '');
    }

    private function buildPoliteRefusalReply(array $capabilities, string $lang): string
    {
        $custom = trim((string) $this->config->getSetting("scope_refusal_message_{$lang}", ''));
        if ($custom !== '') {
            return $custom;
        }

        $base = match ($lang) {
            'ar' => 'أنا مخصص للمساعدة في التسوق واكتشاف المنتجات ومقارنتها ومعلومات المتجر فقط. كيف يمكنني مساعدتك في العثور على منتج اليوم؟',
            'bn' => 'আমি শুধুমাত্র অনলাইন শপিং, পণ্য খোঁজা, তুলনা ও স্টোর-সংক্রান্ত সহায়তার জন্য কাজ করি। আজ কোন পণ্যটি খুঁজতে সাহায্য করতে পারি?',
            default => 'I focus specifically on shopping, product discovery, comparisons, bundles, and store inquiries. What product can I help you find today?',
        };

        if (!empty($capabilities)) {
            $lines = array_map(fn (array $c) => '- ' . $c['title'], array_slice($capabilities, 0, 3));
            return $base . "\n\n" . implode("\n", $lines);
        }

        return $base;
    }

    /**
     * @return array<int, string>
     */
    private function buildStarterPrompts(array $capabilities, string $lang): array
    {
        $prompts = array_values(array_filter(array_map(fn (array $c) => $c['example_prompt'] ?? '', $capabilities)));
        if (!empty($prompts)) {
            return array_slice($prompts, 0, 3);
        }

        return match ($lang) {
            'ar' => ['ابحث عن أفضل المنتجات المتوفرة حالياً', 'أظهر لي العروض والباقات المميزة'],
            'bn' => ['স্টকে থাকা জনপ্রিয় পণ্যগুলো দেখাও', 'সাশ্রয়ী দামের বান্ডেল অফার দেখাও'],
            default => ['Show best-selling products currently in stock', 'Find featured bundles and wholesale deals'],
        };
    }

    private function wantsProductSearch(string $lower, array $context): bool
    {
        if (!empty($context['explicit_product_id']) || !empty($context['has_budget'])) {
            return true;
        }
        return $this->containsAny($lower, self::PRODUCT_SEARCH_SIGNALS);
    }

    private function containsAny(string $haystack, array $needles): bool
    {
        foreach ($needles as $needle) {
            $n = mb_strtolower(trim((string) $needle));
            if ($n !== '' && mb_strpos($haystack, $n) !== false) {
                return true;
            }
        }
        return false;
    }

    /**
     * @return array<int, string>
     */
    private function normalizeKeywordList(mixed $raw): array
    {
        if (!is_array($raw)) {
            return [];
        }
        return array_values(array_filter(array_map(fn ($v) => trim((string) $v), $raw)));
    }
}
