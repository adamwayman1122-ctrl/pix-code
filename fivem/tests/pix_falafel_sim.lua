-- Runs the real server and two real clients against stubbed FiveM natives.
-- Usage (from fivem/pix_falafel): lua5.4 ../tests/pix_falafel_sim.lua [standalone|esx|qb]
local FW = arg[1] or 'qb'
local clock, threads, events = 1000, {}, {}
local V = {}
V.__index = V
V.__sub = function(a, b) return setmetatable({ x = a.x - b.x, y = a.y - b.y, z = (a.z or 0) - (b.z or 0) }, V) end
V.__add = function(a, b) return setmetatable({ x = a.x + b.x, y = a.y + b.y, z = (a.z or 0) + (b.z or 0) }, V) end
V.__len = function(a) return math.sqrt(a.x ^ 2 + a.y ^ 2 + (a.z or 0) ^ 2) end
local function vec(x, y, z) return setmetatable({ x = x, y = y, z = z }, V) end
local function copy(v)
    if type(v) ~= 'table' then return v end
    local o = {} for k, x in pairs(v) do o[k] = copy(x) end return o
end
local function spawn(f, ...)
    local a = table.pack(...)
    threads[#threads + 1] = { co = coroutine.create(function() f(table.unpack(a, 1, a.n)) end), at = clock }
end
local function step()
    clock = clock + 10
    for _, t in ipairs({ table.unpack(threads) }) do
        if t.at <= clock and coroutine.status(t.co) == 'suspended' then
            local ok, w = coroutine.resume(t.co)
            if not ok then error(debug.traceback(t.co, w)) end
            t.at = clock + (type(w) == 'number' and w or 0)
        end
    end
    for i = #threads, 1, -1 do if coroutine.status(threads[i].co) == 'dead' then table.remove(threads, i) end end
end
local function run(ms) for _ = 1, ms // 10 do step() end end

local kvp, bag, envs, players, money, meta = {}, {}, {}, {}, { { cash = 100, bank = 500 }, { cash = 0, bank = 0 } }, { { hunger = 20, thirst = 20 }, { hunger = 50, thirst = 50 } }
local allowed = { exports = 1, source = 1 }
local function env(files, api)
    local handlers = {}
    local e = {
        CreateThread = spawn, Wait = function(ms) coroutine.yield(ms) end, GetGameTimer = function() return clock end,
        RegisterNetEvent = function(n, f) if f then handlers[n] = f end end, AddEventHandler = function(n, f) handlers[n] = handlers[n] or f end,
        GetCurrentResourceName = function() return 'pix_falafel' end,
        vector3 = vec, vector2 = vec, joaat = function(s) return s end,
        json = { encode = function(t) local function j(v) if type(v) ~= 'table' then return tostring(v) end local k = {} for a in pairs(v) do k[#k + 1] = a end table.sort(k, function(a, b) return tostring(a) < tostring(b) end) local o = '{' for _, a in ipairs(k) do o = o .. tostring(a) .. '=' .. j(v[a]) .. ';' end return o .. '}' end return j(t) end,
            decode = function() return nil end },
        GlobalState = setmetatable({ set = function(_, k, v) bag[k] = copy(v) end }, { __index = function(_, k) return copy(bag[k]) end }),
    }
    for k, v in pairs(api) do e[k] = v end
    setmetatable(e, { __index = function(_, k)
        if _G[k] ~= nil then return _G[k] end
        if k:match('^[A-Z]') and not (k == 'DrawTexturedPoly') then return function() return 1 end end
    end })
    for _, f in ipairs(files) do assert(loadfile(f, 't', e))() end
    e.handlers = handlers
    return e
end

local commands = {}
local function qbPlayer(src)
    return { PlayerData = { money = money[src], metadata = meta[src], job = { name = 'falafel' } }, Functions = {
        RemoveMoney = function(m, a) money[src][m] = money[src][m] - a return true end,
        AddMoney = function(m, a) money[src][m] = money[src][m] + a return true end,
        SetMetaData = function(k, v) meta[src][k] = v end } }
end
local function esxPlayer(src)
    local n = { money = 'cash', bank = 'bank' }
    return { job = { name = 'falafel' }, getAccount = function(a) return { money = money[src][n[a]] } end,
        removeAccountMoney = function(a, x) money[src][n[a]] = money[src][n[a]] - x end,
        addAccountMoney = function(a, x) money[src][n[a]] = money[src][n[a]] + x end }
end
local server
local function toClient(n, src, ...)
    if envs[src] and envs[src].handlers[n] then spawn(envs[src].handlers[n], table.unpack(copy({ ... }), 1, select('#', ...)))
    elseif n == 'esx_status:add' then local k, v = ... meta[src][k] = math.min(100, meta[src][k] + v / 10000) end
end
server = env({ 'config.lua', 'shared.lua', 'server/bridge.lua', 'server/main.lua' }, {
    GetResourceState = function(r) return (r == 'qb-core' and FW == 'qb' or r == 'es_extended' and FW == 'esx') and 'started' or 'missing' end,
    exports = { ['qb-core'] = { GetCoreObject = function() return { Functions = { GetPlayer = qbPlayer } } end },
        es_extended = { getSharedObject = function() return { GetPlayerFromId = esxPlayer } end } },
    TriggerClientEvent = toClient, GetConvar = function() return 'on' end,
    GetPlayerPed = function(s) return s end, GetEntityCoords = function(s) return players[s].pos end,
    GetPlayerName = function(s) return players[s] and 'p' .. s end, GetPlayerIdentifierByType = function(s) return 'license:' .. s end,
    SetResourceKvp = function(k, v) kvp[k] = v end, GetResourceKvpString = function() return nil end,
    RegisterCommand = function(n, f, restricted) assert(restricted) commands[n] = f end,
})
local function send(src, n, ...) local a = table.pack(...) spawn(function() server.source = src server.handlers[n](table.unpack(copy(a), 1, a.n)) end) end

local objects = 0
local function client(src)
    local p = { pos = vec(-1270, -3380, 14.94), heading = 0, keys = {}, ui = {}, toasts = {}, nui = {} }
    players[src] = p
    envs[src] = env({ 'config.lua', 'shared.lua', 'client/world.lua', 'client/main.lua' }, {
        TriggerServerEvent = function(n, ...) send(src, n, ...) end,
        SetTimeout = function(ms, f) spawn(function() coroutine.yield(ms) f() end) end,
        promise = { new = function() return { resolve = function(s, v) s.done, s.v = true, v end } end },
        Citizen = { Await = function(x) while not x.done do coroutine.yield(0) end return x.v end },
        SendNUIMessage = function(m) p.ui[m.action] = m if m.action == 'toast' then p.toasts[#p.toasts + 1] = m.text end end,
        RegisterNUICallback = function(n, f) p.nui[n] = function(d) spawn(f, d, function(r) p.reply = r end) end end,
        PlayerPedId = function() return src end, PlayerId = function() return src end, GetPlayerServerId = function() return src end,
        GetEntityCoords = function() return p.pos end, GetEntityHeading = function() return p.heading end,
        SetEntityCoords = function(_, x, y, z) p.pos = vec(x, y, z + 1.0) end,
        IsControlJustPressed = function(_, k) if p.keys[k] then p.keys[k] = nil return true end return false end,
        IsEntityDead = function() return false end, IsPedInAnyVehicle = function() return false end,
        IsModelInCdimage = function() return true end, GetModelDimensions = function() return vec(-0.5, -0.4, 0.0), vec(0.5, 0.4, 0.9) end,
        GetGroundZFor_3dCoord = function() return true, 13.94 end, GetGameplayCamRot = function() return vec(0, 0, 30) end,
        CreateObjectNoOffset = function() objects = objects + 1 return objects end, CreateDui = function() return 1 end,
        GetEntityHealth = function() return 150 end, GetEntityMaxHealth = function() return 200 end,
    })
    return p
end

local a, b = client(1), client(2) -- 1 is the customer, 2 is the cook
run(1500)
local E = { E = 38, X = 73, G = 47, BACK = 177 }
local function at(p, id) local q = server.Points[id] local x, y = server.ToWorld(server.Config.Location, q.x, q.y) p.pos = vec(x, y, 14.94) run(100) end
local function press(p, k) p.keys[E[k]] = true run(200) end
local function eq(x, y, msg) if x ~= y then error(('%s: expected %s, got %s (last toasts: %s | %s)'):format(msg, y, x, a.toasts[#a.toasts], b.toasts[#b.toasts]), 2) end print('ok  ' .. msg) end
local function S() return bag.pix_falafel end
local free = FW == 'standalone'

eq(S().staff, 0, 'nobody on duty at start')
eq(objects, 2 * (3 + 1 + 4 + 2 + 3 + 3 + 1 + 1 + 6 * 6), 'all props spawned for both clients')

at(a, 'order') press(a, 'E')
eq(a.ui.order ~= nil, true, 'order menu opens')
a.nui.order({ base = 'pita', extras = { 'chips', 'tahini', 'bogus', 'chips' }, sides = { 'drink' }, method = 'cash' }) run(300)
eq(a.reply.ok, true, 'order accepted')
eq(money[1].cash, free and 100 or 64, 'customer paid 25+3+8, unknown and duplicate extras ignored')

at(b, 'fryballs') press(b, 'E')
eq(S().busy.fryballs, nil, 'off duty player cannot cook')
at(b, 'duty') press(b, 'E')
eq(S().staff, 1, 'cook on duty')
at(b, 'fryballs') press(b, 'E')
eq(S().busy.fryballs, nil, 'cannot fry without raw balls')
for _ = 1, 2 do
    at(b, 'mash') press(b, 'E')
    for _ = 1, 8 do press(b, 'E') run(600) end
    run(300)
end
eq(S().stock.rawBalls, 16, 'two batches of balls rolled')
at(b, 'fryballs') press(b, 'E') run(2000) press(b, 'E')
eq(S().busy.fryballs, true, 'taking out raw balls is refused')
run(7500) press(b, 'E') run(300)
eq(S().stock.balls, 8, 'golden balls reach the tray')
press(b, 'E') run(15000)
eq(S().stock.balls, 8, 'burnt batch is thrown away')
eq(S().stock.rawBalls, 0, 'burnt batch used its raw balls')
at(b, 'cut') press(b, 'E') for _ = 1, 6 do press(b, 'E') run(600) end run(300)
eq(S().stock.rawChips, 4, 'potatoes cut')
at(b, 'frychips') press(b, 'E') press(b, 'BACK') run(300)
eq(S().stock.rawChips, 4, 'cancelled frying gives raw chips back')
press(b, 'E') run(8000) press(b, 'E') run(300)
eq(S().stock.chips, 4, 'chips fried')

at(a, 'pickup') a.keys[38] = true run(300) a.keys[38] = nil
eq(#S().orders, 1, 'cannot collect before it is ready')
at(b, 'build') press(b, 'E')
b.nui.build({ number = 1, base = 'pita', extras = { 'chips' }, sides = { 'drink' } }) run(300)
eq(S().orders[1].status, 'waiting', 'wrong dish refused')
b.nui.build({ number = 1, base = 'pita', extras = { 'tahini', 'chips' }, sides = { 'drink' } }) run(300)
eq(S().orders[1].status, 'ready', 'matching dish accepted')
eq(S().stock.balls, 2, 'six balls used') eq(S().stock.chips, 3, 'one portion of chips used')
eq(money[2].cash, free and 0 or 21, 'cook gets 60 percent')
b.nui.build({ number = 1, base = 'pita', extras = { 'tahini', 'chips' }, sides = { 'drink' } }) run(300)
eq(money[2].cash, free and 0 or 21, 'cannot be paid twice')
b.nui.close() run(100)

press(a, 'E') run(500)
eq(#S().orders, 0, 'order collected')
local seat = envs[1].World.seats[6]
a.pos = vec(seat.pos.x, seat.pos.y, 14.94) run(100) press(a, 'E') run(700)
eq(S().seats['6'], true, 'customer sits')
press(a, 'G') run(8000)
if not free then eq(meta[1].hunger, 70, 'hunger filled') eq(meta[1].thirst, 70, 'drink fills thirst') end
press(a, 'X') run(300)
eq(S().seats['6'], nil, 'seat is free after standing up')

b.pos = vec(0, 0, 0) run(1500)
eq(S().staff, 0, 'leaving the area ends the shift')
at(a, 'order')
local before = money[1].cash
a.nui.order({ base = 'half', extras = {}, sides = {}, method = 'cash' }) run(300)
a.nui.cancel({ number = 2 }) run(300)
eq(money[1].cash, before, 'cancelling refunds')
a.nui.order({ base = 'half', extras = {}, sides = {}, method = 'cash' }) run(22000)
eq(S().orders[1].status, 'ready', 'NPC cooks when nobody is on duty')

send(1, 'pix_falafel:placed', { x = 5, y = 5, z = 5, h = 0 }) run(100)
eq(bag.pix_falafel_loc.x, -1270.0, 'player cannot move the restaurant')
commands.falafelplace(2) run(200) b.pos = vec(200, 200, 14.94) b.keys[38] = true run(1500)
eq(math.floor(bag.pix_falafel_loc.y + 0.5), 212, 'admin moves the restaurant')
server.source = 1 server.handlers.playerDropped() run(100)
print('ALL PASSED (' .. FW .. ')')
