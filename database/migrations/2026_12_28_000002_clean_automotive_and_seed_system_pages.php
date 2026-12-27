<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Clean automotive/spare-parts defaults in homepage_sections (preserving user's homepage_select = 'metro')
        if (Schema::hasTable('homepage_sections')) {
            DB::table('homepage_sections')
                ->whereIn('key', ['vehicle_finder', 'vehicle_manufacturers'])
                ->update(['is_enabled' => 0, 'updated_at' => now()]);

            $sectionTitleFixes = [
                'hero' => [
                    'match' => 'Automotive',
                    'title_en' => 'Hero Showcase',
                    'title_ar' => 'العرض الرئيسي',
                    'title_bd' => 'হিরো শোকেস',
                ],
                'featured_products' => [
                    'match' => 'Featured Featured',
                    'title_en' => 'Featured Products',
                    'title_ar' => 'المنتجات المميزة',
                    'title_bd' => 'ফিচার্ড পণ্য',
                ],
                'parts_manufacturers' => [
                    'match' => 'Featured Products Manufacturers',
                    'title_en' => 'Shop by Top Brands',
                    'title_ar' => 'تسوق حسب أشهر العلامات التجارية',
                    'title_bd' => 'শীর্ষ ব্র্যান্ড অনুযায়ী শপিং',
                ],
                'b2b_cta' => [
                    'match' => 'Automotive',
                    'title_en' => 'Grow Your Business with Wholesale & Bulk Ordering',
                    'title_ar' => 'طوّر أعمالك مع حساب الجملة والطلبات الكبيرة',
                    'title_bd' => 'হোলসেল ও বাল্ক অর্ডারে আপনার ব্যবসা বাড়ান',
                ],
            ];

            foreach ($sectionTitleFixes as $key => $fix) {
                $row = DB::table('homepage_sections')->where('key', $key)->first();
                if ($row && stripos((string) $row->title_en, $fix['match']) !== false) {
                    $update = [
                        'title_en' => $fix['title_en'],
                        'title_ar' => $fix['title_ar'],
                        'updated_at' => now(),
                    ];
                    if (Schema::hasColumn('homepage_sections', 'title_bd')) {
                        $update['title_bd'] = $fix['title_bd'];
                    }
                    DB::table('homepage_sections')->where('id', $row->id)->update($update);
                }
            }
        }

        // 2. Fix placeholder http://domain.com links and disable vehicle toggles in business_settings
        if (Schema::hasTable('business_settings')) {
            $linksRow = DB::table('business_settings')->where('type', 'header_menu_links')->first();
            if ($linksRow && str_contains((string) $linksRow->value, 'http://domain.com')) {
                $fixed = str_replace(
                    ['http:\/\/domain.com\/flash-deals', 'http:\/\/domain.com\/blog', 'http:\/\/domain.com\/brands', 'http:\/\/domain.com\/categories', 'http:\/\/domain.com'],
                    ['\/flash-deals', '\/blogs', '\/brands', '\/categories', '\/'],
                    (string) $linksRow->value
                );
                DB::table('business_settings')->where('id', $linksRow->id)->update(['value' => $fixed, 'updated_at' => now()]);
            }

            foreach (['show_vehicle_finder', 'show_vehicle_selector', 'show_select_vehicle'] as $flag) {
                DB::table('business_settings')->updateOrInsert(
                    ['type' => $flag],
                    ['value' => '0', 'updated_at' => now()]
                );
            }
        }

        // 3. Seed clearly marked DRAFT templates ONLY for empty system pages or broken JSON stubs
        //    (NEVER overwrites existing user content; NEVER invents promises/return windows.)
        if (Schema::hasTable('pages')) {
            $drafts = $this->draftSystemPages();

            foreach ($drafts as $slug => $tpl) {
                $page = DB::table('pages')->where('slug', $slug)->first();
                if (!$page) {
                    continue;
                }

                $current = trim((string) ($page->content ?? ''));
                $isBrokenJsonStub = str_starts_with($current, '{"description":null');
                $isEmptyContent = trim(strip_tags($current)) === '';

                if ($isEmptyContent || $isBrokenJsonStub) {
                    DB::table('pages')->where('id', $page->id)->update([
                        'content' => $tpl['en'],
                        'updated_at' => now(),
                    ]);
                }

                if (Schema::hasTable('page_translations')) {
                    foreach (['sa' => $tpl['ar'], 'bd' => $tpl['bd']] as $lang => $localizedHtml) {
                        $existingTrans = DB::table('page_translations')
                            ->where('page_id', $page->id)
                            ->where('lang', $lang)
                            ->first();

                        if ($existingTrans) {
                            $transContent = trim((string) ($existingTrans->content ?? ''));
                            $transIsEmpty = trim(strip_tags($transContent)) === '' || str_starts_with($transContent, '{"description":null');
                            if ($transIsEmpty) {
                                DB::table('page_translations')
                                    ->where('id', $existingTrans->id)
                                    ->update(['content' => $localizedHtml, 'updated_at' => now()]);
                            }
                        } else {
                            DB::table('page_translations')->insert([
                                'page_id' => $page->id,
                                'lang' => $lang,
                                'title' => $tpl['titles'][$lang] ?? $page->title,
                                'content' => $localizedHtml,
                                'created_at' => now(),
                                'updated_at' => now(),
                            ]);
                        }
                    }
                }
            }
        }
    }

    public function down(): void
    {
        // Non-destructive rollback: do not delete user-edited page content.
    }

    private function draftSystemPages(): array
    {
        $draftBannerEn = '<p><strong>[DRAFT POLICY TEMPLATE]</strong> This page contains starter draft structure. Replace all bracketed placeholders with your store&apos;s verified legal and operational policies in <em>Admin → Website Setup → Pages</em> before publishing.</p>';
        $draftBannerAr = '<p><strong>[مسودة نموذج سياسة]</strong> تحتوي هذه الصفحة على مسودة أولية. يرجى استبدال العناصر بين القوسين بالشروط الرسمية المعتمدة لمتجرك من لوحة التحكم قبل النشر.</p>';
        $draftBannerBd = '<p><strong>[খসড়া নীতিমালা টেমপ্লেট]</strong> এটি একটি প্রাথমিক খসড়া কাঠামো। প্রকাশের আগে অ্যাডমিন প্যানেলের <em>Website Setup → Pages</em> থেকে আপনার স্টোরের অফিশিয়াল শর্তাবলী দিয়ে সব প্লেসহোল্ডার আপডেট করুন।</p>';

        return [
            'seller-policy' => [
                'titles' => ['sa' => 'سياسة البائع', 'bd' => 'বিক্রেতা নীতিমালা'],
                'en' => $draftBannerEn
                    . '<h2>1. Seller Eligibility &amp; Store Registration</h2><p>Independent brands, authorized distributors, and registered merchants may apply to sell on the marketplace subject to identity and business verification. [Insert required business registration documents and eligibility criteria.]</p>'
                    . '<h2>2. Product Listings &amp; Authenticity Standards</h2><ul><li>All product titles, images, pricing, and stock quantities must accurately reflect the item being sold.</li><li>Counterfeit, prohibited, or restricted items are strictly disallowed. [Insert link to prohibited items list.]</li></ul>'
                    . '<h2>3. Order Fulfillment &amp; Shipping Standards</h2><p>Sellers are responsible for packaging items securely and handing orders over to approved delivery partners within [Insert handling timeframe].</p>'
                    . '<h2>4. Commissions &amp; Payout Schedule</h2><p>Marketplace commission rates, applicable fees, and payout settlement cycles are configured per seller agreement. [Insert commission structure and settlement cadence.]</p>',
                'ar' => $draftBannerAr
                    . '<h2>1. أهلية البائع وتسجيل المتجر</h2><p>يمكن للعلامات التجارية والموزعين المعتمدين التقدم للبيع على المنصة بعد استكمال التوثيق. [أدخل متطلبات التسجيل والوثائق المطلوبة.]</p>'
                    . '<h2>2. معايير عرض المنتجات والأصالة</h2><p>يجب أن تكون جميع تفاصيل المنتجات والأسعار والمخزون دقيقة وواضحة. يُمنع عرض المنتجات المقلدة أو المحظورة.</p>'
                    . '<h2>3. تجهيز الطلبات والشحن</h2><p>يلتزم البائع بتغليف الطلبات وتسليمها لشركات الشحن المعتمدة خلال [أدخل مدة التجهيز].</p>'
                    . '<h2>4. العمولات وتحويل المستحقات</h2><p>تُحتسب العمولات وتُحوّل المستحقات وفق جدول التسوية المعتمد في اتفاقية البائع. [أدخل تفاصيل التسوية.]</p>',
                'bd' => $draftBannerBd
                    . '<h2>১. বিক্রেতা যোগ্যতা ও স্টোর নিবন্ধন</h2><p>যাচাইকৃত ব্র্যান্ড ও ব্যবসায়ীরা প্রয়োজনীয় কাগজপত্র জমা দিয়ে মার্কেটপ্লেসে বিক্রেতা হিসেবে নিবন্ধন করতে পারবেন। [প্রয়োজনীয় নিবন্ধন নথির বিবরণ যুক্ত করুন।]</p>'
                    . '<h2>২. পণ্য তালিকা ও গুণগত মান</h2><p>পণ্যের নাম, ছবি, দাম ও স্টক সঠিক হতে হবে। নকল বা নিষিদ্ধ পণ্য বিক্রি সম্পূর্ণ নিষিদ্ধ।</p>'
                    . '<h2>৩. অর্ডার প্রক্রিয়াকরণ ও ডেলিভারি</h2><p>বিক্রেতাদের নিরাপদ প্যাকেজিং নিশ্চিত করে [প্রক্রিয়াকরণের সময়সীমা যুক্ত করুন]-এর মধ্যে অনুমোদিত কুরিয়ারে পণ্য হস্তান্তর করতে হবে।</p>'
                    . '<h2>৪. কমিশন ও পেআউট সময়সূচী</h2><p>মার্কেটপ্লেস কমিশন এবং পেমেন্ট সেটেলমেন্ট সময়সূচী বিক্রেতা চুক্তি অনুযায়ী নির্ধারিত হবে। [কমিশন ও পেআউট তথ্য যুক্ত করুন।]</p>',
            ],
            'return-policy' => [
                'titles' => ['sa' => 'سياسة الإرجاع والاسترداد', 'bd' => 'রিটার্ন ও রিফান্ড নীতিমালা'],
                'en' => $draftBannerEn
                    . '<h2>1. Return Eligibility</h2><p>Items eligible for return must meet the conditions set by your store (such as unused condition, original packaging, tags, and proof of purchase). [Insert eligible return window and non-returnable categories.]</p>'
                    . '<h2>2. How to Request a Return</h2><ul><li>Sign in to your account and open your Order History.</li><li>Select the relevant order and submit a return request with reason and supporting photos if applicable.</li><li>Follow the return shipping or drop-off instructions provided by Customer Support.</li></ul>'
                    . '<h2>3. Inspection &amp; Refund Processing</h2><p>Once the returned item is received and inspected, approved refunds are issued back to the original payment method or store wallet according to your store&apos;s settlement policy. [Insert refund method details and processing timeframe.]</p>'
                    . '<h2>4. Exchanges &amp; Damaged Items</h2><p>If an item arrives damaged, defective, or incorrect, please contact our support team within [Insert reporting timeframe] with your order number.</p>',
                'ar' => $draftBannerAr
                    . '<h2>1. شروط الإرجاع</h2><p>يجب أن تكون المنتجات المؤهلة للإرجاع بحالتها الأصلية وبالتغليف الكامل مع إثبات الشراء. [أدخل مدة الإرجاع والفئات المستثناة.]</p>'
                    . '<h2>2. خطوات طلب الإرجاع</h2><p>سجّل الدخول إلى حسابك، اختر الطلب المطلوب، وقدّم طلب الإرجاع مع ذكر السبب وإرفاق الصور عند الحاجة.</p>'
                    . '<h2>3. الفحص ومعالجة الاسترداد</h2><p>بعد استلام المنتج وفحصه، يتم تنفيذ الاسترداد المعتمد وفق وسيلة الدفع وسياسة المتجر. [أدخل مدة معالجة الاسترداد.]</p>',
                'bd' => $draftBannerBd
                    . '<h2>১. রিটার্নের যোগ্যতা</h2><p>রিটার্নযোগ্য পণ্য অব্যবহৃত অবস্থায়, মূল প্যাকেজিং ও ইনভয়েসসহ ফেরত দিতে হবে। [রিটার্নের সময়সীমা এবং প্রযোজ্য ব্যতিক্রম যুক্ত করুন।]</p>'
                    . '<h2>২. রিটার্ন অনুরোধের নিয়ম</h2><p>আপনার অ্যাকাউন্টে লগইন করে অর্ডার হিস্ট্রি থেকে সংশ্লিষ্ট অর্ডার নির্বাচন করুন এবং কারণ উল্লেখ করে রিটার্ন অনুরোধ জমা দিন।</p>'
                    . '<h2>৩. যাচাই ও রিফান্ড প্রক্রিয়া</h2><p>পণ্য ফেরত পাওয়ার পর যাচাই শেষে অনুমোদিত রিফান্ড মূল পেমেন্ট মাধ্যম বা ওয়ালেটে প্রদান করা হবে। [রিফান্ড প্রক্রিয়াকরণের সময়সীমা যুক্ত করুন।]</p>',
            ],
            'support-policy' => [
                'titles' => ['sa' => 'سياسة الدعم والمساعدة', 'bd' => 'সাপোর্ট নীতিমালা'],
                'en' => $draftBannerEn
                    . '<h2>1. Support Channels</h2><p>Customers and sellers can reach our help desk via the Contact Us form, account Support Tickets, email, or phone listed in the store footer. [Insert official support hours and time zone.]</p>'
                    . '<h2>2. Order &amp; Account Assistance</h2><p>Our team assists with order tracking, delivery inquiries, invoice requests, account verification, and dispute mediation between buyers and sellers.</p>'
                    . '<h2>3. Escalation &amp; Dispute Resolution</h2><p>If an issue cannot be resolved directly with a seller, submit a ticket with your order ID so our marketplace support team can review the case. [Insert expected response window.]</p>',
                'ar' => $draftBannerAr
                    . '<h2>1. قنوات الدعم</h2><p>يمكن التواصل مع فريق الدعم عبر نموذج اتصل بنا أو تذاكر الدعم داخل الحساب أو البريد والهاتف الموضحين في الموقع. [أدخل ساعات العمل الرسمية.]</p>'
                    . '<h2>2. المساعدة في الطلبات والحسابات</h2><p>يساعدك فريقنا في تتبع الطلبات واستفسارات الشحن والفواتير وحل النزاعات بين المشترين والبائعين.</p>',
                'bd' => $draftBannerBd
                    . '<h2>১. সাপোর্ট মাধ্যম</h2><p>গ্রাহক ও বিক্রেতারা Contact Us ফর্ম, অ্যাকাউন্টের সাপোর্ট টিকিট, ইমেইল বা ফোনের মাধ্যমে সহায়তা নিতে পারবেন। [অফিশিয়াল সাপোর্ট সময়সূচী যুক্ত করুন।]</p>'
                    . '<h2>২. অর্ডার ও অ্যাকাউন্ট সহায়তা</h2><p>অর্ডার ট্র্যাকিং, ডেলিভারি তথ্য, ইনভয়েস ও অভিযোগ নিষ্পত্তির জন্য আমাদের সাপোর্ট টিম সহায়তা করে।</p>',
            ],
            'terms' => [
                'titles' => ['sa' => 'الشروط والأحكام', 'bd' => 'শর্তাবলী'],
                'en' => $draftBannerEn
                    . '<h2>1. Acceptance of Terms</h2><p>By accessing or placing an order through this marketplace, you agree to be bound by these Terms &amp; Conditions and all applicable laws. [Insert legal entity name and governing jurisdiction.]</p>'
                    . '<h2>2. Accounts &amp; Security</h2><p>You are responsible for maintaining the confidentiality of your account credentials and for all activity conducted under your account.</p>'
                    . '<h2>3. Pricing, Taxes &amp; Orders</h2><p>Product prices, applicable taxes, and shipping charges are displayed prior to checkout confirmation. Orders are subject to stock availability and payment verification.</p>'
                    . '<h2>4. Intellectual Property &amp; Acceptable Use</h2><p>All platform trademarks, content, and software remain the property of their respective owners. Unauthorized scraping, fraud, or misuse of the platform is prohibited.</p>'
                    . '<h2>5. Changes to Terms</h2><p>We may update these terms periodically. Continued use of the platform after updates constitutes acceptance of the revised terms. [Insert effective date.]</p>',
                'ar' => $draftBannerAr
                    . '<h2>1. قبول الشروط</h2><p>باستخدامك لهذه المنصة أو إتمام الطلب عبرها، فإنك توافق على الالتزام بهذه الشروط والأحكام والأنظمة المعمول بها. [أدخل اسم الجهة القانونية والاختصاص القضائي.]</p>'
                    . '<h2>2. الحسابات والأمان</h2><p>يتحمل المستخدم مسؤولية الحفاظ على سرية بيانات الدخول وجميع الأنشطة التي تتم عبر حسابه.</p>'
                    . '<h2>3. الأسعار والضرائب والطلبات</h2><p>تُعرض الأسعار والضرائب ورسوم الشحن بوضوح قبل تأكيد الطلب، وتخضع الطلبات لتوفر المخزون والتحقق من الدفع.</p>',
                'bd' => $draftBannerBd
                    . '<h2>১. শর্তাবলী গ্রহণ</h2><p>এই মার্কেটপ্লেস ব্যবহার বা অর্ডার করার মাধ্যমে আপনি এই শর্তাবলী ও প্রযোজ্য আইন মেনে চলতে সম্মত হচ্ছেন। [প্রতিষ্ঠানের আইনি নাম ও এখতিয়ার যুক্ত করুন।]</p>'
                    . '<h2>২. অ্যাকাউন্ট ও নিরাপত্তা</h2><p>আপনার অ্যাকাউন্টের পাসওয়ার্ড ও লগইন তথ্যের গোপনীয়তা রক্ষা করা আপনার দায়িত্ব।</p>'
                    . '<h2>৩. মূল্য, কর ও অর্ডার</h2><p>চেকআউটের আগে পণ্যের মূল্য, প্রযোজ্য কর এবং ডেলিভারি চার্জ প্রদর্শিত হবে। স্টক ও পেমেন্ট যাচাই সাপেক্ষে অর্ডার নিশ্চিত হবে।</p>',
            ],
            'privacy-policy' => [
                'titles' => ['sa' => 'سياسة الخصوصية', 'bd' => 'গোপনীয়তা নীতিমালা'],
                'en' => $draftBannerEn
                    . '<h2>1. Information We Collect</h2><p>We collect information you provide directly (such as name, email, phone number, and delivery address) as well as order and technical usage data needed to operate the storefront securely.</p>'
                    . '<h2>2. How We Use Information</h2><ul><li>To process orders, arrange delivery, and send order notifications.</li><li>To provide customer support, prevent fraud, and improve platform reliability.</li><li>To send promotional updates only when you opt in.</li></ul>'
                    . '<h2>3. Data Sharing &amp; Payment Security</h2><p>Necessary delivery details are shared with fulfillment sellers and shipping couriers solely to deliver your order. Online payments are processed by configured third-party payment gateways; we do not store raw card credentials.</p>'
                    . '<h2>4. Cookies &amp; Your Privacy Rights</h2><p>You may manage cookie preferences through your browser settings and contact our privacy desk to request access, correction, or deletion of personal data. [Insert privacy contact email.]</p>',
                'ar' => $draftBannerAr
                    . '<h2>1. البيانات التي نجمعها</h2><p>نجمع البيانات التي تقدمها عند إنشاء الحساب أو إتمام الطلب (مثل الاسم والبريد والهاتف وعنوان التوصيل) لتشغيل المتجر بأمان.</p>'
                    . '<h2>2. كيفية استخدام البيانات</h2><p>تُستخدم بياناتك لمعالجة الطلبات وتنسيق التوصيل وتقديم الدعم ومنع الاحتيال.</p>'
                    . '<h2>3. مشاركة البيانات وحقوقك</h2><p>تُشارك بيانات التوصيل فقط مع البائعين وشركات الشحن لإتمام الطلب. [أدخل بريد الخصوصية للتواصل.]</p>',
                'bd' => $draftBannerBd
                    . '<h2>১. আমরা কী তথ্য সংগ্রহ করি</h2><p>অ্যাকাউন্ট তৈরি বা অর্ডারের সময় প্রদত্ত নাম, ইমেইল, ফোন নম্বর ও ডেলিভারি ঠিকানা আমরা নিরাপদভাবে সংরক্ষণ করি।</p>'
                    . '<h2>২. তথ্যের ব্যবহার</h2><p>অর্ডার প্রক্রিয়াকরণ, ডেলিভারি সমন্বয়, কাস্টমার সাপোর্ট এবং নিরাপত্তা নিশ্চিত করতে আপনার তথ্য ব্যবহৃত হয়।</p>'
                    . '<h2>৩. ডেটা সুরক্ষা ও আপনার অধিকার</h2><p>শুধুমাত্র অর্ডার ডেলিভারির জন্য প্রয়োজনীয় তথ্য বিক্রেতা ও কুরিয়ারের সাথে শেয়ার করা হয়। [গোপনীয়তা সংক্রান্ত যোগাযোগ ইমেইল যুক্ত করুন।]</p>',
            ],
            'contact-us' => [
                'titles' => ['sa' => 'اتصل بنا', 'bd' => 'আমাদের সাথে যোগাযোগ করুন'],
                'en' => '<p>Have a question about an order, product inquiry, bulk purchasing, or opening a seller store? Reach out using the contact details or send us a direct message below.</p>',
                'ar' => '<p>هل لديك استفسار حول طلب أو منتج أو الشراء بالجملة أو فتح متجر كبائع؟ تواصل معنا عبر القنوات الموضحة أو أرسل رسالتك مباشرة.</p>',
                'bd' => '<p>অর্ডার, পণ্য, বাল্ক ক্রয় অথবা বিক্রেতা হিসেবে যুক্ত হওয়ার বিষয়ে কোনো প্রশ্ন থাকলে নিচের ফর্ম বা যোগাযোগের মাধ্যমে আমাদের সাথে যোগাযোগ করুন।</p>',
            ],
            'seller-legal-notice' => [
                'titles' => ['sa' => 'الإشعار القانوني للبائع', 'bd' => 'বিক্রেতার আইনি নোটিশ'],
                'en' => $draftBannerEn
                    . '<h2>1. Legal Disclosure Requirements</h2><p>Registered marketplace sellers must maintain accurate legal business identification, trade license details, and tax registration numbers where required by local law. [Insert statutory disclosure fields.]</p>'
                    . '<h2>2. Independent Merchant Relationship</h2><p>Each verified seller operates as an independent commercial entity responsible for the legality, safety compliance, and warranty documentation of their listed products.</p>'
                    . '<h2>3. Regulatory &amp; Compliance Inquiries</h2><p>Official legal notices or compliance inquiries may be directed to our legal contact address. [Insert legal compliance contact details.]</p>',
                'ar' => $draftBannerAr
                    . '<h2>1. متطلبات الإفصاح القانوني</h2><p>يلتزم البائعون المسجلون بالحفاظ على صحة بيانات السجل التجاري والترخيص والرقم الضريبي وفق الأنظمة المحلية. [أدخل الحقول القانونية المطلوبة.]</p>'
                    . '<h2>2. صفة التاجر المستقل</h2><p>يعمل كل بائع كجهة تجارية مستقلة مسؤولة عن سلامة ومطابقة المنتجات المعروضة.</p>',
                'bd' => $draftBannerBd
                    . '<h2>১. আইনি তথ্য প্রকাশের বাধ্যবাধকতা</h2><p>নিবন্ধিত বিক্রেতাদের স্থানীয় আইন অনুযায়ী সঠিক ট্রেড লাইসেন্স ও কর নিবন্ধন তথ্য হালনাগাদ রাখতে হবে। [প্রযোজ্য আইনি তথ্য যুক্ত করুন।]</p>'
                    . '<h2>২. স্বাধীন বিক্রেতা সম্পর্ক</h2><p>প্রতিটি বিক্রেতা একটি স্বাধীন ব্যবসায়িক সত্তা হিসেবে তাদের তালিকাভুক্ত পণ্যের বৈধতা ও মানের জন্য দায়ী থাকবেন।</p>',
            ],
            'seller-withdrawal-policy' => [
                'titles' => ['sa' => 'حق البائع في الانسحاب', 'bd' => 'বিক্রেতার প্রত্যাহার নীতিমালা'],
                'en' => $draftBannerEn
                    . '<h2>1. Seller Account Closure &amp; Withdrawal</h2><p>Sellers may request to pause or close their storefront at any time once all active orders, returns, and customer disputes have been settled. [Insert notice period and settlement holding rules.]</p>'
                    . '<h2>2. Pending Orders &amp; Payout Settlement</h2><p>Any pending orders placed prior to account closure must still be fulfilled or properly refunded. Remaining eligible balances are disbursed according to the standard payout schedule. [Insert final payout settlement timeline.]</p>'
                    . '<h2>3. Data Retention &amp; Records</h2><p>Transaction records and invoices are retained as required by applicable accounting and tax regulations.</p>',
                'ar' => $draftBannerAr
                    . '<h2>1. إيقاف أو إغلاق حساب البائع</h2><p>يحق للبائع طلب إيقاف متجره أو الانسحاب من المنصة بعد إغلاق جميع الطلبات القائمة وتسوية النزاعات. [أدخل مدة الإشعار وقواعد التسوية.]</p>'
                    . '<h2>2. الطلبات المعلقة والمستحقات</h2><p>يجب استكمال الطلبات الجارية قبل الإغلاق، وتُحوّل الأرصدة المستحقة وفق جدول المدفوعات المعتمد.</p>',
                'bd' => $draftBannerBd
                    . '<h2>১. বিক্রেতা অ্যাকাউন্ট বন্ধ ও প্রত্যাহার</h2><p>সব চলমান অর্ডার ও অভিযোগ নিষ্পত্তির পর বিক্রেতা যেকোনো সময় স্টোর বন্ধ বা প্রত্যাহারের আবেদন করতে পারবেন। [নোটিশ সময়সীমা ও শর্তাবলী যুক্ত করুন।]</p>'
                    . '<h2>২. বকেয়া অর্ডার ও ব্যালেন্স সেটেলমেন্ট</h2><p>অ্যাকাউন্ট বন্ধের আগে থাকা অর্ডার সম্পন্ন করতে হবে এবং প্রাপ্য ব্যালেন্স নির্ধারিত সময়সূচী অনুযায়ী পরিশোধ করা হবে।</p>',
            ],
            'seller-terms-and-conditions' => [
                'titles' => ['sa' => 'شروط وأحكام البائع', 'bd' => 'বিক্রেতার নিয়ম ও শর্তাবলী'],
                'en' => $draftBannerEn
                    . '<h2>1. Marketplace Seller Agreement</h2><p>These Seller Terms &amp; Conditions govern vendor onboarding, store management, catalog publishing, and order fulfillment across the marketplace. [Insert company legal name and effective date.]</p>'
                    . '<h2>2. Fees, Taxes &amp; Invoicing</h2><p>Sellers are responsible for accurate tax calculation and reporting in their operating jurisdictions. Applicable marketplace commissions are deducted per settled order. [Insert commission &amp; invoicing policy.]</p>'
                    . '<h2>3. Performance Standards &amp; Suspension</h2><p>Repeated fulfillment delays, counterfeit listings, or policy violations may result in listing removal or account suspension pending review.</p>'
                    . '<h2>4. Governing Law</h2><p>These terms are governed by the laws of [Insert governing jurisdiction].</p>',
                'ar' => $draftBannerAr
                    . '<h2>1. اتفاقية البائع</h2><p>تنظم هذه الشروط تسجيل البائعين وإدارة المتاجر ونشر المنتجات وتنفيذ الطلبات على المنصة. [أدخل الاسم القانوني وتاريخ السريان.]</p>'
                    . '<h2>2. الرسوم والضرائب والفوترة</h2><p>يتحمل البائع مسؤولية الامتثال الضريبي وتُخصم عمولات المنصة وفق السياسة المعتمدة.</p>'
                    . '<h2>3. معايير الأداء والتعليق</h2><p>قد يؤدي الإخلال المتكرر بمعايير الشحن أو السياسات إلى إزالة المنتجات أو تعليق الحساب للمراجعة.</p>',
                'bd' => $draftBannerBd
                    . '<h2>১. বিক্রেতা চুক্তি</h2><p>এই নিয়ম ও শর্তাবলী মার্কেটপ্লেসে বিক্রেতা নিবন্ধন, স্টোর পরিচালনা, পণ্য প্রকাশ ও অর্ডার ডেলিভারি নিয়ন্ত্রণ করে। [প্রতিষ্ঠানের আইনি নাম ও কার্যকর তারিখ যুক্ত করুন।]</p>'
                    . '<h2>২. ফি, কর ও ইনভয়েসিং</h2><p>প্রযোজ্য কর পরিশোধ ও সঠিক হিসাবরক্ষণ বিক্রেতার দায়িত্ব এবং মার্কেটপ্লেস কমিশন প্রতিটি সম্পন্ন অর্ডার থেকে সমন্বয় করা হবে।</p>'
                    . '<h2>৩. মানদণ্ড ও অ্যাকাউন্ট স্থগিতাদেশ</h2><p>নীতিমালা লঙ্ঘন বা নকল পণ্য বিক্রির ক্ষেত্রে তালিকা অপসারণ বা অ্যাকাউন্ট স্থগিত করা হতে পারে।</p>',
            ],
        ];
    }
};
