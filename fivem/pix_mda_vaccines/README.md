<div dir="rtl">

# מערכת חיסונים של מד"א ל-FiveM

עובד עם ESX, QBCore, Qbox או בלי framework. לא צריך SQL. צריך OneSync פעיל בשרת.

## התקנה

1. העתק את התיקייה `pix_mda_vaccines` אל `resources`. אל תשנה את השם שלה.
2. הוסף ל-`server.cfg`, אחרי ה-framework:

```cfg
ensure pix_mda_vaccines
```

3. בלי framework, או כדי לתת גישה גם בלי העבודה:

```cfg
add_ace group.admin mda.vaccines allow
```

## שימוש

| פקודה | מי | מה |
|---|---|---|
| `/vaccine` | צוות מד"א | פאנל עם המטופלים שלידך |
| `/vaccinecard` | כולם | פנקס החיסונים שלי, אפשר להציג לשחקן הקרוב |

המטופל מאשר עם `Y` או מסרב עם `X`. אם מתרחקים באמצע, החיסון מתבטל ואין חיוב.

חיסונים, מחירים, מנות, תוקף ועבודות משנים ב-`config.lua`. אל תשנה `id` של חיסון שכבר ניתן, כי הרישומים שמורים לפיו.

## חיבור לסקריפטים אחרים (צד שרת)

```lua
if exports.pix_mda_vaccines:IsVaccinated(source, 'flu') then ... end

AddEventHandler('pix_mda_vaccines:vaccinated', function(patient, vaccineId, status, medic) end)
```

הרישומים נשמרים במסד המקומי של השרת (KVP) לפי דמות, ונשארים אחרי ריסטארט.

</div>
