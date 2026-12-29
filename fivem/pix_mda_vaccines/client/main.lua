local EV = 'pix_mda_vaccines:'
local LEFT_ARM, RIGHT_ARM = 45509, 40269 -- upper arms: where the needle goes
local HAND = 57005                       -- right hand: holds the syringe
local KEY_E, KEY_X, KEY_Y = 38, 73, 246

-- Each loop runs only while its number is unchanged; bumping it ends the loop.
local consent, holding, treating = 0, 0, 0
local syringe
local step             -- index of the current treatment step
local camera
local bedState         -- set while this player lies on a bed: { back, heading, portable }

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

local function armOf(ped, bone) return GetPedBoneCoords(ped, bone or LEFT_ARM, 0.12, 0.0, 0.0) end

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
    return best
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
            if holding ~= mine then break end -- stopped while waiting
            blockActions()
            local ped = PlayerPedId()
            if pressed(KEY_X) or IsEntityDead(ped) or IsPedInAnyVehicle(ped, false) then
                putAway()
                ui('hint')
                break
            end

            local patient = nearestPatient()
            local hint = patient and 'ready' or 'search'
            if hint ~= shown then
                shown = hint
                ui('hint', patient
                    and { text = ('מזרק %s מוכן'):format(label), keys = { { 'E', 'חסן את האדם' }, { 'X', 'החזר לתיק' } } }
                    or { text = ('מזרק %s ביד, גש לאדם שתרצה לחסן'):format(label), keys = { { 'X', 'החזר לתיק' } } })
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
    end)
end

-- Shared by both sides of a treatment --------------------------------------------
local function loadAnim(dict)
    RequestAnimDict(dict)
    local deadline = GetGameTimer() + 2000
    while not HasAnimDictLoaded(dict) and GetGameTimer() < deadline do Wait(10) end
    return HasAnimDictLoaded(dict)
end

-- Horizontal direction pointing out of the body through the given arm.
-- Taken from the shoulders, so it is right however the patient lies.
local function outward(patient, bone)
    local other = bone == LEFT_ARM and RIGHT_ARM or LEFT_ARM
    local d = GetPedBoneCoords(patient, bone, 0.0, 0.0, 0.0) - GetPedBoneCoords(patient, other, 0.0, 0.0, 0.0)
    local flat = vector3(d.x, d.y, 0.0)
    local length = #flat
    return length > 0.01 and flat / length or vector3(1.0, 0.0, 0.0)
end

-- The arm on the medic's side of the bed.
local function pickArm(medic, patient)
    local pos = GetEntityCoords(medic)
    if #(armOf(patient, LEFT_ARM) - pos) <= #(armOf(patient, RIGHT_ARM) - pos) then return LEFT_ARM end
    return RIGHT_ARM
end

local function stopCamera()
    if not camera then return end
    RenderScriptCams(false, true, 500, true, true)
    DestroyCam(camera, false)
    camera = nil
end

-- Close-up of the arm, looking across the chest towards the medic's hands.
local function startCamera(patient, bone)
    stopCamera()
    local arm, out = armOf(patient, bone), outward(patient, bone)
    local along = vector3(-out.y, out.x, 0.0)
    local pos = arm - out * 0.4 + along * 0.4 + vector3(0.0, 0.0, 0.55)
    camera = CreateCamWithParams('DEFAULT_SCRIPTED_CAMERA', pos.x, pos.y, pos.z, 0.0, 0.0, 0.0, 45.0, false, 2)
    PointCamAtCoord(camera, arm.x, arm.y, arm.z)
    SetCamActive(camera, true)
    RenderScriptCams(true, true, 800, true, true)
end

local function dot(pos, size, flat, r, g, b)
    DrawMarker(28, pos.x, pos.y, pos.z, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, size, size, flat,
        r, g, b, 235, false, false, 2, false, nil, nil, false)
end

-- Runs every frame on both screens: moves the medic's hand and draws the swab and plaster.
local function drawStep(medic, patient, bone)
    local id = step and Config.Steps[step] and Config.Steps[step].id
    if not id then return end
    local arm, out = armOf(patient, bone), outward(patient, bone)
    local up = vector3(0.0, 0.0, 1.0)
    local skin = arm + out * 0.05 + up * 0.03
    local hand = skin + out * 0.08 + up * 0.05

    if id == 'clean' then
        local angle = GetGameTimer() / 180.0
        local rub = vector3(-out.y, out.x, 0.0) * (math.cos(angle) * 0.03) + up * (math.sin(angle) * 0.02)
        hand = hand + rub
        dot(skin + rub, 0.018, 0.012, 245, 245, 245) -- alcohol swab
    elseif id == 'insert' then
        hand = hand + out * 0.05
    elseif id == 'plaster' then
        dot(skin, 0.022, 0.006, 222, 178, 135)
    end
    SetIkTarget(medic, 4, 0, 0, hand.x, hand.y, hand.z, 0, 150, 150)
end

-- Only push-to-talk stays available while treating.
local function lockControls()
    DisableAllControlActions(0)
    EnableControlAction(0, 249, true)
end

local function showStep(role)
    local steps = {}
    for i, v in ipairs(Config.Steps) do steps[i] = v.label end
    ui('treat', { role = role, steps = steps, current = step })
end

-- Patient -------------------------------------------------------------------------
local function occupied(pos)
    for _, player in ipairs(GetActivePlayers()) do
        if player ~= PlayerId() and #(GetEntityCoords(GetPlayerPed(player)) - pos) < 1.3 then return true end
    end
    return false
end

local function findBed(pos)
    local best, bestBed, bestDistance = nil, nil, Config.BedRadius
    for _, bed in ipairs(Config.Beds) do
        local object = GetClosestObjectOfType(pos.x, pos.y, pos.z, bestDistance, joaat(bed.model), false, false, false)
        if object ~= 0 then
            local at = GetEntityCoords(object)
            local d = #(at - pos)
            if d < bestDistance and not occupied(at) then best, bestBed, bestDistance = object, bed, d end
        end
    end
    return best, bestBed
end

local function portableBed(ped)
    local model = joaat(Config.PortableBed)
    if not IsModelInCdimage(model) then return nil end
    RequestModel(model)
    local deadline = GetGameTimer() + 3000
    while not HasModelLoaded(model) and GetGameTimer() < deadline do Wait(10) end
    if not HasModelLoaded(model) then return nil end
    local at = GetOffsetFromEntityInWorldCoords(ped, 0.0, -1.2, 0.0)
    local object = CreateObject(model, at.x, at.y, at.z, true, true, false)
    SetEntityHeading(object, GetEntityHeading(ped))
    PlaceObjectOnGroundProperly(object)
    FreezeEntityPosition(object, true)
    SetModelAsNoLongerNeeded(model)
    for _, bed in ipairs(Config.Beds) do
        if bed.model == Config.PortableBed then return object, bed end
    end
    return object, { heading = 180.0, z = 0.0 }
end

-- Height of the mattress, measured with a ray so any bed model works.
local function mattress(object)
    local low, high = GetModelDimensions(GetEntityModel(object))
    local center = GetOffsetFromEntityInWorldCoords(object, (low.x + high.x) / 2, (low.y + high.y) / 2, 0.0)
    local ray = StartExpensiveSynchronousShapeTestLosProbe(center.x, center.y, center.z + high.z + 1.0,
        center.x, center.y, center.z + low.z, 16, PlayerPedId(), 4)
    local _, hit, at = GetShapeTestResult(ray)
    local z = (hit == 1 or hit == true) and at.z or center.z + math.min(high.z, 0.9)
    return vector3(center.x, center.y, z)
end

local function getUp()
    if not bedState then return end
    local ped, state = PlayerPedId(), bedState
    bedState = nil
    ClearPedTasksImmediately(ped)
    FreezeEntityPosition(ped, false)
    SetEntityCoords(ped, state.back.x, state.back.y, state.back.z - 1.0, false, false, false, false)
    SetEntityHeading(ped, state.heading)
    if state.portable then DeleteEntity(state.portable) end
end

local function lieDown()
    treating = treating + 1
    local mine = treating
    step = nil
    ui('hint', { text = 'נשכב על המיטה' })
    CreateThread(function()
        local ped = PlayerPedId()
        local pos = GetEntityCoords(ped)
        local ready = loadAnim('anim@gangops@morgue@table@')
        local object, bed = findBed(pos)
        local portable
        if not object then
            object, bed = portableBed(ped)
            portable = object
        end
        if treating ~= mine or not ready or not object then
            if portable then DeleteEntity(portable) end
            if treating == mine then TriggerServerEvent(EV .. 'abort') end
            return
        end

        DoScreenFadeOut(400)
        Wait(450)
        if treating == mine then
            bedState = { back = pos, heading = GetEntityHeading(ped), portable = portable }
            local at = mattress(object)
            SetCurrentPedWeapon(ped, joaat('WEAPON_UNARMED'), true)
            ClearPedTasksImmediately(ped)
            SetEntityCoords(ped, at.x, at.y, at.z + bed.z, false, false, false, false)
            SetEntityHeading(ped, (GetEntityHeading(object) + bed.heading) % 360.0)
            FreezeEntityPosition(ped, true)
            TaskPlayAnim(ped, 'anim@gangops@morgue@table@', 'body_search', 8.0, -8.0, -1, 1, 0.0, false, false, false)
            Wait(500) -- let the new pose reach the medic
        elseif portable then
            DeleteEntity(portable)
        end
        DoScreenFadeIn(400)
        if treating ~= mine then return end
        ui('hint', { text = 'החובש ניגש אליך', keys = { { 'X', 'הפסק' } } })
        TriggerServerEvent(EV .. 'lying')

        while treating == mine do
            Wait(0)
            if treating ~= mine then break end
            lockControls()
            if pressed(KEY_X) or IsEntityDead(ped) then
                TriggerServerEvent(EV .. 'abort')
                break
            end
        end
    end)
end

local function watchTreatment(medic, patient)
    local mine, bone, stung = treating, pickArm(medic, patient), false
    startCamera(patient, bone)
    CreateThread(function()
        while treating == mine do
            Wait(0)
            drawStep(medic, patient, bone)
            local current = Config.Steps[step]
            if not stung and current and current.id == 'inject' then
                stung = true
                PlayFacialAnim(patient, 'pain_1', 'facials@gen_male@base')
                ShakeCam(camera, 'SMALL_EXPLOSION_SHAKE', 0.03)
            end
        end
    end)
end

-- Medic -----------------------------------------------------------------------------
local function treat(medic, patient)
    treating = treating + 1
    local mine = treating
    step = nil
    CreateThread(function()
        -- Walk to the nearer side of the bed and face the arm.
        local bone = pickArm(medic, patient)
        local arm, out = armOf(patient, bone), outward(patient, bone)
        local spot = arm + out * 0.6
        local heading = GetHeadingFromVector_2d(-out.x, -out.y)
        TaskGoStraightToCoord(medic, spot.x, spot.y, spot.z, 1.0, 5000, heading, 0.1)
        local deadline = GetGameTimer() + 5000
        while treating == mine and GetGameTimer() < deadline do
            Wait(0)
            lockControls()
            local pos = GetEntityCoords(medic)
            if #(vector2(pos.x, pos.y) - vector2(spot.x, spot.y)) < 0.25 then break end
        end
        if treating ~= mine then return end
        ClearPedTasks(medic)
        local pos = GetEntityCoords(medic)
        if #(vector2(pos.x, pos.y) - vector2(spot.x, spot.y)) > 0.4 then
            SetEntityCoords(medic, spot.x, spot.y, pos.z - 1.0, false, false, false, false)
        end
        SetEntityHeading(medic, heading)

        if loadAnim('mini@repair') and treating == mine then
            TaskPlayAnim(medic, 'mini@repair', 'fixing_a_player', 4.0, -4.0, -1, 49, 0.0, false, false, false)
        end
        if treating ~= mine then return end
        startCamera(patient, bone)
        TriggerServerEvent(EV .. 'ready')

        -- Every step: hold E until its bar is full. Letting go only pauses it.
        local working, done, sentBar = nil, 0, 0
        while treating == mine do
            Wait(0)
            if treating ~= mine then break end -- stopped while waiting
            lockControls()
            if pressed(KEY_X) or IsEntityDead(medic) then
                TriggerServerEvent(EV .. 'abort')
                break
            end
            if step ~= working then
                working, done, sentBar = step, 0, 0
                local id = Config.Steps[step].id
                if syringe then SetEntityVisible(syringe, id == 'insert' or id == 'inject', false) end
            end
            if working then
                drawStep(medic, patient, bone)
                local time = Config.Steps[working].time
                if done < time and held(KEY_E) then
                    done = math.min(done + GetFrameTime() * 1000, time)
                    if done == time then TriggerServerEvent(EV .. 'stepDone', working) end
                    if done == time or done - sentBar > 50 then
                        sentBar = done
                        ui('bar', done / time)
                    end
                end
            end
        end
    end)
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

-- The patient agreed: keep the syringe, stop looking for patients.
RegisterNetEvent(EV .. 'prepare', function()
    holding = holding + 1
    ui('hint', { text = 'המטופל נשכב על המיטה' })
end)

RegisterNetEvent(EV .. 'lie', lieDown)

RegisterNetEvent(EV .. 'approach', function(patientId)
    local player = GetPlayerFromServerId(patientId)
    if player == -1 then return TriggerServerEvent(EV .. 'abort') end
    ui('hint', { text = 'ניגש לזרוע של המטופל' })
    treat(PlayerPedId(), GetPlayerPed(player))
end)

RegisterNetEvent(EV .. 'step', function(role, partner, index)
    local first = step == nil
    step = index
    showStep(role)
    if role == 'patient' and first then
        local player = GetPlayerFromServerId(partner)
        if player ~= -1 then watchTreatment(GetPlayerPed(player), PlayerPedId()) end
    end
end)

local function stopAll()
    consent = consent + 1
    if step or treating > 0 then
        treating = treating + 1
        if not bedState then ClearPedTasks(PlayerPedId()) end
    end
    step = nil
    stopCamera()
    getUp()
    putAway()
end

RegisterNetEvent(EV .. 'stop', function()
    stopAll()
    ui('stop')
end)

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    SetNuiFocus(false, false)
    if IsScreenFadedOut() then DoScreenFadeIn(0) end
    stopAll()
end)
