local E_KEY, X_KEY, G_KEY, BACK_KEY = 38, 73, 47, 177
local EMPTY = { stock = { rawBalls = 0, balls = 0, rawChips = 0, chips = 0 }, orders = {}, busy = {}, seats = {}, staff = 0 }
local state, loc = EMPTY, nil
local duty, busy, uiOpen, seat, meal, placing = false, false, nil, nil, nil, false
local blip, pending, nextId = nil, {}, 0

---------------------------------------------------------------- helpers
local function ui(action, data)
    data = data or {}
    data.action = action
    SendNUIMessage(data)
end

local function toast(text, kind) ui('toast', { text = text, kind = kind or 'info' }) end
RegisterNetEvent('pix_falafel:toast', toast)

local function call(name, ...)
    nextId = nextId + 1
    local id, p = nextId, promise.new()
    pending[id] = p
    TriggerServerEvent('pix_falafel:rpc', id, name, ...)
    SetTimeout(8000, function()
        if pending[id] then pending[id] = nil p:resolve({ err = 'השרת לא ענה, נסו שוב' }) end
    end)
    local res = Citizen.Await(p)
    if res.err then toast(res.err, 'bad') end
    return res
end
RegisterNetEvent('pix_falafel:reply', function(id, res)
    local p = pending[id]
    if p then pending[id] = nil p:resolve(res) end
end)

local lastPrompt = ''
local function prompt(keys)
    local s = json.encode(keys or {})
    if s ~= lastPrompt then lastPrompt = s ui('prompt', { keys = keys or {} }) end
end

local function anim(dict, name, flag, ms)
    RequestAnimDict(dict)
    local limit = GetGameTimer() + 3000
    while not HasAnimDictLoaded(dict) and GetGameTimer() < limit do Wait(0) end
    TaskPlayAnim(PlayerPedId(), dict, name, 4.0, -4.0, ms or -1, flag, 0.0, false, false, false)
end

local function faceStation(id)
    local p = Points[id]
    SetEntityHeading(PlayerPedId(), (loc.h + p.face) % 360.0)
end

local function setUi(name, data)
    uiOpen = name
    SetNuiFocus(name ~= nil, name ~= nil)
    ui(name or 'close', data)
end

---------------------------------------------------------------- food in hand
local function dropFood()
    if meal and meal.prop then DeleteEntity(meal.prop) end
    meal = nil
end

local function holdFood(base)
    local hash = joaat(base == 'plate' and 'prop_food_bs_tray_01' or 'prop_taco_01')
    RequestModel(hash)
    local limit = GetGameTimer() + 5000
    while not HasModelLoaded(hash) and GetGameTimer() < limit do Wait(0) end
    local ped = PlayerPedId()
    local c = GetEntityCoords(ped)
    local prop = CreateObject(hash, c.x, c.y, c.z, true, true, false)
    AttachEntityToEntity(prop, ped, GetPedBoneIndex(ped, 18905), 0.13, 0.05, 0.02, -50.0, 16.0, 60.0, true, true, false, true, 1, true)
    SetModelAsNoLongerNeeded(hash)
    meal = { prop = prop }
end

local function eat()
    busy = true
    prompt({})
    if call('eatstart').ok then
        ui('progress', { text = 'בתיאבון', ms = 7000 })
        for _ = 1, 3 do
            anim('mp_player_inteat@burger', 'mp_player_int_eat_burger', 49, 2300)
            Wait(2350)
        end
        ui('progress', {})
        if call('eatdone').ok then
            dropFood()
            local ped = PlayerPedId()
            SetEntityHealth(ped, math.min(GetEntityMaxHealth(ped), GetEntityHealth(ped) + 20))
        end
    else
        dropFood()
    end
    busy = false
end

---------------------------------------------------------------- sitting
local function sit(i)
    busy = true
    if call('sit', i).ok then
        local s = World.seats[i]
        seat = i
        -- same convention as esx_sit: half way between chair base and standing ped height
        TaskStartScenarioAtPosition(PlayerPedId(), 'PROP_HUMAN_SEAT_CHAIR_MP_PLAYER', s.pos.x, s.pos.y, s.pos.z + 0.5, s.h, 0, true, true)
        Wait(500)
    end
    busy = false
end

local function standUp()
    busy = true
    local s = World.seats[seat]
    seat = nil
    local ped = PlayerPedId()
    ClearPedTasksImmediately(ped)
    if s then SetEntityCoords(ped, s.out.x, s.out.y, s.out.z, false, false, false, false) end
    call('stand')
    busy = false
end

---------------------------------------------------------------- kitchen
local function work(id)
    busy = true
    prompt({})
    local st = Config.Stations[id]
    local res = call('start', id)
    if not res.ok then busy = false return end
    faceStation(id)
    local ped = PlayerPedId()
    FreezeEntityPosition(ped, true)
    local result

    if st.kind == 'press' then
        if id == 'mash' then anim('mini@repair', 'fixing_a_ped', 49)
        else anim('anim@amb@business@coc@coc_unpack_cut_left@', 'coke_cut_v4_coccutter', 49) end
        local done, readyAt = 0, 0
        ui('press', { text = st.text, total = st.presses, done = 0, kind = id })
        while done < st.presses do
            Wait(0)
            if IsControlJustPressed(0, BACK_KEY) or IsEntityDead(ped) then break end
            if IsControlJustPressed(0, E_KEY) and GetGameTimer() >= readyAt then
                done, readyAt = done + 1, GetGameTimer() + Config.PressCooldown
                ui('press', { text = st.text, total = st.presses, done = done, kind = id })
                PlaySoundFrontend(-1, 'NAV_UP_DOWN', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
            end
        end
        result = call('finish', id, done < st.presses)
    else
        anim('amb@prop_human_bbq@male@base', 'base', 49)
        ui('fry', { text = st.text, ms = st.seconds * 1000, from = st.from, to = st.to })
        local started = GetGameTimer()
        while not result do
            Wait(0)
            local t = (GetGameTimer() - started) / (st.seconds * 1000)
            if IsControlJustPressed(0, BACK_KEY) or IsEntityDead(ped) then
                result = call('finish', id, true)
            elseif IsControlJustPressed(0, E_KEY) or t >= 1.0 then
                if t < st.from then
                    toast('עוד לא מוכן, זה עדיין נא', 'info')
                else
                    result = call('finish', id, false)
                    if result.result == 'early' then result = nil end
                end
            end
        end
    end

    ui('work', {})
    ClearPedTasks(ped)
    FreezeEntityPosition(ped, false)
    if result.result == 'ok' then toast(('נוספו %d למגש'):format(result.amount), 'good')
    elseif result.result == 'burnt' then toast('נשרף! זורקים ומתחילים מחדש', 'bad') end
    busy = false
end

---------------------------------------------------------------- interaction
local me = GetPlayerServerId(PlayerId())
local function myOrders()
    local list = {}
    for _, o in ipairs(state.orders) do if o.src == me then list[#list + 1] = o end end
    return list
end

local actions = {
    order = function() setUi('order', { mine = myOrders() }) end,
    pickup = function()
        busy = true
        local r = call('collect')
        if r.ok then
            anim('mp_common', 'givetake1_a', 49, 1200)
            holdFood(r.base)
        end
        busy = false
    end,
    duty = function()
        busy = true
        local r = call('duty')
        if r.ok then
            duty = r.duty
            toast(duty and 'נכנסת למשמרת. בהצלחה!' or 'יצאת מהמשמרת', 'good')
        end
        busy = false
    end,
    build = function()
        faceStation('build')
        setUi('build', { state = state })
    end,
}

local function nearestPoint(pos)
    for id, p in pairs(Points) do
        if duty or not p.work then
            local x, y = ToWorld(loc, p.x, p.y)
            if #(vector2(pos.x, pos.y) - vector2(x, y)) < p.r then return id end
        end
    end
end

local function nearestSeat(pos)
    local best, dist = nil, 1.2
    for i, s in pairs(World.seats) do
        local d = #(pos - (s.pos + vector3(0.0, 0.0, 1.0)))
        if d < dist and not state.seats[tostring(i)] then best, dist = i, d end
    end
    return best
end

local function pointText(id)
    if id == 'order' then return 'להזמין אוכל' end
    if id == 'duty' then return duty and 'לצאת מהמשמרת' or 'להיכנס למשמרת' end
    if id == 'build' then return 'להרכיב מנה' end
    if id == 'pickup' then
        for _, o in ipairs(myOrders()) do
            if o.status == 'ready' then return ('לאסוף הזמנה %d'):format(o.number) end
        end
        return nil
    end
    return Config.Stations[id].text
end

local function interact()
    local ped = PlayerPedId()
    if busy or uiOpen or placing or IsEntityDead(ped) or IsPedInAnyVehicle(ped, true) then
        prompt({})
        return
    end
    local keys = {}
    if seat then
        keys[1] = { key = 'X', text = 'לקום' }
        if meal then keys[2] = { key = 'G', text = 'לאכול' } end
        prompt(keys)
        if IsControlJustPressed(0, X_KEY) then CreateThread(standUp)
        elseif meal and IsControlJustPressed(0, G_KEY) then CreateThread(eat) end
        return
    end
    local pos = GetEntityCoords(ped)
    local id = nearestPoint(pos)
    local text = id and pointText(id)
    local chair = not text and nearestSeat(pos)
    if text then keys[1] = { key = 'E', text = text }
    elseif chair then keys[1] = { key = 'E', text = 'לשבת' } end
    if meal then keys[#keys + 1] = { key = 'G', text = 'לאכול' } end
    prompt(keys)
    if IsControlJustPressed(0, E_KEY) then
        if text then
            CreateThread(function()
                if actions[id] then actions[id]() else work(id) end
            end)
        elseif chair then CreateThread(function() sit(chair) end) end
    elseif meal and IsControlJustPressed(0, G_KEY) then CreateThread(eat) end
end

---------------------------------------------------------------- NUI callbacks
RegisterNUICallback('ready', function(_, cb)
    cb({ name = Config.Name, slogan = Config.Slogan, bases = Config.Bases, extras = Config.Extras, sides = Config.Sides })
end)
RegisterNUICallback('close', function(_, cb) setUi(nil) cb({}) end)
RegisterNUICallback('order', function(data, cb)
    local r = call('order', data)
    if r.ok then
        setUi(nil)
        toast(('הזמנה %d התקבלה'):format(r.number), 'good')
    end
    cb(r)
end)
RegisterNUICallback('cancel', function(data, cb)
    local r = call('cancel', data.number)
    if r.ok then toast('ההזמנה בוטלה והכסף הוחזר', 'good') end
    cb(r)
end)
RegisterNUICallback('build', function(data, cb)
    local r = call('build', data)
    if r.ok then
        anim('mp_common', 'givetake1_a', 49, 1200)
        toast(r.wage > 0 and ('המנה הוגשה, הרווחת %d$'):format(r.wage) or 'המנה הוגשה', 'good')
    end
    cb(r)
end)

---------------------------------------------------------------- placing the restaurant (admins)
RegisterNetEvent('pix_falafel:place', function()
    if placing then return end
    placing = true
    Wait(0)
    ui('prompt', { keys = { { key = 'E', text = 'להקים כאן' }, { key = 'X', text = 'ביטול' } } })
    lastPrompt = 'placing'
    while true do
        Wait(0)
        local ped = PlayerPedId()
        local p, h = GetEntityCoords(ped), GetEntityHeading(ped)
        -- the admin stands outside, in front of the entrance, looking at it
        local here = { x = p.x, y = p.y, z = p.z - 1.0, h = h }
        local ax, ay = ToWorld(here, 0.0, 15.0)
        local new = { x = ax, y = ay, z = p.z - 1.0, h = h }
        local function line(x0, y0, x1, y1, r, g, b)
            local wx0, wy0 = ToWorld(new, x0, y0)
            local wx1, wy1 = ToWorld(new, x1, y1)
            for z = 0.1, 3.7, 0.9 do DrawLine(wx0, wy0, new.z + z, wx1, wy1, new.z + z, r, g, b, 255) end
        end
        -- building outline in yellow, entrance in green
        line(-7.3, -11.3, -1.2, -11.3, 240, 190, 60) line(1.2, -11.3, 7.3, -11.3, 240, 190, 60)
        line(7.3, -11.3, 7.3, 4.8, 240, 190, 60) line(7.3, 4.8, -7.3, 4.8, 240, 190, 60) line(-7.3, 4.8, -7.3, -11.3, 240, 190, 60)
        line(-1.2, -11.3, -1.2, -13.8, 90, 220, 90) line(1.2, -11.3, 1.2, -13.8, 90, 220, 90)
        if IsControlJustPressed(0, E_KEY) then
            local ok, z = GetGroundZFor_3dCoord(ax, ay, p.z + 1.0, false)
            if ok and math.abs(z - new.z) < 1.5 then new.z = z end
            TriggerServerEvent('pix_falafel:placed', new)
            break
        elseif IsControlJustPressed(0, X_KEY) then break end
    end
    placing = false
end)

RegisterNetEvent('pix_falafel:offduty', function()
    duty = false
    toast('התרחקת מהמסעדה, המשמרת הסתיימה', 'info')
end)

---------------------------------------------------------------- loops
local function setBlip()
    if blip then RemoveBlip(blip) end
    blip = AddBlipForCoord(loc.x, loc.y, loc.z)
    SetBlipSprite(blip, 52)
    SetBlipColour(blip, 47)
    SetBlipScale(blip, 0.8)
    SetBlipAsShortRange(blip, true)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName(Config.BlipName)
    EndTextCommandSetBlipName(blip)
end

CreateThread(function()
    TriggerServerEvent('pix_falafel:hello')
    local lastBoard, boardAt = nil, 0
    while true do
        state = GlobalState.pix_falafel or EMPTY
        local l = GlobalState.pix_falafel_loc
        if l and (not loc or l.x ~= loc.x or l.y ~= loc.y or l.z ~= loc.z or l.h ~= loc.h) then
            if seat then standUp() end
            if World.spawned then World.clear() end
            loc = l
            setBlip()
        end
        if loc then
            local dist = #(GetEntityCoords(PlayerPedId()) - vector3(loc.x, loc.y, loc.z))
            if dist < 150.0 and not World.spawned then World.spawn(loc)
            elseif dist > 180.0 and World.spawned then World.clear() end
            if World.spawned then
                World.sync(state)
                local board = json.encode(state.orders)
                -- repeated every few seconds because the sign page may still be loading
                if board ~= lastBoard or GetGameTimer() - boardAt > 5000 then
                    lastBoard, boardAt = board, GetGameTimer()
                    World.sendSign({ name = Config.Name, slogan = Config.Slogan, orders = state.orders })
                end
            end
        end
        if uiOpen == 'build' then ui('state', { state = state }) end
        if uiOpen == 'order' then ui('mine', { mine = myOrders() }) end
        Wait(500)
    end
end)

CreateThread(function()
    while true do
        if loc and World.spawned and World.floor and #(GetEntityCoords(PlayerPedId()) - vector3(loc.x, loc.y, loc.z)) < 60.0 then
            World.draw(state, duty)
            interact()
            Wait(0)
        else
            if meal and not busy then
                prompt({ { key = 'G', text = 'לאכול' } })
                if IsControlJustPressed(0, G_KEY) then CreateThread(eat) end
                Wait(0)
            else
                if not placing then prompt({}) end
                Wait(400)
            end
        end
    end
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    SetNuiFocus(false, false)
    dropFood()
    if seat or busy then
        ClearPedTasksImmediately(PlayerPedId())
        FreezeEntityPosition(PlayerPedId(), false)
    end
end)
