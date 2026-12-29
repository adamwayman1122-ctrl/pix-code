local db = Store.db
local actions = {}       -- כל פעולה מהלקוח עוברת כאן ונבדקת בשרת
local onDuty = {}        -- [src] = true
local wearing = {}       -- [src] = kippah id
local cooldowns = {}     -- ['action:identifier'] = time
local consents = {}      -- [id] = { kind, a, b, rabbi, yes = {}, expires }
local prayer = nil       -- { members = { [src] = true } }
local shabbat = false

local shabbatName = nil   -- 'שבת' או שם החג
local lastHoliday = nil
local stateHooks = {}    -- קבצים אחרים מוסיפים כאן מידע למסך
local restaurants = Restaurants

-- ===== עזרים =====
local function notify(src, text, kind) TriggerClientEvent('pix_rabbanut:notify', src, text, kind or 'info') end

local function near(src, coords, radius)
    local ped = GetPlayerPed(src)
    if not ped or ped == 0 then return false end
    local p = GetEntityCoords(ped)
    local dx, dy, dz = p.x - coords.x, p.y - coords.y, p.z - coords.z
    return dx * dx + dy * dy + dz * dz <= radius * radius
end

-- מרווח קטן מעל המרחק של הלקוח בגלל עיכוב רשת
local REACH = Config.InteractDistance + 4.0

local function role(src)
    local job, grade = Bridge.job(src)
    local staff = job == Config.Job
    return staff, staff and grade >= Config.ChiefGrade
end

local function working(src) return (role(src)) and onDuty[src] == true end

local function int(v)
    if type(v) ~= 'number' or v ~= v or v < 0 or v > 1e9 then return nil end
    return math.floor(v)
end

local function text(v, max)
    if type(v) ~= 'string' then return nil end
    v = v:gsub('%c', ' '):match('^%s*(.-)%s*$')
    if v == '' or utf8.len(v) == nil or utf8.len(v) > max then return nil end
    return v
end

local function cooldown(name, id, seconds)
    local key, now = name .. ':' .. id, os.time()
    local left = (cooldowns[key] or 0) - now
    if left > 0 then return left end
    cooldowns[key] = now + seconds
    return nil
end

local function find(list, id)
    for i, v in ipairs(list) do if v.id == id then return v, i end end
end

local function trim(list, max) while #list > max do table.remove(list, 1) end end

local function moneyBlocked() return shabbat and Config.Shabbat.blocksMoney end

local SHABBAT_MSG = 'היום שבת או חג. נשמח לעזור אחרי צאת הכוכבים'
local FAR_MSG = 'צריך להיות במקום'
local STAFF_MSG = 'רק לעובדי רבנות במשמרת'
local MONEY_MSG = 'אין לך מספיק כסף בחשבון'

-- הסטטוס בפועל, כולל תעודה שפג תוקפה
local function certificate(id)
    local c = db.restaurants[id]
    if not c then return { status = 'none' } end
    if c.status == 'approved' and c.expiresAt <= os.time() then c.status = 'expired' end
    return c
end

local function publicCert(r)
    local c = certificate(r.id)
    return {
        id = r.id, label = r.label, status = c.status, level = c.level, certNo = c.certNo,
        inspector = c.inspector, issuedAt = c.issuedAt, expiresAt = c.expiresAt, notes = c.notes,
        requestedBy = c.requestedByName, dairy = r.dairy,
        valid = c.status == 'approved' or (c.status == 'pending' and c.previous ~= nil and c.previous.expiresAt > os.time()),
    }
end

local function syncCerts()
    local out = {}
    for id in pairs(restaurants) do out[id] = publicCert(restaurants[id]).valid end
    GlobalState.pixKosher = out
end

local function canManage(src, r)
    return not Bridge.hasMoney or r.job == nil or Bridge.job(src) == r.job
end

local function marriageOf(id)
    for i, m in ipairs(db.marriages) do
        if m.a == id or m.b == id then return m, i end
    end
end

local function commit(logText)
    if logText then Store.log(logText) end
    Store.save()
end

local function notifyStaff(msg)
    for src in pairs(onDuty) do notify(src, msg) end
end

-- ===== שבת =====
local function restName()
    if db.shabbatMode == 'off' then return nil end
    if db.shabbatMode == 'on' then return 'שבת' end
    if not Config.Shabbat.auto then return nil end
    if Calendar.isShabbat(os.time()) then return 'שבת' end
    local h = Calendar.yomTov(os.time())
    return h and h.name
end

local function refreshShabbat(silent)
    local name, before = restName(), shabbatName
    if name ~= before then
        shabbat, shabbatName = name ~= nil, name
        GlobalState.pixShabbat = shabbat
        if not silent then TriggerClientEvent('pix_rabbanut:shabbat', -1, shabbat, name or before) end
    end
    local holiday = Calendar.current()
    local id = holiday and holiday.id
    if id ~= lastHoliday then
        lastHoliday = id
        GlobalState.pixHoliday = id or false
        -- ביום טוב כבר הוצגה הודעת כניסת החג
        if holiday and not silent and not shabbat then
            TriggerClientEvent('pix_rabbanut:banner', -1, holiday.name, 'בבית הכנסת מחכה פעילות לחג')
        end
    end
end

-- ===== מידע למסך =====
function actions.state(src)
    local me = Bridge.id(src)
    local staff, chief = role(src)
    local work = working(src)
    local out = {
        ok = true, staff = staff, chief = chief, duty = work, shabbat = shabbat, shabbatName = shabbatName, minyan = Rab.minyan(), money = Bridge.hasMoney,
        name = Bridge.charName(src), kippah = wearing[src], restaurants = {}, myQuestions = {}, now = os.time(),
    }
    for _, r in ipairs(RestaurantList) do
        local c = publicCert(r)
        c.canRequest = canManage(src, r)
        out.restaurants[#out.restaurants + 1] = c
    end
    for _, q in ipairs(db.questions) do
        if q.by == me then
            out.myQuestions[#out.myQuestions + 1] = { id = q.id, text = q.text, answer = q.answer, rabbi = q.rabbi }
        end
    end
    local m = marriageOf(me)
    if m then out.spouse = m.a == me and m.bName or m.aName; out.ketubah = { a = m.aName, b = m.bName, rabbi = m.rabbi, at = m.at } end
    if work then
        out.reports, out.questions = {}, {}
        for _, r in ipairs(db.reports) do
            out.reports[#out.reports + 1] = { id = r.id, label = r.label, text = r.text, at = r.at }
        end
        for _, q in ipairs(db.questions) do
            if not q.answer then out.questions[#out.questions + 1] = { id = q.id, text = q.text, name = q.name } end
        end
        out.marriages = #db.marriages
    end
    for _, hook in ipairs(stateHooks) do hook(src, me, out, work, chief) end
    if work and chief then
        out.treasury, out.log, out.shabbatMode = db.treasury, db.log, db.shabbatMode
    end
    return out
end

function actions.duty(src)
    if not role(src) then return { err = 'אתה לא עובד רבנות' } end
    onDuty[src] = not onDuty[src] or nil
    return { ok = true, msg = onDuty[src] and 'נכנסת למשמרת' or 'יצאת מהמשמרת' }
end

-- ===== כשרות =====
function actions.request(src, d)
    local r, level = restaurants[d.id], Config.Levels[d.level]
    if not r or not level then return { err = 'בקשה לא תקינה' } end
    if not near(src, Places.office, REACH) then return { err = 'את הבקשה מגישים במשרד הרבנות' } end
    if moneyBlocked() then return { err = SHABBAT_MSG } end
    if not canManage(src, r) then return { err = 'רק עובדי המסעדה יכולים לבקש תעודה' } end
    for _, f in ipairs(db.fines) do
        if f.restaurant == r.id then return { err = 'קודם צריך לשלם את הקנס הפתוח' } end
    end
    local old = certificate(r.id)
    if old.status == 'pending' then return { err = 'כבר יש בקשה שממתינה למשגיח' } end
    if not Bridge.charge(src, level.fee) then return { err = MONEY_MSG } end
    if Bridge.hasMoney then db.treasury = db.treasury + level.fee end
    db.restaurants[r.id] = {
        status = 'pending', level = d.level, requestedBy = Bridge.id(src), requestedByName = Bridge.charName(src),
        -- תעודה קיימת נשארת בתוקף עד שהמשגיח מחליט
        previous = old.status == 'approved' and { level = old.level, certNo = old.certNo, expiresAt = old.expiresAt } or nil,
    }
    commit(('%s ביקש/ה "%s" עבור %s'):format(Bridge.charName(src), level.label, r.label))
    syncCerts()
    notifyStaff('בקשת כשרות חדשה: ' .. r.label)
    return { ok = true, msg = 'הבקשה נשלחה. משגיח יגיע לבדיקה' }
end

function actions.inspect(src, d)
    local r = restaurants[d.id]
    if not r or type(d.checks) ~= 'table' then return { err = 'בקשה לא תקינה' } end
    if not working(src) then return { err = STAFF_MSG } end
    if not near(src, r.coords, REACH) then return { err = 'הבדיקה נעשית במסעדה עצמה' } end
    if moneyBlocked() then return { err = SHABBAT_MSG } end
    local c = certificate(r.id)
    if c.status ~= 'pending' then return { err = 'אין בקשה פתוחה למסעדה הזאת' } end
    if c.requestedBy == Bridge.id(src) then return { err = 'אי אפשר לבדוק בקשה שהגשת בעצמך' } end

    local critical, all, failed = true, true, {}
    for _, item in ipairs(Config.Checklist) do
        if d.checks[item.id] ~= true then
            all = false
            if item.critical then critical = false end
            failed[#failed + 1] = item.label
        end
    end
    local notes = text(d.notes, 200)
    local name = Bridge.charName(src)
    local result = { inspector = name, issuedAt = os.time(), requestedBy = c.requestedBy, requestedByName = c.requestedByName }
    if d.approve == true then
        if not critical then return { err = 'סעיף חובה לא עבר. אי אפשר לאשר' } end
        if Rab.needsMeat(r) then return { err = 'אין במסעדה בשר חתום. שוחט צריך לספק לה בשר' } end
        -- ביקשו מהדרין אבל לא הכול עבר: מקבלים כשרות רגילה
        result.level = (c.level == 'mehadrin' and all) and 'mehadrin' or 'kosher'
        result.status, result.certNo = 'approved', Store.nextId()
        result.expiresAt = os.time() + Config.CertificateDays * 86400
        result.notes = notes
    else
        result.status, result.level = 'rejected', c.level
        result.notes = notes or (#failed > 0 and 'לא עבר: ' .. table.concat(failed, ', ')) or 'הבקשה נדחתה'
    end
    db.restaurants[r.id] = result
    if d.approve == true then db.warnings[r.id] = nil end

    -- משולם רק על בקשה ששילמו עליה, ורק אם יש בקופה
    if Bridge.hasMoney and db.treasury >= Config.InspectionPay and Bridge.pay(src, Config.InspectionPay) then
        db.treasury = db.treasury - Config.InspectionPay
    end
    commit(('%s %s את %s'):format(name, d.approve == true and 'אישר/ה' or 'דחה/תה', r.label))
    syncCerts()
    if d.approve == true then
        TriggerClientEvent('pix_rabbanut:notify', -1, ('%s קיבלה תעודת "%s"'):format(r.label, Config.Levels[result.level].label), 'success')
    end
    return { ok = true, msg = d.approve == true and ('ניתנה תעודת "' .. Config.Levels[result.level].label .. '"') or 'הבקשה נדחתה' }
end

function actions.revoke(src, d)
    local r = restaurants[d.id]
    if not r then return { err = 'בקשה לא תקינה' } end
    if not working(src) then return { err = STAFF_MSG } end
    local _, chief = role(src)
    -- משגיח מבטל רק במקום. רב ראשי מכל מקום
    if not chief and not near(src, r.coords, REACH) then return { err = FAR_MSG } end
    local c = certificate(r.id)
    if c.status ~= 'approved' then return { err = 'אין תעודה בתוקף' } end
    local reason = text(d.reason, 200)
    if not reason then return { err = 'צריך לכתוב סיבה' } end
    c.status, c.notes, c.inspector = 'revoked', reason, Bridge.charName(src)
    commit(('%s ביטל/ה את התעודה של %s: %s'):format(c.inspector, r.label, reason))
    syncCerts()
    TriggerClientEvent('pix_rabbanut:notify', -1, 'בוטלה תעודת הכשרות של ' .. r.label, 'error')
    return { ok = true, msg = 'התעודה בוטלה' }
end

function actions.report(src, d)
    local r, body = restaurants[d.id], text(d.text, 200)
    if not r or not body then return { err = 'צריך לכתוב מה ראית (עד 200 תווים)' } end
    if not near(src, r.coords, REACH) then return { err = FAR_MSG } end
    if cooldown('report', Bridge.id(src), 300) then return { err = 'כבר דיווחת לפני רגע' } end
    db.reports[#db.reports + 1] = { id = Store.nextId(), label = r.label, text = body, at = os.time() }
    trim(db.reports, 50)
    commit()
    notifyStaff('דיווח חדש על ' .. r.label)
    return { ok = true, msg = 'הדיווח נשלח לרבנות, בעילום שם' }
end

function actions.closeReport(src, d)
    if not working(src) then return { err = STAFF_MSG } end
    local _, i = find(db.reports, d.id)
    if not i then return { err = 'הדיווח לא נמצא' } end
    table.remove(db.reports, i)
    commit()
    return { ok = true, msg = 'הדיווח נסגר' }
end

-- ===== שאל את הרב =====
function actions.ask(src, d)
    local body, me = text(d.text, 300), Bridge.id(src)
    if not body then return { err = 'צריך לכתוב שאלה (עד 300 תווים)' } end
    for _, q in ipairs(db.questions) do
        if q.by == me and not q.answer then return { err = 'השאלה הקודמת שלך עוד ממתינה לתשובה' } end
    end
    db.questions[#db.questions + 1] = { id = Store.nextId(), by = me, name = Bridge.charName(src), text = body }
    trim(db.questions, 100)
    commit()
    notifyStaff('שאלה חדשה לרב')
    return { ok = true, msg = 'השאלה נשלחה לרב' }
end

function actions.answer(src, d)
    if not working(src) then return { err = STAFF_MSG } end
    local q, body = find(db.questions, d.id), text(d.text, 500)
    if not q or q.answer then return { err = 'השאלה לא נמצאה' } end
    if not body then return { err = 'צריך לכתוב תשובה' } end
    q.answer, q.rabbi = body, Bridge.charName(src)
    commit()
    local asker = Rab.online(q.by)
    if asker then notify(asker, 'הרב ענה לך: ' .. body, 'success') end
    return { ok = true, msg = 'התשובה נשלחה' }
end

-- ===== בית כנסת =====
local function atSynagogue(src) return near(src, Places.synagogue, REACH) end

local function needsKippah(src)
    return Config.RequireKippah and not wearing[src]
        and GetEntityModel(GetPlayerPed(src)) == GetHashKey('mp_m_freemode_01')
end

function actions.kippah(src, d)
    if d.id == nil then -- הסרה: אפשר בכל מקום
        wearing[src] = nil
        TriggerClientEvent('pix_rabbanut:kippah', src, nil)
        return { ok = true, msg = 'החזרת את הכיפה' }
    end
    if not atSynagogue(src) then return { err = 'את הכיפה לוקחים בכניסה לבית הכנסת' } end
    local k = find(Config.Kippot, d.id)
    if not k then return { err = 'אין כיפה כזאת' } end
    wearing[src] = k.id
    TriggerClientEvent('pix_rabbanut:kippah', src, k.id)
    return { ok = true, msg = 'לקחת כיפה: ' .. k.label }
end

local function finishPrayer()
    local present, count = {}, 0
    for src in pairs(prayer.members) do
        if near(src, Places.synagogue, Config.Synagogue.radius) then
            present[src] = true
            count = count + 1
        end
    end
    prayer = nil
    local minyan = count >= Rab.minyan()
    for src in pairs(present) do
        TriggerClientEvent('pix_rabbanut:heal', src, minyan and Config.MinyanHeal or Config.PrayerHeal)
        notify(src, minyan and ('התפללתם במניין! %d מתפללים'):format(count) or ('סיימת להתפלל. למניין חסרים %d'):format(Rab.minyan() - count), 'success')
        TriggerEvent('pix_rabbanut:prayed', src, minyan) -- לסקריפטים אחרים, למשל הורדת סטרס
    end
end

function actions.pray(src)
    if not atSynagogue(src) then return { err = FAR_MSG } end
    if needsKippah(src) then return { err = 'קודם קח כיפה מהעמדה' } end
    if prayer and prayer.members[src] then return { err = 'אתה כבר באמצע תפילה' } end
    local left = cooldown('pray', Bridge.id(src), Config.PrayerCooldown)
    if left then return { err = ('אפשר להתפלל שוב בעוד %d דקות'):format(math.ceil(left / 60)) } end
    local seconds = Config.PrayerSeconds
    if prayer then
        seconds = math.max(1, prayer.ends - os.time()) -- מצטרפים לתפילה שכבר התחילה
    else
        prayer = { members = {}, ends = os.time() + seconds }
        SetTimeout(seconds * 1000, finishPrayer)
    end
    prayer.members[src] = true
    TriggerClientEvent('pix_rabbanut:scene', src, 'pray', seconds)
    return { ok = true, close = true }
end

function actions.tefillin(src)
    if not atSynagogue(src) then return { err = FAR_MSG } end
    if shabbat then return { err = 'בשבת ובחג לא מניחים תפילין' } end
    if needsKippah(src) then return { err = 'קודם קח כיפה מהעמדה' } end
    if cooldown('tefillin', Bridge.id(src), Config.PrayerCooldown) then return { err = 'כבר הנחת תפילין' } end
    TriggerClientEvent('pix_rabbanut:scene', src, 'tefillin', Config.TefillinSeconds)
    return { ok = true, close = true }
end

function actions.donate(src, d)
    if not Bridge.hasMoney then return { err = 'אין מערכת כסף בשרת' } end
    if not atSynagogue(src) then return { err = FAR_MSG } end
    if moneyBlocked() then return { err = 'בשבת ובחג לא נוגעים בכסף' } end
    local amount = int(d.amount)
    if not amount or amount < 1 or amount > Config.MaxDonation then return { err = 'סכום לא תקין' } end
    if not Bridge.charge(src, amount) then return { err = MONEY_MSG } end
    db.treasury = db.treasury + amount
    commit(('%s תרם/ה $%d לצדקה'):format(Bridge.charName(src), amount))
    return { ok = true, msg = ('תזכה למצוות! תרמת $%d'):format(amount) }
end

function actions.mikveh(src)
    if not near(src, Places.mikveh, REACH) then return { err = FAR_MSG } end
    if moneyBlocked() then return { err = SHABBAT_MSG } end
    local key = 'mikveh:' .. Bridge.id(src)
    if (cooldowns[key] or 0) > os.time() then return { err = 'טבלת לא מזמן' } end
    if not Bridge.charge(src, Config.MikvehFee) then return { err = MONEY_MSG } end
    cooldowns[key] = os.time() + Config.MikvehCooldown
    if Bridge.hasMoney then db.treasury = db.treasury + Config.MikvehFee end
    commit()
    TriggerClientEvent('pix_rabbanut:scene', src, 'mikveh', Config.MikvehSeconds)
    return { ok = true, close = true }
end

-- ===== חתונה וגט =====
-- מחזיר הודעת שגיאה, או nil אם הכול תקין. נבדק גם בהצעה וגם ברגע האישור
local function coupleError(kind, rabbi, a, b)
    if not a or not b or a == b or a == rabbi or b == rabbi then return 'צריך שני שחקנים שונים, והרב לא אחד מהם' end
    local ia, ib = Bridge.id(a), Bridge.id(b)
    if not ia or not ib then return 'אחד השחקנים לא מחובר' end
    for _, s in ipairs({ rabbi, a, b }) do
        if not near(s, Places.synagogue, Config.Synagogue.radius) then return 'כולם צריכים להיות בבית הכנסת' end
    end
    local ma, mb = marriageOf(ia), marriageOf(ib)
    if kind == 'wedding' and (ma or mb) then return 'אחד מהם כבר נשוי' end
    if kind == 'divorce' and (not ma or ma ~= mb) then return 'הם לא נשואים זה לזה' end
end

function actions.couple(src, d)
    if not working(src) then return { err = STAFF_MSG } end
    if d.kind ~= 'wedding' and d.kind ~= 'divorce' then return { err = 'בקשה לא תקינה' } end
    if moneyBlocked() then return { err = SHABBAT_MSG } end
    local a, b = int(d.a), int(d.b)
    local err = coupleError(d.kind, src, a, b)
    if err then return { err = err } end
    for _, c in pairs(consents) do
        if c.a == a or c.b == a or c.a == b or c.b == b then return { err = 'כבר יש להם הצעה פתוחה' } end
    end
    local id = Store.nextId()
    consents[id] = { kind = d.kind, a = a, b = b, rabbi = src, yes = {} }
    local fee = Bridge.hasMoney and (d.kind == 'wedding' and Config.WeddingFee or Config.DivorceFee) or 0
    TriggerClientEvent('pix_rabbanut:consent', a, { id = id, kind = d.kind, partner = Bridge.charName(b), rabbi = Bridge.charName(src), fee = fee })
    TriggerClientEvent('pix_rabbanut:consent', b, { id = id, kind = d.kind, partner = Bridge.charName(a), rabbi = Bridge.charName(src), fee = 0 })
    SetTimeout(Config.ConsentSeconds * 1000, function()
        if not consents[id] then return end
        consents[id] = nil
        for _, s in ipairs({ a, b }) do TriggerClientEvent('pix_rabbanut:consentClosed', s, id) end
        notify(src, 'לא התקבלה הסכמה משני הצדדים', 'error')
    end)
    return { ok = true, msg = 'נשלחה בקשת הסכמה לשניהם' }
end

function actions.consent(src, d)
    local c = consents[d.id]
    if not c or (src ~= c.a and src ~= c.b) then return { err = 'הבקשה כבר לא בתוקף' } end
    local function finish(msg, kind)
        consents[d.id] = nil
        for _, s in ipairs({ c.a, c.b }) do TriggerClientEvent('pix_rabbanut:consentClosed', s, d.id) end
        for _, s in ipairs({ c.a, c.b, c.rabbi }) do notify(s, msg, kind) end
        return { ok = true }
    end
    if d.accept ~= true then return finish('אחד הצדדים סירב', 'error') end
    c.yes[src] = true
    if not (c.yes[c.a] and c.yes[c.b]) then return { ok = true, msg = 'הסכמת. ממתינים לצד השני' } end

    if not working(c.rabbi) then return finish('הרב כבר לא במשמרת', 'error') end
    local err = coupleError(c.kind, c.rabbi, c.a, c.b)
    if err then return finish(err, 'error') end
    local fee = c.kind == 'wedding' and Config.WeddingFee or Config.DivorceFee
    if not Bridge.charge(c.a, fee) then return finish('אין מספיק כסף לאגרה', 'error') end
    if Bridge.hasMoney then db.treasury = db.treasury + fee end

    local an, bn = Bridge.charName(c.a), Bridge.charName(c.b)
    if c.kind == 'wedding' then
        db.marriages[#db.marriages + 1] = { a = Bridge.id(c.a), b = Bridge.id(c.b), aName = an, bName = bn, rabbi = Bridge.charName(c.rabbi), at = os.time() }
        commit(('נישואין: %s ו%s'):format(an, bn))
        TriggerClientEvent('pix_rabbanut:notify', -1, ('מזל טוב! %s ו%s התחתנו'):format(an, bn), 'success')
        for _, p in ipairs(GetPlayers()) do
            if near(tonumber(p), Places.synagogue, Config.Synagogue.radius * 2) then
                TriggerClientEvent('pix_rabbanut:wedding', tonumber(p), { a = c.a, b = c.b, aName = an, bName = bn })
            end
        end
        if Config.RingItem then for _, p in ipairs({ c.a, c.b }) do Bridge.giveItem(p, Config.RingItem) end end
        return finish('הנישואין נרשמו ברבנות', 'success')
    end
    local _, i = marriageOf(Bridge.id(c.a))
    table.remove(db.marriages, i)
    commit(('גט: %s ו%s'):format(an, bn))
    return finish('הגט נרשם ברבנות', 'success')
end

-- ===== רב ראשי =====
function actions.withdraw(src, d)
    local _, chief = role(src)
    if not chief or not working(src) then return { err = 'רק לרב הראשי, במשמרת' } end
    if moneyBlocked() then return { err = 'בשבת ובחג לא נוגעים בכסף' } end
    local amount = int(d.amount)
    if not amount or amount < 1 or amount > db.treasury then return { err = 'סכום לא תקין' } end
    if not Bridge.pay(src, amount) then return { err = 'ההעברה נכשלה' } end
    db.treasury = db.treasury - amount
    commit(('%s משך/ה $%d מהקופה'):format(Bridge.charName(src), amount))
    return { ok = true, msg = ('נמשכו $%d'):format(amount) }
end

function actions.shabbat(src, d)
    local _, chief = role(src)
    if not chief or not working(src) then return { err = 'רק לרב הראשי, במשמרת' } end
    if d.mode ~= 'auto' and d.mode ~= 'on' and d.mode ~= 'off' then return { err = 'בקשה לא תקינה' } end
    db.shabbatMode = d.mode
    commit()
    refreshShabbat()
    return { ok = true, msg = 'מצב שבת עודכן' }
end

-- ===== פונקציות משותפות לשאר הקבצים =====
Rab = {
    actions = actions, near = near, role = role, working = working, int = int, text = text, find = find, trim = trim,
    cooldown = cooldown, notify = notify, notifyStaff = notifyStaff, commit = commit, certificate = certificate,
    syncCerts = syncCerts, canManage = canManage, needsKippah = needsKippah, atSynagogue = atSynagogue,
    moneyBlocked = moneyBlocked, refreshShabbat = refreshShabbat, REACH = REACH,
    msg = { rest = SHABBAT_MSG, far = FAR_MSG, staff = STAFF_MSG, money = MONEY_MSG },
}
function Rab.rest() return shabbat, shabbatName end
function Rab.onState(f) stateHooks[#stateHooks + 1] = f end
function Rab.minyan() return db.settings.minyan or Config.MinyanSize end
function Rab.online(id)
    for _, p in ipairs(GetPlayers()) do
        if Bridge.id(tonumber(p)) == id then return tonumber(p) end
    end
end

-- ===== רשת =====
local hits = {} -- הגבלת קצב: עד 12 פעולות ב-3 שניות
RegisterNetEvent('pix_rabbanut:action', function(req, name, data)
    local src = source
    if type(req) ~= 'number' or type(name) ~= 'string' or not actions[name] then return end
    local now, h = GetGameTimer(), hits[src]
    if not h or now - h.t > 3000 then h = { t = now, n = 0 }; hits[src] = h end
    h.n = h.n + 1
    local result
    if h.n > 12 then result = { err = 'לאט לאט' }
    elseif not Bridge.id(src) then result = { err = 'הדמות עוד לא נטענה' }
    else result = actions[name](src, type(data) == 'table' and data or {}) end
    TriggerClientEvent('pix_rabbanut:reply', src, req, result)
end)

AddEventHandler('playerDropped', function()
    local src = source
    onDuty[src], wearing[src], hits[src] = nil, nil, nil
    if prayer then prayer.members[src] = nil end
    for id, c in pairs(consents) do
        if c.a == src or c.b == src or c.rabbi == src then
            consents[id] = nil
            for _, s in ipairs({ c.a, c.b }) do
                if s ~= src then TriggerClientEvent('pix_rabbanut:consentClosed', s, id) end
            end
        end
    end
end)

-- ===== exports לסקריפטים אחרים =====
exports('IsKosher', function(id)
    local r = restaurants[id]
    if not r then return false end
    local c = publicCert(r)
    -- בזמן חידוש, הרמה בתוקף היא של התעודה הקודמת
    local prev = certificate(id).previous
    return c.valid, c.valid and (prev and prev.level or c.level) or nil
end)
exports('IsShabbat', function() return shabbat end)
exports('GetSpouse', function(src)
    local me = Bridge.id(src)
    local m = me and marriageOf(me)
    if not m then return nil end
    if m.a == me then return m.b, m.bName end
    return m.a, m.aName
end)

-- ===== הפעלה =====
GlobalState.pixShabbat = false
refreshShabbat(true)
syncCerts()
print(('[pix_rabbanut] framework: %s, restaurants: %d'):format(Bridge.name, #RestaurantList))
if GetConvar('onesync', 'off') == 'off' then
    print('^1[pix_rabbanut] OneSync is off. Distance checks need it: add "set onesync on" to your startup.^7')
end
CreateThread(function()
    while true do
        Wait(30000)
        refreshShabbat()
        syncCerts() -- תעודות שפגו
    end
end)
