# pix_rabbanut: מערכת רבנות ל-FiveM

עובד עם ESX, QBCore, Qbox ו-standalone (זיהוי אוטומטי). בלי ox_lib ובלי SQL למערכת עצמה: הנתונים נשמרים ב-KVP של השרת.

## מה יש

| מקום | מה עושים |
|---|---|
| משרד הרבנות | תעודות כשרות, תשלום קנסות, שאלה לרב, כתובה, תביעה בבית דין, תזכורות בשר וחלב |
| מסעדות | צפייה בתעודה, דיווח בעילום שם; משגיח: בדיקה, קנס, אזהרת שבת וביטול; שוחט: אספקת בשר |
| בית הכנסת | כיפה, תפילה במניין, תפילין, צדקה, חתונות, עלייה לתורה, בר מצווה ופעילויות חג |
| מקווה | טבילה בתשלום: מרפאת ומנקה את הדמות |
| בית המטבחיים | עבודת שוחט: שחיטה, בדיקה והחתמה |
| בית העלמין | לוויות, מצבות וקדיש |
| רחוב | `/duchan` פותח דוכן תפילין שצובר נקודות |
| מרכז ברסלב | רכב נ נח מעוצב, רמקול, שירים, ריקודים, חלוקת ספרים והתבודדות |
| טאבלט `/rabbanut` | כל הטיפול של הצוות; לרב ראשי גם קופה, יומן, ניהול מיקומים, חגים ומצב שבת |

חגים לפי הלוח העברי, או בבחירה ידנית של הרב הראשי: נרות בחנוכה, משלוח מנות בפורים, בדיקת חמץ בערב פסח ושופר בראש השנה. בימי חג שאסורים במלאכה חלים אותם כללים כמו בשבת.

שבת נכנסת ויוצאת לפי שעון אמיתי. בזמן שבת אין תשלומים, בדיקות, תפילין וחתונות.

## התקנה

1. להעתיק את `pix_rabbanut` לתיקיית `resources`.
2. להוסיף את העבודה: `install/esx.sql`, `install/qbcore-job.lua` או `install/qbox-job.lua`.
3. ב-`server.cfg`, אחרי הפריימוורק: `ensure pix_rabbanut`. **חובה OneSync** (`set onesync on`), כי השרת בודק מרחקים.
4. ב-standalone, במקום עבודה:
   ```
   add_ace group.rabbi rabbanut.rabbi allow
   add_ace group.shochet rabbanut.shochet allow
   add_ace group.chiefrabbi rabbanut.chief allow
   add_principal identifier.license:XXXX group.chiefrabbi
   ```
   ב-standalone אין כסף, אז הכול חינם וקופת הצדקה מוסתרת.

5. לוגים לדיסקורד (לא חובה), ב-`server.cfg` לפני ה-`ensure`. חשוב `set` ולא `setr`:
   ```
   set rabbanut_webhook "https://discord.com/api/webhooks/..."
   ```

## ברסלב: רכב, רמקול ושירים

- לוקחים כיפה, ואז רכב במרכז ברסלב. **F7** או `/nanach` פותח שלט: שירים, רמקול נייד, ריקוד (גם על גג הרכב בזמן נסיעה), חלוקת ספרים והתבודדות. `/rikud` מתחיל לרקוד, X מפסיק.
- המוזיקה נשמעת לכולם לפי מרחק, ובאותו רגע בשיר. כל שחקן יכול להשתיק אצלו. בשבת ובחג היא נעצרת.
- יש שלושה ניגונים מקוריים. **שירים אמיתיים:** שמים mp3 או ogg ב-`html/songs`, מוסיפים שורה ב-`Config.Breslov.songs` ומפעילים מחדש את ה-resource. צריך רשות להשמיע אותם. קישורי יוטיוב לא נתמכים.
- העיצוב הוא התמונות ב-`html/img`, ואפשר להחליף אותן. הן מצוירות על רכב רגיל של GTA. אם מדבקה שוקעת או מרחפת, מכוונים ב-`Config.Breslov.design`.
- לסקריפטים אחרים: `AddEventHandler('pix_rabbanut:danced', function(src, friends) end)`.

## שדרוג מגרסה 1

להחליף את התיקייה ולהוסיף את העבודה `shochet` מתיקיית `install`. הנתונים נשמרים. שימו לב: מסעדה בשרית צריכה עכשיו בשר חתום כדי לקבל תעודה. לביטול: `Config.RequireStampedMeat = false`.

## חובה להתאים ב-`config.lua`

- **מיקומים**: ברירות המחדל לא נבדקו בתוך המשחק. עומדים במקום, נכנסים בטאבלט ל"ניהול" ולוחצים על המקום. אפשר גם להעתיק מ-`/rabbapos` לקובץ. שינוי מהטאבלט גובר על הקובץ.
- **כיפות**: ב-GTA אין כיפה. צריך חבילת בגדים עם כיפה, ולעדכן ב-`Config.Kippot` את מספרי הכובע. עד אז יופיע כובע אחר.
- **מסעדות**: שם העבודה (`job`) של כל מסעדה בשרת שלך.
- **מניין**: `Config.MinyanSize` הוא 10. בשרת קטן כדאי להוריד.
- **שעון**: `utcOffset` הוא 2 לחורף ו-3 לקיץ. גם המניין וגם השעון ניתנים לשינוי מהטאבלט.
- **עצמים**: המצבה, הדוכן והחופה הם דגמים קיימים של GTA (`GraveProp`, `StandProp`, `ChuppahProp`). אם דגם לא קיים בגרסה שלכם, פשוט לא יופיע כלום.

## חיבור לסקריפטים אחרים (צד שרת)

```lua
local kosher, level = exports.pix_rabbanut:IsKosher('burgershot') -- true, 'mehadrin'
local shabbat = exports.pix_rabbanut:IsShabbat()                  -- נכון גם ביום טוב. למשל כדי לסגור חנות
local spouseId, spouseName = exports.pix_rabbanut:GetSpouse(source)

exports.pix_rabbanut:ReportSale('burgershot')           -- בכל מכירה: בשבת נרשמת הפרה לבד
exports.pix_rabbanut:UseMeat('burgershot', 1)           -- מוריד נתח מהמלאי, false אם אין
exports.pix_rabbanut:GetMeatStock('burgershot')
exports.pix_rabbanut:Ate(source, 'meat')                -- או 'dairy'. false אם צריך עוד להמתין

AddEventHandler('pix_rabbanut:prayed', function(src, minyan) end) -- למשל הורדת סטרס
```

עם `ox_inventory` זיהוי האוכל אוטומטי לפי `Config.Food`. בלעדיו סקריפט האוכל צריך לקרוא ל-`Ate`.

מזהה מסעדה שנוספה מהמשחק (`r12` וכדומה) נמצא ב-`GlobalState.pixPlaces.restaurants`.

בצד הלקוח: `GlobalState.pixShabbat`, `GlobalState.pixHoliday`, `GlobalState.pixKosher['burgershot']`.

## בדיקות

- `lua5.4 tests/run.lua` בודק את צד השרת מול חיקוי של QBCore.
- `tests/demo.html` מציג את כל המסכים בדפדפן עם נתוני דוגמה.
