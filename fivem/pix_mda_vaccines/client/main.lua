local EV = 'pix_mda_vaccines:'
local consent = 0      -- bumped to end the running consent loop
local injecting = 0    -- bumped to end the running injection loop
local prop

local function ui(action, data) SendNUIMessage({ action = action, data = data }) end

local function closeUi()
    SetNuiFocus(false, false)
    ui('close')
end

local function openUi(action, data)
    SetNuiFocus(true, true)
    ui(action, data)
end

local function clearInjection()
    injecting = injecting + 1
    if prop then
        DeleteEntity(prop)
        prop = nil
        ClearPedTasks(PlayerPedId())
    end
end

RegisterCommand(Config.PanelCommand, function() TriggerServerEvent(EV .. 'openPanel') end, false)
RegisterCommand(Config.CardCommand, function() TriggerServerEvent(EV .. 'openCard') end, false)
TriggerEvent('chat:addSuggestion', '/' .. Config.PanelCommand, 'פאנל החיסונים של מד"א')
TriggerEvent('chat:addSuggestion', '/' .. Config.CardCommand, 'פנקס החיסונים שלי')

RegisterNUICallback('close', function(_, cb) closeUi() cb({}) end)
RegisterNUICallback('refresh', function(_, cb) TriggerServerEvent(EV .. 'openPanel') cb({}) end)
RegisterNUICallback('showCard', function(_, cb) TriggerServerEvent(EV .. 'showCard') cb({}) end)
RegisterNUICallback('request', function(data, cb)
    TriggerServerEvent(EV .. 'request', data.patient, data.vaccine)
    cb({})
end)

RegisterNetEvent(EV .. 'panel', function(patients) openUi('panel', patients) end)
RegisterNetEvent(EV .. 'card', function(card) openUi('card', card) end)
RegisterNetEvent(EV .. 'closePanel', closeUi)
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
            local yes = IsControlJustPressed(0, 246) or IsDisabledControlJustPressed(0, 246) -- Y
            local no = IsControlJustPressed(0, 73) or IsDisabledControlJustPressed(0, 73)    -- X
            if yes or no then
                consent = consent + 1
                ui('consentEnd')
                TriggerServerEvent(EV .. 'answer', yes)
            end
        end
    end)
end)

RegisterNetEvent(EV .. 'inject', function(role, label, ms)
    ui('progress', { role = role, label = label, ms = ms })
    if role ~= 'medic' then return end

    clearInjection()
    local mine = injecting
    CreateThread(function()
        local dict, model = 'mini@repair', joaat('prop_syringe_01')
        RequestAnimDict(dict)
        RequestModel(model)
        local deadline = GetGameTimer() + 2000
        while not (HasAnimDictLoaded(dict) and HasModelLoaded(model)) and GetGameTimer() < deadline do Wait(10) end
        if injecting ~= mine or not HasModelLoaded(model) then return end

        local ped = PlayerPedId()
        local pos = GetEntityCoords(ped)
        prop = CreateObject(model, pos.x, pos.y, pos.z, true, true, false)
        AttachEntityToEntity(prop, ped, GetPedBoneIndex(ped, 57005), 0.13, 0.03, -0.03, 0.0, 90.0, 0.0,
            true, true, false, true, 1, true)
        SetModelAsNoLongerNeeded(model)
        if HasAnimDictLoaded(dict) then
            TaskPlayAnim(ped, dict, 'fixing_a_player', 4.0, -4.0, ms, 49, 0.0, false, false, false)
            RemoveAnimDict(dict)
        end
    end)
end)

RegisterNetEvent(EV .. 'stop', function()
    consent = consent + 1
    clearInjection()
    ui('stop')
end)

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    SetNuiFocus(false, false)
    clearInjection()
end)
