# صفحات هبوط Innovation Gate

## للديفلوبر: إيه اللي يترفع

**ارفع محتوى فولدر `site/` بس على الفولدر الرئيسي للدومين.** هيطلع الرابط كده:

```
https://<الدومين>/ar/mba-healthcare/
```

- ما ترفعش أي فولدر تاني: `supabase/` (كود السيرفر)، `sheet/` (كود الشيت)، `tools/`، `source/`، `dashboard/`، `staging/`.
- **`staging/ar/mba-saudi/` ممنوع يترفع** لحد ما IG ترد رسميًا على سؤال معادلة الشهادة في الأسئلة الشائعة.
- السيرفر لازم يفتح `index.html` لوحده لما حد يدخل على الفولدر، ويبعت الخطوط `.woff2` بنوع `font/woff2`.
- مفيش أي مفتاح سري جوه ملفات الصفحة. الروابط اللي فيها روابط Edge Functions عامة، والكتابة في قاعدة البيانات بتحصل من السيرفر بس.

### بعد الرفع: اتأكد إن النسخة اللي اترفعت هي آخر نسخة

```bash
sha256sum site/ar/mba-healthcare/index.html && wc -c site/ar/mba-healthcare/index.html
```

```bash
curl -s https://<الدومين>/ar/mba-healthcare/ | sha256sum
```

لازم الرقمين يطلعوا زي بعض. لو مختلفين، يبقى اللي اترفع نسخة قديمة.

## الفولدرات

| الفولدر | فيه إيه |
|---|---|
| `site/ar/mba-healthcare/` | الصفحة الجاهزة للرفع (index.html + assets) |
| `staging/ar/mba-saudi/` | صفحة السعودية: جاهزة بس **ما تترفعش** |
| `source/` | الملفات المعتمدة من IG زي ما وصلت، من غير أي تعديل. هي المرجع |
| `tools/build.py` + `tools/config.json` | بيبني الصفحات من `source/` |
| `tools/templates/` | سكريبت الفورم والتتبع، وسكريبت أدوات الإعلانات |
| `tools/tests/` | اختبارات الشكل والفورم والتتبع |
| `supabase/` | الـ Migration وكود الـ Edge Functions (lead / track / report) |
| `sheet/` | كود Google Sheet وخطوات تركيبه |
| `dashboard/` | صفحة التقارير (بتشتغل بكلمة سر) |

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
| `sheet_url` | رابط Web app بتاع الشيت |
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
node tools/tests/functional.js http://localhost:8765/site/ar/mba-healthcare/
```

```bash
python3 -I tools/tests/source_checks.py site/ar/mba-healthcare/index.html staging/ar/mba-saudi/index.html
```

اختبار الفورم بيكتب طلبات تجريبية في قاعدة البيانات الحقيقية (متعلّمة إنها بوت). امسحها بعد الاختبار.
