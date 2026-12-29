Config = {}

-- 'auto' מזהה לבד. אפשר לקבע: 'esx' | 'qb' | 'qbox' | 'standalone'
Config.Framework = 'auto'

-- העבודה של הרבנות בפריימוורק. ב-standalone משתמשים בהרשאות ACE (ראו README).
Config.Job = 'rabbanut'
Config.ChiefGrade = 3            -- מהדרגה הזאת ומעלה: רב ראשי (קופה, ביטול תעודות, מצב שבת)
Config.StaffCommand = 'rabbanut' -- פותח את הטאבלט לעובדי הרבנות מכל מקום
Config.PosCommand = 'rabbapos'   -- מדפיס את המיקום שלך, כדי למלא את הקואורדינטות כאן

Config.Account = 'bank'          -- מאיפה יורד הכסף
Config.InteractDistance = 2.0

-- ===== מקומות =====
-- אלה מיקומי ברירת מחדל בלבד. עמדו במקום הרצוי, הריצו /rabbapos והדביקו.
-- blip.name באנגלית בכוונה: הפונט של GTA לא מציג עברית.
Config.Office    = { coords = vector3(-544.9, -204.5, 38.2), blip = { sprite = 419, color = 3, name = 'Rabbanut' } }
Config.Synagogue = { coords = vector3(195.2, -933.8, 30.7), radius = 15.0, blip = { sprite = 305, color = 3, name = 'Beit Knesset' } }
Config.Mikveh    = { coords = vector3(215.8, -920.0, 30.7), blip = { sprite = 389, color = 3, name = 'Mikveh' } }

-- dairy = true: מסעדה חלבית, לא צריכה בשר חתום.
-- job = העבודה שרשאית לבקש תעודה למסעדה. בלי job: כל אחד יכול.
Config.Slaughter = { coords = vector3(961.0, -2185.0, 30.5), job = 'shochet', blip = { sprite = 273, color = 1, name = 'Kosher slaughterhouse' } }
Config.Cemetery  = { coords = vector3(-1682.0, -291.0, 51.8), radius = 60.0, blip = { sprite = 310, color = 4, name = 'Cemetery' } }

Config.Restaurants = {
    { id = 'burgershot',  label = 'בורגר שוט',     coords = vector3(-1193.5, -892.4, 14.0), job = 'burgershot' },
    { id = 'pizzathis',   label = 'פיצה דיס',      coords = vector3(794.2, -758.0, 26.8),   job = 'pizzathis', dairy = true },
    { id = 'beanmachine', label = 'בין משין קפה',  coords = vector3(-628.9, 239.2, 81.9),   job = 'beanmachine', dairy = true },
    { id = 'upnatom',     label = "אפ-אן-אטום",    coords = vector3(88.9, 285.6, 110.2),    job = nil },
}

-- ===== כשרות =====
Config.CertificateDays = 14      -- ימים אמיתיים עד שהתעודה פגה
Config.InspectionPay = 750       -- תשלום למשגיח על בדיקה, מתוך קופת הרבנות
Config.Levels = {
    kosher   = { label = 'כשר',         fee = 2500 },
    mehadrin = { label = 'כשר למהדרין', fee = 6000 }, -- דורש שכל הסעיפים יעברו
}
-- critical = בלי הסעיף הזה אי אפשר לתת תעודה בכלל
Config.Checklist = {
    { id = 'separation', label = 'הפרדה בין בשר לחלב',               critical = true },
    { id = 'meat',       label = 'לבשר יש חותמת שחיטה כשרה',         critical = true },
    { id = 'forbidden',  label = 'אין חזיר, שרימפס או מאכל אסור',     critical = true },
    { id = 'shabbat',    label = 'המקום סגור בשבת ובחג',             critical = true },
    { id = 'insects',    label = 'ירקות עלים נבדקו מחרקים',          critical = false },
    { id = 'utensils',   label = 'כלים מסומנים וכיורים נפרדים',      critical = false },
    { id = 'fire',       label = 'המשגיח מדליק את האש (בישול ישראל)', critical = false },
    { id = 'tithes',     label = 'הופרשו תרומות ומעשרות וחלה',       critical = false },
}

-- ===== בית כנסת =====
-- ב-GTA אין כיפה מובנית. drawable/texture הם מספרי הכובע (prop 0) בחבילת הבגדים של השרת.
Config.Kippot = {
    { id = 'black',   label = 'קטיפה שחורה', color = '#1b1b22', male = { 2, 0 }, female = { 5, 0 } },
    { id = 'white',   label = 'לבנה',        color = '#f1efe6', male = { 2, 1 }, female = { 5, 1 } },
    { id = 'knitted', label = 'סרוגה כחולה', color = '#2f62a8', male = { 2, 2 }, female = { 5, 2 } },
    { id = 'breslov', label = 'נ נח נחמ',    color = '#e9e4d4', male = { 2, 3 }, female = { 5, 3 } },
}
Config.RequireKippah = true      -- דמות גבר צריכה כיפה לתפילה ולתפילין
Config.MinyanSize = 10           -- בשרת קטן כדאי להוריד
Config.PrayerSeconds = 30
Config.PrayerCooldown = 600
Config.PrayerHeal = 10           -- חיים שמקבלים בסוף תפילה
Config.MinyanHeal = 40           -- ובמניין
Config.PrayerScenario = 'WORLD_HUMAN_STAND_IMPATIENT'
Config.TefillinSeconds = 12
Config.MaxDonation = 100000

-- ===== מקווה =====
Config.MikvehFee = 150
Config.MikvehSeconds = 8
Config.MikvehCooldown = 900

-- ===== חתונות =====
Config.WeddingFee = 5000         -- יורד מהראשון מבני הזוג
Config.DivorceFee = 8000
Config.ConsentSeconds = 60

-- ===== שבת =====
-- לפי שעון אמיתי. wday: 1 = ראשון ... 6 = שישי, 7 = שבת
Config.Shabbat = {
    auto = true,
    utcOffset = 2,               -- ישראל: 2 בחורף, 3 בקיץ
    startDay = 6, startHour = 17,
    endDay = 7,   endHour = 18,
    blocksMoney = true,          -- בשבת אין תשלומים, תפילין, בדיקות וחתונות
}

-- ===== קנסות והפרות =====
Config.MaxFine = 10000
Config.ShabbatWarnings = 1       -- כמה אזהרות לפני שמכירה בשבת מבטלת את התעודה

-- ===== שוחט ובשר =====
Config.RequireStampedMeat = true -- מסעדה בשרית בלי בשר חתום לא תקבל תעודה
Config.Meat = {
    seconds = 15, batch = 5,     -- משך שחיטה, וכמה נתחים יוצאים
    stampSeconds = 8,
    treifChance = 10,            -- אחוז הנתחים שנפסלים בבדיקה
    carry = 30,                  -- כמה אפשר לסחוב
    price = 120,                 -- תשלום לשוחט על נתח
    stockMax = 100, perDay = 25, -- מלאי מרבי במסעדה, וכמה יורד ממנו ביום אמיתי
}

-- ===== בשר וחלב =====
Config.MeatWaitMinutes = 30
-- פריטים של ox_inventory שמזוהים לבד. בלי ox_inventory: exports.pix_rabbanut:Ate(src, 'meat')
Config.Food = { burger = 'meat', steak = 'meat', pizza = 'dairy', milk = 'dairy', icecream = 'dairy' }

-- ===== חגים =====
Config.HolidayHeal = 40
Config.ChametzPieces = 10
Config.ChametzRadius = 25.0      -- סביב בית הכנסת
Config.ChametzReward = 1000

-- ===== דוכן תפילין =====
Config.StandCommand = 'duchan'
Config.StandProp = 'prop_table_03'

-- ===== בית דין =====
Config.DayanGrade = 2            -- מהדרגה הזאת אפשר לפסוק
Config.CaseFee = 500
Config.MaxClaim = 250000

-- ===== חברה קדישא =====
Config.MaxGraves = 60
Config.GraveProp = 'prop_gravestones_01a'

-- ===== חתונה =====
Config.ChuppahProp = 'prop_gazebo_02'
Config.RingItem = nil            -- שם פריט טבעת שקיים בשרת, או nil

-- ===== ברסלב: רכב נ נח, רמקול, שירים וריקודים =====
Config.Breslov = {
    coords = vector3(185.0, -945.0, 30.1),
    blip = { sprite = 136, color = 5, name = 'Breslov' },
    command = 'nanach', key = 'F7',      -- פותח שלט שירים וריקודים
    danceCommand = 'rikud',
    vans = {
        { model = 'speedo', label = 'טנדר נ נח' },
        { model = 'youga',  label = 'ואן נ נח ישן' },
    },
    maxVans = 6,
    range = 45.0,                        -- מרחק שמיעה
    volume = 0.6,
    -- שלושת הניגונים הראשונים מקוריים ומנוגנים בקוד. שירים אמיתיים: לשים קובץ ב-html/songs ולהוסיף שורה
    songs = {
        { label = 'ניגון שמחה',   tune = 'simcha' },
        { label = 'ניגון ריקוד',  tune = 'rikud' },
        { label = 'ניגון דבקות',  tune = 'dvekut' },
        -- { label = 'שם השיר', file = 'song1.mp3' },
    },
    speakerProp = 'prop_speaker_06',
    -- מיקום העיצוב על הרכב, במטרים מעבר לדופן. אם המדבקה שוקעת או מרחפת, משנים כאן
    design = { side = 0.0, back = 0.02, sideLength = 2.6, sideHeight = 1.1, sideCenter = -0.6 },
    danceSeconds = 30, danceCooldown = 600,
    danceHeal = 15, danceHealPerFriend = 5,  -- כמה שיותר רוקדים יחד, יותר חיים
    aloneSeconds = 20, aloneDistance = 30.0, -- התבודדות: בלי אף שחקן קרוב
}
