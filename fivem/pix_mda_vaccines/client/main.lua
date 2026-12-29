local EV = 'pix_mda_vaccines:'
local ARM = 45509       -- left upper arm: where the needle goes
local HAND = 57005      -- right hand: holds the syringe
local APPROACH = 1500   -- ms the medic gets to step up to the patient's arm
local KEY_E, KEY_X, KEY_Y = 38, 73, 246

-- Each loop runs only while its number is unchanged; bumping it ends the loop.
local consent, holding, injecting = 0, 0, 0
local syringe

local function ui(action, data) SendNUIMessage({ action = action, data = data }) end

local function closeUi()
    SetNuiFocus(false, false)
    ui('close')
end

local function openUi(action, data)
    SetNuiFocus(true, true)
    ui(action, data)
end

local function pressed(key) return IsControlJustPressed(0, key) or IsDisabledControlJustPressed(0, key) end
local function held(key) return IsControlPressed(0, key) or IsDisabledControlPressed(0, key) end

local function blockActions()
    DisableControlAction(0, KEY_E, true)
    DisableControlAction(0, KEY_X, true)
    DisableControlAction(0, 24, true) -- attack
    DisableControlAction(0, 25, true) -- aim
    DisableControlAction(0, 140, true) -- melee
end

local function armOf(ped) return GetPedBoneCoords(ped, ARM, 0.12, 0.0, 0.0) end

-- Syringe in hand -------------------------------------------------------------
local function putAway()
    holding = holding + 1
    if syringe then
        DeleteEntity(syringe)
        syringe = nil
    end
end

local function takeSyringe()
    local model = joaat('prop_syringe_01')
    RequestModel(model)
    local deadline = GetGameTimer() + 3000
    while not HasModelLoaded(model) and GetGameTimer() < deadline do Wait(10) end
    if not HasModelLoaded(model) then return end

    local ped = PlayerPedId()
    local pos = GetEntityCoords(ped)
    SetCurrentPedWeapon(ped, joaat('WEAPON_UNARMED'), true)
    syringe = CreateObject(model, pos.x, pos.y, pos.z, true, true, false)
    AttachEntityToEntity(syringe, ped, GetPedBoneIndex(ped, HAND), 0.13, 0.03, -0.03, 0.0, 90.0, 0.0,
        true, true, false, true, 1, true)
    SetModelAsNoLongerNeeded(model)
end

local function nearestPatient()
    local me, best, bestDistance = PlayerId(), nil, Config.Distance
    local pos = GetEntityCoords(PlayerPedId())
    for _, player in ipairs(GetActivePlayers()) do
        if player ~= me then
            local ped = GetPlayerPed(player)
            local d = #(GetEntityCoords(ped) - pos)
            if d < bestDistance and not IsPedInAnyVehicle(ped, false) then best, bestDistance = player, d end
        end
    end
    return best or (Config.AllowSelf and me or nil)
end

-- Walk around with the syringe until an arm is chosen or it goes back in the kit.
local function carry(vaccineId, label)
    putAway()
    local mine = holding
    CreateThread(function()
        takeSyringe()
        if holding ~= mine then
            -- Put away while the model was still loading.
            if syringe then DeleteEntity(syringe) syringe = nil end
            return
        end
        local shown
        while holding == mine do
            Wait(0)
            blockActions()
            local ped = PlayerPedId()
            if pressed(KEY_X) or IsEntityDead(ped) or IsPedInAnyVehicle(ped, false) then
                putAway()
                break
            end

            local patient = nearestPatient()
            local hint = patient and 'ready' or 'search'
            if hint ~= shown then
                shown = hint
                ui('hint', { ready = patient ~= nil, label = label })
            end
            if patient then
                local arm = armOf(GetPlayerPed(patient))
                DrawMarker(28, arm.x, arm.y, arm.z, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.05, 0.05, 0.05,
                    200, 16, 46, 170, false, false, 2, false, nil, nil, false)
                if pressed(KEY_E) then
                    TriggerServerEvent(EV .. 'request', GetPlayerServerId(patient), vaccineId)
                end
            end
        end
        ui('hint')
    end)
end

-- Injection -------------------------------------------------------------------
local function loadAnim(dict)
    RequestAnimDict(dict)
    local deadline = GetGameTimer() + 1000
    while not HasAnimDictLoaded(dict) and GetGameTimer() < deadline do Wait(10) end
    return HasAnimDictLoaded(dict)
end

local function stopInjecting()
    injecting = injecting + 1
end

-- Keeps the medic's hand on the patient's real arm, whatever their heights and poses.
local function reachArm(medic, patient)
    local arm = armOf(patient)
    SetIkTarget(medic, 4, 0, 0, arm.x, arm.y, arm.z, 0, 200, 200)
end

local function injectAsMedic(patient, mine, ms)
    local ped, start = PlayerPedId(), GetGameTimer()
    if patient ~= ped then
        -- Stand beside the patient's left arm, facing it.
        local spot = GetOffsetFromEntityInWorldCoords(patient, -0.6, 0.1, 0.0)
        local heading = (GetEntityHeading(patient) + 270.0) % 360.0
        TaskGoStraightToCoord(ped, spot.x, spot.y, spot.z, 1.0, APPROACH, heading, 0.1)
        while injecting == mine and GetGameTimer() - start < APPROACH do
            Wait(0)
            blockActions()
        end
        if injecting ~= mine then return end
        ClearPedTasks(ped)
        TaskTurnPedToFaceEntity(ped, patient, 400)
    end

    local dict = 'mp_common'
    if loadAnim(dict) and injecting == mine then
        TaskPlayAnim(ped, dict, 'givetake1_a', 4.0, -4.0, ms, 49, 0.0, false, false, false)
        RemoveAnimDict(dict)
    end

    -- The medic presses the plunger: E has to stay down until the dose is in.
    local lastHeld = GetGameTimer() + 1500 -- time to react to the prompt
    ui('plunger', { ms = math.max(ms - (GetGameTimer() - start), 500) })
    while injecting == mine do
        Wait(0)
        blockActions()
        reachArm(ped, patient)
        local now = GetGameTimer()
        if held(KEY_E) then
            lastHeld = math.max(lastHeld, now)
        elseif now - lastHeld > 400 then
            TriggerServerEvent(EV .. 'abort')
            break
        end
    end
    ClearPedTasks(ped)
end

local function injectAsPatient(medic, mine)
    local ped = PlayerPedId()
    TaskLookAtEntity(ped, medic, 6000, 2048, 3)
    local start, stung = GetGameTimer(), false
    while injecting == mine do
        Wait(0)
        local elapsed = GetGameTimer() - start
        if elapsed > APPROACH then reachArm(medic, ped) end
        if not stung and elapsed > APPROACH + 700 then
            stung = true
            PlayFacialAnim(ped, 'pain_1', 'facials@gen_male@base')
            ShakeGameplayCam('SMALL_EXPLOSION_SHAKE', 0.04)
        end
    end
    TaskClearLookAt(ped)
end

-- Commands and UI ---------------------------------------------------------------
RegisterCommand(Config.PanelCommand, function() TriggerServerEvent(EV .. 'openKit') end, false)
RegisterCommand(Config.CardCommand, function() TriggerServerEvent(EV .. 'openCard') end, false)
TriggerEvent('chat:addSuggestion', '/' .. Config.PanelCommand, 'תיק החיסונים של מד"א')
TriggerEvent('chat:addSuggestion', '/' .. Config.CardCommand, 'פנקס החיסונים שלי')

RegisterNUICallback('close', function(_, cb) closeUi() cb({}) end)
RegisterNUICallback('showCard', function(_, cb) TriggerServerEvent(EV .. 'showCard') cb({}) end)
RegisterNUICallback('take', function(data, cb)
    cb({})
    closeUi()
    local vaccine = Logic.find(data.vaccine)
    if vaccine then carry(vaccine.id, vaccine.label) end
end)

-- Server events -------------------------------------------------------------------
RegisterNetEvent(EV .. 'kit', function()
    putAway()
    openUi('kit', Config.Vaccines)
end)
RegisterNetEvent(EV .. 'card', function(card) openUi('card', card) end)
RegisterNetEvent(EV .. 'notify', function(kind, text) ui('notify', { kind = kind, text = text }) end)
-- Shown by another player: never takes the mouse.
RegisterNetEvent(EV .. 'shownCard', function(card) ui('shownCard', card) end)

RegisterNetEvent(EV .. 'consent', function(data)
    closeUi()
    ui('consent', data)
    consent = consent + 1
    local mine = consent
    CreateThread(function()
        while consent == mine do
            Wait(0)
            local yes, no = pressed(KEY_Y), pressed(KEY_X)
            if yes or no then
                consent = consent + 1
                ui('consentEnd')
                TriggerServerEvent(EV .. 'answer', yes)
            end
        end
    end)
end)

RegisterNetEvent(EV .. 'inject', function(role, partner, label, ms)
    stopInjecting()
    local mine = injecting
    ui('progress', { role = role, label = label, ms = ms })

    local player = GetPlayerFromServerId(partner)
    if player == -1 then return end
    local ped = GetPlayerPed(player)
    if role == 'medic' then
        holding = holding + 1 -- stop looking for a patient, keep the syringe in hand
        CreateThread(function() injectAsMedic(ped, mine, ms) end)
    else
        CreateThread(function() injectAsPatient(ped, mine) end)
    end
end)

RegisterNetEvent(EV .. 'stop', function()
    consent = consent + 1
    stopInjecting()
    putAway()
    ui('stop')
end)

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    SetNuiFocus(false, false)
    putAway()
end)
