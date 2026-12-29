-- בדיקות לצד השרת מול חיקוי של FiveM ו-QBCore.  הרצה:  lua5.4 tests/run.lua
local clock, net, sent, timers, kvp = 1767000000, {}, {}, {}, {} -- 29.12.2025, יום שני
os.time = function() return clock end
local players, ents = {}, {}
local function noop() end

local function encode(v) -- העתקה עמוקה במקום JSON, כדי שהטעינה מחדש תהיה אמיתית
    if type(v) ~= 'table' then return v end
    local o = {}
    for k, x in pairs(v) do o[k] = encode(x) end
    return o
end
json = { encode = function(v) return type(v) == 'string' and '"' .. v .. '"' or encode(v) end, decode = encode }
vector3 = function(x, y, z) return { x = x, y = y, z = z } end
GetResourceState = function(n) return n == 'qb-core' and 'started' or 'missing' end
GetResourceKvpString = function(k) return kvp[k] end
SetResourceKvp = function(k, v) kvp[k] = v end
GetPlayerPed = function(s) return players[s] and s or 0 end
GetEntityCoords = function(s) if s > 1000 then return ents[s - 1000] end return players[s].pos end
GetEntityModel = function(s) return players[s].model end
GetHashKey = function(s) return s end
GetEntityHeading = function() return 0 end
PerformHttpRequest = function(url, cb, _, body) sent.http = body; cb(204) end
CreateVehicleServerSetter = function(_, _, x, y, z) ents[#ents + 1] = { x = x, y = y, z = z } return 1000 + #ents end
DoesEntityExist = function(e) return ents[e - 1000] ~= nil end
DeleteEntity = function(e) ents[e - 1000] = nil end
GetVehiclePedIsIn = function(s) return players[s].veh or 0 end
NetworkGetNetworkIdFromEntity = function(e) return e end
SetVehicleNumberPlateText = noop
GetPlayerName = function(s) return 'p' .. s end
GetPlayers = function() local o = {} for s in pairs(players) do o[#o + 1] = tostring(s) end return o end
GetGameTimer = function() return clock * 1000 end
local webhook = ''
GetConvar = function(n) return n == 'rabbanut_webhook' and webhook or 'on' end
SetTimeout = function(_, f) timers[#timers + 1] = f end
CreateThread, TriggerEvent, Wait = noop, noop, noop
GlobalState = {}
RegisterNetEvent = function(n, f)
    local old = net[n]
    net[n] = old and function(...) old(...) f(...) end or f
end
AddEventHandler = RegisterNetEvent
TriggerClientEvent = function(n, s, ...) sent[#sent + 1] = { n, s, ... } end
local exported = {}
exports = setmetatable({ ['qb-core'] = { GetCoreObject = function()
    return { Functions = { GetPlayer = function(s) return players[s] and players[s].qb end } }
end } }, { __call = function(_, n, f) exported[n] = f end })

local function join(s, job, grade, money)
    local data = { citizenid = 'C' .. s, charinfo = { firstname = 'שחקן', lastname = tostring(s) },
        job = { name = job, grade = { level = grade or 0 } }, money = { bank = money or 0 } }
    players[s] = { pos = vector3(0, 0, 0), model = 'mp_m_freemode_01', qb = { PlayerData = data, Functions = {
        RemoveMoney = function(a, n) data.money[a] = data.money[a] - n return true end,
        AddMoney = function(a, n) data.money[a] = data.money[a] + n return true end } } }
end
local function bank(s) return players[s].qb.PlayerData.money.bank end
local function at(s, c) players[s].pos = c end
local function boot()
    net, timers = {}, {}
    math.randomseed(1)
    for _, f in ipairs({ 'config.lua', 'server/bridge.lua', 'server/store.lua', 'server/places.lua', 'server/calendar.lua', 'server/main.lua',
        'server/food.lua', 'server/holidays.lua', 'server/community.lua', 'server/court.lua', 'server/breslov.lua', 'server/admin.lua', 'server/discord.lua' }) do dofile(f) end
end
local function call(s, name, data)
    clock = clock + 4 -- מעבר לחלון הגבלת הקצב
    source = s
    net['pix_rabbanut:action'](1, name, data)
    local last = sent[#sent]
    assert(last[1] == 'pix_rabbanut:reply' and last[2] == s, 'no reply to ' .. name)
    return last[4]
end
local function ok(r, m) assert(r.ok, (m or '') .. ' unexpected error: ' .. tostring(r.err)) end
local function no(r, m) assert(r.err and not r.ok, 'should be refused: ' .. m) end
local function runTimers() local t = timers; timers = {}; for _, f in ipairs(t) do f() end end

boot()
local ALL, CRIT = {}, {}
for _, c in ipairs(Config.Checklist) do ALL[c.id] = true; CRIT[c.id] = c.critical or nil end
local shop = Config.Restaurants[1]
join(1, 'burgershot', 0, 20000)  -- בעל מסעדה
join(2, 'rabbanut', 0)           -- משגיח
join(3, 'rabbanut', 3)           -- רב ראשי
join(4, 'unemployed', 0, 10000)  -- אזרח

-- בקשה
no(call(1, 'request', { id = shop.id, level = 'mehadrin' }), 'far from office')
at(1, Config.Office.coords); at(4, Config.Office.coords)
no(call(4, 'request', { id = shop.id, level = 'kosher' }), 'not an employee')
no(call(1, 'request', { id = shop.id, level = 'nope' }), 'bad level')
ok(call(1, 'request', { id = shop.id, level = 'mehadrin' }))
assert(bank(1) == 14000 and Store.db.treasury == 6000)
no(call(1, 'request', { id = shop.id, level = 'kosher' }), 'already pending')

-- בדיקה
local function inspect(s, checks, approve) return call(s, 'inspect', { id = shop.id, checks = checks, approve = approve }) end
at(2, shop.coords)
no(inspect(2, ALL, true), 'off duty')
ok(call(2, 'duty'))
no(inspect(4, ALL, true), 'civilian')
at(2, vector3(0, 0, 0)); no(inspect(2, ALL, true), 'inspector far away'); at(2, shop.coords)
no(inspect(2, {}, true), 'critical items failed')
no(inspect(2, CRIT, true), 'no stamped meat')
Store.db.stock[shop.id] = { n = 50, at = clock }; Store.db.stock.upnatom = { n = 50, at = clock }
ok(inspect(2, CRIT, true))
assert(exported.IsKosher(shop.id) == true and select(2, exported.IsKosher(shop.id)) == 'kosher', 'mehadrin must downgrade')
assert(bank(2) == 750 and Store.db.treasury == 5250)
no(inspect(2, ALL, true), 'no pending request, no second payment')

-- חידוש: התעודה הישנה בתוקף עד ההחלטה
ok(call(1, 'request', { id = shop.id, level = 'mehadrin' }))
local valid, lvl = exported.IsKosher(shop.id)
assert(valid and lvl == 'kosher')
ok(inspect(2, ALL, true))
assert(select(2, exported.IsKosher(shop.id)) == 'mehadrin')

-- משגיח לא בודק את עצמו
Restaurants.upnatom.coords = shop.coords
at(3, Config.Office.coords); ok(call(3, 'duty')); players[3].qb.PlayerData.money.bank = 9000
ok(call(3, 'request', { id = 'upnatom', level = 'kosher' }))
at(3, shop.coords)
no(call(3, 'inspect', { id = 'upnatom', checks = ALL, approve = true }), 'own request')

-- ביטול ותפוגה
no(call(2, 'revoke', { id = shop.id, reason = '  ' }), 'reason required')
ok(call(2, 'revoke', { id = shop.id, reason = 'נמצא שרימפס' }))
assert(exported.IsKosher(shop.id) == false)
ok(call(1, 'request', { id = shop.id, level = 'kosher' })); ok(inspect(2, ALL, true))
clock = clock + (Config.CertificateDays + 7 - Config.CertificateDays % 7) * 86400
assert(exported.IsKosher(shop.id) == false, 'certificate expires')

-- דיווח ושו"ת
at(4, shop.coords)
no(call(4, 'report', { id = shop.id, text = '' }), 'empty report')
ok(call(4, 'report', { id = shop.id, text = 'ראיתי צ׳יזבורגר' }))
no(call(4, 'report', { id = shop.id, text = 'שוב' }), 'report cooldown')
assert(call(4, 'state').reports == nil, 'civilians never see reports')
local rep = call(2, 'state').reports[1]
assert(rep and not rep.by and not rep.name, 'report stays anonymous')
ok(call(2, 'closeReport', { id = rep.id }))
ok(call(4, 'ask', { text = 'מותר במבה בפסח?' }))
no(call(4, 'ask', { text = 'ועוד אחת' }), 'one open question')
ok(call(2, 'answer', { id = call(2, 'state').questions[1].id, text = 'לספרדים מותר' }))
assert(call(4, 'state').myQuestions[1].answer == 'לספרדים מותר')

-- בית כנסת
at(4, Config.Office.coords); no(call(4, 'kippah', { id = 'black' }), 'not at synagogue')
at(4, Config.Synagogue.coords)
no(call(4, 'pray'), 'needs a kippah')
ok(call(4, 'kippah', { id = 'black' })); assert(call(4, 'state').kippah == 'black')
Store.db.settings.minyan = 2
at(1, Config.Synagogue.coords); players[1].model = 'mp_f_freemode_01'
ok(call(4, 'pray')); ok(call(1, 'pray')); assert(#timers == 1, 'one shared prayer')
sent = {}; runTimers()
local healed = 0
for _, e in ipairs(sent) do if e[1] == 'pix_rabbanut:heal' and e[3] == Config.MinyanHeal then healed = healed + 1 end end
assert(healed == 2, 'minyan bonus for both')
no(call(4, 'pray'), 'prayer cooldown')
ok(call(4, 'tefillin'))
for _, bad in ipairs({ -5, 0, 0 / 0, math.huge, '100', 1e8 }) do no(call(4, 'donate', { amount = bad }), 'bad amount') end
local before = bank(4); ok(call(4, 'donate', { amount = 100 })); assert(bank(4) == before - 100)
no(call(4, 'donate', { amount = 99999 }), 'not enough money')
at(4, Config.Mikveh.coords); ok(call(4, 'mikveh')); no(call(4, 'mikveh'), 'mikveh cooldown')

-- חתונה
for _, s in ipairs({ 1, 2, 4 }) do at(s, Config.Synagogue.coords) end
no(call(4, 'couple', { kind = 'wedding', a = 1, b = 2 }), 'only a rabbi')
no(call(2, 'couple', { kind = 'wedding', a = 1, b = 1 }), 'self marriage')
no(call(2, 'couple', { kind = 'wedding', a = 1, b = 99 }), 'missing player')
no(call(2, 'couple', { kind = 'divorce', a = 1, b = 4 }), 'not married')
local function propose(kind)
    ok(call(2, 'couple', { kind = kind, a = 1, b = 4 }))
    for i = #sent, 1, -1 do if sent[i][1] == 'pix_rabbanut:consent' then return sent[i][3].id end end
end
players[1].qb.PlayerData.money.bank = 20000
local c = propose('wedding')
no(call(3, 'consent', { id = c, accept = true }), 'outsider consent')
ok(call(1, 'consent', { id = c, accept = true })); ok(call(1, 'consent', { id = c, accept = true }))
assert(#Store.db.marriages == 0, 'both must agree')
ok(call(4, 'consent', { id = c, accept = true }))
assert(#Store.db.marriages == 1 and exported.GetSpouse(1) == 'C4' and bank(1) == 15000)
no(call(2, 'couple', { kind = 'wedding', a = 1, b = 4 }), 'already married')
c = propose('divorce'); ok(call(4, 'consent', { id = c, accept = false })); assert(#Store.db.marriages == 1, 'refused get')
c = propose('divorce'); source = 4; net['playerDropped'](); no(call(1, 'consent', { id = c, accept = true }), 'partner left')

-- שמירה אחרי הפעלה מחדש
boot(); assert(exported.GetSpouse(4) == 'C1' and Store.db.treasury > 0, 'data survives restart')

-- קופה ושבת
no(call(2, 'withdraw', { amount = 1 }), 'only chief')
no(call(3, 'withdraw', { amount = 1 }), 'chief off duty')
ok(call(3, 'duty')); no(call(3, 'withdraw', { amount = 1e8 }), 'more than treasury')
local t = Store.db.treasury; ok(call(3, 'withdraw', { amount = 100 })); assert(Store.db.treasury == t - 100)
ok(call(3, 'shabbat', { mode = 'on' })); assert(exported.IsShabbat() and GlobalState.pixShabbat)
at(4, Config.Synagogue.coords); no(call(4, 'donate', { amount = 1 }), 'no money on shabbat')
no(call(3, 'withdraw', { amount = 1 }), 'no withdraw on shabbat')
ok(call(3, 'shabbat', { mode = 'auto' })); assert(not exported.IsShabbat())
local function shabbatAt(iso) clock = iso; boot(); return exported.IsShabbat() end
assert(not shabbatAt(1767365999)) -- שישי 2.1.2026 16:59 בישראל
assert(shabbatAt(1767366000))     -- 17:00
assert(shabbatAt(1767455999))     -- שבת 17:59
assert(not shabbatAt(1767456000)) -- 18:00

-- הגבלת קצב ואירועים לא תקינים
source = 1
for _ = 1, 13 do net['pix_rabbanut:action'](1, 'state', nil) end
assert(sent[#sent][4].err, 'rate limited')
local n = #sent
net['pix_rabbanut:action'](1, 'nope', {}); net['pix_rabbanut:action']('x', {}, 5)
assert(#sent == n, 'unknown events ignored')

-- ===== גרסה 2 =====
clock = 1767600000 -- 5.1.2026, יום שני, 10:00 בישראל
boot(); sent = {}
for _, s in ipairs({ 2, 3 }) do ok(call(s, 'duty')) end
for _, s in ipairs({ 1, 2, 3, 4 }) do at(s, Config.Office.coords); players[s].qb.PlayerData.money.bank = 50000; players[s].model = 'mp_m_freemode_01' end

-- שוחט
join(5, 'shochet', 0, 0)
no(call(5, 'slaughter'), 'not at slaughterhouse'); no(call(4, 'slaughter'), 'not a shochet')
at(5, Config.Slaughter.coords)
no(call(5, 'stamp'), 'nothing to stamp')
ok(call(5, 'slaughter')); no(call(5, 'slaughter'), 'one job at a time'); runTimers()
assert(Store.db.meat.C5.raw == 5)
ok(call(5, 'slaughter')); at(5, vector3(0, 0, 0)); runTimers(); assert(Store.db.meat.C5.raw == 5, 'walked away, no meat')
at(5, Config.Slaughter.coords); Config.Meat.treifChance = 0; ok(call(5, 'stamp')); runTimers()
assert(Store.db.meat.C5.stamped == 5 and Store.db.meat.C5.raw == 0)
at(5, Config.Restaurants[2].coords); no(call(5, 'sellMeat', { id = 'pizzathis' }), 'dairy place')
at(5, shop.coords); local had = exported.GetMeatStock(shop.id)
ok(call(5, 'sellMeat', { id = shop.id })); assert(bank(5) == 600 and exported.GetMeatStock(shop.id) == had + 5)
no(call(5, 'sellMeat', { id = shop.id }), 'sold already')
assert(exported.UseMeat(shop.id, 1) and not exported.UseMeat(shop.id, 1e6) and not exported.UseMeat('x', 1))

-- קנסות
at(1, Config.Office.coords); at(2, shop.coords)
no(call(2, 'fine', { id = shop.id, amount = 1e7, reason = 'x' }), 'huge fine'); no(call(4, 'fine', { id = shop.id, amount = 5, reason = 'x' }), 'civilian')
ok(call(2, 'fine', { id = shop.id, amount = 1000, reason = 'מטבח מלוכלך' }))
no(call(2, 'fine', { id = shop.id, amount = 1000, reason = 'שוב' }), 'fine cooldown')
no(call(1, 'request', { id = shop.id, level = 'kosher' }), 'unpaid fine')
ok(call(1, 'payFine', { id = call(1, 'state').fines[1].id })); assert(bank(1) == 49000)
assert(#call(4, 'state').fines == 0)

-- הפרות שבת
ok(call(1, 'request', { id = shop.id, level = 'kosher' })); ok(inspect(2, ALL, true))
no(call(2, 'violation', { id = shop.id }), 'not shabbat'); assert(exported.ReportSale(shop.id) == nil)
ok(call(3, 'shabbat', { mode = 'on' }))
assert(exported.ReportSale(shop.id) == 'warning'); assert(exported.ReportSale(shop.id) == nil, 'once per shabbat')
clock = clock + 7 * 86400
assert(exported.ReportSale(shop.id) == 'revoked' and exported.IsKosher(shop.id) == false)
ok(call(3, 'shabbat', { mode = 'auto' }))

-- בשר וחלב
assert(exported.Ate(4, 'meat') and exported.Ate(4, 'dairy'), 'not observant')
ok(call(4, 'observant')); exported.Ate(4, 'meat'); assert(exported.Ate(4, 'dairy') == false)
clock = clock + 1801; assert(exported.Ate(4, 'dairy'))
net['ox_inventory:usedItem'](4, 'burger'); assert(exported.Ate(4, 'dairy') == false)

-- חגים
for _, s in ipairs({ 1, 2, 3, 4 }) do at(s, Config.Synagogue.coords); call(s, 'kippah', { id = 'black' }) end
no(call(4, 'candle'), 'not hanukkah'); no(call(4, 'holiday', { mode = 'purim' }), 'only chief'); no(call(3, 'holiday', { mode = 'zzz' }), 'bad holiday')
ok(call(3, 'holiday', { mode = 'hanukkah' })); ok(call(4, 'candle')); no(call(4, 'candle'), 'one candle a day')
clock = clock + 86400; ok(call(4, 'candle'), 'next day')
ok(call(3, 'holiday', { mode = 'purim' })); no(call(4, 'mishloach', { target = 4 }), 'to self'); no(call(4, 'mishloach', { target = 99 }), 'missing')
ok(call(4, 'mishloach', { target = 1 })); no(call(4, 'mishloach', { target = 1 }), 'once a day')
ok(call(3, 'holiday', { mode = 'chametz' })); ok(call(4, 'chametz'))
local spots for i = #sent, 1, -1 do if sent[i][1] == 'pix_rabbanut:hunt' then spots = sent[i][3] break end end
spots = encode(spots); local b4 = bank(4)
at(4, vector3(0, 0, 0)); no(call(4, 'foundChametz', { i = 1 }), 'far from chametz')
for i, s in ipairs(spots) do at(4, vector3(s.x, s.y, 0)); ok(call(4, 'foundChametz', { i = i })); no(call(4, 'foundChametz', { i = i }), 'same spot twice') end
assert(bank(4) == b4 + Config.ChametzReward); at(4, Config.Synagogue.coords); no(call(4, 'chametz'), 'reward once a day')
ok(call(3, 'holiday', { mode = 'rosh' })); no(call(4, 'shofar'), 'civilian shofar'); ok(call(2, 'shofar'))
ok(call(3, 'holiday', { mode = 'auto' }))

-- קהילה
at(2, Config.Synagogue.coords)
ok(call(2, 'aliyah', { target = 4, bar = true })); no(call(2, 'aliyah', { target = 4 }), 'one aliyah a day')
clock = clock + 86400; no(call(2, 'aliyah', { target = 4, bar = true }), 'one bar mitzvah')
ok(call(1, 'stand')); no(call(1, 'useStand', { owner = 1 }), 'own stand'); ok(call(4, 'useStand', { owner = 1 })); no(call(4, 'useStand', { owner = 1 }), 'once a day')
assert(call(1, 'state').points == 1); source = 1; net['playerDropped'](); no(call(4, 'useStand', { owner = 1 }), 'stand closed')
no(call(2, 'bury', { name = 'פלוני' }), 'not in cemetery'); at(2, Config.Cemetery.coords)
ok(call(2, 'bury', { name = 'פלוני', text = 'נוח על משכבך' })); no(call(2, 'bury', { name = 'אלמוני' }), 'too close')
local g = Store.db.graves[1].id; at(4, Config.Cemetery.coords); ok(call(4, 'kaddish', { id = g })); no(call(4, 'kaddish', { id = g }), 'kaddish once')
no(call(2, 'removeGrave', { id = g }), 'only chief')

-- בית דין
at(4, Config.Office.coords); at(1, Config.Office.coords)
no(call(4, 'fileCase', { target = 4, text = 'x', amount = 1 }), 'sue self'); no(call(4, 'fileCase', { target = 1, text = 'x', amount = 1e8 }), 'too much')
ok(call(4, 'fileCase', { target = 1, text = 'לא החזיר חוב', amount = 5000 })); no(call(4, 'fileCase', { target = 1, text = 'עוד', amount = 1 }), 'one open case')
local case = call(4, 'state').myCases[1].id
no(call(2, 'rule', { id = case, text = 'א' }), 'grade too low'); no(call(3, 'rule', { id = case, text = 'א' }), 'no hearing yet')
ok(call(3, 'schedule', { id = case, when = 'מחר' })); no(call(3, 'rule', { id = case, text = 'א', award = 6000 }), 'above claim')
ok(call(3, 'rule', { id = case, text = 'ישלם', award = 4000 })); no(call(4, 'collectCase', { id = case }), 'not paid yet')
local b1, b4b = bank(1), bank(4); no(call(4, 'payCase', { id = case }), 'wrong payer')
ok(call(1, 'payCase', { id = case })); no(call(1, 'payCase', { id = case }), 'double pay')
ok(call(4, 'collectCase', { id = case })); no(call(4, 'collectCase', { id = case }), 'double collect')
assert(bank(1) == b1 - 4000 and bank(4) == b4b + 4000)

-- ניהול
at(3, vector3(10, 20, 30)); no(call(2, 'movePlace', { key = 'office' }), 'only chief'); no(call(3, 'movePlace', { key = 'nope' }), 'bad key')
ok(call(3, 'movePlace', { key = 'office' })); ok(call(3, 'addRestaurant', { label = 'שווארמה', job = '' }))
ok(call(3, 'removeRestaurant', { id = 'beanmachine' })); no(call(3, 'settings', { minyan = 0, utcOffset = 2 }), 'zero minyan')
boot()
assert(Places.office.x == 10 and not Restaurants.beanmachine and #RestaurantList == 4 and RestaurantList[4].coords.y == 20, 'places survive restart')
assert(exported.IsKosher(RestaurantList[4].id) == false)

-- דיסקורד
webhook = 'https://example.invalid/hook'; ok(call(3, 'duty')); ok(call(3, 'withdraw', { amount = 1 }))
assert(sent.http and sent.http:find('"parse":%[%]'), 'webhook body')

-- ברסלב
clock = 1768200000 -- 12.1.2026, יום שני
boot(); sent = {}
join(6, 'unemployed'); join(7, 'unemployed'); join(8, 'unemployed')
at(6, Config.Breslov.coords); no(call(6, 'van', { model = 1 }), 'van needs kippah')
for _, s in ipairs({ 6, 7, 8 }) do at(s, Config.Synagogue.coords); ok(call(s, 'kippah', { id = 'breslov' })) end
no(call(6, 'van', { model = 1 }), 'not at center'); at(6, Config.Breslov.coords); at(7, Config.Breslov.coords); at(8, vector3(5000, 0, 0))
no(call(6, 'van', { model = 9 }), 'no such van'); no(call(6, 'music', { on = 'van', song = 1 }), 'no van yet')
timers = {}; ok(call(6, 'van', { model = 1 })); runTimers(); assert(#GlobalState.pixVans == 1 and GlobalState.pixVans[1].net)
no(call(6, 'dance'), 'no music'); no(call(6, 'music', { on = 'van', song = 99 }), 'no such song'); no(call(7, 'music', { on = 'van', song = 1 }), 'not his van')
ok(call(6, 'music', { on = 'van', song = 2 })); assert(GlobalState.pixVans[1].song == 2)
players[7].veh = GlobalState.pixVans[1].net; ok(call(7, 'music', { on = 'van', song = 1 }), 'passenger picks'); no(call(7, 'dance'), 'inside van'); players[7].veh = nil
timers = {}; ok(call(6, 'dance')); ok(call(7, 'dance', { roof = true })); no(call(8, 'dance'), 'far from music'); sent = {}; runTimers()
assert(sent[1][1] == 'pix_rabbanut:heal' and sent[1][3] == 20, 'dancing with a friend heals more')
timers = {}; ok(call(6, 'dance')); ok(call(6, 'danceStop')); sent = {}; runTimers(); assert(#sent == 0, 'stopped early')
ok(call(8, 'speaker')); ok(call(8, 'music', { on = 'speaker', song = 3 })); assert(GlobalState.pixSpeakers[1].song == 3)
no(call(6, 'silence'), 'civilian silence')
ok(call(6, 'book', { target = 7 })); no(call(6, 'book', { target = 7 }), 'one book a day'); no(call(6, 'book', { target = 8 }), 'far target'); no(call(6, 'book', { target = 6 }), 'self')
no(call(6, 'alone'), 'someone is near'); ok(call(8, 'alone')); no(call(8, 'alone'), 'alone cooldown')
ok(call(3, 'duty')); ok(call(3, 'shabbat', { mode = 'on' })); Rab.breslovTick()
assert(#GlobalState.pixSpeakers == 0 and not GlobalState.pixVans[1].song, 'music stops for shabbat'); no(call(6, 'music', { on = 'van', song = 1 }), 'shabbat music')
ok(call(3, 'shabbat', { mode = 'auto' })); at(6, vector3(0, 0, 0)); no(call(6, 'van'), 'return only at center'); at(6, Config.Breslov.coords); ok(call(6, 'van')); assert(#GlobalState.pixVans == 0)
ok(call(6, 'van', { model = 2 })); source = 6; net['playerDropped'](); assert(#GlobalState.pixVans == 0, 'van removed with player')

-- יום טוב: ראש השנה תשפ"ז, 12-13.9.2026
local function restAt(t) clock = t; boot(); return select(2, Rab.rest()) end
assert(restAt(1789311600) == 'ראש השנה') -- ראשון 13.9.2026 בצהריים
assert(restAt(1789398000) == nil)        -- שני
print('rabbanut OK')

-- DUMP_CALENDAR = יום התחלה: מחזיר 40 שנה של תאריכים, להשוואה מול לוח חיצוני
if DUMP_CALENDAR then
    local out = {}
    for rd = DUMP_CALENDAR, DUMP_CALENDAR + 14609 do
        local y, m, d = Calendar.hebrew(rd)
        out[#out + 1] = y .. '|' .. m .. '|' .. d
    end
    return table.concat(out, '\n')
end
