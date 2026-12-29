-- לוח שנה עברי. היום מתחלף בערב, בשעה Config.Shabbat.startHour
Calendar = {}

local EPOCH = -1373427
local function leap(y) return (7 * y + 1) % 19 < 7 end

local function elapsed(y)
    local months = (235 * y - 234) // 19
    local parts = 12084 + 13753 * months
    local day = 29 * months + parts // 25920
    return (3 * (day + 1)) % 7 < 3 and day + 1 or day
end

local function newYear(y)
    local a, b, c = elapsed(y - 1), elapsed(y), elapsed(y + 1)
    return EPOCH + b + (c - b == 356 and 2 or b - a == 382 and 1 or 0)
end

-- rd = מספר היום הרציף. מחזיר שנה, שם חודש, יום בחודש
function Calendar.hebrew(rd)
    local y = (rd - EPOCH) * 100 // 36525
    while newYear(y + 1) <= rd do y = y + 1 end
    while newYear(y) > rd do y = y - 1 end
    local start = newYear(y)
    local len = (newYear(y + 1) - start) % 10
    local months = { { 'תשרי', 30 }, { 'חשוון', len == 5 and 30 or 29 }, { 'כסלו', len == 3 and 29 or 30 }, { 'טבת', 29 }, { 'שבט', 30 } }
    if leap(y) then months[#months + 1] = { "אדר א'", 30 } end
    for _, m in ipairs({ { 'אדר', 29 }, { 'ניסן', 30 }, { 'אייר', 29 }, { 'סיוון', 30 }, { 'תמוז', 29 }, { 'אב', 30 }, { 'אלול', 29 } }) do months[#months + 1] = m end
    local day = rd - start + 1
    for _, m in ipairs(months) do
        if day <= m[2] then return y, m[1], day end
        day = day - m[2]
    end
end

-- id, שם, חודש, יום ראשון, אורך, ובאילו מהימים יש איסור מלאכה
local HOLIDAYS = {
    { 'rosh', 'ראש השנה', 'תשרי', 1, 2, { true, true } }, { 'kippur', 'יום כיפור', 'תשרי', 10, 1, { true } },
    { 'sukkot', 'סוכות', 'תשרי', 15, 7, { true } }, { 'simchat', 'שמחת תורה', 'תשרי', 22, 1, { true } },
    { 'hanukkah', 'חנוכה', 'כסלו', 25, 8, {} }, { 'purim', 'פורים', 'אדר', 14, 1, {} },
    { 'chametz', 'ערב פסח', 'ניסן', 14, 1, {} }, { 'pesach', 'פסח', 'ניסן', 15, 7, { true, [7] = true } },
    { 'shavuot', 'שבועות', 'סיוון', 6, 1, { true } },
}

function Calendar.holidayOn(rd)
    for _, h in ipairs(HOLIDAYS) do
        for k = 0, h[5] - 1 do
            local _, month, day = Calendar.hebrew(rd - k)
            if month == h[3] and day == h[4] then return { id = h[1], name = h[2], day = k + 1, rest = h[6][k + 1] == true } end
        end
    end
end

function Calendar.byId(id)
    for _, h in ipairs(HOLIDAYS) do
        if h[1] == id then return { id = id, name = h[2], day = h[5], rest = false } end
    end
end

local function utcOffset() return Store.db.settings.utcOffset or Config.Shabbat.utcOffset end

local function civil(now)
    local t = now + utcOffset() * 3600
    return t // 86400 + 719163, t % 86400 // 3600
end

-- מספר היום העברי הנוכחי. משמש גם להגבלות של "פעם ביום"
function Calendar.today(now)
    local rd, hour = civil(now or os.time())
    return hour >= Config.Shabbat.startHour and rd + 1 or rd
end

-- האם עכשיו יום טוב, מהערב שלפני ועד צאת החג
function Calendar.yomTov(now)
    local rd, hour = civil(now)
    local h = hour < Config.Shabbat.endHour and Calendar.holidayOn(rd)
    if h and h.rest then return h end
    h = hour >= Config.Shabbat.startHour and Calendar.holidayOn(rd + 1)
    return h and h.rest and h or nil
end

function Calendar.isShabbat(now)
    local s = Config.Shabbat
    local rd, hour = civil(now)
    local cur = rd % 7 * 24 + hour -- rd % 7: ראשון = 0
    local from, to = (s.startDay - 1) * 24 + s.startHour, (s.endDay - 1) * 24 + s.endHour
    if from <= to then return cur >= from and cur < to end
    return cur >= from or cur < to
end

-- החג הנוכחי, כולל בחירה ידנית של הרב הראשי
function Calendar.current()
    local mode = Store.db.holidayMode
    if mode == 'none' then return nil end
    if mode ~= 'auto' then return Calendar.byId(mode) end
    return Calendar.holidayOn(Calendar.today())
end

function Calendar.text()
    local _, month, day = Calendar.hebrew(Calendar.today())
    local tens, ones = { 'י', 'כ', 'ל' }, { 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט' }
    local s = day == 15 and 'ט"ו' or day == 16 and 'ט"ז'
    if not s then
        local t, o = tens[day // 10] or '', ones[day % 10] or ''
        s = (t ~= '' and o ~= '') and t .. '"' .. o or t .. o .. "'"
    end
    return s .. ' ב' .. month
end
