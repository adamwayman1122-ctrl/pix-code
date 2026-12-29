Config = {}

-- 'auto' | 'esx' | 'qb' | 'qbx' | 'standalone'
Config.Framework = 'auto'

-- עבודות שיכולות לחסן. ב-standalone משתמשים בהרשאת ACE במקום (ראה README)
Config.Jobs = { ambulance = true, mda = true }
Config.RequireDuty = true            -- רק QBCore / Qbox
Config.AcePermission = 'mda.vaccines' -- עובד בכל framework, גם בלי העבודה

Config.PanelCommand = 'vaccine'      -- תיק החיסונים של צוות מד"א
Config.CardCommand = 'vaccinecard'   -- פנקס חיסונים לכל שחקן

Config.Distance = 2.0                -- מרחק מקסימלי מהמטופל כדי לבקש חיסון (מטרים)
Config.TreatDistance = 4.0           -- מרחק מקסימלי בזמן הטיפול על המיטה
Config.TreatTimeout = 120            -- אחרי כמה שניות טיפול שלא הסתיים מתבטל

-- המיטה הפנויה הקרובה למטופל. אם אין, נפתחת מיטה ניידת ונעלמת בסוף
Config.BedRadius = 6.0
Config.PortableBed = 'v_med_bed1'
-- heading = סיבוב השוכב ביחס למיטה (אם הראש בצד הלא נכון: 0.0 במקום 180.0)
-- z = תיקון גובה (אם שוקע במיטה או מרחף)
Config.Beds = {
    { model = 'v_med_bed1',       heading = 180.0, z = 0.0 },
    { model = 'v_med_bed2',       heading = 180.0, z = 0.0 },
    { model = 'v_med_emptybed',   heading = 180.0, z = 0.0 },
    { model = 'v_med_cor_emblmtable', heading = 180.0, z = 0.0 },
}

-- שלבי הטיפול לפי הסדר. time = כמה זמן מחזיקים E (מילישניות)
-- אפשר לשנות שמות וזמנים. אל תשנה id או סדר
Config.Steps = {
    { id = 'clean',   label = 'חיטוי הזרוע',  time = 3000 },
    { id = 'insert',  label = 'הכנסת המחט',   time = 1500 },
    { id = 'inject',  label = 'הזרקת החיסון', time = 3500 },
    { id = 'plaster', label = 'הדבקת פלסטר',  time = 2000 },
}

Config.ConsentTime = 20              -- כמה שניות יש למטופל לאשר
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
