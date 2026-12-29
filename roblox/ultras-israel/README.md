# אולטראס ישראל

משחק רובלוקס: אצטדיון עם שישה יציעים, ציוד עידוד, משחקי כדורגל, ורחובות מסביב עם צעדות ורחבת מכות.

## איך פותחים
1. מורידים את `UltrasIsrael.rbxlx`.
2. ב-Roblox Studio: **File → Open from File** ובוחרים את הקובץ.
3. לוחצים **Play** (F5).
4. לפרסום: **File → Publish to Roblox**. שמירת הנקודות עובדת רק אחרי הפרסום.

## מה קל לשנות
הכול בקובץ `src/shared/Config.luau` (ב-Studio: `ReplicatedStorage/Shared/Config`): שמות, צבעים, שירים, באנרים, סאונדים וזמנים.

- **הקלטה של שיר:** מוסיפים לשיר `SoundId = "rbxassetid://מספר"`.
- **סאונדים:** מחליפים ב-`Config.Sounds`.
- צבעי היציעים עצמם ומידות האצטדיון נקבעים בזמן בניית המפה. אחרי שינוי שלהם מריצים `build/build.sh`, או צובעים ידנית ב-Studio.

## לפני פרסום
יש במשחק מכות קומיות (בלי דם, ורק למי שבחר להיכנס). בשאלון **Maturity & Compliance** של רובלוקס צריך לסמן שיש אלימות קלה.
כדי להוריד את המכות: מוחקים את השורה של "מכות" ברשימת הכפתורים ב-`src/client/Ui.luau` ואת `actions.Fight` ב-`src/server/Main.server.luau`.

## בנייה מחדש (למפתחים)
`build/build.sh` דורש [Rojo](https://github.com/rojo-rbx/rojo) ו-[Lune](https://github.com/lune-org/lune).
הבנייה דורסת את `UltrasIsrael.rbxlx`, כולל שינויים שנעשו בו ב-Studio.
