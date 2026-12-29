Config = {}

-- השם שמופיע על השלט ובתפריט
Config.Name = 'פלאפל הזהב'
Config.Slogan = 'כדורים חמים, צ׳יפס פריך'
Config.BlipName = 'Falafel' -- הפונט של המפה ב-GTA לא תומך בעברית

-- מיקום התחלתי (רחבה בשדה התעופה). במשחק אפשר להזיז עם /falafelplace והמיקום נשמר.
Config.Location = { x = -1270.0, y = -3380.0, z = 13.94, h = 330.0 }

-- 'auto' מזהה לבד. אפשר גם: 'esx' / 'qb' / 'qbox' / 'standalone' (בלי כסף, הכול חינם)
Config.Framework = 'auto'

-- false = כל שחקן יכול להיכנס למשמרת. true = רק מי שיש לו את העבודה JobName
Config.RequireJob = false
Config.JobName = 'falafel'

-- החלק ממחיר ההזמנה שהעובד שהרכיב את המנה מקבל (במזומן)
Config.WorkerShare = 0.6

-- כשאין אף עובד במשמרת, טבח NPC מכין הזמנה אחרי כמה שניות
Config.NpcCook = true
Config.NpcCookSeconds = 20

Config.MaxOrdersPerPlayer = 2
Config.OrderExpireMinutes = 30

-- balls = כמה כדורים יורדים מהמלאי
Config.Bases = {
    { id = 'half',  label = 'חצי מנה', price = 15, balls = 4,  hunger = 30 },
    { id = 'pita',  label = 'מנה בפיתה', price = 25, balls = 6,  hunger = 50 },
    { id = 'laffa', label = 'מנה בלאפה', price = 35, balls = 8,  hunger = 70 },
    { id = 'plate', label = 'צלחת פלאפל', price = 45, balls = 10, hunger = 90 },
}

-- chips = כמה מנות צ׳יפס יורדות מהמלאי
Config.Extras = {
    { id = 'chips',   label = 'צ׳יפס בפנים', price = 3, chips = 1, default = true },
    { id = 'hummus',  label = 'חומוס', price = 0, default = true },
    { id = 'tahini',  label = 'טחינה', price = 0, default = true },
    { id = 'salad',   label = 'סלט ירקות', price = 0, default = true },
    { id = 'cabbage', label = 'כרוב סגול', price = 0 },
    { id = 'pickles', label = 'חמוצים', price = 0 },
    { id = 'amba',    label = 'עמבה', price = 0 },
    { id = 'harif',   label = 'חריף', price = 0 },
}

Config.Sides = {
    { id = 'sidechips', label = 'צ׳יפס בצד', price = 12, chips = 1, hunger = 15 },
    { id = 'drink',     label = 'שתייה קרה', price = 8, thirst = 50 },
}

-- תחנות המטבח.
-- press: לוחצים E כמה פעמים. fry: מוציאים מהשמן בזמן הנכון (from עד to, כחלק מהזמן הכולל)
Config.Stations = {
    mash      = { kind = 'press', presses = 8, gives = 'rawBalls', amount = 8, text = 'לגלגל כדורי פלאפל' },
    fryballs  = { kind = 'fry', seconds = 14, from = 0.60, to = 0.85, takes = 'rawBalls', gives = 'balls', amount = 8, text = 'לטגן פלאפל' },
    cut       = { kind = 'press', presses = 6, gives = 'rawChips', amount = 4, text = 'לחתוך תפוחי אדמה' },
    frychips  = { kind = 'fry', seconds = 12, from = 0.60, to = 0.85, takes = 'rawChips', gives = 'chips', amount = 4, text = 'לטגן צ׳יפס' },
}
Config.PressCooldown = 600 -- אלפיות שנייה בין לחיצה ללחיצה
Config.MaxStock = 60
Config.StartStock = { rawBalls = 0, balls = 0, rawChips = 0, chips = 0 }

-- מודלים. אפשר להחליף לכל prop אחר, הגבהים מחושבים לבד לפי גודל המודל.
Config.Models = {
    counter = 'v_ret_fh_kitchtable',
    worktable = 'v_ret_fh_kitchtable',
    fryer = 'prop_chip_fryer',
    table = 'prop_table_03',
    chair = 'prop_table_03_chr',
    parasol = 'prop_parasol_01',
    npc = 's_m_m_linecook',
}

-- גובה הכדורים בזמן הטיגון ביחס לראש המטגנת. אם הם מרחפים, להוריד (למשל -0.1)
Config.OilHeight = 0.02

-- שולחנות ישיבה: x ימינה/שמאלה, y מרחק מהדלפק (מינוס = לכיוון הלקוחות). 4 כיסאות לכל שולחן.
Config.Tables = {
    { x = -4.5, y = -5.0 }, { x = 0.0, y = -5.0 }, { x = 4.5, y = -5.0 },
    { x = -4.5, y = -9.0 }, { x = 0.0, y = -9.0 }, { x = 4.5, y = -9.0 },
}
