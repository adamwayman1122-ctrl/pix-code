local EV = 'pix_mda_vaccines:'
local sessions = {}  -- [player] = session; medic and patient share the same table
local cooldown = {}

local function send(name, src, ...) TriggerClientEvent(EV .. name, src, ...) end
local function notify(src, kind, text) send('notify', src, kind, text) end

-- Records -------------------------------------------------------------------
local function load(identifier)
    local raw = GetResourceKvpString('card:' .. identifier)
    return raw and json.decode(raw) or {}
end

local function save(identifier, records)
    SetResourceKvp('card:' .. identifier, json.encode(records))
end

local function cardOf(src)
    local identifier = Bridge.identifier(src)
    if not identifier then return nil end
    local now = os.time()
    return { id = src, name = Bridge.name(src), now = now, vaccines = Logic.card(load(identifier), now) }
end

-- Helpers -------------------------------------------------------------------
local function distance(a, b)
    local pa, pb = GetPlayerPed(a), GetPlayerPed(b)
    if pa == 0 or pb == 0 or GetPlayerRoutingBucket(a) ~= GetPlayerRoutingBucket(b) then return math.huge end
    return #(GetEntityCoords(pa) - GetEntityCoords(pb))
end

local function inVehicle(src) return GetVehiclePedIsIn(GetPlayerPed(src), false) ~= 0 end

local function nearby(src)
    local list = {}
    for _, id in ipairs(GetPlayers()) do
        id = tonumber(id)
        if id ~= src then
            local d = distance(src, id)
            if d <= Config.Distance then list[#list + 1] = { id = id, distance = d } end
        end
    end
    table.sort(list, function(a, b) return a.distance < b.distance end)
    return list
end

local function limited(src, action, ms)
    local key, now = src .. action, GetGameTimer()
    if cooldown[key] and now - cooldown[key] < ms then return true end
    cooldown[key] = now
    return false
end

local function finish(s, kind, medicText, patientText)
    if s.closed then return end
    s.closed = true
    for _, id in ipairs({ s.medic, s.patient }) do
        if sessions[id] == s then
            sessions[id] = nil
            send('stop', id)
        end
    end
    -- Once the dose is in, stopping early (no plaster) does not undo it.
    if s.given then kind, medicText, patientText = 'success', 'החיסון ניתן: ' .. s.given, 'חוסנת: ' .. s.given end
    notify(s.medic, kind, medicText)
    notify(s.patient, kind, patientText)
end

-- Returns an error text when the dose may not be given right now.
local function problem(s, maxDistance)
    if not Bridge.isMedic(s.medic) then return 'אין לך הרשאה לחסן' end
    if Bridge.identifier(s.patient) ~= s.identifier then return 'המטופל לא זמין' end
    if distance(s.medic, s.patient) > maxDistance then return 'המטופל רחוק מדי' end
    if inVehicle(s.medic) or inVehicle(s.patient) then return 'אי אפשר לחסן בתוך רכב' end
    local state = Logic.status(s.vaccine, load(s.identifier)[s.vaccine.id], os.time())
    if state.status == 'full' then return 'המטופל כבר מחוסן במלואו' end
    if not state.canGive then return 'עוד לא עבר מספיק זמן מהמנה הקודמת' end
end

-- Charges and records the dose. Returns false when the session was ended instead.
local function giveDose(s)
    local err = problem(s, Config.TreatDistance)
    if err then finish(s, 'error', err, 'החיסון בוטל') return false end
    if not Bridge.charge(s.patient, s.vaccine.price) then
        finish(s, 'error', 'למטופל אין מספיק כסף בבנק', 'אין לך מספיק כסף בבנק')
        return false
    end

    local records = load(s.identifier)
    local history = records[s.vaccine.id] or {}
    history[#history + 1] = { time = os.time(), medic = Bridge.name(s.medic) }
    records[s.vaccine.id] = history
    save(s.identifier, records)

    local state = Logic.status(s.vaccine, history, os.time())
    s.given = ('%s, מנה %d מתוך %d'):format(s.vaccine.label, state.doses, state.required)
    TriggerEvent(EV .. 'vaccinated', s.patient, s.vaccine.id, state.status, s.medic)
    return true
end

local function nextStep(s)
    s.step = s.step + 1
    s.stepAt = GetGameTimer()
    if s.step > #Config.Steps then return finish(s) end
    send('step', s.medic, 'medic', s.patient, s.step)
    send('step', s.patient, 'patient', s.medic, s.step)
end

-- Events --------------------------------------------------------------------
RegisterNetEvent(EV .. 'openKit', function()
    local src = source
    if limited(src, 'kit', 500) then return end
    if not Bridge.isMedic(src) then return notify(src, 'error', 'תיק החיסונים מיועד לצוות מד"א בלבד') end
    if sessions[src] then return notify(src, 'error', 'אתה כבר באמצע חיסון') end
    send('kit', src)
end)

RegisterNetEvent(EV .. 'openCard', function()
    local src = source
    if limited(src, 'card', 500) then return end
    local card = cardOf(src)
    if card then send('card', src, card) end
end)

RegisterNetEvent(EV .. 'showCard', function()
    local src = source
    if limited(src, 'show', 3000) then return end
    local nearest = nearby(src)[1]
    local target = nearest and nearest.id
    if not target then return notify(src, 'error', 'אין אף אחד לידך') end
    local card = cardOf(src)
    if not card then return end
    send('shownCard', target, card)
    notify(src, 'success', 'הצגת את פנקס החיסונים')
end)

RegisterNetEvent(EV .. 'request', function(patient, vaccineId)
    local src = source
    if limited(src, 'request', 1000) then return end
    patient = tonumber(patient)
    local vaccine = Logic.find(vaccineId)
    if not patient or not vaccine or patient == src then return end
    if not Bridge.isMedic(src) then return notify(src, 'error', 'אין לך הרשאה לחסן') end
    if sessions[src] or sessions[patient] then return notify(src, 'error', 'אחד מכם כבר באמצע חיסון') end

    local identifier = GetPlayerName(patient) and Bridge.identifier(patient)
    if not identifier then return notify(src, 'error', 'המטופל לא זמין') end

    local s = { medic = src, patient = patient, vaccine = vaccine, identifier = identifier, stage = 'consent' }
    local err = problem(s, Config.Distance)
    if err then return notify(src, 'error', err) end

    sessions[src], sessions[patient] = s, s
    notify(src, 'info', 'ממתין לאישור של ' .. Bridge.name(patient))
    send('consent', patient, {
        medic = Bridge.name(src), vaccine = vaccine.label, seconds = Config.ConsentTime,
        price = Config.ChargePatient and vaccine.price or 0,
    })
    SetTimeout(Config.ConsentTime * 1000, function()
        if s.stage == 'consent' then finish(s, 'error', 'המטופל לא ענה', 'הבקשה לחיסון פגה') end
    end)
end)

RegisterNetEvent(EV .. 'answer', function(accepted)
    local s = sessions[source]
    if not s or s.patient ~= source or s.stage ~= 'consent' then return end
    if accepted ~= true then return finish(s, 'error', 'המטופל סירב לחיסון', 'סירבת לחיסון') end
    local err = problem(s, Config.Distance)
    if err then return finish(s, 'error', err, 'החיסון בוטל') end
    s.stage, s.step = 'lying', 0
    send('prepare', s.medic)
    send('lie', s.patient)
    SetTimeout(Config.TreatTimeout * 1000, function() finish(s, 'error', 'הטיפול לקח יותר מדי זמן', 'הטיפול בוטל') end)
end)

-- The patient is on the bed: the medic walks up to the arm.
RegisterNetEvent(EV .. 'lying', function()
    local s = sessions[source]
    if not s or s.patient ~= source or s.stage ~= 'lying' then return end
    s.stage = 'approach'
    send('approach', s.medic, s.patient)
end)

RegisterNetEvent(EV .. 'ready', function()
    local s = sessions[source]
    if not s or s.medic ~= source or s.stage ~= 'approach' then return end
    s.stage = 'treat'
    nextStep(s)
end)

RegisterNetEvent(EV .. 'stepDone', function(index)
    local s = sessions[source]
    if not s or s.medic ~= source or s.stage ~= 'treat' or index ~= s.step then return end
    local step = Config.Steps[s.step]
    if GetGameTimer() - s.stepAt < step.time * 0.9 then return end
    if step.id == 'inject' and not giveDose(s) then return end
    nextStep(s)
end)

-- Either side may stop the treatment.
RegisterNetEvent(EV .. 'abort', function()
    local s = sessions[source]
    if not s or s.stage == 'consent' then return end
    local byMedic = s.medic == source
    finish(s, 'error', byMedic and 'הפסקת את הטיפול' or 'המטופל הפסיק את הטיפול',
        byMedic and 'החובש הפסיק את הטיפול, לא חויבת' or 'הפסקת את הטיפול, לא חויבת')
end)

AddEventHandler('playerDropped', function()
    local src = source
    if sessions[src] then finish(sessions[src], 'error', 'החיסון בוטל, השחקן התנתק', 'החיסון בוטל, החובש התנתק') end
    for _, action in ipairs({ 'kit', 'card', 'show', 'request' }) do cooldown[src .. action] = nil end
end)

-- Exports for other resources -------------------------------------------------
-- exports.pix_mda_vaccines:IsVaccinated(source, 'flu') -> boolean
exports('IsVaccinated', function(src, vaccineId)
    local vaccine, identifier = Logic.find(vaccineId), Bridge.identifier(src)
    if not vaccine or not identifier then return false end
    return Logic.status(vaccine, load(identifier)[vaccineId], os.time()).status == 'full'
end)

-- exports.pix_mda_vaccines:GetCard(source) -> { name, vaccines = {...} } | nil
exports('GetCard', cardOf)
