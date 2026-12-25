<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class SparegateMegaCatalogSeeder extends Seeder
{
    private int $adminUserId = 9;

    // Existing SpareGate upload IDs in `uploads` table
    private const IMG_BATTERY  = 169;
    private const IMG_BRAKES   = 170;
    private const IMG_COOLING  = 171;
    private const IMG_ELEC     = 172;
    private const IMG_ENGINE   = 173;
    private const IMG_FILTERS  = 174;
    private const IMG_LIGHTING = 175;
    private const IMG_SUSP     = 176;
    private const IMG_TRANS    = 177;
    private const IMG_WHEELS   = 178;
    private const IMG_P_BRAKE1 = 181;
    private const IMG_P_BRAKE2 = 182;
    private const IMG_P_ENG1   = 183;
    private const IMG_P_ENG2   = 184;
    private const IMG_P_LIGHT1 = 185;
    private const IMG_P_OIL1   = 186;
    private const IMG_P_SHOP1  = 187;
    private const IMG_P_TIRE1  = 188;

    public function run(): void
    {
        $admin = DB::table('users')->where('user_type', 'admin')->first();
        if ($admin) {
            $this->adminUserId = (int) $admin->id;
        }

        // Reset non-pillar level 0 featured flags so mega menu top bar stays focused on our 6 pillars
        DB::table('categories')->where('level', 0)->update(['featured' => 0]);

        // 1. TOP PILLAR 1: CAR PARTS (4-level NAPA-style hierarchy)
        $carPartsId = $this->upsertCategory([
            'slug' => 'car-parts',
            'en' => 'Car Parts',
            'ar' => 'قطع غيار السيارات',
            'parent_id' => 0,
            'level' => 0,
            'order_level' => 100,
            'featured' => 1,
            'icon' => self::IMG_ENGINE,
            'banner' => self::IMG_ENGINE,
        ]);

        // Re-parent existing top auto-part systems under Car Parts (level 1 -> children level 2 -> grandchildren level 3)
        $carPartSystems = [
            ['slug' => 'service', 'en' => 'Service', 'ar' => 'الصيانة الدورية', 'order' => 100, 'img' => self::IMG_FILTERS],
            ['slug' => 'braking', 'en' => 'Braking', 'ar' => 'نظام الفرامل', 'order' => 95, 'img' => self::IMG_BRAKES],
            ['slug' => 'steering-suspension', 'en' => 'Steering & Suspension', 'ar' => 'التوجيه والتعليق', 'order' => 90, 'img' => self::IMG_SUSP],
            ['slug' => 'engine-parts', 'en' => 'Engine Parts', 'ar' => 'قطع المحرك', 'order' => 85, 'img' => self::IMG_ENGINE],
            ['slug' => 'transmission', 'en' => 'Transmission', 'ar' => 'ناقل الحركة', 'order' => 80, 'img' => self::IMG_TRANS],
            ['slug' => 'electrical', 'en' => 'Electrical', 'ar' => 'الكهرباء والإشعال', 'order' => 75, 'img' => self::IMG_ELEC],
            ['slug' => 'lighting', 'en' => 'Lighting', 'ar' => 'الإضاءة والمصابيح', 'order' => 70, 'img' => self::IMG_LIGHTING],
            ['slug' => 'body-exhaust', 'en' => 'Body & Exhaust', 'ar' => 'الهيكل والعادم', 'order' => 65, 'img' => self::IMG_WHEELS],
            ['slug' => 'cooling-heating', 'en' => 'Cooling & Heating', 'ar' => 'التبريد والتكييف', 'order' => 60, 'img' => self::IMG_COOLING],
            ['slug' => 'fuel-system', 'en' => 'Fuel System', 'ar' => 'نظام الوقود', 'order' => 55, 'img' => self::IMG_P_ENG2],
        ];

        $systemIds = [];
        foreach ($carPartSystems as $sys) {
            $id = $this->upsertCategory([
                'slug' => $sys['slug'],
                'en' => $sys['en'],
                'ar' => $sys['ar'],
                'parent_id' => $carPartsId,
                'level' => 1,
                'order_level' => $sys['order'],
                'featured' => 1,
                'icon' => $sys['img'],
                'banner' => $sys['img'],
            ]);
            $systemIds[$sys['slug']] = $id;
            $this->recalculateSubtreeLevels($id, 1, $sys['img']);
        }

        // Enrich Service children (matching NAPA Screenshot 1: Filters, Brake Pads & Discs, Lubricants & Fluids, Plugs, Timing Belts & Chains, Wiper Blades, Ignition, Bulbs)
        $this->seedTree($systemIds['service'], 1, [
            [
                'slug' => 'filters', 'en' => 'Filters', 'ar' => 'الفلاتر', 'img' => self::IMG_FILTERS,
                'children' => [
                    ['slug' => 'oil-filter', 'en' => 'Oil Filter', 'ar' => 'فلتر زيت', 'img' => self::IMG_FILTERS],
                    ['slug' => 'air-filter', 'en' => 'Air Filter', 'ar' => 'فلتر هواء', 'img' => self::IMG_FILTERS],
                    ['slug' => 'fuel-filter', 'en' => 'Fuel Filter', 'ar' => 'فلتر وقود', 'img' => self::IMG_FILTERS],
                    ['slug' => 'cabin-filter', 'en' => 'Cabin Filter', 'ar' => 'فلتر مكيف', 'img' => self::IMG_FILTERS],
                    ['slug' => 'performance-air-filter', 'en' => 'Performance Air Filter', 'ar' => 'فلتر هواء رياضي', 'img' => self::IMG_FILTERS],
                    ['slug' => 'transmission-filter', 'en' => 'Transmission Filter', 'ar' => 'فلتر قير', 'img' => self::IMG_TRANS],
                ],
            ],
            [
                'slug' => 'ignition-parts', 'en' => 'Ignition', 'ar' => 'نظام الإشعال', 'img' => self::IMG_ELEC,
                'children' => [
                    ['slug' => 'ignition-coil', 'en' => 'Ignition Coil', 'ar' => 'كويل إشعال', 'img' => self::IMG_ELEC],
                    ['slug' => 'ignition-lead-set', 'en' => 'Ignition Lead Set', 'ar' => 'أسلاك بواجي', 'img' => self::IMG_ELEC],
                    ['slug' => 'ignition-module', 'en' => 'Ignition Module', 'ar' => 'وحدة إشعال', 'img' => self::IMG_ELEC],
                    ['slug' => 'crankshaft-sensor', 'en' => 'Crankshaft Sensor', 'ar' => 'حساس كرنك', 'img' => self::IMG_ELEC],
                ],
            ],
            [
                'slug' => 'service-bulbs', 'en' => 'Bulbs', 'ar' => 'اللمبات', 'img' => self::IMG_LIGHTING,
                'children' => [
                    ['slug' => 'headlight-bulbs', 'en' => 'Headlight Bulbs', 'ar' => 'لمبات أمامية', 'img' => self::IMG_LIGHTING],
                    ['slug' => 'led-upgrade-bulbs', 'en' => 'LED Upgrade Bulbs', 'ar' => 'لمبات LED مطورة', 'img' => self::IMG_P_LIGHT1],
                    ['slug' => 'brake-tail-bulbs', 'en' => 'Brake & Tail Bulbs', 'ar' => 'لمبات فرامل وخلفية', 'img' => self::IMG_LIGHTING],
                ],
            ],
        ]);

        // Enrich Fuel System (brand new under Car Parts!)
        $this->seedTree($systemIds['fuel-system'], 1, [
            [
                'slug' => 'fuel-pumps-modules', 'en' => 'Fuel Pumps & Modules', 'ar' => 'طرمبات البنزين', 'img' => self::IMG_P_ENG2,
                'children' => [
                    ['slug' => 'in-tank-fuel-pumps', 'en' => 'In-Tank Fuel Pumps', 'ar' => 'طرمبة بنزين داخلية', 'img' => self::IMG_P_ENG2],
                    ['slug' => 'high-pressure-fuel-pumps', 'en' => 'High Pressure Fuel Pumps', 'ar' => 'طرمبة ضغط عالي', 'img' => self::IMG_P_ENG2],
                    ['slug' => 'fuel-pump-relays', 'en' => 'Fuel Pump Relays', 'ar' => 'كتاوت طرمبة بنزين', 'img' => self::IMG_ELEC],
                ],
            ],
            [
                'slug' => 'fuel-injection', 'en' => 'Fuel Injection', 'ar' => 'بخاخات الوقود', 'img' => self::IMG_ENGINE,
                'children' => [
                    ['slug' => 'fuel-injectors', 'en' => 'Fuel Injectors', 'ar' => 'بخاخات بنزين', 'img' => self::IMG_ENGINE],
                    ['slug' => 'throttle-bodies', 'en' => 'Throttle Bodies', 'ar' => 'بوابة هواء (ثروتل)', 'img' => self::IMG_P_ENG1],
                    ['slug' => 'fuel-pressure-regulators', 'en' => 'Fuel Pressure Regulators', 'ar' => 'منظم ضغط الوقود', 'img' => self::IMG_P_ENG2],
                ],
            ],
            [
                'slug' => 'fuel-sensors-valves', 'en' => 'Sensors & Valves', 'ar' => 'حساسات وصمامات الوقود', 'img' => self::IMG_ELEC,
                'children' => [
                    ['slug' => 'maf-sensors', 'en' => 'Mass Air Flow Sensors', 'ar' => 'حساس هواء MAF', 'img' => self::IMG_ELEC],
                    ['slug' => 'oxygen-o2-sensors', 'en' => 'Oxygen (O2) Sensors', 'ar' => 'حساس شكمان O2', 'img' => self::IMG_ELEC],
                    ['slug' => 'egr-valves', 'en' => 'EGR Valves', 'ar' => 'صمام EGR', 'img' => self::IMG_P_ENG1],
                ],
            ],
        ]);

        // 2. TOP PILLAR 2: ENGINE OILS
        $engineOilsId = $this->upsertCategory([
            'slug' => 'engine-oils',
            'en' => 'Engine Oils',
            'ar' => 'زيوت المحرك',
            'parent_id' => 0,
            'level' => 0,
            'order_level' => 95,
            'featured' => 1,
            'icon' => self::IMG_P_OIL1,
            'banner' => self::IMG_P_OIL1,
        ]);

        $this->seedTree($engineOilsId, 0, [
            [
                'slug' => 'oil-5w30-synthetic', 'en' => '5W-30 Fully Synthetic', 'ar' => 'زيت 5W-30 تخليقي بالكامل', 'img' => self::IMG_P_OIL1,
                'children' => [
                    ['slug' => 'oil-5w30-1l', 'en' => '5W-30 1L Top-Up Bottles', 'ar' => 'عبوات 1 لتر 5W-30', 'img' => self::IMG_P_OIL1],
                    ['slug' => 'oil-5w30-4l-5l', 'en' => '5W-30 4L & 5L Service Jugs', 'ar' => 'جالون 4 و 5 لتر 5W-30', 'img' => self::IMG_P_OIL1],
                    ['slug' => 'oil-5w30-wholesale-case', 'en' => '5W-30 12L Workshop Cases', 'ar' => 'كراتين جملة 12 لتر 5W-30', 'img' => self::IMG_P_OIL1],
                ],
            ],
            [
                'slug' => 'oil-5w40-synthetic', 'en' => '5W-40 Fully Synthetic', 'ar' => 'زيت 5W-40 تخليقي بالكامل', 'img' => self::IMG_P_OIL1,
                'children' => [
                    ['slug' => 'oil-5w40-european', 'en' => '5W-40 European Spec (ACEA A3/B4)', 'ar' => 'زيت 5W-40 مواصفات أوروبية', 'img' => self::IMG_P_OIL1],
                    ['slug' => 'oil-5w40-high-temp', 'en' => '5W-40 Gulf Heat Formula', 'ar' => 'زيت 5W-40 لحرارة الخليج', 'img' => self::IMG_P_OIL1],
                ],
            ],
            [
                'slug' => 'oil-0w20-hybrid', 'en' => '0W-20 Hybrid & OEM', 'ar' => 'زيت 0W-20 للهايبرد والوكالات', 'img' => self::IMG_P_OIL1,
                'children' => [
                    ['slug' => 'oil-0w20-toyota-lexus', 'en' => '0W-20 Toyota & Lexus Spec', 'ar' => 'زيت 0W-20 تويوتا ولكزس', 'img' => self::IMG_P_OIL1],
                    ['slug' => 'oil-0w20-dexos', 'en' => '0W-20 GM Dexos1 Gen3', 'ar' => 'زيت 0W-20 ديكسوس 1', 'img' => self::IMG_P_OIL1],
                ],
            ],
            [
                'slug' => 'oil-10w40-semi', 'en' => '10W-40 Semi-Synthetic', 'ar' => 'زيت 10W-40 نصف تخليقي', 'img' => self::IMG_P_OIL1,
                'children' => [
                    ['slug' => 'oil-10w40-high-mileage', 'en' => '10W-40 High Mileage', 'ar' => 'زيت 10W-40 للمسافات العالية', 'img' => self::IMG_P_OIL1],
                ],
            ],
            [
                'slug' => 'oil-diesel-15w40', 'en' => 'Diesel & Fleet 15W-40', 'ar' => 'زيوت الديزل والأساطيل 15W-40', 'img' => self::IMG_P_OIL1,
                'children' => [
                    ['slug' => 'oil-15w40-fleet-20l', 'en' => '15W-40 20L Fleet Pails', 'ar' => 'درامات 20 لتر للأساطيل', 'img' => self::IMG_P_OIL1],
                ],
            ],
            [
                'slug' => 'transmission-gear-oils', 'en' => 'Transmission & Gear Fluids', 'ar' => 'زيوت القير والدفرنس', 'img' => self::IMG_TRANS,
                'children' => [
                    ['slug' => 'atf-ws-fluids', 'en' => 'Automatic ATF & CVT Fluids', 'ar' => 'زيت قير أوتوماتيك و CVT', 'img' => self::IMG_TRANS],
                    ['slug' => 'differential-75w90', 'en' => '75W-90 Differential Gear Oil', 'ar' => 'زيت دفرنس 75W-90', 'img' => self::IMG_TRANS],
                ],
            ],
        ]);

        // 3. TOP PILLAR 3: BATTERIES (Matching NAPA Screenshot 3)
        $batteriesId = $this->upsertCategory([
            'slug' => 'batteries',
            'en' => 'Batteries',
            'ar' => 'البطاريات',
            'parent_id' => 0,
            'level' => 0,
            'order_level' => 90,
            'featured' => 1,
            'icon' => self::IMG_BATTERY,
            'banner' => self::IMG_BATTERY,
        ]);

        $this->seedTree($batteriesId, 0, [
            [
                'slug' => 'car-batteries', 'en' => 'Car Batteries', 'ar' => 'بطاريات السيارات', 'img' => self::IMG_BATTERY,
                'children' => [
                    ['slug' => 'din-car-batteries', 'en' => 'DIN Standard Car Batteries', 'ar' => 'بطاريات DIN القياسية', 'img' => self::IMG_BATTERY],
                    ['slug' => 'jis-asian-batteries', 'en' => 'JIS Asian Vehicle Batteries', 'ar' => 'بطاريات السيارات الآسيوية JIS', 'img' => self::IMG_BATTERY],
                    ['slug' => 'agm-start-stop-batteries', 'en' => 'AGM & Start-Stop Batteries', 'ar' => 'بطاريات AGM ستارت-ستوب', 'img' => self::IMG_BATTERY],
                ],
            ],
            [
                'slug' => 'leisure-batteries', 'en' => 'Leisure Batteries', 'ar' => 'بطاريات الرحلات والتخييم', 'img' => self::IMG_BATTERY,
                'children' => [
                    ['slug' => 'deep-cycle-batteries', 'en' => 'Deep Cycle & Solar Batteries', 'ar' => 'بطاريات ديب سايكل والطاقة الشمسية', 'img' => self::IMG_BATTERY],
                ],
            ],
            [
                'slug' => 'motorcycle-batteries', 'en' => 'Motorcycle Batteries', 'ar' => 'بطاريات الدراجات النارية', 'img' => self::IMG_BATTERY,
                'children' => [
                    ['slug' => 'agm-moto-batteries', 'en' => 'Sealed AGM Moto Batteries', 'ar' => 'بطاريات دراجات AGM محكمة', 'img' => self::IMG_BATTERY],
                ],
            ],
            [
                'slug' => 'commercial-batteries', 'en' => 'Commercial Batteries', 'ar' => 'بطاريات الشاحنات والمعدات', 'img' => self::IMG_BATTERY,
                'children' => [
                    ['slug' => 'heavy-duty-truck-batteries', 'en' => 'Heavy-Duty Truck Batteries (120Ah–200Ah)', 'ar' => 'بطاريات شاحنات ثقيلة', 'img' => self::IMG_BATTERY],
                ],
            ],
            [
                'slug' => 'auxiliary-batteries', 'en' => 'Auxiliary Batteries', 'ar' => 'البطاريات الإضافية', 'img' => self::IMG_BATTERY,
                'children' => [
                    ['slug' => 'mercedes-bmw-aux-batteries', 'en' => 'Backup & Start-Stop Auxiliary', 'ar' => 'بطاريات احتياطية للألماني', 'img' => self::IMG_BATTERY],
                ],
            ],
            [
                'slug' => 'other-batteries-chargers', 'en' => 'Chargers & Jump Starters', 'ar' => 'شواحن ومشغلات البطارية', 'img' => self::IMG_ELEC,
                'children' => [
                    ['slug' => 'smart-battery-chargers', 'en' => 'Smart Battery Chargers', 'ar' => 'شواحن بطاريات ذكية', 'img' => self::IMG_ELEC],
                    ['slug' => 'lithium-jump-starters', 'en' => 'Lithium Jump Starters', 'ar' => 'أجهزة اشتراك بطارية ليثيوم', 'img' => self::IMG_ELEC],
                ],
            ],
        ]);

        // 4. TOP PILLAR 4: WIPERS
        $wipersId = $this->upsertCategory([
            'slug' => 'wipers',
            'en' => 'Wipers',
            'ar' => 'مساحات الزجاج',
            'parent_id' => 0,
            'level' => 0,
            'order_level' => 85,
            'featured' => 1,
            'icon' => self::IMG_P_SHOP1,
            'banner' => self::IMG_P_SHOP1,
        ]);

        $this->seedTree($wipersId, 0, [
            [
                'slug' => 'front-wiper-blades', 'en' => 'Front Wiper Blades', 'ar' => 'مساحات أمامية', 'img' => self::IMG_P_SHOP1,
                'children' => [
                    ['slug' => 'flat-beam-wipers', 'en' => 'Flat / Aero Beam Blades', 'ar' => 'مساحات سيليكون فلات', 'img' => self::IMG_P_SHOP1],
                    ['slug' => 'hybrid-oem-wipers', 'en' => 'Hybrid OEM Replacement Blades', 'ar' => 'مساحات وكالة هايبرد', 'img' => self::IMG_P_SHOP1],
                ],
            ],
            [
                'slug' => 'rear-wiper-blades', 'en' => 'Rear Wiper Blades', 'ar' => 'مساحات خلفية', 'img' => self::IMG_P_SHOP1,
                'children' => [
                    ['slug' => 'rear-wiper-arms', 'en' => 'Rear Wiper Arms & Blades', 'ar' => 'ذراع ومساحة خلفية', 'img' => self::IMG_P_SHOP1],
                ],
            ],
            [
                'slug' => 'washer-systems', 'en' => 'Washer Pumps & Fluid', 'ar' => 'مضخات وسائل المساحات', 'img' => self::IMG_COOLING,
                'children' => [
                    ['slug' => 'windscreen-washer-pumps', 'en' => 'Windscreen Washer Pumps', 'ar' => 'طرمبة ماء مساحات', 'img' => self::IMG_COOLING],
                    ['slug' => 'screenwash-concentrate', 'en' => 'Screenwash & Bug Remover', 'ar' => 'سائل تنظيف الزجاج', 'img' => self::IMG_P_OIL1],
                ],
            ],
        ]);

        // 5. TOP PILLAR 5: MAINTENANCE & ACCESSORIES (Matching NAPA Screenshot 4)
        $maintId = $this->upsertCategory([
            'slug' => 'maintenance-accessories',
            'en' => 'Maintenance & Accessories',
            'ar' => 'العناية والإكسسوارات',
            'parent_id' => 0,
            'level' => 0,
            'order_level' => 80,
            'featured' => 1,
            'icon' => self::IMG_P_OIL1,
            'banner' => self::IMG_P_OIL1,
        ]);

        $this->seedTree($maintId, 0, [
            [
                'slug' => 'adhesives-sealants-tapes', 'en' => 'Adhesives, Sealants & Tapes', 'ar' => 'اللواصق والسيليكون والأشرطة', 'img' => self::IMG_P_SHOP1,
                'children' => [
                    ['slug' => 'rtv-gasket-makers', 'en' => 'RTV Silicone Gasket Makers', 'ar' => 'معجون وجيه سيليكون RTV', 'img' => self::IMG_P_SHOP1],
                    ['slug' => 'threadlockers', 'en' => 'Threadlockers & Retaining Compounds', 'ar' => 'مثبت براغي ومسامير', 'img' => self::IMG_P_SHOP1],
                ],
            ],
            [
                'slug' => 'body-repair', 'en' => 'Body Repair', 'ar' => 'إصلاح الهيكل والدهان', 'img' => self::IMG_WHEELS,
                'children' => [
                    ['slug' => 'body-fillers-primers', 'en' => 'Body Fillers & Primers', 'ar' => 'معجون وبرايمر هيكل', 'img' => self::IMG_WHEELS],
                    ['slug' => 'touch-up-paints', 'en' => 'Touch-Up Paints & Clear Coats', 'ar' => 'دهانات تجميلية وورنيش', 'img' => self::IMG_WHEELS],
                ],
            ],
            [
                'slug' => 'care-maintenance', 'en' => 'Care & Maintenance', 'ar' => 'العناية والغسيل والتلميع', 'img' => self::IMG_P_OIL1,
                'children' => [
                    ['slug' => 'brake-carb-cleaners', 'en' => 'Brake & Carburettor Cleaners', 'ar' => 'بخاخ منظف فرامل وكربريتر', 'img' => self::IMG_P_OIL1],
                    ['slug' => 'interior-detailing', 'en' => 'Interior Detailing & Protectants', 'ar' => 'تلميع وحماية الداخلية', 'img' => self::IMG_P_OIL1],
                ],
            ],
            [
                'slug' => 'oil-fuel-additives', 'en' => 'Oil & Fuel Additives', 'ar' => 'محسنات الزيت والوقود', 'img' => self::IMG_P_OIL1,
                'children' => [
                    ['slug' => 'injector-cleaners', 'en' => 'Fuel Injector Cleaners', 'ar' => 'منظف بخاخات الوقود', 'img' => self::IMG_P_OIL1],
                    ['slug' => 'engine-flush-treatments', 'en' => 'Engine Flush & Oil Stabilizers', 'ar' => 'غسيل محرك ومحسنات زيت', 'img' => self::IMG_P_OIL1],
                ],
            ],
            [
                'slug' => 'exterior-accessories', 'en' => 'Exterior Accessories', 'ar' => 'إكسسوارات خارجية', 'img' => self::IMG_LIGHTING,
                'children' => [
                    ['slug' => 'tow-ropes-recovery', 'en' => 'Tow Straps & Desert Recovery', 'ar' => 'حبال سحب وإنقاذ صحراوي', 'img' => self::IMG_P_TIRE1],
                ],
            ],
            [
                'slug' => 'interior-accessories', 'en' => 'Interior Accessories', 'ar' => 'إكسسوارات داخلية', 'img' => self::IMG_P_SHOP1,
                'children' => [
                    ['slug' => 'all-weather-mats', 'en' => 'All-Weather Floor Mats', 'ar' => 'دواسات أرضية مقاومة', 'img' => self::IMG_P_SHOP1],
                ],
            ],
            [
                'slug' => 'fixings-fasteners', 'en' => 'Fixings & Fasteners', 'ar' => 'البراغي والمثبتات والكلبسات', 'img' => self::IMG_P_SHOP1,
                'children' => [
                    ['slug' => 'trim-clips-kits', 'en' => 'Bumper & Trim Clip Assortments', 'ar' => 'طقم كلبسات ديكور وصدام', 'img' => self::IMG_P_SHOP1],
                ],
            ],
            [
                'slug' => 'personal-protective', 'en' => 'Personal Protective & Safety', 'ar' => 'معدات السلامة والحماية', 'img' => self::IMG_P_SHOP1,
                'children' => [
                    ['slug' => 'mechanic-gloves', 'en' => 'Nitrile & Mechanic Gloves', 'ar' => 'قفازات ميكانيكا ونتريل', 'img' => self::IMG_P_SHOP1],
                    ['slug' => 'safety-eyewear', 'en' => 'Safety Glasses & Ear Protection', 'ar' => 'نظارات حماية وسلامة', 'img' => self::IMG_P_SHOP1],
                ],
            ],
        ]);

        // 6. TOP PILLAR 6: TOOLS & WORKSHOP EQUIPMENT (Matching NAPA Screenshot 2)
        $toolsId = $this->upsertCategory([
            'slug' => 'tools-accessories',
            'en' => 'Tools & Workshop Equipment',
            'ar' => 'الأدوات ومعدات الورش',
            'parent_id' => 0,
            'level' => 0,
            'order_level' => 75,
            'featured' => 1,
            'icon' => self::IMG_P_SHOP1,
            'banner' => self::IMG_P_SHOP1,
        ]);

        $this->seedTree($toolsId, 0, [
            [
                'slug' => 'workshop-hand-tools', 'en' => 'Hand Tools', 'ar' => 'العدد اليدوية', 'img' => self::IMG_P_SHOP1,
                'children' => [
                    ['slug' => 'socket-ratchet-sets', 'en' => 'Socket & Ratchet Sets', 'ar' => 'أطقم حبوب ومفاتيح ربط', 'img' => self::IMG_P_SHOP1],
                    ['slug' => 'torque-wrenches', 'en' => 'Torque Wrenches', 'ar' => 'مفاتيح عزم (تورك)', 'img' => self::IMG_P_SHOP1],
                    ['slug' => 'breaker-bars-chisels', 'en' => 'Breaker Bars & Chisels', 'ar' => 'أذرع فك وأزاميل', 'img' => self::IMG_P_SHOP1],
                    ['slug' => 'bits-bit-sets', 'en' => 'Bits & Torx Bit Sets', 'ar' => 'أطقم لقم وتوركس', 'img' => self::IMG_P_SHOP1],
                ],
            ],
            [
                'slug' => 'workshop-power-tools', 'en' => 'Power Tools', 'ar' => 'المعدات الكهربائية والهوائية', 'img' => self::IMG_P_SHOP1,
                'children' => [
                    ['slug' => 'impact-wrenches', 'en' => 'Cordless & Air Impact Wrenches', 'ar' => 'دريل فك كفرات (إمباكت)', 'img' => self::IMG_P_SHOP1],
                    ['slug' => 'drills-impact-drivers', 'en' => 'Drills & Impact Drivers', 'ar' => 'مثاقب ومفكات كهربائية', 'img' => self::IMG_P_SHOP1],
                    ['slug' => 'grinders-polishers', 'en' => 'Angle Grinders & Polishers', 'ar' => 'صواريخ تلميع وقص', 'img' => self::IMG_P_SHOP1],
                ],
            ],
            [
                'slug' => 'diagnostics-obd', 'en' => 'Diagnostics & OBD-II', 'ar' => 'أجهزة فحص الأعطال OBD-II', 'img' => self::IMG_ELEC,
                'children' => [
                    ['slug' => 'obd2-code-scanners', 'en' => 'Professional OBD-II Scanners', 'ar' => 'أجهزة فحص كمبيوتر السيارات', 'img' => self::IMG_ELEC],
                    ['slug' => 'battery-circuit-testers', 'en' => 'Battery & Circuit Testers', 'ar' => 'أجهزة فحص البطارية والكهرباء', 'img' => self::IMG_ELEC],
                ],
            ],
            [
                'slug' => 'workshop-equipment-lifts', 'en' => 'Workshop Equipment', 'ar' => 'معدات الورش والرفع', 'img' => self::IMG_P_SHOP1,
                'children' => [
                    ['slug' => 'hydraulic-floor-jacks', 'en' => 'Hydraulic Floor Jacks & Stands', 'ar' => 'عفاريت هيدروليك وجحوش', 'img' => self::IMG_P_SHOP1],
                    ['slug' => 'oil-drain-extractors', 'en' => 'Oil Drain Pans & Extractors', 'ar' => 'شفاطات وحاويات تصريف الزيت', 'img' => self::IMG_P_OIL1],
                    ['slug' => 'tyre-inflators-gauges', 'en' => 'Tyre Inflators & Pressure Gauges', 'ar' => 'منافيخ كفرات وساعات ضغط', 'img' => self::IMG_P_TIRE1],
                ],
            ],
            [
                'slug' => 'workshop-lighting-storage', 'en' => 'Lighting & Storage', 'ar' => 'إضاءة وتنظيم الورش', 'img' => self::IMG_LIGHTING,
                'children' => [
                    ['slug' => 'led-work-lights', 'en' => 'LED Area & Under-Bonnet Lights', 'ar' => 'كشافات ورش LED مغناطيسية', 'img' => self::IMG_P_LIGHT1],
                    ['slug' => 'tool-chests-cabinets', 'en' => 'Rolling Tool Cabinets & Boxes', 'ar' => 'دواليب وشنط عدة متحركة', 'img' => self::IMG_P_SHOP1],
                ],
            ],
        ]);

        // Ensure ALL categories have an icon/banner image so no empty placeholders appear
        DB::table('categories')->whereNull('icon')->orWhere('icon', '')->update(['icon' => self::IMG_ENGINE]);
        DB::table('categories')->whereNull('banner')->orWhere('banner', '')->update(['banner' => self::IMG_ENGINE]);

        // 7. SEED RICH CATEGORY-WISE AUTO PARTS PRODUCTS WITH IMAGES (EN + AR)
        $this->seedCategoryProducts();

        // Sync every product's full ancestor chain into `product_categories` so browsing parent/grandparent/pillar shows all child products!
        $this->syncProductCategoryAncestors();

        // Clear all relevant caches
        Cache::flush();
        $this->command?->info('SparegateMegaCatalogSeeder completed successfully!');
    }

    private function upsertCategory(array $data): int
    {
        $existing = DB::table('categories')->where('slug', $data['slug'])->first();
        $now = now();

        if ($existing) {
            DB::table('categories')->where('id', $existing->id)->update([
                'parent_id' => $data['parent_id'],
                'level' => $data['level'],
                'name' => $data['en'],
                'order_level' => $data['order_level'] ?? $existing->order_level,
                'featured' => $data['featured'] ?? $existing->featured,
                'icon' => $data['icon'] ?? $existing->icon,
                'banner' => $data['banner'] ?? $existing->banner,
                'updated_at' => $now,
            ]);
            $id = (int) $existing->id;
        } else {
            $id = (int) DB::table('categories')->insertGetId([
                'parent_id' => $data['parent_id'],
                'level' => $data['level'],
                'name' => $data['en'],
                'order_level' => $data['order_level'] ?? 10,
                'commision_rate' => 0,
                'banner' => $data['banner'] ?? self::IMG_ENGINE,
                'icon' => $data['icon'] ?? self::IMG_ENGINE,
                'featured' => $data['featured'] ?? 0,
                'top' => 0,
                'digital' => 0,
                'slug' => $data['slug'],
                'meta_title' => $data['en'] . ' | Sparegate Auto Parts',
                'meta_description' => 'Shop genuine ' . $data['en'] . ' auto parts across Saudi Arabia.',
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        // Upsert EN & AR translations
        foreach (['en' => $data['en'], 'sa' => $data['ar']] as $lang => $label) {
            $t = DB::table('category_translations')->where('category_id', $id)->where('lang', $lang)->first();
            if ($t) {
                DB::table('category_translations')->where('id', $t->id)->update(['name' => $label, 'updated_at' => $now]);
            } else {
                DB::table('category_translations')->insert([
                    'category_id' => $id,
                    'name' => $label,
                    'lang' => $lang,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        return $id;
    }

    private function recalculateSubtreeLevels(int $parentId, int $parentLevel, int $fallbackImg): void
    {
        $children = DB::table('categories')->where('parent_id', $parentId)->get(['id', 'icon', 'banner']);
        foreach ($children as $child) {
            $nextLevel = $parentLevel + 1;
            DB::table('categories')->where('id', $child->id)->update([
                'level' => $nextLevel,
                'icon' => $child->icon ?: $fallbackImg,
                'banner' => $child->banner ?: $fallbackImg,
            ]);
            $this->recalculateSubtreeLevels((int) $child->id, $nextLevel, (int) ($child->icon ?: $fallbackImg));
        }
    }

    private function seedTree(int $parentId, int $parentLevel, array $nodes): void
    {
        $order = 100;
        foreach ($nodes as $node) {
            $id = $this->upsertCategory([
                'slug' => $node['slug'],
                'en' => $node['en'],
                'ar' => $node['ar'],
                'parent_id' => $parentId,
                'level' => $parentLevel + 1,
                'order_level' => $order,
                'featured' => 0,
                'icon' => $node['img'],
                'banner' => $node['img'],
            ]);
            $order -= 5;

            if (!empty($node['children'])) {
                $this->seedTree($id, $parentLevel + 1, $node['children']);
            }
        }
    }

    private function seedCategoryProducts(): void
    {
        // Brands: 24=Bosch, 25=Denso, 26=NGK, 27=Brembo, 28=ACDelco, 29=KYB, 30=Aisin, 31=Mobil 1, 32=Mann-Filter, 33=Monroe, 34=Valeo, 35=Gates
        $catalog = [
            // OIL FILTERS (6 rich products so /category/oil-filter looks awesome!)
            ['cat' => 'oil-filter', 'slug' => 'bosch-premium-oil-filter-p3330', 'en' => 'Bosch Premium Spin-On Oil Filter P3330 (Toyota / Lexus)', 'ar' => 'فلتر زيت محرك بوش أصلي P3330 (تويوتا ولكزس)', 'brand' => 24, 'oem' => '90915-YZZF2', 'sku' => 'SG-OF-201', 'price' => 38, 'img' => self::IMG_FILTERS, 'type' => 'OEM', 'rating' => 4.8],
            ['cat' => 'oil-filter', 'slug' => 'denso-first-time-fit-oil-filter-150-2002', 'en' => 'Denso First Time Fit Oil Filter 150-2002 (Gulf Spec)', 'ar' => 'فلتر زيت دينسو الأصلي 150-2002 (مواصفات الخليج)', 'brand' => 25, 'oem' => '90915-10009', 'sku' => 'SG-OF-202', 'price' => 45, 'img' => self::IMG_FILTERS, 'type' => 'Genuine', 'rating' => 4.9],
            ['cat' => 'oil-filter', 'slug' => 'acdelco-pf63-gold-oil-filter-gmc-chevrolet', 'en' => 'ACDelco Gold PF63 Engine Oil Filter (GMC / Chevrolet V8)', 'ar' => 'فلتر زيت إي سي ديلكو الذهبي PF63 (جمس وشفروليه)', 'brand' => 28, 'oem' => '12706595', 'sku' => 'SG-OF-203', 'price' => 49, 'img' => self::IMG_FILTERS, 'type' => 'OEM', 'rating' => 4.7],
            ['cat' => 'oil-filter', 'slug' => 'mobil-1-m1-110a-extended-oil-filter', 'en' => 'Mobil 1 Extended Performance Oil Filter M1-110A (20,000 km)', 'ar' => 'فلتر زيت موبيل 1 عالي الأداء M1-110A (٢٠ ألف كم)', 'brand' => 31, 'oem' => '15208-65F0E', 'sku' => 'SG-OF-204', 'price' => 68, 'img' => self::IMG_P_OIL1, 'type' => 'Aftermarket', 'rating' => 4.9],
            ['cat' => 'oil-filter', 'slug' => 'mann-cartridge-oil-filter-hu7008z-hyundai-kia', 'en' => 'MANN-FILTER Eco Cartridge Oil Filter HU7008z (Hyundai / Kia)', 'ar' => 'فلتر زيت ورق مان فلتر HU7008z (هيونداي وكيا)', 'brand' => 32, 'oem' => '26320-3CAA0', 'sku' => 'SG-OF-205', 'price' => 54, 'img' => self::IMG_FILTERS, 'type' => 'OEM', 'rating' => 4.6],

            // AIR, FUEL & CABIN FILTERS
            ['cat' => 'air-filter', 'slug' => 'mann-engine-air-filter-c26003-camry', 'en' => 'MANN-FILTER Heavy-Dust Engine Air Filter C26003', 'ar' => 'فلتر هواء محرك مان فلتر مقاوم للغبار C26003', 'brand' => 32, 'oem' => '17801-25020', 'sku' => 'SG-AF-210', 'price' => 76, 'img' => self::IMG_FILTERS, 'type' => 'OEM', 'rating' => 4.8],
            ['cat' => 'air-filter', 'slug' => 'denso-oem-air-filter-143-3055', 'en' => 'Denso High-Flow Engine Air Filter 143-3055', 'ar' => 'فلتر هواء مكينة دينسو أصلي 143-3055', 'brand' => 25, 'oem' => '17801-0P051', 'sku' => 'SG-AF-211', 'price' => 82, 'img' => self::IMG_FILTERS, 'type' => 'Genuine', 'rating' => 4.7],
            ['cat' => 'fuel-filter', 'slug' => 'bosch-inline-fuel-filter-0450905950', 'en' => 'Bosch High-Pressure Fuel Filter 0450905950', 'ar' => 'فلتر بنزين بوش عالي الضغط 0450905950', 'brand' => 24, 'oem' => '23300-21010', 'sku' => 'SG-FF-212', 'price' => 95, 'img' => self::IMG_FILTERS, 'type' => 'OEM', 'rating' => 4.6],
            ['cat' => 'cabin-filter', 'slug' => 'denso-activated-carbon-cabin-filter-dcf356k', 'en' => 'Denso Activated Carbon Cabin AC Filter (KSA Dust Guard)', 'ar' => 'فلتر مكيف كربون نشط دينسو (حماية من الغبار)', 'brand' => 25, 'oem' => '87139-YZZ20', 'sku' => 'SG-CF-213', 'price' => 64, 'img' => self::IMG_FILTERS, 'type' => 'Genuine', 'rating' => 4.9],
            ['cat' => 'performance-air-filter', 'slug' => 'acdelco-high-flow-performance-air-filter', 'en' => 'ACDelco Washable Performance Intake Air Filter', 'ar' => 'فلتر هواء رياضي قابل للغسل إي سي ديلكو', 'brand' => 28, 'oem' => 'A3181C-PERF', 'sku' => 'SG-PF-214', 'price' => 215, 'img' => self::IMG_FILTERS, 'type' => 'Aftermarket', 'rating' => 4.8],

            // IGNITION & BULBS
            ['cat' => 'ignition-coil', 'slug' => 'denso-direct-ignition-coil-673-1310', 'en' => 'Denso Direct Ignition Coil Pack 673-1310 (Set of 4)', 'ar' => 'طقم كويلات إشعال دينسو الأصلي (٤ حبات)', 'brand' => 25, 'oem' => '90919-02258', 'sku' => 'SG-IG-220', 'price' => 540, 'img' => self::IMG_ELEC, 'type' => 'Genuine', 'rating' => 4.9],
            ['cat' => 'ignition-lead-set', 'slug' => 'ngk-rc-tx119-spark-plug-wire-set', 'en' => 'NGK Silicone Resistor Spark Plug Wire Set RC-TX119', 'ar' => 'طقم أسلاك بواجي سيليكون إن جي كي RC-TX119', 'brand' => 26, 'oem' => '90919-22400', 'sku' => 'SG-IG-221', 'price' => 195, 'img' => self::IMG_ELEC, 'type' => 'OEM', 'rating' => 4.7],
            ['cat' => 'led-upgrade-bulbs', 'slug' => 'bosch-gigaled-h11-6000k-headlight-kit', 'en' => 'Bosch GigaLED H11 6000K Extreme Bright Headlight Kit', 'ar' => 'طقم لمبات LED أمامية بوش H11 بقوة 6000K', 'brand' => 24, 'oem' => 'H11-LED-6000K', 'sku' => 'SG-LB-222', 'price' => 290, 'img' => self::IMG_P_LIGHT1, 'type' => 'Aftermarket', 'rating' => 4.8],

            // FUEL SYSTEM
            ['cat' => 'in-tank-fuel-pumps', 'slug' => 'denso-in-tank-electric-fuel-pump-950-0115', 'en' => 'Denso In-Tank Electric Fuel Pump Assembly 950-0115', 'ar' => 'طرمبة بنزين داخلية أصلية دينسو 950-0115', 'brand' => 25, 'oem' => '23221-0P010', 'sku' => 'SG-FS-230', 'price' => 420, 'img' => self::IMG_P_ENG2, 'type' => 'Genuine', 'rating' => 4.9],
            ['cat' => 'fuel-injectors', 'slug' => 'bosch-ev14-multi-hole-fuel-injector-set', 'en' => 'Bosch EV14 Multi-Hole Fuel Injector (Matched Set of 4)', 'ar' => 'طقم بخاخات وقود بوش EV14 (٤ بخاخات)', 'brand' => 24, 'oem' => '23250-0V010', 'sku' => 'SG-FS-231', 'price' => 890, 'img' => self::IMG_ENGINE, 'type' => 'OEM', 'rating' => 4.8],
            ['cat' => 'oxygen-o2-sensors', 'slug' => 'denso-air-fuel-ratio-o2-sensor-234-9051', 'en' => 'Denso Wideband Oxygen (O2) Sensor 234-9051', 'ar' => 'حساس شكمان أكسجين دينسو الأصلي 234-9051', 'brand' => 25, 'oem' => '89467-33080', 'sku' => 'SG-FS-232', 'price' => 365, 'img' => self::IMG_ELEC, 'type' => 'Genuine', 'rating' => 4.7],

            // ENGINE OILS
            ['cat' => 'oil-5w30-4l-5l', 'slug' => 'mobil-1-ep-5w30-4l-synthetic-motor-oil', 'en' => 'Mobil 1 Extended Performance 5W-30 Fully Synthetic (4L)', 'ar' => 'زيت محرك موبيل 1 تخليقي بالكامل 5W-30 (٤ لتر)', 'brand' => 31, 'oem' => 'M1-EP-5W30-4L', 'sku' => 'SG-EO-301', 'price' => 165, 'img' => self::IMG_P_OIL1, 'type' => 'Genuine', 'rating' => 4.9],
            ['cat' => 'oil-5w40-high-temp', 'slug' => 'mobil-1-fs-x2-5w40-gulf-heat-4l', 'en' => 'Mobil 1 FS X2 5W-40 Gulf Heat Synthetic Oil (4L)', 'ar' => 'زيت موبيل 1 تخليقي 5W-40 لحرارة الخليج (٤ لتر)', 'brand' => 31, 'oem' => 'M1-FS-5W40-4L', 'sku' => 'SG-EO-302', 'price' => 175, 'img' => self::IMG_P_OIL1, 'type' => 'Genuine', 'rating' => 4.9],
            ['cat' => 'oil-0w20-toyota-lexus', 'slug' => 'mobil-1-0w20-afe-hybrid-synthetic-4l', 'en' => 'Mobil 1 Advanced Fuel Economy 0W-20 Hybrid Oil (4L)', 'ar' => 'زيت موبيل 1 0W-20 للسيارات الهايبرد والحديثة (٤ لتر)', 'brand' => 31, 'oem' => 'M1-AFE-0W20-4L', 'sku' => 'SG-EO-303', 'price' => 185, 'img' => self::IMG_P_OIL1, 'type' => 'OEM', 'rating' => 4.8],
            ['cat' => 'oil-10w40-high-mileage', 'slug' => 'acdelco-10w40-semi-synthetic-motor-oil-4l', 'en' => 'ACDelco Supreme 10W-40 Semi-Synthetic Oil (4L)', 'ar' => 'زيت إي سي ديلكو 10W-40 نصف تخليقي (٤ لتر)', 'brand' => 28, 'oem' => 'ACD-10W40-4L', 'sku' => 'SG-EO-304', 'price' => 112, 'img' => self::IMG_P_OIL1, 'type' => 'OEM', 'rating' => 4.6],
            ['cat' => 'oil-15w40-fleet-20l', 'slug' => 'mobil-delvac-mx-15w40-diesel-20l-pail', 'en' => 'Mobil Delvac MX 15W-40 Heavy-Duty Diesel Oil (20L Pail)', 'ar' => 'زيت ديزل موبيل دلفاك 15W-40 للأساطيل (جالون ٢٠ لتر)', 'brand' => 31, 'oem' => 'DELVAC-15W40-20L', 'sku' => 'SG-EO-305', 'price' => 485, 'img' => self::IMG_P_OIL1, 'type' => 'Genuine', 'rating' => 4.9],
            ['cat' => 'atf-ws-fluids', 'slug' => 'aisin-atf-ws-automatic-transmission-fluid-4l', 'en' => 'Aisin ATF-0WS World Standard Automatic Transmission Fluid (4L)', 'ar' => 'زيت قير أوتوماتيك أيسن ATF-WS الأصلي (٤ لتر)', 'brand' => 30, 'oem' => 'AISIN-ATF-WS-4L', 'sku' => 'SG-EO-306', 'price' => 168, 'img' => self::IMG_TRANS, 'type' => 'OEM', 'rating' => 4.9],

            // BATTERIES
            ['cat' => 'din-car-batteries', 'slug' => 'acdelco-gold-70ah-din-sealed-battery', 'en' => 'ACDelco Gold 70Ah DIN Maintenance-Free Car Battery', 'ar' => 'بطارية سيارة إي سي ديلكو الذهبية 70 أمبير جافة', 'brand' => 28, 'oem' => 'ACD-DIN70-MF', 'sku' => 'SG-BT-401', 'price' => 395, 'img' => self::IMG_BATTERY, 'type' => 'OEM', 'rating' => 4.8],
            ['cat' => 'agm-start-stop-batteries', 'slug' => 'bosch-s5-a11-agm-80ah-start-stop-battery', 'en' => 'Bosch S5 A11 AGM 80Ah 800CCA Start-Stop Battery', 'ar' => 'بطارية بوش AGM 80 أمبير للسيارات ستارت-ستوب', 'brand' => 24, 'oem' => '0092S5A110', 'sku' => 'SG-BT-402', 'price' => 690, 'img' => self::IMG_BATTERY, 'type' => 'Genuine', 'rating' => 4.9],
            ['cat' => 'heavy-duty-truck-batteries', 'slug' => 'acdelco-heavy-duty-150ah-commercial-battery', 'en' => 'ACDelco Heavy-Duty 150Ah Commercial Truck Battery', 'ar' => 'بطارية شاحنات ومعدات ثقيلة إي سي ديلكو 150 أمبير', 'brand' => 28, 'oem' => 'ACD-HD-150AH', 'sku' => 'SG-BT-403', 'price' => 840, 'img' => self::IMG_BATTERY, 'type' => 'OEM', 'rating' => 4.7],
            ['cat' => 'agm-moto-batteries', 'slug' => 'bosch-fa104-agm-motorcycle-battery-12v', 'en' => 'Bosch M6 AGM 12V 10Ah Sealed Motorcycle Battery', 'ar' => 'بطارية دراجة نارية بوش AGM 12 فولت محكمة', 'brand' => 24, 'oem' => '0092M60140', 'sku' => 'SG-BT-404', 'price' => 235, 'img' => self::IMG_BATTERY, 'type' => 'OEM', 'rating' => 4.7],
            ['cat' => 'mercedes-bmw-aux-batteries', 'slug' => 'bosch-auxiliary-12v-12ah-backup-battery', 'en' => 'Bosch 12V 12Ah AGM Auxiliary Backup Battery (Mercedes / BMW)', 'ar' => 'بطارية إضافية احتياطية بوش 12 فولت (مرسيدس وبي إم)', 'brand' => 24, 'oem' => 'A0009829308', 'sku' => 'SG-BT-405', 'price' => 310, 'img' => self::IMG_BATTERY, 'type' => 'OEM', 'rating' => 4.8],
            ['cat' => 'lithium-jump-starters', 'slug' => 'bosch-pro-2000a-lithium-jump-starter', 'en' => 'Bosch Pro 2000A Lithium Jump Starter & Power Bank', 'ar' => 'جهاز اشتراك بطارية ليثيوم بوش 2000 أمبير محمول', 'brand' => 24, 'oem' => 'SG-JUMP-2000A', 'sku' => 'SG-BT-406', 'price' => 460, 'img' => self::IMG_ELEC, 'type' => 'Aftermarket', 'rating' => 4.9],

            // WIPERS
            ['cat' => 'flat-beam-wipers', 'slug' => 'bosch-aerotwin-a863s-front-wiper-set', 'en' => 'Bosch Aerotwin Flat Beam Front Wiper Blade Set (26" + 18")', 'ar' => 'طقم مساحات أمامية بوش أيروتوين سيليكون فلات', 'brand' => 24, 'oem' => '3397007863', 'sku' => 'SG-WP-501', 'price' => 128, 'img' => self::IMG_P_SHOP1, 'type' => 'OEM', 'rating' => 4.9],
            ['cat' => 'hybrid-oem-wipers', 'slug' => 'denso-hybrid-oem-wiper-blade-pair', 'en' => 'Denso Designer Hybrid OEM Wiper Blade Set (Toyota / Honda)', 'ar' => 'طقم مساحات وكالة دينسو هايبرد (تويوتا وهوندا)', 'brand' => 25, 'oem' => 'DU-065R-40R', 'sku' => 'SG-WP-502', 'price' => 145, 'img' => self::IMG_P_SHOP1, 'type' => 'Genuine', 'rating' => 4.8],
            ['cat' => 'rear-wiper-arms', 'slug' => 'valeo-silencio-rear-wiper-blade-12in', 'en' => 'Valeo Silencio Rear Wiper Blade 12" (SUV / Hatchback)', 'ar' => 'مساحة زجاج خلفية فاليو سيلينسيو ١٢ إنش', 'brand' => 34, 'oem' => 'VM250-REAR', 'sku' => 'SG-WP-503', 'price' => 58, 'img' => self::IMG_P_SHOP1, 'type' => 'OEM', 'rating' => 4.7],
            ['cat' => 'windscreen-washer-pumps', 'slug' => 'denso-windscreen-washer-pump-12v', 'en' => 'Denso High-Output Windscreen Washer Pump 12V', 'ar' => 'طرمبة ماء مساحات أمامية دينسو 12 فولت', 'brand' => 25, 'oem' => '85330-60190', 'sku' => 'SG-WP-504', 'price' => 89, 'img' => self::IMG_COOLING, 'type' => 'Genuine', 'rating' => 4.7],

            // MAINTENANCE & ACCESSORIES
            ['cat' => 'rtv-gasket-makers', 'slug' => 'high-temp-rtv-silicone-gasket-maker-grey', 'en' => 'SpareGate Pro High-Temp Grey RTV Silicone Gasket Maker (85g)', 'ar' => 'سيليكون وجيه رمادي مقاوم للحرارة العالية (٨٥ جم)', 'brand' => 28, 'oem' => 'RTV-GREY-85G', 'sku' => 'SG-MA-601', 'price' => 32, 'img' => self::IMG_P_SHOP1, 'type' => 'Aftermarket', 'rating' => 4.6],
            ['cat' => 'brake-carb-cleaners', 'slug' => 'acdelco-fast-dry-brake-parts-cleaner-500ml', 'en' => 'ACDelco Fast-Dry Brake & Parts Cleaner Spray (500ml x 6)', 'ar' => 'بخاخ منظف فرامل وقطع غيار إي سي ديلكو (٦ عبوات)', 'brand' => 28, 'oem' => 'ACD-BPC-500X6', 'sku' => 'SG-MA-602', 'price' => 118, 'img' => self::IMG_P_OIL1, 'type' => 'OEM', 'rating' => 4.8],
            ['cat' => 'injector-cleaners', 'slug' => 'acdelco-fuel-system-injector-cleaner-355ml', 'en' => 'ACDelco Complete Fuel System & Injector Cleaner (355ml)', 'ar' => 'منظف دورة الوقود والبخاخات إي سي ديلكو (٣٥٥ مل)', 'brand' => 28, 'oem' => '10-3015-FUEL', 'sku' => 'SG-MA-603', 'price' => 48, 'img' => self::IMG_P_OIL1, 'type' => 'Genuine', 'rating' => 4.8],
            ['cat' => 'mechanic-gloves', 'slug' => 'heavy-duty-black-nitrile-mechanic-gloves-100pk', 'en' => 'Heavy-Duty 8-Mil Black Nitrile Workshop Gloves (Box of 100)', 'ar' => 'قفازات نتريل سوداء ثقيلة للورش (علبة ١٠٠ قطعة)', 'brand' => 24, 'oem' => 'SG-GLOVE-100', 'sku' => 'SG-MA-604', 'price' => 79, 'img' => self::IMG_P_SHOP1, 'type' => 'Aftermarket', 'rating' => 4.7],

            // TOOLS & WORKSHOP EQUIPMENT
            ['cat' => 'socket-ratchet-sets', 'slug' => 'pro-108pc-chrome-vanadium-socket-wrench-set', 'en' => 'Pro-Mechanic 108-Piece Chrome Vanadium Socket & Ratchet Kit', 'ar' => 'طقم عدة حبوب ومفاتيح كروم فاندوم ١٠٨ قطعة احترافي', 'brand' => 24, 'oem' => 'SG-TOOL-108PC', 'sku' => 'SG-TL-701', 'price' => 465, 'img' => self::IMG_P_SHOP1, 'type' => 'Aftermarket', 'rating' => 4.9],
            ['cat' => 'torque-wrenches', 'slug' => 'precision-half-inch-click-torque-wrench-28-210nm', 'en' => '1/2" Drive Precision Click Torque Wrench (28–210 Nm)', 'ar' => 'مفتاح عزم تورك ١/٢ إنش دقيق (٢٨ إلى ٢١٠ نيوتن)', 'brand' => 24, 'oem' => 'SG-TRQ-210NM', 'sku' => 'SG-TL-702', 'price' => 285, 'img' => self::IMG_P_SHOP1, 'type' => 'Aftermarket', 'rating' => 4.8],
            ['cat' => 'impact-wrenches', 'slug' => 'bosch-gds-18v-1050h-cordless-impact-wrench', 'en' => 'Bosch GDS 18V-1050 H High-Torque Brushless Impact Wrench Kit', 'ar' => 'دريل فك كفرات بوش ١٨ فولت عزم عالي ١٠٥٠ نيوتن', 'brand' => 24, 'oem' => '06019J8501', 'sku' => 'SG-TL-703', 'price' => 1490, 'img' => self::IMG_P_SHOP1, 'type' => 'Genuine', 'rating' => 5.0],
            ['cat' => 'obd2-code-scanners', 'slug' => 'pro-bidirectional-obd2-automotive-diagnostic-scanner', 'en' => 'Bi-Directional OBD-II Full-System Car Diagnostic Tablet Scanner', 'ar' => 'جهاز فحص كمبيوتر سيارات احترافي OBD-II ثنائي الاتجاه', 'brand' => 24, 'oem' => 'SG-OBD-PRO8', 'sku' => 'SG-TL-704', 'price' => 1850, 'img' => self::IMG_ELEC, 'type' => 'Aftermarket', 'rating' => 4.9],
            ['cat' => 'hydraulic-floor-jacks', 'slug' => 'heavy-duty-3-ton-low-profile-hydraulic-floor-jack', 'en' => 'Heavy-Duty 3-Ton Low-Profile Hydraulic Service Floor Jack', 'ar' => 'عفريتة ورش هيدروليك ٣ طن منخفضة للخدمة الشاقة', 'brand' => 28, 'oem' => 'SG-JACK-3T', 'sku' => 'SG-TL-705', 'price' => 640, 'img' => self::IMG_P_SHOP1, 'type' => 'Aftermarket', 'rating' => 4.8],
            ['cat' => 'led-work-lights', 'slug' => 'magnetic-rechargeable-1500lm-cob-led-workshop-light', 'en' => 'Magnetic Rechargeable 1500-Lumen COB LED Under-Bonnet Light', 'ar' => 'كشاف ورش مغناطيسي قابل للشحن LED بقوة ١٥٠٠ لومن', 'brand' => 24, 'oem' => 'SG-WORKLED-1500', 'sku' => 'SG-TL-706', 'price' => 175, 'img' => self::IMG_P_LIGHT1, 'type' => 'Aftermarket', 'rating' => 4.7],
            ['cat' => 'tyre-inflators-gauges', 'slug' => 'heavy-duty-150psi-twin-cylinder-air-compressor', 'en' => 'Heavy-Duty 150 PSI Twin-Cylinder Desert Air Compressor', 'ar' => 'ماطور هواء ٢ بستم ثقيل ١٥٠ PSI للبر والورش', 'brand' => 28, 'oem' => 'SG-AIR-150PSI', 'sku' => 'SG-TL-707', 'price' => 340, 'img' => self::IMG_P_TIRE1, 'type' => 'Aftermarket', 'rating' => 4.9],
        ];

        $now = now();
        foreach ($catalog as $item) {
            $cat = DB::table('categories')->where('slug', $item['cat'])->first();
            if (!$cat) {
                continue;
            }

            $existing = DB::table('products')->where('slug', $item['slug'])->first();
            if ($existing) {
                $productId = (int) $existing->id;
            } else {
                $productId = (int) DB::table('products')->insertGetId([
                    'name' => $item['en'],
                    'added_by' => 'admin',
                    'user_id' => $this->adminUserId,
                    'category_id' => $cat->id,
                    'brand_id' => $item['brand'],
                    'photos' => (string) $item['img'],
                    'thumbnail_img' => (string) $item['img'],
                    'tags' => "{$item['oem']},{$item['sku']},{$item['en']},{$item['ar']},{$cat->name}",
                    'description' => "<p>{$item['en']} (OEM: {$item['oem']}, SKU: {$item['sku']}). Genuine Gulf-specification auto part with verified fitment, 12-month warranty, and same-day dispatch across Riyadh, Jeddah, and Dammam.</p>",
                    'unit_price' => $item['price'],
                    'purchase_price' => round($item['price'] * 0.72, 2),
                    'variant_product' => 0,
                    'attributes' => '[]',
                    'choice_options' => '[]',
                    'colors' => '[]',
                    'todays_deal' => 1,
                    'published' => 1,
                    'approved' => 1,
                    'stock_visibility_state' => 'quantity',
                    'cash_on_delivery' => 1,
                    'featured' => 1,
                    'current_stock' => 45,
                    'unit' => 'pc',
                    'weight' => 1.2,
                    'min_qty' => 1,
                    'low_stock_quantity' => 5,
                    'discount' => 8,
                    'discount_type' => 'percent',
                    'shipping_type' => 'flat_rate',
                    'shipping_cost' => 25,
                    'est_shipping_days' => 2,
                    'num_of_sale' => rand(6, 48),
                    'meta_title' => "{$item['en']} ({$item['oem']}) | Sparegate Auto Parts",
                    'meta_description' => "Buy {$item['en']} OEM {$item['oem']} online in Saudi Arabia with fast delivery.",
                    'slug' => $item['slug'],
                    'rating' => $item['rating'],
                    'oem_number' => $item['oem'],
                    'part_number' => $item['sku'],
                    'part_condition' => 'new',
                    'part_type' => $item['type'],
                    'digital' => 0,
                    'auction_product' => 0,
                    'wholesale_product' => 0,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                // Stock row
                DB::table('product_stocks')->insert([
                    'product_id' => $productId,
                    'variant' => '',
                    'sku' => $item['sku'],
                    'price' => $item['price'],
                    'qty' => 45,
                    'image' => null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                // EN & AR translations
                foreach (['en' => $item['en'], 'sa' => $item['ar']] as $lang => $title) {
                    $desc = $lang === 'sa'
                        ? "<p>{$item['ar']} (رقم OEM: {$item['oem']}، رقم SKU: {$item['sku']}). قطعة غيار معتمدة لمواصفات الخليج مع ضمان ١٢ شهراً وشحن فوري في نفس اليوم لجميع مناطق المملكة.</p>"
                        : "<p>{$item['en']} (OEM: {$item['oem']}, SKU: {$item['sku']}). Verified Gulf-spec auto part backed by 12-month warranty and express KSA delivery.</p>";

                    DB::table('product_translations')->insert([
                        'product_id' => $productId,
                        'name' => $title,
                        'unit' => $lang === 'sa' ? 'قطعة' : 'pc',
                        'description' => $desc,
                        'lang' => $lang,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }

            // Link product to category
            DB::table('product_categories')->updateOrInsert([
                'product_id' => $productId,
                'category_id' => $cat->id,
            ]);
        }
    }

    private function syncProductCategoryAncestors(): void
    {
        $parents = DB::table('categories')->pluck('parent_id', 'id')->toArray();
        $products = DB::table('products')->where('published', 1)->get(['id', 'category_id']);

        foreach ($products as $p) {
            $catId = (int) $p->category_id;
            $visited = [];
            while ($catId > 0 && !isset($visited[$catId])) {
                $visited[$catId] = true;
                DB::table('product_categories')->updateOrInsert([
                    'product_id' => $p->id,
                    'category_id' => $catId,
                ]);
                $catId = (int) ($parents[$catId] ?? 0);
            }
        }
    }
}
