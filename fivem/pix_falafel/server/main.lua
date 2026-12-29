-- The server owns stock, orders, timing and money. Clients only ask; every answer is checked here.
local location = Config.Location
local stock = {}
for k, v in pairs(Config.StartStock) do stock[k] = v end
local orders, nextNumber = {}, 1   -- list of { number, owner, src, status, base, extras, sides, price, method, at }
local onDuty, sessions, seats, meals, placing, lastCall = {}, {}, {}, {}, {}, {}
local Rpc = {}

local function now() return GetGameTimer() end

local function publish()
    local pub = { stock = stock, orders = {}, busy = {}, seats = {}, staff = 0 }
    for _, o in ipairs(orders) do
        pub.orders[#pub.orders + 1] = { number = o.number, src = o.src, status = o.status, base = o.base, extras = o.extras, sides = o.sides }
    end
    for id in pairs(sessions) do pub.busy[id] = true end
    for i in pairs(seats) do pub.seats[tostring(i)] = true end
    for _ in pairs(onDuty) do pub.staff = pub.staff + 1 end
    GlobalState:set('pix_falafel', pub, true)
end

local function notify(src, text, kind) TriggerClientEvent('pix_falafel:toast', src, text, kind) end

-- Without OneSync the server does not know positions, so the check is skipped there.
local function near(src, x, y, dist)
    if GetConvar('onesync', 'off') == 'off' then return true end
    local ped = GetPlayerPed(src)
    if not ped or ped == 0 then return false end
    local c = GetEntityCoords(ped)
    local wx, wy = ToWorld(location, x, y)
    return (c.x - wx) ^ 2 + (c.y - wy) ^ 2 <= dist * dist
end
local function atPoint(src, id) return near(src, Points[id].x, Points[id].y, Points[id].r + 2.0) end

local function canWork(src) return onDuty[src] and Bridge.hasJob(src) end

local function addStock(item, amount) stock[item] = math.min(Config.MaxStock, stock[item] + amount) end

local function endSession(id, giveBack)
    local s, st = sessions[id], Config.Stations[id]
    if not s then return end
    sessions[id] = nil
    if giveBack and st.takes then addStock(st.takes, s.amount) end
end

local function removeOrder(o)
    for i, v in ipairs(orders) do if v == o then table.remove(orders, i) return end end
end

local function findOrder(number)
    for _, o in ipairs(orders) do if o.number == number then return o end end
end

local function refund(o)
    if GetPlayerName(o.src) and Bridge.identifier(o.src) == o.owner then Bridge.pay(o.src, o.method, o.price) end
end

-- Keeps only known ids, in config order, without duplicates
local function pick(list, wanted)
    local set, out = {}, {}
    if type(wanted) == 'table' then
        for _, id in pairs(wanted) do if type(id) == 'string' then set[id] = true end end
    end
    for _, v in ipairs(list) do if set[v.id] then out[#out + 1] = v.id end end
    return out
end

local function needs(o)
    local balls, chips = FindById(Config.Bases, o.base).balls, 0
    for _, id in ipairs(o.extras) do chips = chips + (FindById(Config.Extras, id).chips or 0) end
    for _, id in ipairs(o.sides) do chips = chips + (FindById(Config.Sides, id).chips or 0) end
    return balls, chips
end

local function markReady(o)
    o.status, o.at = 'ready', now()
    if GetPlayerName(o.src) then notify(o.src, ('הזמנה %d מוכנה, אפשר לאסוף מהדלפק'):format(o.number), 'good') end
end

---------------------------------------------------------------- customers
function Rpc.order(src, data)
    if type(data) ~= 'table' or not atPoint(src, 'order') then return { err = 'צריך לעמוד ליד דלפק ההזמנות' } end
    local base = type(data.base) == 'string' and FindById(Config.Bases, data.base)
    if not base then return { err = 'צריך לבחור מנה' } end
    local method = data.method == 'bank' and 'bank' or 'cash'
    local owner, active = Bridge.identifier(src), 0
    for _, o in ipairs(orders) do if o.owner == owner then active = active + 1 end end
    if active >= Config.MaxOrdersPerPlayer then return { err = 'כבר יש לך הזמנות פתוחות' } end

    local o = { owner = owner, src = src, status = 'waiting', base = base.id, method = method, at = now(),
        extras = pick(Config.Extras, data.extras), sides = pick(Config.Sides, data.sides), price = base.price }
    for _, id in ipairs(o.extras) do o.price = o.price + FindById(Config.Extras, id).price end
    for _, id in ipairs(o.sides) do o.price = o.price + FindById(Config.Sides, id).price end
    if not Bridge.charge(src, method, o.price) then
        return { err = method == 'cash' and 'אין לך מספיק מזומן' or 'אין לך מספיק כסף בבנק' }
    end
    o.number, nextNumber = nextNumber, nextNumber % 999 + 1
    orders[#orders + 1] = o
    for w in pairs(onDuty) do notify(w, ('הזמנה חדשה: %d'):format(o.number), 'info') end
    publish()
    return { ok = true, number = o.number }
end

function Rpc.cancel(src, number)
    local o = findOrder(number)
    if not o or o.owner ~= Bridge.identifier(src) or o.status ~= 'waiting' then return { err = 'אי אפשר לבטל את ההזמנה' } end
    removeOrder(o)
    refund(o)
    publish()
    return { ok = true }
end

function Rpc.collect(src)
    if not atPoint(src, 'pickup') then return { err = 'צריך לעמוד ליד דלפק האיסוף' } end
    if meals[src] then return { err = 'קודם צריך לאכול את המנה שביד' } end
    local owner = Bridge.identifier(src)
    for _, o in ipairs(orders) do
        if o.owner == owner and o.status == 'ready' then
            removeOrder(o)
            meals[src] = { order = o, at = now() }
            publish()
            return { ok = true, base = o.base }
        end
    end
    return { err = 'אין לך הזמנה מוכנה' }
end

function Rpc.eatstart(src)
    if not meals[src] then return { err = 'אין לך אוכל ביד' } end
    meals[src].eating = now()
    return { ok = true }
end

function Rpc.eatdone(src)
    local m = meals[src]
    if not m or not m.eating or now() - m.eating < 6000 then return { err = 'לא סיימת לאכול' } end
    meals[src] = nil
    local hunger, thirst = FindById(Config.Bases, m.order.base).hunger, 0
    for _, id in ipairs(m.order.sides) do
        local s = FindById(Config.Sides, id)
        hunger, thirst = hunger + (s.hunger or 0), thirst + (s.thirst or 0)
    end
    Bridge.feed(src, hunger, thirst)
    return { ok = true }
end

function Rpc.sit(src, i)
    if math.type(i) ~= 'integer' or i < 1 or i > #Config.Tables * SeatsPerTable then return { err = 'אין כיסא כזה' } end
    local t = Config.Tables[(i - 1) // SeatsPerTable + 1]
    if not near(src, t.x, t.y, 5.0) then return { err = 'הכיסא רחוק מדי' } end
    if seats[i] and seats[i] ~= src then return { err = 'הכיסא תפוס' } end
    for k, v in pairs(seats) do if v == src then seats[k] = nil end end
    seats[i] = src
    publish()
    return { ok = true }
end

function Rpc.stand(src)
    for k, v in pairs(seats) do if v == src then seats[k] = nil end end
    publish()
    return { ok = true }
end

---------------------------------------------------------------- staff
local function leaveDuty(src)
    onDuty[src] = nil
    for id, s in pairs(sessions) do if s.src == src then endSession(id, true) end end
end

function Rpc.duty(src)
    if onDuty[src] then
        leaveDuty(src)
        publish()
        return { ok = true, duty = false }
    end
    if not atPoint(src, 'duty') then return { err = 'צריך לעמוד ליד עמדת המשמרת' } end
    if not Bridge.hasJob(src) then return { err = 'רק עובדי המסעדה יכולים להיכנס למשמרת' } end
    onDuty[src] = true
    publish()
    return { ok = true, duty = true }
end

function Rpc.start(src, id)
    local st = type(id) == 'string' and Config.Stations[id]
    if not st or not canWork(src) then return { err = 'צריך להיות במשמרת' } end
    if not atPoint(src, id) then return { err = 'רחוק מדי מהעמדה' } end
    if sessions[id] then return { err = 'העמדה תפוסה' } end
    if stock[st.gives] >= Config.MaxStock then return { err = 'המגש מלא' } end
    local amount = st.amount
    if st.takes then
        amount = math.min(amount, stock[st.takes])
        if amount < 1 then
            return { err = st.takes == 'rawBalls' and 'אין כדורים מוכנים לטיגון, קודם צריך לגלגל' or 'אין צ׳יפס חתוך, קודם צריך לחתוך' }
        end
        stock[st.takes] = stock[st.takes] - amount
    end
    sessions[id] = { src = src, at = now(), amount = amount }
    publish()
    return { ok = true, amount = amount }
end

function Rpc.finish(src, id, cancelled)
    local s = type(id) == 'string' and sessions[id]
    if not s or s.src ~= src then return { err = 'העמדה התפנתה' } end
    local st, elapsed = Config.Stations[id], now() - s.at
    local result = 'ok'
    if cancelled then
        -- food that has already been in the oil too long is not returned to the tray
        endSession(id, st.kind ~= 'fry' or elapsed < st.seconds * 1000 * st.from)
        publish()
        return { ok = true, result = 'cancelled' }
    end
    if st.kind == 'press' then
        if elapsed < (st.presses - 1) * Config.PressCooldown * 0.9 then return { err = 'מהר מדי' } end
    else
        local total = st.seconds * 1000
        if elapsed < total * st.from then return { ok = true, result = 'early' } end
        if elapsed > total * st.to + 400 then result = 'burnt' end -- 400ms of network slack
    end
    endSession(id, false)
    if result == 'ok' then addStock(st.gives, s.amount) end
    publish()
    return { ok = true, result = result, amount = s.amount }
end

local function same(a, b)
    if #a ~= #b then return false end
    for i = 1, #a do if a[i] ~= b[i] then return false end end
    return true
end

function Rpc.build(src, data)
    if type(data) ~= 'table' or not canWork(src) then return { err = 'צריך להיות במשמרת' } end
    if not atPoint(src, 'build') then return { err = 'רחוק מדי מהעמדה' } end
    local o = findOrder(data.number)
    if not o or o.status ~= 'waiting' then return { err = 'ההזמנה כבר טופלה' } end
    if data.base ~= o.base or not same(pick(Config.Extras, data.extras), o.extras) or not same(pick(Config.Sides, data.sides), o.sides) then
        return { err = 'המנה לא תואמת להזמנה, כדאי לבדוק שוב את הפתק' }
    end
    local balls, chips = needs(o)
    if stock.balls < balls then return { err = ('חסרים כדורי פלאפל: צריך %d, יש %d'):format(balls, stock.balls) } end
    if stock.chips < chips then return { err = ('חסר צ׳יפס: צריך %d, יש %d'):format(chips, stock.chips) } end
    stock.balls, stock.chips = stock.balls - balls, stock.chips - chips
    markReady(o)
    publish()
    local wage = math.floor(o.price * Config.WorkerShare)
    Bridge.pay(src, 'cash', wage)
    return { ok = true, wage = Bridge.framework() ~= 'standalone' and wage or 0 }
end

---------------------------------------------------------------- plumbing
RegisterNetEvent('pix_falafel:rpc', function(id, name, ...)
    local src = source
    local fn = type(name) == 'string' and Rpc[name]
    if not fn then return end
    local res
    if lastCall[src] and now() - lastCall[src] < 100 then
        res = { err = 'רגע, לאט' }
    else
        lastCall[src] = now()
        local ok, out = pcall(fn, src, ...)
        if not ok then print(('[pix_falafel] %s: %s'):format(name, out)) end
        res = ok and out or { err = 'משהו השתבש, נסו שוב' }
    end
    TriggerClientEvent('pix_falafel:reply', src, id, res)
end)

AddEventHandler('playerDropped', function()
    local src = source
    leaveDuty(src)
    for k, v in pairs(seats) do if v == src then seats[k] = nil end end
    meals[src], placing[src], lastCall[src] = nil, nil, nil
    publish()
end)

-- A returning player gets a new server id: attach open orders to it again
RegisterNetEvent('pix_falafel:hello', function()
    local src = source
    local owner, changed = Bridge.identifier(src), false
    for _, o in ipairs(orders) do if o.owner == owner and o.src ~= src then o.src, changed = src, true end end
    if changed then publish() end
end)

-- Restricted command: allowed for anyone with the ace "command.falafelplace" (admins by default)
RegisterCommand('falafelplace', function(src)
    if src == 0 then print('[pix_falafel] use this command in game') return end
    placing[src] = true
    TriggerClientEvent('pix_falafel:place', src)
end, true)

RegisterNetEvent('pix_falafel:placed', function(loc)
    local src = source
    if not placing[src] then return end
    placing[src] = nil
    if type(loc) ~= 'table' then return end
    local clean = {}
    for _, k in ipairs({ 'x', 'y', 'z', 'h' }) do
        local v = loc[k]
        if type(v) ~= 'number' or v ~= v or math.abs(v) > 20000 then return end
        clean[k] = v + 0.0
    end
    location, seats = clean, {}
    SetResourceKvp('location', json.encode(location))
    GlobalState:set('pix_falafel_loc', location, true)
    publish()
    notify(src, 'המסעדה הוקמה כאן והמיקום נשמר', 'good')
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    for _, o in ipairs(orders) do refund(o) end
end)

CreateThread(function()
    local saved = GetResourceKvpString('location')
    location = saved and json.decode(saved) or Config.Location
    GlobalState:set('pix_falafel_loc', location, true)
    publish()
    while true do
        Wait(1000)
        local changed, t = false, now()
        for id, s in pairs(sessions) do
            if t - s.at > 60000 then endSession(id, false) changed = true end
        end
        for src in pairs(onDuty) do
            if not near(src, 0.0, 0.0, 80.0) then
                leaveDuty(src)
                TriggerClientEvent('pix_falafel:offduty', src)
                changed = true
            end
        end
        for i = #orders, 1, -1 do
            local o = orders[i]
            if t - o.at > Config.OrderExpireMinutes * 60000 then
                table.remove(orders, i)
                if o.status == 'waiting' then refund(o) end
                changed = true
            elseif o.status == 'waiting' and Config.NpcCook and not next(onDuty) and t - o.at > Config.NpcCookSeconds * 1000 then
                markReady(o)
                changed = true
            end
        end
        if changed then publish() end
    end
end)
