local uiOpen = false
local consentOpen = false
local prompt = nil       -- הטקסט שמוצג כרגע בתחתית המסך
local busy = false       -- באמצע תפילה / טבילה
local reqId, pending = 0, {}
local kippah, oldHat = nil, nil

local function ui(msg) SendNUIMessage(msg) end

local function updateFocus()
    local on = uiOpen or consentOpen
    SetNuiFocus(on, on)
end

-- ===== תקשורת עם השרת =====
local function request(name, data, cb)
    reqId = reqId + 1
    local id = reqId
    pending[id] = cb or function(r)
        if r.err or r.msg then ui({ type = 'toast', text = r.err or r.msg, kind = r.err and 'error' or 'success' }) end
    end
    TriggerServerEvent('pix_rabbanut:action', id, name, data or {})
    SetTimeout(8000, function()
        if pending[id] then
            pending[id]({ err = 'השרת לא ענה' })
            pending[id] = nil
        end
    end)
end

RegisterNetEvent('pix_rabbanut:reply', function(id, result)
    local cb = pending[id]
    pending[id] = nil
    if cb then cb(result) end
end)

local function close()
    uiOpen = false
    ui({ type = 'close' })
    updateFocus()
end

local function open(view, id)
    if uiOpen or busy then return end
    uiOpen = true
    request('state', nil, function(state)
        if state.err or (view == 'staff' and not state.staff) then
            uiOpen = false
            ui({ type = 'toast', text = state.err or 'הטאבלט מיועד לעובדי הרבנות', kind = 'error' })
            return
        end
        ui({
            type = 'open', view = view, id = id, state = state,
            config = {
                levels = Config.Levels, checklist = Config.Checklist, kippot = Config.Kippot,
                minyan = Config.MinyanSize, weddingFee = Config.WeddingFee, divorceFee = Config.DivorceFee,
            },
        })
        updateFocus()
    end)
end

RegisterNUICallback('action', function(d, cb)
    request(d.name, d.data, function(r)
        cb(r)
        if r.close then close() end
    end)
end)
RegisterNUICallback('close', function(_, cb) close(); cb({}) end)

-- ===== הודעות =====
RegisterNetEvent('pix_rabbanut:notify', function(text, kind) ui({ type = 'toast', text = text, kind = kind }) end)

RegisterNetEvent('pix_rabbanut:shabbat', function(on)
    ui({ type = 'banner', title = on and 'שבת שלום' or 'שבוע טוב', text = on and 'השבת נכנסה. משרד הרבנות סגור' or 'השבת יצאה. הרבנות חזרה לפעול' })
    PlaySoundFrontend(-1, on and 'Air_Defences_Activated' or 'CHECKPOINT_PERFECT', on and 'DLC_sum20_Business_Battle_AC_Sounds' or 'HUD_MINI_GAME_SOUNDSET', true)
end)

RegisterNetEvent('pix_rabbanut:consent', function(c)
    consentOpen = true
    ui({ type = 'consent', consent = c })
    updateFocus()
end)
RegisterNetEvent('pix_rabbanut:consentClosed', function(id)
    consentOpen = false
    ui({ type = 'consentClosed', id = id })
    updateFocus()
end)

-- ===== כיפה =====
local function removeKippah()
    if not kippah then return end
    local ped = PlayerPedId()
    if oldHat and oldHat[1] >= 0 then SetPedPropIndex(ped, 0, oldHat[1], oldHat[2], true)
    else ClearPedProp(ped, 0) end
    kippah, oldHat = nil, nil
end

RegisterNetEvent('pix_rabbanut:kippah', function(id)
    if not id then return removeKippah() end
    local ped, model = PlayerPedId(), GetEntityModel(PlayerPedId())
    for _, k in ipairs(Config.Kippot) do
        if k.id == id then
            local prop = model == `mp_m_freemode_01` and k.male or model == `mp_f_freemode_01` and k.female or nil
            if not prop then return end -- לדמות מיוחדת אין כובעים תואמים
            if not kippah then oldHat = { GetPedPropIndex(ped, 0), GetPedPropTextureIndex(ped, 0) } end
            kippah = id
            RequestAnimDict('mp_masks@standard_car@ds@')
            local limit = GetGameTimer() + 2000
            while not HasAnimDictLoaded('mp_masks@standard_car@ds@') and GetGameTimer() < limit do Wait(10) end
            TaskPlayAnim(ped, 'mp_masks@standard_car@ds@', 'put_on_mask', 8.0, 8.0, 800, 51, 0, false, false, false)
            Wait(500)
            SetPedPropIndex(ped, 0, prop[1], prop[2], true)
            SetPedCanLosePropsOnDamage(ped, false, 0)
        end
    end
end)

-- ===== תפילה, תפילין, מקווה =====
local function prayerTitle()
    local h = GetClockHours()
    return h >= 4 and h < 12 and 'שחרית' or h >= 12 and h < 18 and 'מנחה' or 'ערבית'
end

local function heal(amount)
    local ped = PlayerPedId()
    if IsEntityDead(ped) then return end
    SetEntityHealth(ped, math.min(GetEntityMaxHealth(ped), GetEntityHealth(ped) + amount))
end
RegisterNetEvent('pix_rabbanut:heal', heal)

RegisterNetEvent('pix_rabbanut:scene', function(kind, seconds)
    if busy then return end
    busy = true
    local ped = PlayerPedId()
    local titles = { pray = 'תפילת ' .. prayerTitle(), tefillin = 'הנחת תפילין', mikveh = 'טבילה במקווה' }
    ui({ type = 'progress', title = titles[kind], seconds = seconds })
    if kind == 'mikveh' then
        DoScreenFadeOut(800)
        Wait(seconds * 1000)
        ClearPedBloodDamage(ped)
        ClearPedEnvDirt(ped)
        heal(200)
        DoScreenFadeIn(1200)
    else
        TaskStartScenarioInPlace(ped, Config.PrayerScenario, 0, true)
        Wait(seconds * 1000)
        ClearPedTasks(ped)
        if kind == 'tefillin' then ui({ type = 'toast', text = 'תזכה למצוות!', kind = 'success' }) end
    end
    busy = false
end)

-- ===== נקודות בעולם =====
local points = {
    { coords = Config.Office.coords,    text = 'משרד הרבנות', use = function() open('office') end },
    { coords = Config.Synagogue.coords, text = 'בית הכנסת',   use = function() open('synagogue') end },
    { coords = Config.Mikveh.coords,    text = ('טבילה במקווה ($%d)'):format(Config.MikvehFee), use = function() request('mikveh') end },
}
for _, r in ipairs(Config.Restaurants) do
    points[#points + 1] = { coords = r.coords, restaurant = r.id, label = r.label, use = function() open('certificate', r.id) end }
end

local function label(p)
    if not p.restaurant then return p.text end
    local kosher = (GlobalState.pixKosher or {})[p.restaurant]
    return p.label .. (kosher and ' · יש תעודת כשרות' or ' · אין תעודת כשרות')
end

local function setPrompt(text)
    if text == prompt then return end
    prompt = text
    ui({ type = 'prompt', text = text or '' })
end

CreateThread(function()
    for _, place in ipairs({ Config.Office, Config.Synagogue, Config.Mikveh }) do
        local b = AddBlipForCoord(place.coords.x, place.coords.y, place.coords.z)
        SetBlipSprite(b, place.blip.sprite)
        SetBlipColour(b, place.blip.color)
        SetBlipScale(b, 0.8)
        SetBlipAsShortRange(b, true)
        BeginTextCommandSetBlipName('STRING')
        AddTextComponentSubstringPlayerName(place.blip.name)
        EndTextCommandSetBlipName(b)
    end

    while true do
        local sleep, active = 800, nil
        if not uiOpen and not consentOpen and not busy then
            local pos = GetEntityCoords(PlayerPedId())
            for _, p in ipairs(points) do
                local dist = #(pos - p.coords)
                if dist < 15.0 then
                    sleep = 0
                    DrawMarker(2, p.coords.x, p.coords.y, p.coords.z + 0.1, 0.0, 0.0, 0.0, 180.0, 0.0, 0.0, 0.25, 0.25, 0.2, 74, 134, 214, 190, false, true, 2, false, nil, nil, false)
                    if dist < Config.InteractDistance then active = p end
                end
            end
        end
        setPrompt(active and label(active) or nil)
        if active and IsControlJustReleased(0, 38) then active.use() end -- E
        Wait(sleep)
    end
end)

RegisterCommand(Config.StaffCommand, function() open('staff') end, false)
RegisterCommand(Config.PosCommand, function()
    local c = GetEntityCoords(PlayerPedId())
    local line = ('vector3(%.1f, %.1f, %.1f)'):format(c.x, c.y, c.z)
    print(line)
    ui({ type = 'toast', text = line, kind = 'info' })
end, false)

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    removeKippah()
    if busy then ClearPedTasks(PlayerPedId()); DoScreenFadeIn(0) end
    SetNuiFocus(false, false)
end)
