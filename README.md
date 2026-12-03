# External Media Notes (وسائط خارجية)

ملاحظات فيديو/صوت/صور تبقى **ملفاتها خارج الخزنة**، وتُبَث داخل Obsidian بلا نسخ ولا تضخيم للخزنة.

## ما الذي تحلّه الإضافة

- ملفات الوسائط الكبيرة (محاضرات، تسجيلات، أفلام) تبقى في مكانها على القرص أو على رابط/NAS، والخزنة لا تتحمّل شيئاً سوى ملاحظة Markdown صغيرة.
- داخل الملاحظة يظهر مشغّل حقيقي (فيديو/صوت/صورة/PDF) مع دعم التقديم والتأخير (HTTP Range) بلا انتظار تحميل الملف كاملاً.
- تكامل مع **Media Extended v4**: زر «فتح في Media Extended» ورابط `obsidian://mx-open` داخل الملاحظة، ووسم `![]()` عند اختيار ذلك.

## الاستخدام

1. انقر بزر الفأرة الأيمن على أي مجلد في مستكشف الملفات.
2. اختر **إضافة محتوى مرئي** ← يظهر خياران:
   - **من مستكشف الملفات…**: اختر الملف من جهازك (أو اسحبه وأفلته في النافذة).
   - **من رابط…**: الصق رابطاً مباشراً لملف وسائط، أو رابط YouTube/Vimeo/Bilibili.
3. اضبط العنوان ووقت البداية والوسوم، ثم **إنشاء الملاحظة**.

تُنشأ ملاحظة كاملة في المجلد الذي اخترته، وتُفتح كأي ملاحظة في الخزنة. الملف الأصلي **لا يُنقل ولا يُنسخ**.

طرق أخرى:

- أيقونة الشريط الجانبي أو الأمر «إضافة محتوى مرئي…».
- **لصق من الحافظة** من قائمة المجلد (إن كانت الحافظة تحتوي رابطاً أو مساراً).
- رابط عميق: `obsidian://extmedia?src=%2Fmedia%2Flecture.mp4&title=Lecture&folder=Media&t=95`
  — يصلح للاستخدام من المتصفح أو من تطبيقات أخرى (شارك ← Obsidian)، وينشئ المجلد إن لم يكن موجوداً.

## شكل الملاحظة

````markdown
---
title: Lecture 01
media-kind: video
media-source-type: file
media-src: "/media/lecture 01.mp4"
media-extended: true
media-start: 95
created: 2026-12-03 10:20
tags: [media]
---

```extmedia
src: /media/lecture 01.mp4
kind: video
title: Lecture 01
start: 95
```

## روابط

- 🎬 [فتح في Media Extended](obsidian://mx-open?url=file%3A%2F%2F%2Fmedia%2Flecture%2001.mp4&t=95)
- ▶️ [فتح بالمشغل الخارجي](obsidian://extmedia?em-action=open&em-path=%2Fmedia%2Flecture%2001.mp4)
- 📁 [إظهار في مدير الملفات](obsidian://extmedia?em-action=reveal&em-path=%2Fmedia%2Flecture%2001.mp4)
````

الملاحظة تخزّن **المسار الأصلي** لا رابط البث، لذلك تغيير المنفذ أو رمز الحماية لا يكسر الملاحظات القديمة.

## كيف تعمل البث

- تشغّل الإضافة خادم HTTP صغيراً على `127.0.0.1` فقط، يدعم `Range` (تقديم/تأخير فوري) وأنواع MIME الصحيحة.
- لا يقدّم الخادم إلا المسارات داخل **المجلدات المسموحة** وبالامتدادات المسموحة، ولا يقدّم أدلة.
- رابط البث يحتوي رمزاً سرياً `/m/<token>/f/<base64url(path)>`، فلا يمكن لصفحة ويب خارجية (حتى مع ترويسة CORS) قراءة ملفاتك.
- إن كان الملف **داخل الخزنة نفسها** فلن يُستخدم الخادم، بل `app://` الخاص بـ Obsidian.

## الإعدادات

| الإعداد | الوصف |
| --- | --- |
| لغة الواجهة | العربية / English |
| طريقة العرض | `مشغل الإضافة` (موصى به) / `وسم Media Extended` / `HTML خام` |
| فتح الملاحظة بعد الإنشاء | تشغيل أو إيقاف |
| السماح تلقائياً بمجلد الملف | يضيف مجلد الملف المختار إلى المجلدات المسموحة |
| مجلد الوسائط الافتراضي | مكان الملاحظات عند استخدام لوحة الأوامر |
| نمط اسم الملف | `{{title}} {{date}} {{kind}}` |
| قالب الملاحظة | `{{player}} {{links}} {{title}} {{src}} {{kind}} {{hostedSite}} {{start}} {{date}} {{tags}} {{streamUrl}} {{mxUri}}` |
| تشغيل الخادم | مع بدء الإضافة |
| المنفذ | افتراضي `45789` |
| رمز الحماية | زر نسخ + توليد رمز جديد (لا يكسر الملاحظات) |
| المجلدات المسموحة | قائمة فارغة = أي مسار بامتداد مسموح |
| الامتدادات المسموحة | قائمة فارغة = الامتدادات المدمجة (mp4, mkv, mp3, …) |
| دمج Media Extended | زر + روابط mx-open |
| المواقع المدعومة | تصنيف المواقع: يُشغَّل داخل Obsidian أو يُكتب كرابط |
| فهرس المجلد | ملف فهرس داخل كل مجلد يُدرج فيه رابط كل ملاحظة |
| ارتفاع المشغل | 0 = تلقائي |
| تبويب جديد للملاحظة | مُعطَّل = إعادة استخدام التبويب الحالي |
| مكان فتح صفحات المواقع | نافذة Obsidian (جلسة مشتركة مع Media Extended) أو المتصفح |
| المشغل الخارجي | Haruna افتراضياً؛ أضف mpv/VLC/SMPlayer أو أمراً مخصصاً واختر الافتراضي |
| قوالب الملاحظات | عدة قوالب قابلة للتعديل، قالب افتراضي، واختيار القالب لكل محاضرة |

## حسابات المواقع التعليمية

من الإعدادات ← «حسابات المواقع التعليمية» (أو أمر «تسجيل الدخول للمواقع التعليمية»):

- قائمة مواقع جاهزة: Udemy (و udemy.com.eg)، Coursera، edX، Skillshare، Pluralsight، Khan Academy، TED، Twitch، Vimeo، Bilibili، Niconico، Almentor، MaharaTech، Nagwa، Edraak، Rwaq، أكاديمية حسوب، YouTube.
- «فتح الموقع» يعرض الصفحة الرسمية داخل نافذة Obsidian لتسجيل الدخول بحسابك؛ الجلسة تبقى محفوظة في الخزنة، وMedia Extended يشاركها فيشغّل المحتوى الذي يتطلب حساباً.
- أمان: لا تُخزَّن كلمات المرور، ولا يُحمَّل أو يُكشط أي محتوى، ولا تُرسَل طلبات آلية — تسجيل الدخول تصفح عادي، فلا حظر ولا تعليق للحسابات.
- المواقع التي تمنع التضمين (Udemy، Coursera، edX) تُكتب ملاحظاتها كرابط، ويُفتح المحتوى في نافذة الجلسة نفسها.

## المشغل الخارجي والقوالب

- «فتح بالمشغل الخارجي» يشغّل الملف بالمشغل الافتراضي (**Haruna**) ويكمل من ثانية البداية المكتوبة في الملاحظة إن كان المشغل يدعمها.
- من الإعدادات: أضف مشغلات معروفة (mpv، VLC، SMPlayer، مشغل النظام) أو مشغلاً مخصصاً بأمر ووسائط، واختر الافتراضي. الوسائط تفهم `{file}` (مسار الملف) و`{time}` (ثانية البداية)، ووسيط مثل `--start={time}` يُحذف تلقائياً إن لم يكن هناك وقت بدء.
- القوالب: «Note» الافتراضي و«Course lecture» الجاهز؛ أضف قوالبك وعدّلها واحذفها، واختر القالب الافتراضي، أو اختر قالباً مناسباً لكل محاضرة من نافذة «إضافة محتوى مرئي».
- متغيرات جاهزة للقوالب: `{{player}}` `{{links}}` `{{title}}` `{{kind}}` `{{start}}` `{{date}}` `{{day}}` `{{dayName}}` `{{gregMonth}}` `{{hijriDate}}` (هجري أم القرار) `{{hijriMonth}}` `{{tags}}` `{{fileName}}` — وأي نص آخر مثل `[Academic Year]` يبقى كما هو لتعبئته داخل الملاحظة.
- القالب المستخدم يُسجَّل في خصائص الملاحظة (`media-template`)، ويمكن تحديده من خارج Obsidian عبر `obsidian://extmedia?...&template=<اسم القالب>`.

## حدود معروفة

- سطح المكتب فقط (يحتاج Node/Electron للخادم). خزنة الهاتف لا تشغّل الخادم.
- صيغ الحاوية غير المدعومة في Chromium (مثل MKV بترميز HEVC) قد لا تُشغّل داخل Obsidian؛ استخدم زر «فتح بالمشغل الخارجي».
- `HTML خام` يخزّن رابط البث الحالي، فيتأثر بتغيير المنفذ أو الرمز — لذلك يبقى `مشغل الإضافة` هو الموصى به.

## التطوير

```bash
npm install
npm run dev        # esbuild في وضع المراقبة
npm run typecheck
npm test           # vitest: مسارات، بنّاء الملاحظات، خادم البث
npm run build      # ينتج main.js
./scripts/install-local.sh /path/to/vault
```

---

## English summary

Keep video/audio/image files **outside the vault** and still play them inline in notes:

- Right-click a folder → **Add external media** → pick a file from disk or paste a URL.
- A small `.md` note is created in that folder; nothing is copied into the vault.
- A loopback-only HTTP server with `Range` support streams local files (token-protected, folder allow-list).
- Configurable external player (Haruna by default, plus mpv/VLC/SMPlayer/system or any custom command with `{file}`/`{time}` arguments) and multiple editable note templates with a per-lecture picker; dates fill in automatically, including the Umm al-Qura Hijri date.
- Media Extended is the default player (`embedMode: media-extended`); created notes reuse the current tab unless “Open the note in a new tab” is enabled.
- Accounts: a curated site list opens each platform’s own page in an Obsidian window, so the sign-in lives in the vault session that Media Extended shares. No credentials are stored, nothing is downloaded or scraped, and no automated requests are sent.
- Media Extended v4 integration: `obsidian://mx-open` links and an “Open in Media Extended” button.
- Supported sites: YouTube/Vimeo/Coursera/nicovideo pages play in-app through Media Extended; known non-embeddable sites (Udemy, edX, Khan Academy, Twitch, Almentor, …) are written as a link with a clear notice instead of a dead player.
- Desktop only. Notes store the original path/URL, so changing the port or token never breaks them.
