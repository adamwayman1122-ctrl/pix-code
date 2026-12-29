-- עלייה לתורה, בר מצווה, דוכן תפילין וחברה קדישא
local db, actions = Store.db, Rab.actions
local stands = {} -- [src] = { x, y, z, name }

function actions.aliyah(src, d)
    if not Rab.working(src) then return { err = Rab.msg.staff } end
    local target, bar = Rab.int(d.target), d.bar == true
    local id = target and Bridge.id(target)
    if not id then return { err = 'השחקן לא מחובר' } end
    if not Rab.near(src, Places.synagogue, Config.Synagogue.radius) or not Rab.near(target, Places.synagogue, Config.Synagogue.radius) then
        return { err = 'שניכם צריכים להיות בבית הכנסת' }
    end
    if Rab.needsKippah(target) then return { err = 'השחקן צריך לקחת כיפה קודם' } end
    if bar and db.barMitzvah[id] then return { err = 'כבר חגגו לו בר מצווה' } end
    if Store.usedToday('aliyah:' .. id) then return { err = 'השחקן כבר עלה היום לתורה' } end
    Store.markToday('aliyah:' .. id)
    if bar then db.barMitzvah[id] = os.time() end
    local name = Bridge.charName(target)
    Rab.commit(('%s: %s'):format(bar and 'בר מצווה' or 'עלייה לתורה', name))
    for _, p in ipairs(GetPlayers()) do
        p = tonumber(p)
        if Rab.near(p, Places.synagogue, Config.Synagogue.radius) then
            TriggerClientEvent('pix_rabbanut:banner', p, bar and 'מזל טוב!' or 'יעמוד!', bar and ('%s חוגג/ת בר מצווה'):format(name) or ('%s עולה לתורה'):format(name))
            TriggerClientEvent('pix_rabbanut:heal', p, bar and Config.MinyanHeal or Config.PrayerHeal)
            if bar then TriggerClientEvent('pix_rabbanut:sound', p, 'music') end
        end
    end
    return { ok = true, close = true }
end

-- ===== דוכן תפילין =====
local function syncStands()
    local out = {}
    for src, s in pairs(stands) do out[#out + 1] = { owner = src, x = s.x, y = s.y, z = s.z, name = s.name } end
    GlobalState.pixStands = out
end

function actions.stand(src)
    if stands[src] then
        stands[src] = nil
        syncStands()
        return { ok = true, msg = 'הדוכן נסגר' }
    end
    if Rab.rest() then return { err = 'בשבת ובחג לא מניחים תפילין' } end
    if Rab.needsKippah(src) then return { err = 'קודם קח כיפה בבית הכנסת' } end
    local s = PlainCoords(GetEntityCoords(GetPlayerPed(src)))
    s.name = Bridge.charName(src)
    stands[src] = s
    syncStands()
    return { ok = true, msg = 'הדוכן נפתח. הישאר לידו כדי לקבל נקודות' }
end

function actions.useStand(src, d)
    local owner = Rab.int(d.owner)
    local s = owner and stands[owner]
    if not s then return { err = 'הדוכן נסגר' } end
    if owner == src then return { err = 'זה הדוכן שלך. חכה לעוברים ושבים' } end
    if Rab.rest() then return { err = 'בשבת ובחג לא מניחים תפילין' } end
    if not Rab.near(src, s, Rab.REACH) then return { err = Rab.msg.far } end
    if not Rab.near(owner, s, 12.0) then return { err = 'השליח לא ליד הדוכן' } end
    local key = 'stand:' .. Bridge.id(src)
    if Store.usedToday(key) then return { err = 'כבר הנחת היום תפילין בדוכן' } end
    Store.markToday(key)
    local oid = Bridge.id(owner)
    local p = db.points[oid] or { n = 0 }
    p.n, p.name = p.n + 1, Bridge.charName(owner)
    db.points[oid] = p
    Rab.commit()
    TriggerClientEvent('pix_rabbanut:scene', src, 'tefillin', Config.TefillinSeconds)
    Rab.notify(owner, ('%s הניח/ה תפילין בדוכן שלך. יש לך %d נקודות'):format(Bridge.charName(src), p.n), 'success')
    return { ok = true }
end

-- ===== חברה קדישא =====
local function syncGraves()
    local out = {}
    for _, g in ipairs(db.graves) do out[#out + 1] = { id = g.id, name = g.name, x = g.x, y = g.y, z = g.z, h = g.h } end
    GlobalState.pixGraves = out
end

function actions.bury(src, d)
    if not Rab.working(src) then return { err = Rab.msg.staff } end
    local name, epitaph = Rab.text(d.name, 40), Rab.text(d.text, 160)
    if not name then return { err = 'צריך לכתוב את שם הנפטר/ת' } end
    if not Rab.near(src, Places.cemetery, Config.Cemetery.radius) then return { err = 'הקבורה נעשית בבית העלמין' } end
    if Rab.rest() then return { err = 'בשבת ובחג לא קוברים' } end
    if #db.graves >= Config.MaxGraves then return { err = 'בית העלמין מלא. רב ראשי יכול לפנות מצבה' } end
    local ped = GetPlayerPed(src)
    local g = PlainCoords(GetEntityCoords(ped))
    for _, o in ipairs(db.graves) do
        if (o.x - g.x) ^ 2 + (o.y - g.y) ^ 2 < 4.0 then return { err = 'קרוב מדי למצבה אחרת' } end
    end
    g.id, g.name, g.text, g.at, g.by, g.h, g.kaddish = Store.nextId(), name, epitaph, os.time(), Bridge.charName(src), GetEntityHeading(ped), 0
    db.graves[#db.graves + 1] = g
    Rab.commit(('נקבר/ה: %s'):format(name))
    syncGraves()
    for _, p in ipairs(GetPlayers()) do
        if Rab.near(tonumber(p), g, 40.0) then TriggerClientEvent('pix_rabbanut:banner', tonumber(p), 'ברוך דיין האמת', name .. ' הובא/ה למנוחות') end
    end
    return { ok = true, close = true }
end

function actions.kaddish(src, d)
    local g = Rab.find(db.graves, d.id)
    if not g then return { err = 'המצבה לא נמצאה' } end
    if not Rab.near(src, g, Rab.REACH) then return { err = Rab.msg.far } end
    local key = ('kaddish:%d:%s'):format(g.id, Bridge.id(src))
    if Store.usedToday(key) then return { err = 'כבר אמרת כאן קדיש היום' } end
    Store.markToday(key)
    g.kaddish = g.kaddish + 1
    Rab.commit()
    TriggerClientEvent('pix_rabbanut:scene', src, 'kaddish', 10)
    return { ok = true, close = true }
end

function actions.removeGrave(src, d)
    local _, chief = Rab.role(src)
    if not chief or not Rab.working(src) then return { err = 'רק לרב הראשי, במשמרת' } end
    local g, i = Rab.find(db.graves, d.id)
    if not g then return { err = 'המצבה לא נמצאה' } end
    table.remove(db.graves, i)
    Rab.commit('פונתה המצבה של ' .. g.name)
    syncGraves()
    return { ok = true, msg = 'המצבה פונתה' }
end

AddEventHandler('playerDropped', function()
    if stands[source] then
        stands[source] = nil
        syncStands()
    end
end)

Rab.onState(function(_, me, out)
    out.points = db.points[me] and db.points[me].n or 0
    out.leaders, out.graves = {}, {}
    for _, p in pairs(db.points) do out.leaders[#out.leaders + 1] = { name = p.name, n = p.n } end
    table.sort(out.leaders, function(a, b) return a.n > b.n end)
    while #out.leaders > 5 do table.remove(out.leaders) end
    for _, g in ipairs(db.graves) do
        out.graves[#out.graves + 1] = { id = g.id, name = g.name, text = g.text, at = g.at, kaddish = g.kaddish }
    end
end)

syncStands()
syncGraves()
