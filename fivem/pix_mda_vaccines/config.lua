Config = {}

-- 'auto' | 'esx' | 'qb' | 'qbx' | 'standalone'
Config.Framework = 'auto'

-- עבודות שיכולות לחסן. ב-standalone משתמשים בהרשאת ACE במקום (ראה README)
Config.Jobs = { ambulance = true, mda = true }
Config.RequireDuty = true            -- רק QBCore / Qbox
Config.AcePermission = 'mda.vaccines' -- עובד בכל framework, גם בלי העבודה

Config.PanelCommand = 'vaccine'      -- תיק החיסונים של צוות מד"א
Config.CardCommand = 'vaccinecard'   -- פנקס חיסונים לכל שחקן

Config.Distance = 2.0                -- מרחק מקסימלי מהמטופל (מטרים)
Config.InjectTime = 6000             -- משך ההזרקה כולל ההתקרבות (מילישניות, לפחות 4000)
Config.ConsentTime = 20              -- כמה שניות יש למטופל לאשר
Config.AllowSelf = false             -- true = אפשר לחסן את עצמך (נוח לבדיקות)
Config.ChargePatient = true          -- חיוב המטופל מהבנק לפי המחיר

-- doses           = כמה מנות עד חיסון מלא
-- intervalMinutes = זמן אמיתי בין מנה למנה
-- validDays       = ימים אמיתיים עד שפג תוקף (0 = לתמיד). אחרי שפג, מנה אחת מחדשת
Config.Vaccines = {
    { id = 'flu',       label = 'שפעת',        description = 'חיסון עונתי',              doses = 1, intervalMinutes = 0,  validDays = 14, price = 250 },
    { id = 'covid',     label = 'קורונה',      description = 'שתי מנות להגנה מלאה',      doses = 2, intervalMinutes = 60, validDays = 30, price = 400 },
    { id = 'tetanus',   label = 'טטנוס',       description = 'אחרי פציעה או חתך',        doses = 1, intervalMinutes = 0,  validDays = 60, price = 300 },
    { id = 'hepatitis', label = 'צהבת B',      description = 'שלוש מנות, תקף לתמיד',     doses = 3, intervalMinutes = 60, validDays = 0,  price = 350 },
    { id = 'rabies',    label = 'כלבת',        description = 'אחרי נשיכה של בעל חיים',   doses = 2, intervalMinutes = 30, validDays = 30, price = 500 },
}
