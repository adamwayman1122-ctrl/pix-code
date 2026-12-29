-- קנסות, הפרות שבת, שוחט ובשר חתום, והמתנה בין בשר לחלב
local db, actions, M = Store.db, Rab.actions, Config.Meat
local working = {} -- [src] = true בזמן שחיטה או החתמה
local meatUntil = {}

-- ===== קנסות =====
function actions.fine(src, d)
    local r, amount, reason = Restaurants[d.id], Rab.int(d.amount), Rab.text(d.reason, 200)
    if not r then return { err = 'בקשה לא תקינה' } end
    if not Bridge.hasMoney then return { err = 'אין מערכת כסף בשרת' } end
    if not Rab.working(src) then return { err = Rab.msg.staff } end
    if not Rab.near(src, r.coords, Rab.REACH) then return { err = Rab.msg.far } end
    if Rab.moneyBlocked() then return { err = Rab.msg.rest } end
    if not amount or amount < 1 or amount > Config.MaxFine then return { err = ('קנס בין $1 ל-$%d'):format(Config.MaxFine) } end
    if not reason then return { err = 'צריך לכתוב סיבה' } end
    if Rab.cooldown('fine', r.id, 600) then return { err = 'המסעדה כבר קיבלה קנס לפני רגע' } end
    db.fines[#db.fines + 1] = { id = Store.nextId(), restaurant = r.id, label = r.label, amount = amount, reason = reason, at = os.time() }
    Rab.commit(('%s נתן/ה קנס של $%d ל%s: %s'):format(Bridge.charName(src), amount, r.label, reason))
    return { ok = true, msg = 'הקנס נרשם. עד שישולם לא תינתן תעודה חדשה' }
end

function actions.payFine(src, d)
    local f, i = Rab.find(db.fines, d.id)
    if not f then return { err = 'הקנס לא נמצא' } end
    if not Rab.near(src, Places.office, Rab.REACH) then return { err = 'משלמים במשרד הרבנות' } end
    if Rab.moneyBlocked() then return { err = Rab.msg.rest } end
    if not Bridge.charge(src, f.amount) then return { err = Rab.msg.money } end
    table.remove(db.fines, i)
    db.treasury = db.treasury + f.amount
    Rab.commit(('שולם קנס של %s: $%d'):format(f.label, f.amount))
    return { ok = true, msg = 'הקנס שולם' }
end

-- פעם אחת בכל שבת או חג לכל מסעדה. אזהרה, ואחריה ביטול התעודה
local function violation(r, by)
    if not Rab.rest() then return nil, 'עכשיו לא שבת ולא חג' end
    local c = Rab.certificate(r.id)
    if c.status ~= 'approved' then return nil, 'אין למסעדה תעודה בתוקף' end
    local w = db.warnings[r.id] or { count = 0, at = 0 }
    if os.time() - w.at < 86400 then return nil, 'ההפרה של היום כבר נרשמה' end
    w.count, w.at = w.count + 1, os.time()
    db.warnings[r.id] = w
    if w.count <= Config.ShabbatWarnings then
        Rab.commit(('אזהרה ל%s על פתיחה בשבת (%s)'):format(r.label, by))
        return 'warning'
    end
    c.status, c.notes, c.inspector = 'revoked', 'המקום היה פתוח בשבת', by
    db.warnings[r.id] = nil
    Rab.commit(('בוטלה התעודה של %s על פתיחה בשבת (%s)'):format(r.label, by))
    Rab.syncCerts()
    TriggerClientEvent('pix_rabbanut:notify', -1, 'בוטלה תעודת הכשרות של ' .. r.label .. ': פתוח בשבת', 'error')
    return 'revoked'
end

function actions.violation(src, d)
    local r = Restaurants[d.id]
    if not r then return { err = 'בקשה לא תקינה' } end
    if not Rab.working(src) then return { err = Rab.msg.staff } end
    if not Rab.near(src, r.coords, Rab.REACH) then return { err = Rab.msg.far } end
    local result, err = violation(r, Bridge.charName(src))
    if not result then return { err = err } end
    return { ok = true, msg = result == 'warning' and 'נרשמה אזהרה' or 'התעודה בוטלה' }
end

-- סקריפט החנות קורא לזה בכל מכירה, וההפרה נרשמת לבד
exports('ReportSale', function(id)
    local r = Restaurants[id]
    return r and Rab.rest() and violation(r, 'רישום אוטומטי') or nil
end)

-- ===== שוחט =====
local function bag(id)
    db.meat[id] = db.meat[id] or { raw = 0, stamped = 0 }
    return db.meat[id]
end

local function stockOf(id)
    local s = db.stock[id]
    if not s then return 0 end
    local days = (os.time() - s.at) // 86400
    if days > 0 then s.n, s.at = math.max(0, s.n - days * M.perDay), s.at + days * 86400 end
    return s.n
end

function Rab.needsMeat(r) return Config.RequireStampedMeat and not r.dairy and stockOf(r.id) < 1 end

local function job(src, kind, seconds, finish)
    if working[src] then return { err = 'אתה כבר באמצע עבודה' } end
    local me = Bridge.id(src)
    working[src] = true
    TriggerClientEvent('pix_rabbanut:scene', src, kind, seconds)
    SetTimeout(seconds * 1000, function()
        working[src] = nil
        -- השחקן עדיין כאן ולא עזב באמצע
        if Bridge.id(src) ~= me or not Rab.near(src, Places.slaughter, Rab.REACH + 6.0) then return end
        Rab.notify(src, finish(bag(me)), 'success')
        Store.save()
    end)
    return { ok = true, close = true }
end

local function shochetError(src)
    if not Bridge.isShochet(src) then return 'רק לשוחטים' end
    if not Rab.near(src, Places.slaughter, Rab.REACH) then return Rab.msg.far end
    if Rab.rest() then return Rab.msg.rest end
end

function actions.slaughter(src)
    local err = shochetError(src)
    if err then return { err = err } end
    local b = bag(Bridge.id(src))
    if b.raw + b.stamped + M.batch > M.carry then return { err = 'אתה לא יכול לסחוב עוד בשר' } end
    return job(src, 'slaughter', M.seconds, function(x)
        x.raw = x.raw + M.batch
        return ('נוספו %d נתחים. עכשיו צריך לבדוק ולהחתים'):format(M.batch)
    end)
end

function actions.stamp(src)
    local err = shochetError(src)
    if err then return { err = err } end
    if bag(Bridge.id(src)).raw < 1 then return { err = 'אין לך בשר להחתים' } end
    return job(src, 'stamp', M.stampSeconds, function(x)
        local good = 0
        for _ = 1, x.raw do if math.random(100) > M.treifChance then good = good + 1 end end
        local bad = x.raw - good
        x.raw, x.stamped = 0, x.stamped + good
        return ('%d נתחים קיבלו חותמת%s'):format(good, bad > 0 and (', %d נפסלו'):format(bad) or '')
    end)
end

function actions.sellMeat(src, d)
    local r = Restaurants[d.id]
    if not r or r.dairy then return { err = 'המסעדה הזאת לא קונה בשר' } end
    if not Bridge.isShochet(src) then return { err = 'רק לשוחטים' } end
    if not Rab.near(src, r.coords, Rab.REACH) then return { err = Rab.msg.far } end
    if Rab.rest() then return { err = Rab.msg.rest } end
    local b, stock = bag(Bridge.id(src)), stockOf(r.id)
    local n = math.min(b.stamped, M.stockMax - stock)
    if n < 1 then return { err = b.stamped < 1 and 'אין לך בשר חתום' or 'המלאי במסעדה מלא' } end
    if Bridge.hasMoney and not Bridge.pay(src, n * M.price) then return { err = 'התשלום נכשל' } end
    b.stamped = b.stamped - n
    db.stock[r.id] = { n = stock + n, at = db.stock[r.id] and stock > 0 and db.stock[r.id].at or os.time() }
    Rab.commit()
    return { ok = true, msg = ('סופקו %d נתחים ל%s'):format(n, r.label) .. (Bridge.hasMoney and (' תמורת $%d'):format(n * M.price) or '') }
end

exports('GetMeatStock', stockOf)
exports('UseMeat', function(id, n)
    n = Rab.int(n) or 1
    if not Restaurants[id] or n < 1 or stockOf(id) < n then return false end
    db.stock[id].n = db.stock[id].n - n
    Store.save()
    return true
end)

-- ===== בשר וחלב =====
function actions.observant(src)
    local me = Bridge.id(src)
    db.observant[me] = not db.observant[me] or nil
    Rab.commit()
    return { ok = true, msg = db.observant[me] and 'מעכשיו נזכיר לך להמתין בין בשר לחלב' or 'התזכורות כובו' }
end

-- מחזיר false אם השחקן שומר כשרות ועדיין צריך להמתין
local function ate(src, kind)
    local me = Bridge.id(src)
    if not me or not db.observant[me] then return true end
    if kind == 'meat' then
        meatUntil[me] = os.time() + Config.MeatWaitMinutes * 60
        Rab.notify(src, ('אכלת בשרי. אפשר חלבי בעוד %d דקות'):format(Config.MeatWaitMinutes))
    elseif kind == 'dairy' and (meatUntil[me] or 0) > os.time() then
        Rab.notify(src, ('עדיין בשרי! צריך להמתין עוד %d דקות'):format(math.ceil((meatUntil[me] - os.time()) / 60)), 'error')
        return false
    end
    return true
end
exports('Ate', ate)
AddEventHandler('ox_inventory:usedItem', function(src, item)
    if Config.Food[item] then ate(src, Config.Food[item]) end
end)

Rab.onState(function(src, me, out)
    out.shochet = Bridge.isShochet(src) == true
    out.meat = db.meat[me] or { raw = 0, stamped = 0 }
    out.observant = db.observant[me] == true
    out.meatUntil = (meatUntil[me] or 0) > os.time() and meatUntil[me] or nil
    out.fines = {}
    for _, f in ipairs(db.fines) do
        local r = Restaurants[f.restaurant]
        if r and Rab.canManage(src, r) or Rab.working(src) then out.fines[#out.fines + 1] = f end
    end
    for _, c in ipairs(out.restaurants) do
        c.stock = not c.dairy and stockOf(c.id) or nil
        c.warnings = db.warnings[c.id] and db.warnings[c.id].count or nil
    end
end)
