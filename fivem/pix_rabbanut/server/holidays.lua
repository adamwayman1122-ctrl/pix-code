-- פעילויות חג: נרות, משלוח מנות, חיפוש חמץ ושופר
local db, actions = Store.db, Rab.actions
local hunts = {} -- [src] = { spots, left, day }

local function heal(src) TriggerClientEvent('pix_rabbanut:heal', src, Config.HolidayHeal) end

local function check(src, id)
    local h = Calendar.current()
    if not h or h.id ~= id then return 'הפעילות הזאת לא זמינה היום' end
    if not Rab.atSynagogue(src) then return Rab.msg.far end
end

function actions.candle(src)
    local err = check(src, 'hanukkah')
    if err then return { err = err } end
    if Rab.rest() then return { err = 'מדליקים לפני שבת או אחריה' } end
    local key = 'candle:' .. Bridge.id(src)
    if Store.usedToday(key) then return { err = 'כבר הדלקת היום. נתראה מחר בערב' } end
    Store.markToday(key)
    Rab.commit()
    heal(src)
    return { ok = true, msg = ('הדלקת נר %d. קיבלת סופגנייה!'):format(Calendar.current().day) }
end

function actions.mishloach(src, d)
    local h, target = Calendar.current(), Rab.int(d.target)
    if not h or h.id ~= 'purim' then return { err = 'הפעילות הזאת לא זמינה היום' } end
    local other = target and target ~= src and Bridge.id(target)
    if not other or not Rab.near(src, GetEntityCoords(GetPlayerPed(target)), 6.0) then return { err = 'השחקן צריך לעמוד לידך' } end
    local key = 'mishloach:' .. Bridge.id(src) .. ':' .. other
    if Store.usedToday(key) then return { err = 'כבר שלחת לו היום' } end
    Store.markToday(key)
    Rab.commit()
    heal(src); heal(target)
    Rab.notify(target, Bridge.charName(src) .. ' נתן/ה לך משלוח מנות. פורים שמח!', 'success')
    return { ok = true, msg = 'משלוח המנות נמסר' }
end

function actions.chametz(src)
    local err = check(src, 'chametz')
    if err then return { err = err } end
    if Rab.rest() then return { err = Rab.msg.rest } end
    if hunts[src] then return { err = 'החיפוש כבר התחיל. עקוב אחרי הסימונים' } end
    if Store.usedToday('chametz:' .. Bridge.id(src)) then return { err = 'כבר סיימת לחפש היום' } end
    local c, spots = Places.synagogue, {}
    for i = 1, Config.ChametzPieces do
        local a, r = math.random() * 2 * math.pi, 4 + math.random() * (Config.ChametzRadius - 4)
        spots[i] = { x = c.x + math.cos(a) * r, y = c.y + math.sin(a) * r }
    end
    hunts[src] = { spots = spots, left = #spots }
    TriggerClientEvent('pix_rabbanut:hunt', src, spots)
    return { ok = true, close = true, msg = ('מצא %d פתיתי חמץ סביב בית הכנסת'):format(#spots) }
end

function actions.foundChametz(src, d)
    local h, i = hunts[src], Rab.int(d.i)
    local spot = h and i and h.spots[i]
    if not spot then return { err = 'אין כאן חמץ' } end
    -- הגובה נקבע אצל הלקוח לפי הקרקע, אז בודקים מרחק אופקי
    local p = GetEntityCoords(GetPlayerPed(src))
    if (p.x - spot.x) ^ 2 + (p.y - spot.y) ^ 2 > Rab.REACH ^ 2 then return { err = Rab.msg.far } end
    h.spots[i], h.left = false, h.left - 1
    if h.left > 0 then return { ok = true, msg = ('נשארו %d'):format(h.left) } end
    hunts[src] = nil
    Store.markToday('chametz:' .. Bridge.id(src))
    Rab.commit()
    heal(src)
    if Bridge.hasMoney then Bridge.pay(src, Config.ChametzReward) end
    return { ok = true, msg = 'כל חמירא! מצאת את כל החמץ' }
end

function actions.shofar(src)
    if not Rab.working(src) then return { err = Rab.msg.staff } end
    local err = check(src, 'rosh')
    if err then return { err = err } end
    local _, name = Rab.rest()
    if name == 'שבת' then return { err = 'בשבת לא תוקעים בשופר' } end
    if Rab.cooldown('shofar', 'all', 120) then return { err = 'תקעו בשופר לפני רגע' } end
    for _, p in ipairs(GetPlayers()) do
        p = tonumber(p)
        if Rab.near(p, Places.synagogue, Config.Synagogue.radius * 3) then
            TriggerClientEvent('pix_rabbanut:sound', p, 'shofar')
            local id = Bridge.id(p)
            if id and not Store.usedToday('shofar:' .. id) then
                Store.markToday('shofar:' .. id)
                heal(p)
                Rab.notify(p, 'שמעת קול שופר. שנה טובה!', 'success')
            end
        end
    end
    Rab.commit()
    return { ok = true, close = true }
end

AddEventHandler('playerDropped', function() hunts[source] = nil end)

Rab.onState(function(_, me, out)
    out.holiday, out.hebrew = Calendar.current(), Calendar.text()
    out.candleLit = Store.usedToday('candle:' .. me)
end)
