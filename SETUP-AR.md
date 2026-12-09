> **✅ تم التنفيذ يوم 9 ديسمبر 2026** — الـ Google Sheet والـ Apps Script جاهزين ومتوصلين بالتطبيق. الخطوات تحت دي للمرجع فقط (لو احتجت تعيد الإعداد من الصفر).
> - الشيت: https://docs.google.com/spreadsheets/d/1wfFNqTv84xFMznNOY1zZZAuogDuFJw_vRmQXmoR_8hk/edit
> - الـ Apps Script: https://script.google.com/u/0/home/projects/1ykLs_taR-qfbDquf7BKdFgHU0xb_NELMrBJxoFoMqbQs5L4vndlAU-bx/edit
> - لو عدّلت Code.gs بعدين: Deploy ← Manage deployments ← ✎ ← Version: New version ← Deploy (الرابط مش بيتغير).

# CATE – Exhibition Leads · خطوات التشغيل

النظام بيتكوّن من جزئين:

| الجزء | المكان | وظيفته |
|---|---|---|
| التطبيق | `index.html` + `css/` + `js/` + `assets/` | الفورم اللي المهندس بيسجّل فيه على الكاونتر |
| الشيت | Google Sheet على حسابك + `google-apps-script/Code.gs` | المكان المركزي اللي كل سجل بيروح له فوراً |

المهندس مش بيشوف الشيت خالص. هو بس بيدوس **Save Visitor** والسجل بيتحفظ على الجهاز ويتبعت للشيت في نفس اللحظة. لو النت قطع، السجل بيستنى في طابور ويتبعت لوحده أول ما النت يرجع.

---

## 1) تجهيز الـ Google Sheet (مرة واحدة، ~5 دقايق)

1. افتح [sheets.google.com](https://sheets.google.com) بحساب Google بتاعك واعمل **شيت جديد** وسمّيه مثلاً `CATE Exhibition Leads`.
2. من القايمة: **Extensions → Apps Script**.
3. امسح الكود الموجود، وافتح ملف `google-apps-script/Code.gs` من الفولدر ده، انسخ محتواه كله والصقه هناك، واضغط حفظ (أيقونة 💾).
4. في أول الكود فيه سطر:
   ```js
   const TOKEN = 'CATE-2026';
   ```
   غيّر الكلمة دي لأي كلمة سر تختارها (اختياري لكن أفضل). لازم تبقى **نفس الكلمة** في `js/app.js` → `CONFIG.TOKEN`.
5. فوق في شريط الأدوات اختار الدالة **`setup`** واضغط **▶ Run**.
   - جوجل هيطلب تصريح: **Review permissions → اختار حسابك → Advanced → Go to Untitled project (unsafe) → Allow**. ده طبيعي لأن السكريبت بتاعك انت.
   - بعد ثواني ارجع للشيت: هتلاقي تاب **Leads** باللوجوهات والهيدر التركواز، وتاب **Dashboard** فيه الإحصائيات.
6. ارجع للـ Apps Script واضغط **Deploy → New deployment**:
   - اضغط ⚙ جنب "Select type" واختار **Web app**
   - Description: `CATE Leads`
   - Execute as: **Me**
   - Who has access: **Anyone**  ← مهم جداً، من غيرها التطبيق مش هيقدر يبعت
   - **Deploy** → انسخ الـ **Web app URL** (بينتهي بـ `/exec`)
7. (اختياري) ⚙ Project Settings → Time zone → **Africa/Cairo** عشان الوقت يظهر بتوقيت مصر.

> لو عدّلت الكود بعدين: **Deploy → Manage deployments → ✎ → Version: New version → Deploy**. اللينك بيفضل زي ما هو.

---

## 2) ربط التطبيق بالشيت

افتح `js/app.js` بأي محرر (Notepad كفاية) وعدّل أول سطور:

```js
const CONFIG = {
  SHEET_URL: 'https://script.google.com/macros/s/XXXXXXXX/exec',  // اللينك اللي نسخته
  TOKEN: 'CATE-2026',                                              // نفس الكلمة اللي في Code.gs
  ADMIN_PIN: '2026',                                               // رقم سري لوحة الأدمن
  ENGINEERS: ['Khaled Magdy', 'Engineer 1', 'Engineer 2'],         // أسماء المهندسين
  SYNC_INTERVAL_MS: 30000,
};
```

احفظ الملف. خلاص.

---

## 3) التجربة قبل المعرض

1. افتح `index.html` في المتصفح.
2. هيطلب منك تختار **اسم المهندس** (بيتحفظ على الجهاز، وبيظهر في الهيدر وتقدر تغيّره).
3. سجّل زائر تجريبي → في الكارت اللي فوق **Google Sheet** لازم يبقى **All synced** ✓ وجنب السجل أيقونة سحابة خضراء.
4. افتح الشيت من موبايلك: السجل هيكون موجود في تاب Leads.
5. لو ظهر **Not linked**: اللينك في `CONFIG.SHEET_URL` غلط أو مش بينتهي بـ `/exec`.
6. لو ظهر **rejected** (أحمر): الـ TOKEN مختلف بين الملفين، أو `setup` متعملش.

---

## تصنيف العملاء (Lead Priority) والمتابعة

في الفورم المهندس لازم يختار واحد من تلاتة (إجباري):

| الاختيار | المعنى | ميعاد المتابعة في الشيت |
|---|---|---|
| 🔥 **Hot** | عميل مهم | تاريخ التسجيل + **1 يوم** |
| ⚡ **Warm** | عميل محتمل | + **2 يوم** |
| ❄️ **Cold** | عميل عادي | + **7 أيام** |

ومعاه حقل **Notes / Interest** اختياري يكتب فيه المهندس العميل مهتم بإيه.

في الشيت بيظهر لكل عميل:
- **Priority** ملوّن (أحمر / أصفر / تركواز)
- **Follow-up Due** بيتحسب تلقائي حسب الجدول اللي فوق
- **Status** قائمة منسدلة **انت** اللي بتغيّرها بعد ما تكلمه: `To Call` → `Called` / `Done` / `No Answer`
- أي صف لسه `To Call` وعدّى ميعاده بيتلوّن **أحمر فاتح** كله
- في الـ **Dashboard**: عدد Hot/Warm/Cold، وجدول "Follow-ups due now" فيه العملاء اللي لازم يتكلموا النهارده أو اتأخروا

لو عايز تغيّر الأيام (مثلاً Hot = نفس اليوم): في `Code.gs` السطر `PRIORITY_DAYS = { Hot: 1, Warm: 2, Cold: 7 }`، وفي `js/app.js` نفس الأرقام جوه `PRIORITY`.

---

## 4) لوحة الأدمن (للمسؤول بس)

في آخر جدول الزوار فيه أيقونة قفل 🔒. اضغطها وادخل الـ PIN:

- **Test connection**: بيتأكد إن الشيت بيرد وبيقولك عدد السجلات اللي فيه
- **Send pending now**: يبعت أي سجلات مستنية فوراً
- **Export device data (.xlsx)**: ينزّل إكسل بكل اللي على الجهاز ده (نسخة احتياطية)
- **Change engineer**: تغيير اسم المهندس
- **Remove synced copies from device**: يمسح من الجهاز السجلات اللي اتبعتت للشيت بالفعل (السجلات المستنية مش بتتمسح)

---

## 5) على كل جهاز في المعرض

- انقل الفولدر كله زي ما هو (`index.html` + `css` + `js` + `assets`).
- افتح `index.html` مرة قبل المعرض عشان المتصفح يحمّل الخطوط والأيقونات.
- خلّي المتصفح مفتوح على الصفحة طول اليوم. مفيش داعي لأي تسجيل دخول.
- غيّر الـ `ADMIN_PIN` قبل ما تدي الأجهزة للمهندسين.

---

## ملفات الفولدر

```
Exhibition-Leads\
├── index.html                  الصفحة
├── css\style.css               التنسيقات (هوية cate-eg.com)
├── js\app.js                   المنطق + CONFIG
├── assets\cate-logo.png
├── assets\atlas-copco-logo.png
├── google-apps-script\Code.gs  كود الشيت (يتلصق في Apps Script)
└── SETUP-AR.md                 الملف ده
```
