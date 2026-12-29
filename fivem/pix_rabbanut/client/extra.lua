-- עצמים בעולם (מצבות, דוכנים, חופה), חיפוש חמץ וטקס חתונה
local graves, stands, hunt = {}, {}, {}
local spawned = {}  -- [key] = entity. עצמים מקומיים בלבד, כל לקוח יוצר לעצמו
local chuppah = false
local more = {} -- נקודות מ-client/breslov.lua

local function vec(c) return vector3(c.x + 0.0, c.y + 0.0, c.z + 0.0) end

local function refreshPoints()
    local out = {}
    for _, g in ipairs(graves) do
        out[#out + 1] = { coords = vec(g), range = 3.0, hidden = true, text = 'מצבה: ' .. g.name, use = function() Extra.open('grave', g.id) end }
    end
    local me = GetPlayerServerId(PlayerId())
    for _, s in ipairs(stands) do
        out[#out + 1] = {
            coords = vec(s), text = s.owner == me and 'הדוכן שלך' or 'להניח תפילין בדוכן של ' .. s.name,
            use = function() Extra.request('useStand', { owner = s.owner }) end,
        }
    end
    for i, c in pairs(hunt) do
        out[#out + 1] = { coords = c, range = 60.0, text = 'לאסוף חמץ', use = function()
            Extra.request('foundChametz', { i = i }, function(r)
                Extra.ui({ type = 'toast', text = r.err or r.msg, kind = r.err and 'error' or 'success' })
                if r.ok then
                    hunt[i] = nil
                    refreshPoints()
                end
            end)
        end }
    end
    for _, p in ipairs(more) do out[#out + 1] = p end
    Extra.points = out
end

function Extra.setMore(list) more = list; refreshPoints() end

local function watch(key, set)
    AddStateBagChangeHandler(key, 'global', function(_, _, value) set(value or {}); refreshPoints() end)
    set(GlobalState[key] or {})
end
watch('pixGraves', function(v) graves = v end)
watch('pixStands', function(v) stands = v end)
refreshPoints()

RegisterNetEvent('pix_rabbanut:hunt', function(spots)
    hunt = {}
    for i, s in ipairs(spots) do
        local found, z = GetGroundZFor_3dCoord(s.x, s.y, Extra.center.z + 3.0, false)
        hunt[i] = vector3(s.x, s.y, found and z + 0.9 or Extra.center.z)
    end
    refreshPoints()
end)

-- ===== עצמים =====
local function spawn(model, c, heading)
    local hash = joaat(model)
    if not IsModelInCdimage(hash) then return nil end
    RequestModel(hash)
    local limit = GetGameTimer() + 3000
    while not HasModelLoaded(hash) and GetGameTimer() < limit do Wait(10) end
    if not HasModelLoaded(hash) then return nil end
    local obj = CreateObjectNoOffset(hash, c.x, c.y, c.z, false, false, false)
    SetEntityHeading(obj, heading or 0.0)
    PlaceObjectOnGroundProperly(obj)
    FreezeEntityPosition(obj, true)
    SetEntityCollision(obj, false, false) -- שלא ייתקע שחקן שעומד במקום
    SetModelAsNoLongerNeeded(hash)
    return obj
end

Extra.spawn = spawn

local function remove(key)
    if spawned[key] and DoesEntityExist(spawned[key]) then DeleteEntity(spawned[key]) end
    spawned[key] = nil
end

CreateThread(function()
    while true do
        local pos, want = GetEntityCoords(PlayerPedId()), {}
        for _, g in ipairs(graves) do want['grave' .. g.id] = { Config.GraveProp, vec(g), g.h } end
        for _, s in ipairs(stands) do want[('stand%s:%.1f:%.1f'):format(s.owner, s.x, s.y)] = { Config.StandProp, vec(s) } end
        if chuppah and Extra.center then want.chuppah = { Config.ChuppahProp, Extra.center } end
        for key, w in pairs(want) do
            if #(pos - w[2]) > 80.0 then want[key] = nil end
        end
        for key in pairs(spawned) do if not want[key] then remove(key) end end
        for key, w in pairs(want) do
            if not spawned[key] then spawned[key] = spawn(w[1], w[2], w[3]) end
        end
        Wait(1500)
    end
end)

-- ===== חתונה =====
RegisterNetEvent('pix_rabbanut:wedding', function(w)
    local me = GetPlayerServerId(PlayerId())
    local function banner(title, text) Extra.ui({ type = 'banner', title = title, text = text }) end
    chuppah = true
    banner('ברוכים הבאים', ('החתונה של %s ו%s'):format(w.aName, w.bName))
    Wait(9000)
    banner('הרי את מקודשת לי', 'בטבעת זו כדת משה וישראל')
    Wait(9000)
    Extra.ui({ type = 'sound', name = 'glass' })
    banner('מזל טוב!', ('%s ו%s נשואים'):format(w.aName, w.bName))
    Wait(1200)
    Extra.ui({ type = 'sound', name = 'music' })
    if me == w.a or me == w.b then TaskStartScenarioInPlace(PlayerPedId(), 'WORLD_HUMAN_CHEERING', 0, true) end
    Wait(14000)
    if me == w.a or me == w.b then ClearPedTasks(PlayerPedId()) end
    Wait(10000)
    chuppah = false
end)

RegisterCommand(Config.StandCommand, function() Extra.request('stand') end, false)

AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    for key in pairs(spawned) do remove(key) end
end)
