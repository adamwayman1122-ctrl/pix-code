-- בדיקות לצד השרת מול חיקוי של FiveM ו-QBCore.  הרצה:  lua5.4 tests/run.lua
local clock, net, sent, timers, kvp = 1767000000, {}, {}, {}, {} -- 29.12.2025, יום שני
os.time = function() return clock end
local players = {}
local function noop() end

local function encode(v) -- העתקה עמוקה במקום JSON, כדי שהטעינה מחדש תהיה אמיתית
    if type(v) ~= 'table' then return v end
    local o = {}
    for k, x in pairs(v) do o[k] = encode(x) end
    return o
end
json = { encode = encode, decode = encode }
vector3 = function(x, y, z) return { x = x, y = y, z = z } end
GetResourceState = function(n) return n == 'qb-core' and 'started' or 'missing' end
GetResourceKvpString = function(k) return kvp[k] end
SetResourceKvp = function(k, v) kvp[k] = v end
GetPlayerPed = function(s) return players[s] and s or 0 end
GetEntityCoords = function(s) return players[s].pos end
GetEntityModel = function(s) return players[s].model end
GetHashKey = function(s) return s end
GetPlayerName = function(s) return 'p' .. s end
GetPlayers = function() local o = {} for s in pairs(players) do o[#o + 1] = tostring(s) end return o end
GetGameTimer = function() return clock * 1000 end
GetConvar = function() return 'on' end
SetTimeout = function(_, f) timers[#timers + 1] = f end
CreateThread, TriggerEvent, Wait = noop, noop, noop
GlobalState = {}
RegisterNetEvent = function(n, f) net[n] = f end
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
    for _, f in ipairs({ 'config.lua', 'server/bridge.lua', 'server/store.lua', 'server/main.lua' }) do dofile(f) end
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
Config.Restaurants[4].coords = shop.coords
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
Config.MinyanSize = 2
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
print('rabbanut OK')
