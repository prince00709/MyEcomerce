<?php

namespace App\Services\AI;

use App\Models\AI\AiFeatureSetting;

class AiDomainScopeService
{
    public const STATUS_IN_SCOPE = 'in_scope';
    public const STATUS_OUT_OF_SCOPE = 'out_of_scope';
    public const STATUS_GREETING_CAPABILITIES = 'greeting_capabilities';

    /**
     * Strong off-topic domain signals (EN / AR / BN) that are never automotive spare-parts queries.
     *
     * @var array<int, string>
     */
    private const OFF_TOPIC_KEYWORDS = [
        // Cooking & recipes
        'recipe', 'biryani', 'cook ', 'cooking', 'baking', 'cake', 'pizza', 'pasta', 'curry', 'ingredients',
        'وصفة', 'طبخ', 'برياني', 'كيك', 'بيتزا', 'مطبخ', 'রান্না', 'বিরিয়ানি', 'রেসিপি',
        // Programming / homework / writing
        'python', 'javascript', 'java ', 'c++', 'html', 'css', 'sql query', 'linked list', 'algorithm',
        'leetcode', 'homework', 'essay', 'write a poem', 'write a story', 'translate this poem',
        'برمجة', 'بايثون', 'جافاسكربت', 'واجب مدرسي', 'قصة', 'قصيدة', 'পাইথন', 'প্রোগ্রামিং', 'কবিতা',
        // Sports & entertainment
        'fifa', 'world cup', 'football score', 'soccer', 'cricket', 'ipl', 'nba', 'champions league',
        'movie', 'netflix', 'actor', 'actress', 'celebrity', 'song lyrics', 'video game', 'fortnite', 'pubg',
        'كأس العالم', 'مباراة', 'كرة القدم', 'فيلم', 'مسلسل', 'أغنية', 'বিশ্বকাপ', 'ক্রিকেট', 'ফুটবল', 'সিনেমা',
        // Finance / crypto / stocks
        'bitcoin', 'crypto', 'ethereum', 'stock market', 'gold stocks', 'forex', 'trading signal', 'invest in',
        'بيتكوين', 'عملات رقمية', 'الأسهم', 'تداول', 'استثمار', 'বিটকয়েন', 'শেয়ার বাজার', 'ক্রিপ্টো',
        // Human medical / health
        'headache', 'fever', 'cough', 'cold medicine', 'paracetamol', 'antibiotic', 'doctor for me',
        'stomach pain', 'blood pressure', 'diabetes', 'pregnant', 'symptoms of flu', 'what medicine should i take',
        'صداع', 'حمى', 'سخونة', 'دواء للصداع', 'مضاد حيوي', 'ألم بطن', 'ضغط الدم', 'মাথাব্যথা', 'জ্বর', 'ওষুধ',
        // Politics / trivia / weather / horoscope
        'president of', 'prime minister', 'election', 'politics', 'horoscope', 'zodiac', 'tell me a joke',
        'weather today', 'weather forecast', 'capital of ', 'dating advice', 'relationship advice',
        'الطقس اليوم', 'سياسة', 'انتخابات', 'نكتة', 'أبراج', 'আবহাওয়া', 'রাজনীতি', 'কৌতুক',
    ];

    /**
     * Strong automotive, spare parts, vehicle, workshop, and ecomerceNext marketplace signals (EN / AR / BN).
     *
     * @var array<int, string>
     */
    private const AUTOMOTIVE_KEYWORDS = [
        // General automotive & vehicles
        'car', 'vehicle', 'auto', 'automotive', 'truck', 'suv', 'sedan', 'pickup', 'van', 'motor', 'chassis', 'vin',
        'mileage', 'odometer', 'dashboard', 'check engine', 'obd', 'obd2', 'fault code', 'dtc', 'service interval',
        'سيارة', 'سيارات', 'مركبة', 'مركبات', 'شاحنة', 'هيكل', 'رقم الهيكل', 'شاصي', 'عداد', 'لمبة المكينة',
        'গাড়ি', 'যানবাহন', 'ইঞ্জিন', 'পার্টস', 'স্পেয়ার পার্টস',
        // Spare parts & systems
        'spare part', 'spare parts', 'auto part', 'auto parts', 'oem', 'aftermarket', 'genuine', 'part number', 'sku',
        'fitment', 'compatible', 'compatibility', 'fits my', 'alternative', 'cross reference', 'cross-reference',
        'brake', 'brakes', 'brake pad', 'brake disc', 'rotor', 'caliper', 'abs', 'master cylinder',
        'oil filter', 'air filter', 'cabin filter', 'fuel filter', 'filter', 'engine oil', 'transmission fluid',
        'spark plug', 'ignition coil', 'alternator', 'starter', 'battery', 'fuse', 'relay', 'sensor', 'oxygen sensor', 'maf',
        'radiator', 'coolant', 'thermostat', 'water pump', 'overheating', 'steam', 'head gasket', 'fan clutch',
        'ac compressor', 'condenser', 'evaporator', 'air conditioning', 'a/c', 'blower motor',
        'shock absorber', 'strut', 'control arm', 'ball joint', 'tie rod', 'bushing', 'suspension', 'wheel bearing', 'hub',
        'steering', 'power steering', 'steering rack', 'alignment', 'tire', 'tyre', 'rim', 'wheel',
        'clutch', 'flywheel', 'gearbox', 'transmission', 'axle', 'cv joint', 'driveshaft', 'differential',
        'timing belt', 'serpentine belt', 'timing chain', 'tensioner', 'pulley', 'gasket', 'seal', 'hose',
        'fuel pump', 'fuel injector', 'carburetor', 'throttle body', 'catalytic converter', 'muffler', 'exhaust', 'turbo',
        'headlight', 'taillight', 'bumper', 'fender', 'mirror', 'wiper', 'windshield', 'airbag', 'srs', 'horn',
        'squeak', 'squeal', 'grinding', 'vibration', 'misfire', 'knocking', 'stalling', 'won\'t start', 'no start', 'leak',
        'قطعة', 'قطع غيار', 'أصلي', 'تجاري', 'بديل', 'توافق', 'تركب على', 'فرامل', 'فحمات', 'هوبات', 'فلتر', 'زيت',
        'بواجي', 'كويل', 'دينمو', 'سلف', 'بطارية', 'رديتر', 'حرارة', 'ثرموستات', 'طرمبة', 'كمبروسر', 'مكيف',
        'مساعد', 'مساعدات', 'مقص', 'مقصات', 'رمان', 'دركسون', 'توجيه', 'كفر', 'كفرات', 'إطار', 'كلتش', 'قير',
        'سير', 'جنزير', 'وجيه', 'حساس', 'بخاخ', 'شكمان', 'شمعات', 'صدام', 'مرايا', 'مساحات', 'إيرباج', 'ايرباق',
        'رجة', 'صوت', 'تهريب', 'تسرب', 'تفتفة',
        'ব্রেক', 'ফিল্টার', 'ব্যাটারি', 'রেডিয়েটর', 'টায়ার', 'স্পার্ক প্লাগ', 'এয়ারব্যাগ', 'সাসপেনশন', 'অল্টারনেটর',
        // Popular vehicle makes/models in KSA
        'toyota', 'camry', 'corolla', 'hilux', 'land cruiser', 'prado', 'rav4', 'yaris', 'fortuner', 'avalon', 'innova',
        'lexus', 'hyundai', 'elantra', 'sonata', 'accent', 'tucson', 'santa fe', 'kia', 'optima', 'cerato', 'sportage',
        'nissan', 'altima', 'sunny', 'patrol', 'sentra', 'x-trail', 'honda', 'accord', 'civic', 'cr-v',
        'ford', 'taurus', 'explorer', 'expedition', 'f-150', 'mustang', 'chevrolet', 'tahoe', 'suburban', 'malibu', 'silverado',
        'gmc', 'yukon', 'sierra', 'mazda', 'mitsubishi', 'pajero', 'l200', 'isuzu', 'd-max', 'suzuki',
        'mercedes', 'bmw', 'audi', 'volkswagen', 'porsche', 'jeep', 'dodge', 'chrysler', 'geely', 'changan', 'mg', 'haval',
        'تويوتا', 'كامري', 'كورولا', 'هايلكس', 'لاندكروزر', 'برادو', 'يارس', 'لكزس', 'هيونداي', 'النترا', 'سوناتا', 'اكسنت',
        'كيا', 'نيسان', 'التيما', 'صني', 'باترول', 'هوندا', 'اكورد', 'فورد', 'تورس', 'شيفروليه', 'تاهو', 'جمس', 'يوكن',
        'مازدا', 'ميتسوبيشي', 'ايسوزو', 'مرسيدس', 'بي ام', 'شانجان', 'جيلي',
        // Workshops, garages & ecomerceNext marketplace
        'garage', 'workshop', 'mechanic', 'technician', 'service center', 'repair shop', 'book appointment', 'home service',
        'ecomercenext', 'rfq', 'quote', 'quotation', 'seller', 'supplier', 'wholesale', 'b2b', 'warranty', 'compare parts',
        'ask for price', 'delivery', 'shipping', 'in stock', 'out of stock',
        'ورشة', 'ورش', 'ميكانيكي', 'مركز صيانة', 'حجز موعد', 'صيانة', 'سبير جيت', 'إيكوميرس نكست', 'تسعيرة', 'عرض سعر',
        'مورد', 'بائع', 'ضمان', 'مقارنة', 'اطلب السعر', 'توصيل', 'شحن', 'متوفر',
        'গ্যারেজ', 'ওয়ার্কশপ', 'মেকানিক', 'সার্ভিস', 'ওয়ারেন্টি',
    ];

    /**
     * Greeting / capability inquiry patterns.
     *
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
     * Short conversational follow-up patterns that are valid ONLY when there is recent automotive context.
     *
     * @var array<int, string>
     */
    private const CONTEXTUAL_FOLLOWUP_PATTERNS = [
        '/^(yes|yeah|ok|okay|sure|thanks|thank\s+you|more\s+details|explain\s+more|show\s+alternatives|what\s+about\s+the\s+price|how\s+much|does\s+it\s+fit|is\s+it\s+in\s+stock|check\s+that|continue|go\s+on)[\s!.,?]*$/iu',
        '/^(نعم|ايوه|طيب|حسنا|حسناً|شكرا|شكراً|كم\s+السعر|هل\s+تركب|هل\s+متوفرة|التفاصيل|أكمل|المزيد)[\s!.,؟?]*$/u',
        '/^(হ্যাঁ|ঠিক\s+আছে|ধন্যবাদ|দাম\s+কত|এটা\s+কি\s+ফিট\s+হবে|বিস্তারিত)[\s!.,?]*$/u',
    ];

    /**
     * Signals indicating the customer actually wants catalog product recommendations.
     *
     * @var array<int, string>
     */
    private const PRODUCT_SEARCH_SIGNALS = [
        'need', 'buy', 'looking for', 'search', 'find', 'price', 'cost', 'available', 'in stock', 'order', 'recommend',
        'suggest', 'show me', 'which part', 'replacement', 'alternative', 'oem', 'part number', 'fits', 'compatible',
        'brake', 'pad', 'disc', 'rotor', 'filter', 'oil', 'spark', 'coil', 'battery', 'alternator', 'starter',
        'radiator', 'thermostat', 'pump', 'compressor', 'shock', 'strut', 'control arm', 'bearing', 'belt', 'clutch',
        'headlight', 'wiper', 'sensor', 'injector', 'gasket', 'hose', 'squeak', 'grind', 'overheat', 'leak', 'misfire',
        'أحتاج', 'ابحث', 'أبحث', 'أبغى', 'ابغى', 'اريد', 'أريد', 'سعر', 'متوفر', 'قطعة', 'قطع', 'بديل', 'فحمات',
        'هوبات', 'فلتر', 'بواجي', 'بطارية', 'دينمو', 'رديتر', 'كمبروسر', 'مساعد', 'مقص', 'طرمبة', 'سير', 'توافق',
        'দরকার', 'খুঁজছি', 'দাম', 'ব্রেক', 'ফিল্টার', 'ব্যাটারি', 'পার্টস',
    ];

    /**
     * Signals indicating a pure educational/conceptual question where dumping product cards is unnecessary unless a specific model/part purchase is requested.
     *
     * @var array<int, string>
     */
    private const EDUCATIONAL_ONLY_PATTERNS = [
        '/^what\s+is\s+the\s+difference\s+between\b/i',
        '/^how\s+often\s+should\s+i\s+(change|replace|check)\b/i',
        '/^why\s+does\s+a\s+car\b/i',
        '/^explain\s+how\s+(an?\s+)?(abs|obd|vin|oem|turbo|alternator|thermostat)\s+works/i',
        '/^(ما\s+الفرق\s+بين|كل\s+كم\s+أغير|كيف\s+يعمل)\b/u',
    ];

    public function __construct(
        private readonly AiConfigService $config,
    ) {}

    /**
     * Evaluate whether a customer message is within ecomerceNext's automotive domain,
     * detect greetings/capability inquiries, and determine intent flags to avoid returning unnecessary data.
     *
     * @return array{
     *   status: string,
     *   in_scope: bool,
     *   skip_llm: bool,
     *   reason: string,
     *   needs_products: bool,
     *   needs_garages: bool,
     *   reply: ?string,
     *   available_capabilities: array<int, array{key: string, title: string, description: string, example_prompt: string}>,
     *   follow_up_prompts: array<int, string>
     * }
     */
    public function evaluate(
        string $message,
        string $language = 'en',
        array $context = []
    ): array {
        $lang = in_array($language, ['ar', 'bn'], true) ? $language : 'en';
        $trimmed = trim($message);
        $lower = mb_strtolower($trimmed);

        $capabilities = $this->getAvailableCapabilities($lang);
        $starterPrompts = $this->buildStarterPrompts($capabilities, $lang);

        // Safety-critical automotive queries are ALWAYS in scope
        if (!empty($context['safety_triggered'])) {
            return [
                'status' => self::STATUS_IN_SCOPE,
                'in_scope' => true,
                'skip_llm' => false,
                'reason' => 'safety_critical_automotive',
                'needs_products' => $this->wantsProductSearch($lower, $context),
                'needs_garages' => true,
                'reply' => null,
                'available_capabilities' => [],
                'follow_up_prompts' => [],
            ];
        }

        // Greeting or "what can you do?" inquiry -> clean capability response with zero product clutter
        foreach (self::GREETING_PATTERNS as $pattern) {
            if (preg_match($pattern, $trimmed)) {
                return [
                    'status' => self::STATUS_GREETING_CAPABILITIES,
                    'in_scope' => true,
                    'skip_llm' => true,
                    'reason' => 'greeting_or_capability_inquiry',
                    'needs_products' => false,
                    'needs_garages' => false,
                    'reply' => $this->buildGreetingReply($capabilities, $lang),
                    'available_capabilities' => $capabilities,
                    'follow_up_prompts' => $starterPrompts,
                ];
            }
        }

        // Respect dynamic admin toggle for scope validation
        $validationEnabled = (bool) $this->config->getSetting('scope_validation_enabled', true);
        if (!$validationEnabled) {
            return [
                'status' => self::STATUS_IN_SCOPE,
                'in_scope' => true,
                'skip_llm' => false,
                'reason' => 'scope_validation_disabled',
                'needs_products' => $this->wantsProductSearch($lower, $context),
                'needs_garages' => $this->wantsGarageSearch($lower, $context),
                'reply' => null,
                'available_capabilities' => [],
                'follow_up_prompts' => [],
            ];
        }

        // Merge dynamic admin-configured allowed and blocked topic keywords
        $extraAllowed = $this->normalizeKeywordList($this->config->getSetting('scope_allowed_topics', []));
        $extraBlocked = $this->normalizeKeywordList($this->config->getSetting('scope_blocked_topics', []));

        $hasAutomotiveSignal = $this->containsAny($lower, array_merge(self::AUTOMOTIVE_KEYWORDS, $extraAllowed))
            || $this->containsPartCodeOrVin($trimmed)
            || !empty($context['explicit_product_id'])
            || !empty($context['explicit_oem_number']);

        $hasOffTopicSignal = $this->containsAny($lower, array_merge(self::OFF_TOPIC_KEYWORDS, $extraBlocked));

        // Clearly off-topic (e.g., cooking recipe, coding homework, bitcoin, medicine, sports)
        if ($hasOffTopicSignal && !$hasAutomotiveSignal) {
            return [
                'status' => self::STATUS_OUT_OF_SCOPE,
                'in_scope' => false,
                'skip_llm' => true,
                'reason' => 'matched_off_topic_domain',
                'needs_products' => false,
                'needs_garages' => false,
                'reply' => $this->buildPoliteRefusalReply($capabilities, $lang),
                'available_capabilities' => $capabilities,
                'follow_up_prompts' => $starterPrompts,
            ];
        }

        // Explicit automotive/ecomerceNext signal -> in scope
        if ($hasAutomotiveSignal) {
            return [
                'status' => self::STATUS_IN_SCOPE,
                'in_scope' => true,
                'skip_llm' => false,
                'reason' => 'matched_automotive_domain',
                'needs_products' => $this->wantsProductSearch($lower, $context),
                'needs_garages' => $this->wantsGarageSearch($lower, $context),
                'reply' => null,
                'available_capabilities' => [],
                'follow_up_prompts' => [],
            ];
        }

        // Short conversational follow-up when active conversation already has automotive history
        if (!empty($context['has_recent_automotive_history'])) {
            foreach (self::CONTEXTUAL_FOLLOWUP_PATTERNS as $pattern) {
                if (preg_match($pattern, $trimmed)) {
                    return [
                        'status' => self::STATUS_IN_SCOPE,
                        'in_scope' => true,
                        'skip_llm' => false,
                        'reason' => 'contextual_automotive_followup',
                        'needs_products' => $this->wantsProductSearch($lower, $context),
                        'needs_garages' => $this->wantsGarageSearch($lower, $context),
                        'reply' => null,
                        'available_capabilities' => [],
                        'follow_up_prompts' => [],
                    ];
                }
            }
        }

        // No automotive signal at all -> polite out-of-scope response with live available capabilities and zero unnecessary data
        return [
            'status' => self::STATUS_OUT_OF_SCOPE,
            'in_scope' => false,
            'skip_llm' => true,
            'reason' => 'no_automotive_relevance',
            'needs_products' => false,
            'needs_garages' => false,
            'reply' => $this->buildPoliteRefusalReply($capabilities, $lang),
            'available_capabilities' => $capabilities,
            'follow_up_prompts' => $starterPrompts,
        ];
    }

    /**
     * Build the dynamic list of currently enabled ecomerceNext AI capabilities from live feature settings.
     *
     * @return array<int, array{key: string, title: string, description: string, example_prompt: string}>
     */
    public function getAvailableCapabilities(string $lang = 'en'): array
    {
        $items = [];

        if ($this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_PARTS_ASSISTANT)) {
            $items[] = [
                'key' => AiFeatureSetting::FEATURE_PARTS_ASSISTANT,
                'title' => match ($lang) {
                    'ar' => 'البحث عن قطع الغيار وأرقام OEM',
                    'bn' => 'স্পেয়ার পার্টস ও OEM নম্বর অনুসন্ধান',
                    default => 'Spare Parts Search & OEM Lookup',
                },
                'description' => match ($lang) {
                    'ar' => 'إيجاد قطع الغيار الحقيقية المتوفرة في سبير جيت حسب الاسم أو رقم OEM أو الأعراض.',
                    'bn' => 'নাম, OEM কোড বা গাড়ির সমস্যার বিবরণ দিয়ে ecomerceNext-এর আসল পার্টস খুঁজুন।',
                    default => 'Find real ecomerceNext catalog parts by part name, OEM/cross-reference code, or vehicle symptom.',
                },
                'example_prompt' => match ($lang) {
                    'ar' => 'أحتاج فحمات فرامل أمامية لتويوتا كامري 2020 في الرياض',
                    'bn' => '২০২০ টয়োটা ক্যামরির সামনের ব্রেক প্যাড দরকার',
                    default => 'I need front brake pads for a 2020 Toyota Camry in Riyadh',
                },
            ];
        }

        if ($this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_VEHICLE_COMPATIBILITY)) {
            $items[] = [
                'key' => AiFeatureSetting::FEATURE_VEHICLE_COMPATIBILITY,
                'title' => match ($lang) {
                    'ar' => 'التحقق من توافق القطعة مع مركبتك و VIN',
                    'bn' => 'গাড়ি ও VIN অনুযায়ী পার্টস কম্প্যাটিবিলিটি যাচাই',
                    default => 'Vehicle & VIN Compatibility Verification',
                },
                'description' => match ($lang) {
                    'ar' => 'فحص توافق القطع حسب الشركة والموديل والسنة أو رقم الهيكل VIN مع البدائل المعتمدة.',
                    'bn' => 'মেক, মডেল, সাল বা VIN দিয়ে পার্টস আপনার গাড়িতে ফিট হবে কিনা যাচাই করুন।',
                    default => 'Check verified fitment by Make, Model, Year, Engine, or 17-character VIN with compatible alternatives.',
                },
                'example_prompt' => match ($lang) {
                    'ar' => 'تحقق من رقم OEM 04465-33471 وهل يركب على تويوتا كامري 2020',
                    'bn' => 'OEM নম্বর 04465-33471 কি টয়োটা ক্যামরিতে ফিট হবে?',
                    default => 'Can you check OEM number 04465-33471 and tell me if it fits my Toyota Camry?',
                },
            ];
        }

        if ($this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_PRODUCT_IDENTIFICATION)) {
            $items[] = [
                'key' => AiFeatureSetting::FEATURE_PRODUCT_IDENTIFICATION,
                'title' => match ($lang) {
                    'ar' => 'التعرف على القطع بالصور',
                    'bn' => 'ছবি দেখে পার্টস শনাক্তকরণ',
                    default => 'Part Identification by Photo',
                },
                'description' => match ($lang) {
                    'ar' => 'ارفع صورة قطعة غيار أو ملصق رقم OEM لمطابقتها مع كتالوج سبير جيت.',
                    'bn' => 'পার্টস বা OEM লেবেলের ছবি আপলোড করে ecomerceNext ক্যাটালগে মিল খুঁজে নিন।',
                    default => 'Upload a photo of a spare part or OEM label to identify and match it against ecomerceNext listings.',
                },
                'example_prompt' => match ($lang) {
                    'ar' => 'كيف أرفع صورة قطعة للتعرف عليها؟',
                    'bn' => 'ছবি আপলোড করে কীভাবে পার্টস খুঁজব?',
                    default => 'How can I upload a part photo to identify it?',
                },
            ];
        }

        if ($this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_GARAGE_RECOMMENDATIONS)) {
            $items[] = [
                'key' => AiFeatureSetting::FEATURE_GARAGE_RECOMMENDATIONS,
                'title' => match ($lang) {
                    'ar' => 'ترشيح الورش المعتمدة وحجز الصيانة',
                    'bn' => 'যাচাইকৃত গ্যারেজ ও সার্ভিস বুকিং',
                    default => 'Verified Workshops & Service Recommendations',
                },
                'description' => match ($lang) {
                    'ar' => 'العثور على ورش ومراكز صيانة معتمدة في مدينتك للتركيب والفحص مع الحجز المباشر.',
                    'bn' => 'আপনার শহরে যাচাইকৃত গ্যারেজ ও মেকানিক খুঁজুন এবং অ্যাপয়েন্টমেন্ট বুক করুন।',
                    default => 'Find approved workshops in Saudi cities by service type and vehicle brand with booking links.',
                },
                'example_prompt' => match ($lang) {
                    'ar' => 'رشح لي ورشة فرامل وتعليق معتمدة في الرياض',
                    'bn' => 'রিয়াদে ভালো ব্রেক ও সাসপেনশন ওয়ার্কশপ সাজেস্ট করুন',
                    default => 'Recommend a verified brake and suspension workshop in Riyadh',
                },
            ];
        }

        if ($this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_PRODUCT_COMPARISON)) {
            $items[] = [
                'key' => AiFeatureSetting::FEATURE_PRODUCT_COMPARISON,
                'title' => match ($lang) {
                    'ar' => 'مقارنة قطع الغيار بالذكاء الاصطناعي',
                    'bn' => 'স্মার্ট পার্টস তুলনা ও ব্যাখ্যা',
                    default => 'Smart Spare Parts Comparison',
                },
                'description' => match ($lang) {
                    'ar' => 'مقارنة القطع الأصلية والتجارية من حيث المواصفات والضمان والتوافق والأسعار الظاهرة.',
                    'bn' => 'OEM বনাম আফটারমার্কেট পার্টসের মান, ওয়ারেন্টি, ফিটমেন্ট ও দাম তুলনা করুন।',
                    default => 'Compare OEM vs. aftermarket parts across specifications, warranty, verified fitment, and visible prices.',
                },
                'example_prompt' => match ($lang) {
                    'ar' => 'ما الفرق بين فلتر الزيت الأصلي OEM والتجاري لهيونداي النترا؟',
                    'bn' => 'হুন্দাই এলান্ট্রার জন্য OEM এবং আফটারমার্কেট অয়েল ফিল্টারের পার্থক্য কী?',
                    default => 'What is the difference between OEM and aftermarket oil filters for Hyundai Elantra?',
                },
            ];
        }

        return $items;
    }

    private function buildPoliteRefusalReply(array $capabilities, string $lang): string
    {
        $customKey = match ($lang) {
            'ar' => 'scope_refusal_message_ar',
            'bn' => 'scope_refusal_message_bn',
            default => 'scope_refusal_message_en',
        };
        $customIntro = trim((string) ($this->config->getSetting($customKey, '') ?: ''));

        $intro = $customIntro !== '' ? $customIntro : match ($lang) {
            'ar' => 'عذراً، أنا مساعد سبير جيت الذكي المتخصص حصرياً في قطع غيار السيارات وصيانة المركبات وخدمات الورش المعتمدة، لذلك لا أستطيع المساعدة في المواضيع غير المرتبطة بالسيارات.',
            'bn' => 'দুঃখিত, আমি ecomerceNext AI অ্যাসিস্ট্যান্ট — আমি শুধুমাত্র গাড়ির স্পেয়ার পার্টস, ফিটমেন্ট, রক্ষণাবেক্ষণ এবং গ্যারেজ সেবা নিয়ে সাহায্য করতে পারি। গাড়ি-বহির্ভূত বিষয়ে উত্তর দেওয়া আমার আওতার বাইরে।',
            default => 'Thank you for reaching out! I am the ecomerceNext AI Assistant, specialized specifically in automotive spare parts, vehicle compatibility, maintenance guidance, and verified workshops, so I cannot help with unrelated topics.',
        };

        $heading = match ($lang) {
            'ar' => 'إليك ما يمكنني مساعدتك به حالياً:',
            'bn' => 'বর্তমানে আমি যে বিষয়গুলোতে আপনাকে সাহায্য করতে পারি:',
            default => 'Here is what I can help you with right now:',
        };

        $lines = [$intro, '', $heading];
        foreach ($capabilities as $cap) {
            $lines[] = "- **{$cap['title']}**: {$cap['description']}";
        }

        $closing = match ($lang) {
            'ar' => 'أخبرني بنوع سيارتك أو رقم OEM أو العطل وسأساعدك فوراً.',
            'bn' => 'আপনার গাড়ির মডেল, OEM নম্বর বা সমস্যার কথা বলুন — আমি এখনই সাহায্য করছি।',
            default => 'Share your vehicle make/model/year, an OEM part number, or a car symptom and I will gladly help.',
        };
        $lines[] = '';
        $lines[] = $closing;

        return implode("\n", $lines);
    }

    private function buildGreetingReply(array $capabilities, string $lang): string
    {
        $intro = match ($lang) {
            'ar' => 'أهلاً بك في مساعد سبير جيت الذكي لقطع غيار السيارات! يسعدني مساعدتك اليوم.',
            'bn' => 'ecomerceNext AI স্পেয়ার পার্টস অ্যাসিস্ট্যান্টে আপনাকে স্বাগতম! আজ কীভাবে সাহায্য করতে পারি?',
            default => 'Welcome to the ecomerceNext AI Spare Parts Assistant! I am ready to help you with your vehicle and parts needs.',
        };

        $heading = match ($lang) {
            'ar' => 'الخدمات المتاحة حالياً:',
            'bn' => 'বর্তমানে উপলব্ধ সেবাসমূহ:',
            default => 'What I can do for you:',
        };

        $lines = [$intro, '', $heading];
        foreach ($capabilities as $cap) {
            $lines[] = "- **{$cap['title']}**: {$cap['description']}";
        }

        return implode("\n", $lines);
    }

    /**
     * @param array<int, array{example_prompt: string}> $capabilities
     * @return array<int, string>
     */
    private function buildStarterPrompts(array $capabilities, string $lang): array
    {
        $prompts = array_values(array_filter(array_map(
            fn (array $c) => $c['example_prompt'] ?? null,
            $capabilities
        )));

        if (!empty($prompts)) {
            return array_slice($prompts, 0, 4);
        }

        return match ($lang) {
            'ar' => [
                'أحتاج فحمات فرامل لتويوتا كامري 2020',
                'تحقق من توافق رقم OEM 04465-33471',
            ],
            'bn' => [
                '২০২০ টয়োটা ক্যামরির ব্রেক প্যাড খুঁজুন',
                'OEM নম্বর 04465-33471 যাচাই করুন',
            ],
            default => [
                'I need front brake pads for a 2020 Toyota Camry',
                'Check OEM number 04465-33471 compatibility',
            ],
        };
    }

    private function wantsProductSearch(string $lower, array $context): bool
    {
        if (!empty($context['explicit_product_id']) || !empty($context['explicit_oem_number']) || $this->containsPartCodeOrVin($lower)) {
            return true;
        }

        // Purely garage/workshop-seeking queries (e.g. "Recommend a verified brake and suspension workshop in Riyadh")
        // should not dump irrelevant product cards unless explicit part-buying intent is also present.
        if (
            $this->hasExplicitGarageIntent($lower)
            && !$this->containsAny($lower, ['buy', 'price', 'cost', 'oem', 'part number', 'need', 'order', 'in stock', 'spare part', 'أحتاج', 'سعر', 'شراء', 'দাম', 'দরকার'])
        ) {
            return false;
        }

        // Purely conceptual/educational questions (e.g. "What is the difference between OEM and aftermarket...") don't need random product cards unless buying intent is present
        foreach (self::EDUCATIONAL_ONLY_PATTERNS as $pattern) {
            if (preg_match($pattern, $lower) && !$this->containsAny($lower, ['buy', 'price', 'show me', 'find me', 'recommend part', 'in stock', 'order'])) {
                return false;
            }
        }

        return $this->containsAny($lower, self::PRODUCT_SEARCH_SIGNALS);
    }

    private function wantsGarageSearch(string $lower, array $context): bool
    {
        if (!empty($context['safety_triggered'])) {
            return true;
        }

        return $this->hasExplicitGarageIntent($lower);
    }

    private function hasExplicitGarageIntent(string $lower): bool
    {
        return $this->containsAny($lower, [
            'garage', 'workshop', 'mechanic', 'technician', 'install', 'installation', 'repair shop',
            'service center', 'appointment', 'book service', 'inspection', 'home service', 'mobile mechanic',
            'ورشة', 'ورش', 'ميكانيكي', 'تركيب', 'فحص', 'صيانة', 'حجز موعد', 'خدمة منزلية',
            'গ্যারেজ', 'ওয়ার্কশপ', 'মেকানিক', 'সার্ভিস সেন্টার',
        ]);
    }

    private function containsPartCodeOrVin(string $text): bool
    {
        if (preg_match('/\b[A-HJ-NPR-Z0-9]{17}\b/i', $text)) {
            return true;
        }
        return (bool) preg_match('/\b[A-Z0-9]{4,8}[-][A-Z0-9]{3,10}\b/i', $text);
    }

    /**
     * @param array<int, string> $keywords
     */
    private function containsAny(string $haystackLower, array $keywords): bool
    {
        foreach ($keywords as $kw) {
            $needle = mb_strtolower(trim((string) $kw));
            if ($needle === '') {
                continue;
            }
            if (str_contains($haystackLower, $needle)) {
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
        if (is_array($raw)) {
            return array_values(array_filter(array_map(fn ($v) => trim((string) $v), $raw)));
        }
        if (is_string($raw) && trim($raw) !== '') {
            return array_values(array_filter(array_map('trim', preg_split('/[,;\n]+/', $raw) ?: [])));
        }
        return [];
    }
}
