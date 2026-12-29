-- ניהול מתוך המשחק: מיקומים, מסעדות, מניין, שעון וחג. לרב הראשי בלבד
local db, actions = Store.db, Rab.actions
local saved = db.places

local function guard(name, f)
    actions[name] = function(src, d)
        local _, chief = Rab.role(src)
        if not chief or not Rab.working(src) then return { err = 'רק לרב הראשי, במשמרת' } end
        return f(src, d)
    end
end

local function here(src) return PlainCoords(GetEntityCoords(GetPlayerPed(src))) end

local function apply(log, msg)
    RebuildPlaces()
    Rab.syncCerts()
    Rab.commit(log)
    return { ok = true, msg = msg }
end

guard('movePlace', function(src, d)
    if type(d.key) ~= 'string' or not PlaceConfig[d.key] then return { err = 'בקשה לא תקינה' } end
    saved.points[d.key] = here(src)
    return apply(('%s העביר/ה מיקום: %s'):format(Bridge.charName(src), d.key), 'המיקום עודכן למקום שבו אתה עומד')
end)

guard('addRestaurant', function(src, d)
    local label, job = Rab.text(d.label, 40), Rab.text(d.job, 40)
    if not label then return { err = 'צריך לכתוב שם למסעדה' } end
    if #RestaurantList >= 60 then return { err = 'אפשר עד 60 מסעדות' } end
    saved.added[#saved.added + 1] = { id = 'r' .. Store.nextId(), label = label, job = job, dairy = d.dairy == true, coords = here(src) }
    return apply('נוספה מסעדה: ' .. label, 'המסעדה נוספה במקום שבו אתה עומד')
end)

guard('moveRestaurant', function(src, d)
    local r = Restaurants[d.id]
    if not r then return { err = 'המסעדה לא נמצאה' } end
    saved.moved[r.id] = here(src)
    return apply('הועברה מסעדה: ' .. r.label, 'המיקום עודכן')
end)

guard('removeRestaurant', function(_, d)
    local r = Restaurants[d.id]
    if not r then return { err = 'המסעדה לא נמצאה' } end
    local _, i = Rab.find(saved.added, r.id)
    if i then table.remove(saved.added, i) else saved.removed[r.id] = true end
    saved.moved[r.id], db.restaurants[r.id], db.stock[r.id], db.warnings[r.id] = nil, nil, nil, nil
    for n = #db.fines, 1, -1 do if db.fines[n].restaurant == r.id then table.remove(db.fines, n) end end
    return apply('הוסרה מסעדה: ' .. r.label, 'המסעדה הוסרה')
end)

guard('settings', function(_, d)
    local minyan, offset = Rab.int(d.minyan), Rab.int(d.utcOffset)
    if not minyan or minyan < 1 or minyan > 100 then return { err = 'מניין: מספר בין 1 ל-100' } end
    if not offset or offset > 14 then return { err = 'שעון: מספר בין 0 ל-14' } end
    db.settings.minyan, db.settings.utcOffset = minyan, offset
    Rab.commit()
    Rab.refreshShabbat()
    return { ok = true, msg = 'ההגדרות נשמרו' }
end)

guard('holiday', function(_, d)
    if d.mode ~= 'auto' and d.mode ~= 'none' and not Calendar.byId(d.mode) then return { err = 'בקשה לא תקינה' } end
    db.holidayMode = d.mode
    Rab.commit()
    Rab.refreshShabbat()
    return { ok = true, msg = 'החג עודכן' }
end)

Rab.onState(function(_, _, out, work, chief)
    if work and chief then
        out.settings = { minyan = Rab.minyan(), utcOffset = db.settings.utcOffset or Config.Shabbat.utcOffset }
        out.holidayMode = db.holidayMode
    end
end)
