<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use App\Models\Country;
use App\Models\State;
use App\Models\City;
use App\Models\CityTranslation;
use App\Models\Area;
use App\Models\AreaTranslation;
use App\Models\Zone;

class SaudiLocationsSeeder extends Seeder
{
    /**
     * Official 13 Saudi Arabia regions (provinces), major cities, and popular districts
     * with Arabic ('sa') translations and delivery zone mappings.
     */
    public function run()
    {
        $saudi = Country::where('code', 'SA')
            ->orWhere('name', 'Saudi Arabia')
            ->first();

        if (!$saudi) {
            $saudi = new Country();
            $saudi->code = 'SA';
            $saudi->name = 'Saudi Arabia';
            $saudi->status = 1;
            $saudi->save();
        } else {
            $saudi->status = 1;
            $saudi->save();
        }

        // Ensure the 5 active Saudi delivery zones exist
        if (Zone::where('status', 1)->count() === 0) {
            $this->call(SaudiCheckoutZonesSeeder::class);
        }

        $zonesByName = Zone::where('status', 1)->get()->keyBy('name');

        // Deactivate messy legacy Saudi states & cities before activating the clean KSA catalog
        $existingStateIds = State::where('country_id', $saudi->id)->pluck('id')->all();
        State::where('country_id', $saudi->id)->update(['status' => 0]);

        City::where('country_id', $saudi->id)->update(['status' => 0]);
        if (!empty($existingStateIds)) {
            City::whereIn('state_id', $existingStateIds)->update(['status' => 0]);
        }

        $regionsData = [
            [
                'name' => 'Riyadh Region',
                'zone' => 'Central Region (Riyadh)',
                'cities' => [
                    [
                        'name' => 'Riyadh',
                        'ar'   => 'الرياض',
                        'areas' => [
                            ['Al Olaya', 'العليا'],
                            ['Al Malqa', 'الملقا'],
                            ['Al Narjis', 'النرجس'],
                            ['Al Yasmin', 'الياسمين'],
                            ['Al Nakheel', 'النخيل'],
                            ['Al Sulaimaniyah', 'السليمانية'],
                            ['Al Malaz', 'الملز'],
                            ['Al Rawdah', 'الروضة'],
                            ['Al Naseem', 'النسيم'],
                            ['Al Sulay', 'السلي'],
                            ['Second Industrial City', 'المدينة الصناعية الثانية'],
                            ['Al Aziziyah', 'العزيزية'],
                            ['Al Shifa', 'الشفا'],
                            ['Hittin', 'حطين'],
                            ['Qurtubah', 'قرطبة'],
                            ['Al Sahafah', 'الصحافة'],
                            ['Al Wurud', 'الورود'],
                        ],
                    ],
                    [
                        'name' => 'Al-Kharj',
                        'ar'   => 'الخرج',
                        'areas' => [
                            ['Al Khaldiyah', 'الخالدية'],
                            ['Al Nahdah', 'النهضة'],
                            ['Al Andalus', 'الأندلس'],
                            ['Al Yamamah', 'اليمامة'],
                            ['Industrial Area', 'الصناعية'],
                        ],
                    ],
                    [
                        'name' => 'Diriyah',
                        'ar'   => 'الدرعية',
                        'areas' => [
                            ['Al Tarif', 'الطريف'],
                            ['Al Bujairi', 'البجيري'],
                            ['Al Faisaliyah', 'الفيصلية'],
                            ['Al Khalidiyah', 'الخالدية'],
                        ],
                    ],
                    [
                        'name' => 'Al-Majma\'ah',
                        'ar'   => 'المجمعة',
                        'areas' => [
                            ['Al Faisaliyah', 'الفيصلية'],
                            ['Al Nahdah', 'النهضة'],
                            ['Al Yarmouk', 'اليرموك'],
                            ['Industrial Area', 'الصناعية'],
                        ],
                    ],
                    [
                        'name' => 'Al-Dawadmi',
                        'ar'   => 'الدوادمي',
                        'areas' => [
                            ['Al Khaldiyah', 'الخالدية'],
                            ['Al Muhammadiyah', 'المحمدية'],
                            ['Al Dirah', 'الديرة'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Al-Qassim Region',
                'zone' => 'Central Region (Riyadh)',
                'cities' => [
                    [
                        'name' => 'Buraidah',
                        'ar'   => 'بريدة',
                        'areas' => [
                            ['Al Safra', 'الصفراء'],
                            ['Al Iskan', 'الإسكان'],
                            ['Al Rayyan', 'الريان'],
                            ['Al Nahdah', 'النهضة'],
                            ['Industrial Area', 'الصناعية'],
                        ],
                    ],
                    [
                        'name' => 'Unaizah',
                        'ar'   => 'عنيزة',
                        'areas' => [
                            ['Al Fakhriyah', 'الفاخرية'],
                            ['Al Ashrafiyah', 'الأشرفية'],
                            ['Al Sulaimaniyah', 'السليمانية'],
                            ['Al Rawdah', 'الروضة'],
                        ],
                    ],
                    [
                        'name' => 'Ar Rass',
                        'ar'   => 'الرس',
                        'areas' => [
                            ['Al Shenanah', 'الشنانه'],
                            ['Al Andalus', 'الأندلس'],
                            ['Al Rawdah', 'الروضة'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Makkah Region',
                'zone' => 'Western Region (Jeddah & Makkah)',
                'cities' => [
                    [
                        'name' => 'Jeddah',
                        'ar'   => 'جدة',
                        'areas' => [
                            ['Al Rawdah', 'الروضة'],
                            ['Al Hamra', 'الحمراء'],
                            ['Al Andalus', 'الأندلس'],
                            ['Al Shati', 'الشاطئ'],
                            ['Al Zahra', 'الزهراء'],
                            ['Al Salamah', 'السلامة'],
                            ['Al Safa', 'الصفا'],
                            ['Al Rehab', 'الرحاب'],
                            ['Al Naseem', 'النسيم'],
                            ['Al Faisaliyah', 'الفيصلية'],
                            ['Al Bawadi', 'البوادي'],
                            ['Obhur Al-Shamaliyah', 'أبحر الشمالية'],
                            ['Al Hamdaniyah', 'الحمدانية'],
                            ['Al Khumrah', 'الخمرة'],
                            ['Industrial City', 'المدينة الصناعية'],
                        ],
                    ],
                    [
                        'name' => 'Makkah',
                        'ar'   => 'مكة المكرمة',
                        'areas' => [
                            ['Al Aziziyah', 'العزيزية'],
                            ['Al Shawqiyah', 'الشوقية'],
                            ['Al Awali', 'العوالي'],
                            ['Al Nuzhah', 'النزهة'],
                            ['Al Zahir', 'الزاهر'],
                            ['Al Rasaifah', 'الرصيفة'],
                            ['Al Kakiyah', 'الكعكية'],
                        ],
                    ],
                    [
                        'name' => 'Taif',
                        'ar'   => 'الطائف',
                        'areas' => [
                            ['Al Shuhada', 'الشهداء'],
                            ['Al Hawiyah', 'الحوية'],
                            ['Al Faisaliyah', 'الفيصلية'],
                            ['Al Qaim', 'القيم'],
                            ['Shihar', 'شهار'],
                            ['Industrial Area', 'الصناعية'],
                        ],
                    ],
                    [
                        'name' => 'Rabigh',
                        'ar'   => 'رابغ',
                        'areas' => [
                            ['Al Murjan', 'المرجان'],
                            ['Al Samid', 'الصمد'],
                            ['King Abdullah Economic City', 'مدينة الملك عبدالله الاقتصادية'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Al-Madinah Region',
                'zone' => 'Western Region (Jeddah & Makkah)',
                'cities' => [
                    [
                        'name' => 'Madinah',
                        'ar'   => 'المدينة المنورة',
                        'areas' => [
                            ['Al Haram', 'الحرم'],
                            ['Al Awali', 'العوالي'],
                            ['Quba', 'قباء'],
                            ['Al Khalidiyah', 'الخالدية'],
                            ['Al Aziziyah', 'العزيزية'],
                            ['Al Uyun', 'العيون'],
                            ['Al Difaa', 'الدفاع'],
                            ['Industrial Area', 'الصناعية'],
                        ],
                    ],
                    [
                        'name' => 'Yanbu',
                        'ar'   => 'ينبع',
                        'areas' => [
                            ['Yanbu Al-Bahr', 'ينبع البحر'],
                            ['Yanbu Al-Sinaiyah', 'ينبع الصناعية'],
                            ['Al Sumairi', 'السميري'],
                            ['Al Zuhur', 'الزهور'],
                        ],
                    ],
                    [
                        'name' => 'Al-Ula',
                        'ar'   => 'العلا',
                        'areas' => [
                            ['Al Sakhirat', 'الصخيرات'],
                            ['Al Aziziyah', 'العزيزية'],
                            ['Al Manshiyah', 'المنشية'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Eastern Province',
                'zone' => 'Eastern Province (Dammam & Khobar)',
                'cities' => [
                    [
                        'name' => 'Dammam',
                        'ar'   => 'الدمام',
                        'areas' => [
                            ['Al Faisaliyah', 'الفيصلية'],
                            ['Al Shati', 'الشاطئ'],
                            ['Al Mazruiyah', 'المزروعية'],
                            ['Al Jalawiyah', 'الجلوية'],
                            ['Al Rayyan', 'الريان'],
                            ['Al Uhud', 'أحد'],
                            ['Al Badiyah', 'البادية'],
                            ['Al Khalidiyah', 'الخالدية'],
                            ['Second Industrial City', 'المدينة الصناعية الثانية'],
                        ],
                    ],
                    [
                        'name' => 'Al Khobar',
                        'ar'   => 'الخبر',
                        'areas' => [
                            ['Al Aqrabiyah', 'العقربية'],
                            ['Al Thuqbah', 'الثقبة'],
                            ['Al Olaya', 'العليا'],
                            ['Al Corniche', 'الكورنيش'],
                            ['Al Rakah Al-Janubiyah', 'الراكة الجنوبية'],
                            ['Al Hizam Al-Dhahabi', 'الحزام الذهبي'],
                            ['Al Aziziyah', 'العزيزية'],
                        ],
                    ],
                    [
                        'name' => 'Dhahran',
                        'ar'   => 'الظهران',
                        'areas' => [
                            ['Al Doha', 'الدوحة'],
                            ['Al Dana', 'الدانة'],
                            ['Al Qusur', 'القصور'],
                            ['Al Jamiyah', 'الجامعة'],
                        ],
                    ],
                    [
                        'name' => 'Jubail',
                        'ar'   => 'الجبيل',
                        'areas' => [
                            ['Al Fanateer', 'الفناتير'],
                            ['Al Deffi', 'الدفي'],
                            ['Jubail Industrial City', 'الجبيل الصناعية'],
                            ['Al Balad', 'البلد'],
                        ],
                    ],
                    [
                        'name' => 'Al-Ahsa (Hofuf)',
                        'ar'   => 'الأحساء (الهفوف)',
                        'areas' => [
                            ['Al Hofuf', 'الهفوف'],
                            ['Al Mubarraz', 'المبرز'],
                            ['Al Sulaimaniyah', 'السليمانية'],
                            ['Al Khalidiyah', 'الخالدية'],
                            ['Industrial Area', 'الصناعية'],
                        ],
                    ],
                    [
                        'name' => 'Qatif',
                        'ar'   => 'القطيف',
                        'areas' => [
                            ['Al Majidiyah', 'المجيدية'],
                            ['Al Nasiriyah', 'الناصرية'],
                            ['Saihat', 'سيهات'],
                            ['Tarout', 'تاروت'],
                        ],
                    ],
                    [
                        'name' => 'Hafr Al-Batin',
                        'ar'   => 'حفر الباطن',
                        'areas' => [
                            ['Al Khalidiyah', 'الخالدية'],
                            ['Al Faisaliyah', 'الفيصلية'],
                            ['Al Muhammadiyah', 'المحمدية'],
                            ['Al Sulaimaniyah', 'السليمانية'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Asir Region',
                'zone' => 'Southern Region (Asir, Jazan & Najran)',
                'cities' => [
                    [
                        'name' => 'Abha',
                        'ar'   => 'أبها',
                        'areas' => [
                            ['Al Mansak', 'المنسك'],
                            ['Al Mahalah', 'المحالة'],
                            ['Al Numais', 'النميص'],
                            ['Al Qura', 'القرى'],
                            ['Shamsan', 'شمسان'],
                        ],
                    ],
                    [
                        'name' => 'Khamis Mushayt',
                        'ar'   => 'خميس مشيط',
                        'areas' => [
                            ['Al Raki', 'الراقي'],
                            ['Al Hossam', 'الحسام'],
                            ['Al Khaldiyah', 'الخالدية'],
                            ['Al Sharafiyah', 'الشرفية'],
                            ['Industrial Area', 'الصناعية'],
                        ],
                    ],
                    [
                        'name' => 'Bisha',
                        'ar'   => 'بيشة',
                        'areas' => [
                            ['Al Matir', 'المطار'],
                            ['Al Faisaliyah', 'الفيصلية'],
                            ['Al Khalidiyah', 'الخالدية'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Jazan Region',
                'zone' => 'Southern Region (Asir, Jazan & Najran)',
                'cities' => [
                    [
                        'name' => 'Jazan',
                        'ar'   => 'جازان',
                        'areas' => [
                            ['Al Shati', 'الشاطئ'],
                            ['Al Rawdah', 'الروضة'],
                            ['Al Suwais', 'السويس'],
                            ['Al Matar', 'المطار'],
                        ],
                    ],
                    [
                        'name' => 'Sabya',
                        'ar'   => 'صبيا',
                        'areas' => [
                            ['Al Khalidiyah', 'الخالدية'],
                            ['Al Rawdah', 'الروضة'],
                            ['Al Salam', 'السلام'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Najran Region',
                'zone' => 'Southern Region (Asir, Jazan & Najran)',
                'cities' => [
                    [
                        'name' => 'Najran',
                        'ar'   => 'نجران',
                        'areas' => [
                            ['Al Faisaliyah', 'الفيصلية'],
                            ['Al Fahd', 'الفهد'],
                            ['Al Ukhdud', 'الأخدود'],
                            ['Al Areesah', 'العريسة'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Al-Baha Region',
                'zone' => 'Southern Region (Asir, Jazan & Najran)',
                'cities' => [
                    [
                        'name' => 'Al-Baha',
                        'ar'   => 'الباحة',
                        'areas' => [
                            ['Al Zafir', 'الظفير'],
                            ['Al Raghdan', 'رغدان'],
                            ['Al Bahah Central', 'وسط الباحة'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Tabuk Region',
                'zone' => 'Northern Region (Tabuk, Hail & Al-Jouf)',
                'cities' => [
                    [
                        'name' => 'Tabuk',
                        'ar'   => 'تبوك',
                        'areas' => [
                            ['Al Murooj', 'المروج'],
                            ['Al Faisaliyah', 'الفيصلية'],
                            ['Al Wurud', 'الورود'],
                            ['Al Sulaimaniyah', 'السليمانية'],
                            ['Industrial Area', 'الصناعية'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Hail Region',
                'zone' => 'Northern Region (Tabuk, Hail & Al-Jouf)',
                'cities' => [
                    [
                        'name' => 'Hail',
                        'ar'   => 'حائل',
                        'areas' => [
                            ['Al Nuqrah', 'النقرة'],
                            ['Al Wusaita', 'الوسيطاء'],
                            ['Al Jamiyin', 'الجامعيين'],
                            ['Al Muntazah', 'المنتزه'],
                            ['Industrial Area', 'الصناعية'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Al-Jouf Region',
                'zone' => 'Northern Region (Tabuk, Hail & Al-Jouf)',
                'cities' => [
                    [
                        'name' => 'Sakaka',
                        'ar'   => 'سكاكا',
                        'areas' => [
                            ['Al Muhammadiyah', 'المحمدية'],
                            ['Al Nasim', 'النسيم'],
                            ['Al Rawdah', 'الروضة'],
                        ],
                    ],
                    [
                        'name' => 'Qurayyat',
                        'ar'   => 'القريات',
                        'areas' => [
                            ['Al Faisaliyah', 'الفيصلية'],
                            ['Al Khalidiyah', 'الخالدية'],
                            ['Al Aziziyah', 'العزيزية'],
                        ],
                    ],
                ],
            ],
            [
                'name' => 'Northern Borders Region',
                'zone' => 'Northern Region (Tabuk, Hail & Al-Jouf)',
                'cities' => [
                    [
                        'name' => 'Arar',
                        'ar'   => 'عرعر',
                        'areas' => [
                            ['Al Muhammadiyah', 'المحمدية'],
                            ['Al المساعدية / Al Musaidiyah', 'المساعدية'],
                            ['Al Jawharah', 'الجوهرة'],
                            ['Al Rawdah', 'الروضة'],
                        ],
                    ],
                ],
            ],
        ];

        $now = now();

        foreach ($regionsData as $regionData) {
            $zone = $zonesByName->get($regionData['zone']) ?? Zone::where('status', 1)->first();

            $state = State::where('country_id', $saudi->id)
                ->where('name', $regionData['name'])
                ->first();

            if (!$state) {
                $state = new State();
                $state->country_id = $saudi->id;
                $state->name = $regionData['name'];
            }
            $state->status = 1;
            $state->save();

            foreach ($regionData['cities'] as $cityData) {
                $city = City::where('state_id', $state->id)
                    ->where('name', $cityData['name'])
                    ->first();

                if (!$city) {
                    $city = new City();
                    $city->state_id = $state->id;
                    $city->country_id = $saudi->id;
                    $city->name = $cityData['name'];
                    $city->cost = 0;
                } else {
                    $city->country_id = $saudi->id;
                }
                $city->status = 1;
                $city->save();

                // EN & AR translations for city
                CityTranslation::updateOrCreate(
                    ['city_id' => $city->id, 'lang' => 'en'],
                    ['name' => $cityData['name']]
                );
                CityTranslation::updateOrCreate(
                    ['city_id' => $city->id, 'lang' => 'sa'],
                    ['name' => $cityData['ar']]
                );

                foreach ($cityData['areas'] as [$areaEn, $areaAr]) {
                    $cleanAreaEn = trim(str_replace('Al المساعدية / ', '', $areaEn));

                    $area = Area::where('city_id', $city->id)
                        ->where('name', $cleanAreaEn)
                        ->first();

                    if (!$area) {
                        $area = new Area();
                        $area->city_id = $city->id;
                        $area->name = $cleanAreaEn;
                        $area->cost = 0;
                    }
                    $area->status = 1;
                    $area->save();

                    AreaTranslation::updateOrCreate(
                        ['area_id' => $area->id, 'lang' => 'en'],
                        ['name' => $cleanAreaEn]
                    );
                    AreaTranslation::updateOrCreate(
                        ['area_id' => $area->id, 'lang' => 'sa'],
                        ['name' => $areaAr]
                    );

                    if ($zone) {
                        DB::table('zone_area')->updateOrInsert(
                            ['zone_id' => $zone->id, 'area_id' => $area->id],
                            ['created_at' => $now, 'updated_at' => $now]
                        );
                    }
                }
            }
        }
    }
}
