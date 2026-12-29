# pix_rabbanut: מערכת רבנות ל-FiveM

עובד עם ESX, QBCore, Qbox ו-standalone (זיהוי אוטומטי). בלי ox_lib ובלי SQL למערכת עצמה: הנתונים נשמרים ב-KVP של השרת.

## מה יש

| מקום | מה עושים |
|---|---|
| משרד הרבנות | בקשת תעודת כשרות (כשר / למהדרין), שאלה לרב, מצב משפחתי |
| מסעדות | צפייה בתעודה, דיווח בעילום שם, בדיקת משגיח וביטול תעודה |
| בית הכנסת | לקיחת כיפה, תפילה במניין, תפילין, צדקה, חתונות וגט |
| מקווה | טבילה בתשלום: מרפאת ומנקה את הדמות |
| טאבלט `/rabbanut` | בקשות, תעודות, דיווחים, שאלות, חתונות; לרב ראשי גם קופה, יומן ומצב שבת |

שבת נכנסת ויוצאת לפי שעון אמיתי. בזמן שבת אין תשלומים, בדיקות, תפילין וחתונות.

## התקנה

1. להעתיק את `pix_rabbanut` לתיקיית `resources`.
2. להוסיף את העבודה: `install/esx.sql`, `install/qbcore-job.lua` או `install/qbox-job.lua`.
3. ב-`server.cfg`, אחרי הפריימוורק: `ensure pix_rabbanut`. **חובה OneSync** (`set onesync on`), כי השרת בודק מרחקים.
4. ב-standalone, במקום עבודה:
   ```
   add_ace group.rabbi rabbanut.rabbi allow
   add_ace group.chiefrabbi rabbanut.chief allow
   add_principal identifier.license:XXXX group.chiefrabbi
   ```
   ב-standalone אין כסף, אז הכול חינם וקופת הצדקה מוסתרת.

## חובה להתאים ב-`config.lua`

- **מיקומים**: ברירות המחדל לא נבדקו בתוך המשחק. עומדים במקום, מריצים `/rabbapos` ומעתיקים.
- **כיפות**: ב-GTA אין כיפה. צריך חבילת בגדים עם כיפה, ולעדכן ב-`Config.Kippot` את מספרי הכובע. עד אז יופיע כובע אחר.
- **מסעדות**: שם העבודה (`job`) של כל מסעדה בשרת שלך.
- **מניין**: `Config.MinyanSize` הוא 10. בשרת קטן כדאי להוריד.
- **שעון**: `utcOffset` הוא 2 לחורף ו-3 לקיץ.

## חיבור לסקריפטים אחרים (צד שרת)

```lua
local kosher, level = exports.pix_rabbanut:IsKosher('burgershot') -- true, 'mehadrin'
local shabbat = exports.pix_rabbanut:IsShabbat()                  -- למשל כדי לסגור חנות
local spouseId, spouseName = exports.pix_rabbanut:GetSpouse(source)

AddEventHandler('pix_rabbanut:prayed', function(src, minyan) end) -- למשל הורדת סטרס
```

בצד הלקוח: `GlobalState.pixShabbat`, `GlobalState.pixKosher['burgershot']`.

## בדיקות

- `lua5.4 tests/run.lua` בודק את צד השרת מול חיקוי של QBCore.
- `tests/demo.html` מציג את כל המסכים בדפדפן עם נתוני דוגמה.
