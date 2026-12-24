# صفحات هبوط Innovation Gate

## للديفلوبر: إيه اللي يترفع

**ارفع محتوى فولدر `site/` بس على الفولدر الرئيسي للدومين.** هيطلع الرابط كده:

```
https://<الدومين>/ar/healthcare/
```

- ما ترفعش أي فولدر تاني: `supabase/` (كود السيرفر)، `sheet/` (كود الشيت)، `tools/`، `source/`، `staging/`، `photos/`، `drafts/`، `assets-web/`.
- صفحة التقارير `dashboard/index.html` ممكن ترفعها على `/dashboard/` (الـ workflow بيعمل كده لوحده على GitHub Pages). مش بتعرض أي بيانات غير بكلمة السر.
- **`staging/` كله ممنوع يترفع.** `mba-healthcare` اتشالت وحلت مكانها healthcare.
- **`staging/ar/mba-saudi/` ممنوع يترفع** لحد ما IG ترد رسميًا على سؤال معادلة الشهادة في الأسئلة الشائعة.
- السيرفر لازم يفتح `index.html` لوحده لما حد يدخل على الفولدر، ويبعت الخطوط `.woff2` بنوع `font/woff2`.
- مفيش أي مفتاح سري جوه ملفات الصفحة. الروابط اللي فيها روابط Edge Functions عامة، والكتابة في قاعدة البيانات بتحصل من السيرفر بس.

### بعد الرفع: اتأكد إن النسخة اللي اترفعت هي آخر نسخة

```bash
sha256sum site/ar/healthcare/index.html && wc -c site/ar/healthcare/index.html
```

```bash
curl -s https://<الدومين>/ar/healthcare/ | sha256sum
```

لازم الرقمين يطلعوا زي بعض. لو مختلفين، يبقى اللي اترفع نسخة قديمة.

## الفولدرات

| الفولدر | فيه إيه |
|---|---|
| `site/ar/healthcare/` | صفحة القطاع الصحي، وهي اللي هتترفع (index.html + assets). كلامها مسودة لسه محتاجة موافقة IG |
| `drafts/healthcare.html` | مصدر صفحة القطاع الصحي: نفس تصميم mba-healthcare بالكلام الجديد (`drafts/healthcare-sector-copy.md`). أي تعديل في الكلام يتعمل هنا |
| `staging/ar/mba-healthcare/` | صفحة ماجستير الرعاية الصحية القديمة. صفحة healthcare حلت مكانها، و**ما تترفعش** |
| `assets-web/` | الخطوط (WOFF2) واللوجو. البيلد بينسخهم لكل صفحة |
| `staging/ar/mba-saudi/` | صفحة السعودية: جاهزة بس **ما تترفعش** |
| `source/` | الملفات المعتمدة من IG زي ما وصلت، من غير أي تعديل. هي المرجع |
| `tools/build.py` + `tools/config.json` | بيبني الصفحات من `source/` |
| `photos/` | الصور الأصلية. كل صورة مربوطة بمكانها في `tools/config.json` بنص الـ alt بتاعها. البيلد بيحطها في `assets/img/` بتاعة كل صفحة، ويعمل نسخة أصغر للموبايل لصور الأقسام. عشان تغيّر صورة، حط الجديدة بنفس الاسم وشغّل البيلد |
| `tools/templates/` | سكريبت الفورم والتتبع، وسكريبت أدوات الإعلانات |
| `tools/tests/` | اختبارات الشكل والفورم والتتبع |
| `supabase/` | الـ Migrations وكود الـ Edge Functions بتاعة الصفحات دي بس (`ceo-health-lead` / `ceo-health-track` / `ceo-health-report`) |
| `sheet/` | كود Google Sheet القديم (Apps Script). مش شغال دلوقتي: السيرفر هو اللي بيكتب في الشيت |
| `dashboard/` | صفحة التقارير (بتشتغل بكلمة سر) |

## قاعدة البيانات: إيه اللي بتاعنا

مشروع Supabase (`fnbwesooeaolqdnfmlzv`) فيه صفحات هبوط تانية. الصفحات اللي في الريبو ده بتستخدم حاجاتها هي بس، وكلها بتبدأ بـ `ceo_health` أو `ceo-health`:

- الجداول: `ceo_health_leads` و `ceo_health_events`
- التقارير (Views): `ceo_health_report_daily` و `_sources` و `_sections` و `_leads` و `_form_abandon`
- الدوال: `ceo_health_source` و `ceo_health_whatsapp`
- الـ Edge Functions: `ceo-health-lead` و `ceo-health-track` و `ceo-health-report`
- كلمة سر التقارير: الـ Secret اللي اسمه `CEO_HEALTH_REPORT_PASSWORD`
- جدول الإعدادات `ceo_health_settings`: فيه رقم الشيت (`sheet_id`). مش موجود في الريبو لأنه Public

## الشيت

كل طلب جديد بيوصل لـ `ceo-health-lead`، وهي اللي بتكتبه في شيت المبيعات بمفتاح Google Cloud (Service Account، في الـ Secret `GOOGLE_SERVICE_ACCOUNT_JSON`). كل صفحة ليها تاب لوحدها، والطلب مش بيتكتب مرتين. لازم الشيت يكون معمول له Share للإيميل بتاع الـ Service Account كـ Editor. لو طلب ما وصلش للشيت، السبب بيتكتب في عمود `sheet_error` في `ceo_health_leads`. الطلبات اللي جاية من بوتات أو اختبارات آلية بتتحفظ في الجدول بس، ومش بتدخل الشيت.

أي حاجة تانية في المشروع (`leads`، `events`، `report_*`، `lp_*`، `lead`، `track`، `report`، `landing_pages`) مشتركة بين الصفحات التانية، وصاحبها إيجنت صفحة `mba-engineers`. ممنوع نعدّل فيها. صفحاتنا متسجلة في جدول `landing_pages` باسم `healthcare` و `mba-healthcare` و `mba-saudi`. وأي مسح لبيانات تجربة بيكون بالـ `lead_id` أو الـ `visitor_id` بتوعنا بس.

## لما IG تبعت بيانات ناقصة

اكتبها في `tools/config.json` وبعدين شغّل:

```bash
python3 tools/build.py
```

| الخانة | بتغيّر إيه |
|---|---|
| `domain` | `[IG: domain]` في الـ canonical و og:url |
| `og_image` | `[IG: OG image URL]` |
| `privacy_url` | روابط «سياسة الخصوصية» |
| `whatsapp_number` | الرقم بعد `wa.me/` في كل لينكات الواتساب، و`[الرقم]` في رسالة الشكر |
| `sheet_url` | رابط Web app بتاع الشيت القديم. سيبه فاضي: السيرفر بيكتب في الشيت. لو اتملى، الصفحة هتبعت للشيت هي كمان والطلب ممكن يتكتب مرتين |
| `tracking` | IDs بتاعة GA4 و Meta و Snap و Clarity و TikTok. الأداة اللي ملهاش ID مش بتتحمل خالص |

الأقواس التانية اللي في الكلام نفسه (`[المدة]`، `[رد IG]`…) بتتعدل في `source/` بالنص اللي IG تبعته بس. ولما سؤال يتحط له رد نهائي، يتضاف لكود FAQ Schema في نفس الملف.

## الاختبارات

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

```bash
node tools/tests/visual.js http://localhost:8765 /tmp/vis && python3 -I tools/tests/pixdiff.py /tmp/vis
```

```bash
node tools/tests/functional.js http://localhost:8765/site/ar/healthcare/
```

```bash
python3 -I tools/tests/source_checks.py site/ar/healthcare/index.html staging/ar/mba-healthcare/index.html staging/ar/mba-saudi/index.html
```

اختبار الفورم بيكتب طلبات تجريبية في قاعدة البيانات الحقيقية (متعلّمة إنها بوت). امسحها بعد الاختبار من الجدولين `ceo_health_leads` و `ceo_health_events` بس.
