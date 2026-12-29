-- עיצוב הרכב, מוזיקה לפי מרחק וריקודים
local B = Config.Breslov
local vans, speakers = {}, {}
local clock = nil        -- שעון השרת פחות השעון המקומי, במילישניות
local muted = GetResourceKvpInt('nanach_mute') == 1
local dancing = false
local roofProps = {}     -- [net] = רמקול על הגג
local speakerProps = {}  -- [key] = entity

-- ===== סנכרון =====
RegisterNetEvent('pix_rabbanut:clock', function(t) clock = t * 1000 - GetGameTimer() end)
TriggerServerEvent('pix_rabbanut:clock')

local function watch(key, set)
    AddStateBagChangeHandler(key, 'global', function(_, _, v) set(v or {}) end)
    set(GlobalState[key] or {})
end
watch('pixVans', function(v) vans = v end)
watch('pixSpeakers', function(v)
    speakers = v
    local pts, me = {}, GetPlayerServerId(PlayerId())
    for _, s in ipairs(v) do
        pts[#pts + 1] = {
            coords = vector3(s.x, s.y, s.z), text = s.owner == me and 'הרמקול שלך' or 'לרקוד ליד הרמקול של ' .. s.name,
            use = function()
                if s.owner == me then Extra.open('nanach') else Extra.request('dance') end
            end,
        }
    end
    Extra.setMore(pts)
end)

local function vanEntity(v)
    if not v.net or not NetworkDoesNetworkIdExist(v.net) then return nil end
    local e = NetToVeh(v.net)
    return e ~= 0 and DoesEntityExist(e) and e or nil
end

-- ===== קבלת הרכב =====
RegisterNetEvent('pix_rabbanut:van', function(net)
    local limit = GetGameTimer() + 5000
    while not NetworkDoesEntityExistWithNetworkId(net) and GetGameTimer() < limit do Wait(50) end
    local veh = NetworkDoesEntityExistWithNetworkId(net) and NetToVeh(net) or 0
    if veh == 0 then return end
    TaskWarpPedIntoVehicle(PlayerPedId(), veh, -1)
    limit = GetGameTimer() + 2000
    while not NetworkHasControlOfEntity(veh) and GetGameTimer() < limit do
        NetworkRequestControlOfEntity(veh)
        Wait(50)
    end
    SetVehicleModKit(veh, 0)
    SetVehicleColours(veh, 111, 111) -- לבן
    SetVehicleDirtLevel(veh, 0.0)
    SetVehRadioStation(veh, 'OFF')
    for i = 0, 3 do SetVehicleNeonLightEnabled(veh, i, true) end
    SetVehicleNeonLightsColour(veh, 40, 110, 255)
    TriggerEvent('vehiclekeys:client:SetOwner', GetVehicleNumberPlateText(veh)) -- qb-vehiclekeys, אם קיים
end)

-- ===== עיצוב =====
local TXD = 'pix_nanach'
do
    local txd = CreateRuntimeTxd(TXD)
    for _, name in ipairs({ 'board', 'side', 'back' }) do CreateRuntimeTextureFromImage(txd, name, 'html/img/' .. name .. '.png') end
end

-- שם הפקודה השתנה בין גרסאות של רשימת הפקודות
local function poly(a, b, c, tex, ua, ub, uc)
    local f = DrawSpritePoly or DrawTexturedPoly
    if f then
        f(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, 255, 255, 255, 255, TXD, tex, ua[1], ua[2], 1.0, ub[1], ub[2], 1.0, uc[1], uc[2], 1.0)
    else
        Citizen.InvokeNative(0x29280002282F1928, a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, 255, 255, 255, 255, TXD, tex, ua[1], ua[2], 1.0, ub[1], ub[2], 1.0, uc[1], uc[2], 1.0)
    end
end

local TL, TR, BR, BL = { 0.0, 0.0 }, { 1.0, 0.0 }, { 1.0, 1.0 }, { 0.0, 1.0 }
-- ארבע הפינות כפי שרואה אותן מי שעומד מול השלט. שני כיווני ציור, כי צד אחד מוסתר
local function quad(veh, tex, tl, tr, br, bl)
    local function w(p) return GetOffsetFromEntityInWorldCoords(veh, p[1], p[2], p[3]) end
    local a, b, c, d = w(tl), w(tr), w(br), w(bl)
    poly(a, b, c, tex, TL, TR, BR); poly(c, b, a, tex, BR, TR, TL)
    poly(a, c, d, tex, TL, BR, BL); poly(d, c, a, tex, BL, BR, TL)
end

-- לוח לאורך הרכב ב-x קבוע. out = 1 כשהכתב פונה ימינה, -1 שמאלה
local function along(veh, tex, x, y0, y1, z0, z1, out)
    if out == 1 then quad(veh, tex, { x, y0, z1 }, { x, y1, z1 }, { x, y1, z0 }, { x, y0, z0 })
    else quad(veh, tex, { x, y1, z1 }, { x, y0, z1 }, { x, y0, z0 }, { x, y1, z0 }) end
end

local function drawDesign(veh, cam)
    local lo, hi = GetModelDimensions(GetEntityModel(veh))
    local eye, D = GetOffsetFromEntityGivenWorldCoords(veh, cam.x, cam.y, cam.z), B.design
    local mid, half = (lo.z + hi.z) / 2 + 0.05, D.sideHeight / 2
    -- דפנות: מציירים רק את הצד שפונה למצלמה
    for _, side in ipairs({ -1, 1 }) do
        local x = side == 1 and hi.x + D.side or lo.x - D.side
        if (eye.x - x) * side > 0 then along(veh, 'side', x, D.sideCenter - D.sideLength / 2, D.sideCenter + D.sideLength / 2, mid - half, mid + half, side) end
        -- שלט על הגג, קריא משני הצדדים
        local bx = side * math.min(hi.x, 0.75)
        along(veh, 'board', bx, D.sideCenter - 1.1, D.sideCenter + 1.1, hi.z, hi.z + 0.55, eye.x > bx and 1 or -1)
    end
    local y = lo.y - D.back
    if eye.y < y then quad(veh, 'back', { -0.6, y, mid + 0.6 }, { 0.6, y, mid + 0.6 }, { 0.6, y, mid - 0.6 }, { -0.6, y, mid - 0.6 }) end
end

local function roofSpeaker(v, veh)
    if roofProps[v.net] and DoesEntityExist(roofProps[v.net]) then return end
    local obj = Extra.spawn(B.speakerProp, GetEntityCoords(veh))
    if not obj then roofProps[v.net] = 0 return end
    local _, hi = GetModelDimensions(GetEntityModel(veh))
    local low = GetModelDimensions(GetEntityModel(obj))
    FreezeEntityPosition(obj, false)
    AttachEntityToEntity(obj, veh, 0, 0.0, B.design.sideCenter + 1.0, hi.z - low.z, 0.0, 0.0, 180.0, false, false, false, false, 2, true)
    roofProps[v.net] = obj
end

CreateThread(function()
    while true do
        local sleep, cam = 700, GetGameplayCamCoord()
        for _, v in ipairs(vans) do
            local veh = vanEntity(v)
            if veh and #(cam - GetEntityCoords(veh)) < 70.0 then
                sleep = 0
                drawDesign(veh, cam)
            end
        end
        Wait(sleep)
    end
end)

-- ===== מוזיקה ועצמים =====
CreateThread(function()
    while true do
        local pos, best, dist = GetEntityCoords(PlayerPedId()), nil, B.range
        local liveVans, liveSpeakers, busyNear = {}, {}, false
        for _, v in ipairs(vans) do
            local veh = vanEntity(v)
            if veh then
                liveVans[v.net] = true
                if roofProps[v.net] ~= 0 then roofSpeaker(v, veh) end
                local d = #(pos - GetEntityCoords(veh))
                if v.song and d < dist then best, dist = v, d end
            end
        end
        for _, s in ipairs(speakers) do
            local c = vector3(s.x, s.y, s.z)
            local d = #(pos - c)
            if s.song and d < dist then best, dist = s, d end
            if d < 80.0 then
                local key = ('%s:%.1f:%.1f'):format(s.owner, s.x, s.y)
                liveSpeakers[key] = true
                if speakerProps[key] == nil then speakerProps[key] = Extra.spawn(B.speakerProp, c) or 0 end
            end
        end
        for net, obj in pairs(roofProps) do
            if not liveVans[net] then
                if obj ~= 0 then DeleteEntity(obj) end
                roofProps[net] = nil
            end
        end
        for key, obj in pairs(speakerProps) do
            if not liveSpeakers[key] then
                if obj ~= 0 then DeleteEntity(obj) end
                speakerProps[key] = nil
            end
        end
        if best and clock and not muted and B.songs[best.song] then
            local song = B.songs[best.song]
            Extra.ui({
                type = 'music', key = ('%s:%s:%s'):format(best.owner, best.song, best.at), tune = song.tune, file = song.file,
                elapsed = math.max(0, (GetGameTimer() + clock) / 1000 - best.at), volume = B.volume * (1 - dist / B.range) ^ 1.5,
            })
            busyNear = true
        else
            Extra.ui({ type = 'music' })
        end
        Wait(busyNear and 200 or 700)
    end
end)

RegisterNUICallback('mute', function(_, cb)
    muted = not muted
    SetResourceKvpInt('nanach_mute', muted and 1 or 0)
    cb({ ok = true, msg = muted and 'השתקת את השירים אצלך' or 'השירים חזרו' })
end)

-- ===== ריקודים =====
local DANCES = {
    { 'anim@amb@nightclub@dancers@crowddance_facedj@', 'hi_dance_facedj_09_v1_male^1' },
    { 'anim@amb@nightclub@dancers@crowddance_facedj@', 'hi_dance_facedj_11_v1_male^1' },
    { 'anim@amb@nightclub@mini@dance@dance_solo@male@var_b@', 'high_center' },
}

RegisterNetEvent('pix_rabbanut:dance', function(net)
    if dancing then return end
    dancing = true
    local ped = PlayerPedId()
    local veh = net and NetworkDoesNetworkIdExist(net) and NetToVeh(net) or 0
    if veh ~= 0 then
        local _, hi = GetModelDimensions(GetEntityModel(veh))
        AttachEntityToEntity(ped, veh, 0, 0.0, B.design.sideCenter - 0.4, hi.z + 1.0, 0.0, 0.0, 0.0, false, false, false, false, 2, true)
    end
    Extra.ui({ type = 'toast', text = 'X כדי להפסיק לרקוד', kind = 'info' })
    local current, nextMove
    while dancing and not IsEntityDead(ped) and (veh == 0 or DoesEntityExist(veh)) do
        if not nextMove or GetGameTimer() > nextMove then -- מחליפים צעד כל כמה שניות
            current = DANCES[math.random(#DANCES)]
            RequestAnimDict(current[1])
            local limit = GetGameTimer() + 2000
            while not HasAnimDictLoaded(current[1]) and GetGameTimer() < limit do Wait(10) end
            TaskPlayAnim(ped, current[1], current[2], 4.0, 4.0, -1, 1, 0, false, false, false)
            nextMove = GetGameTimer() + 9000
        end
        if IsControlJustPressed(0, 73) or IsPedInAnyVehicle(ped, false) then break end -- X
        Wait(0)
    end
    dancing = false
    if veh ~= 0 then
        DetachEntity(ped, true, false)
        if DoesEntityExist(veh) then -- יורדים ליד הרכב, לא דרכו
            local _, hi = GetModelDimensions(GetEntityModel(veh))
            local c = GetOffsetFromEntityInWorldCoords(veh, hi.x + 1.0, 0.0, 0.0)
            SetEntityCoords(ped, c.x, c.y, c.z, false, false, false, false)
        end
    end
    ClearPedTasks(ped)
    Extra.request('danceStop', nil, function() end)
end)

RegisterCommand(B.command, function() Extra.open('nanach') end, false)
RegisterCommand(B.danceCommand, function() Extra.request('dance') end, false)
RegisterKeyMapping(B.command, 'Na Nach music remote', 'keyboard', B.key)

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    if dancing then DetachEntity(PlayerPedId(), true, false); ClearPedTasks(PlayerPedId()) end
    for _, list in ipairs({ roofProps, speakerProps }) do
        for _, obj in pairs(list) do if obj ~= 0 then DeleteEntity(obj) end end
    end
end)
