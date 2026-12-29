-- Everything visible in the world: props, NPC, signs and the falafel balls themselves.
World = { spawned = false, seats = {}, tops = {}, loc = nil }
local objects, chipProps, npc, fx = {}, {}, nil, {}
local sprite, duiReady, TXD = nil, false, 'pix_falafel'

local function load(name)
    local hash = joaat(name)
    if not IsModelInCdimage(hash) then
        print(('[pix_falafel] model not found: %s'):format(name))
        return nil
    end
    RequestModel(hash)
    local limit = GetGameTimer() + 5000
    while not HasModelLoaded(hash) do
        if GetGameTimer() > limit then return nil end
        Wait(0)
    end
    return hash
end

-- z is where the bottom of the model should rest. Returns the top height and half width/depth.
local function place(name, x, y, z, turn)
    local hash = load(name)
    if not hash then return z, 0.5, 0.5 end
    local min, max = GetModelDimensions(hash)
    local w, d = max.x - min.x, max.y - min.y
    local wx, wy = ToWorld(World.loc, x, y)
    local obj = CreateObjectNoOffset(hash, wx, wy, z - min.z, false, false, false)
    SetEntityHeading(obj, World.loc.h + turn)
    FreezeEntityPosition(obj, true)
    SetModelAsNoLongerNeeded(hash)
    objects[#objects + 1] = obj
    return z + max.z - min.z, w / 2, d / 2, obj
end

function World.spawn(loc)
    World.loc, World.spawned = loc, true
    local M = Config.Models
    -- wait for map collision, then rest the floor just above the ground
    local limit = GetGameTimer() + 5000
    local ok, z = GetGroundZFor_3dCoord(loc.x, loc.y, loc.z + 1.0, false)
    while not ok and GetGameTimer() < limit do
        Wait(100)
        ok, z = GetGroundZFor_3dCoord(loc.x, loc.y, loc.z + 1.0, false)
    end
    local floor = (ok and math.abs(z - loc.z) < 2.0 and z or loc.z) + 0.06
    World.floor = floor

    -- our own model (stream/): walls, roof, floor, counter, work tables, fryers and lamps. Its origin is the floor.
    local shop = load('pix_falafel_shop')
    if shop then
        local obj = CreateObjectNoOffset(shop, loc.x, loc.y, floor, false, false, false)
        SetEntityHeading(obj, loc.h)
        FreezeEntityPosition(obj, true)
        SetEntityInvincible(obj, true)
        SetEntityLodDist(obj, 300)
        SetModelAsNoLongerNeeded(shop)
        objects[#objects + 1] = obj
    end

    local counter, bench = floor + 0.95, floor + 0.90
    World.tops = { build = counter, mash = bench, cut = bench, fryballs = floor + 0.86, frychips = floor + 0.86 }
    place('prop_till_01', -2.6, 0.0, counter, 180.0)
    place('prop_food_ketchup', 0.55, 0.1, counter, 0.0)
    for n = 1, 3 do
        local _, _, _, obj = place('prop_food_bs_chips', 0.15 + n * 0.1, -0.15, counter, 0.0)
        chipProps[n] = obj
    end
    place('prop_food_bs_tray_01', 2.6, 0.0, counter, 0.0)
    place('prop_food_napkin_01', 3.1, 0.0, counter, 0.0)
    place('v_ret_fh_pot01', Points.mash.x - 0.45, 3.4, bench, 0.0)
    place('prop_cs_bowl_01', Points.mash.x + 0.5, 3.4, bench, 0.0)
    place('prop_knife', Points.cut.x + 0.3, 3.2, bench, 0.0)
    place('prop_cs_bowl_01', Points.cut.x - 0.45, 3.4, bench, 0.0)

    for i, t in ipairs(Config.Tables) do
        local _, hw, hd = place(M.table, t.x, t.y, floor, 0.0)
        local r = math.max(hw, hd) + 0.25
        for s = 0, SeatsPerTable - 1 do
            local a = math.rad(45.0 + s * 360.0 / SeatsPerTable)
            local dx, dy = math.cos(a), math.sin(a)
            local face = math.deg(math.atan(dx, -dy)) -- heading that looks back at the table
            local x, y = t.x + dx * r, t.y + dy * r
            place(M.chair, x, y, floor, face + 180.0)
            local wx, wy = ToWorld(loc, x, y)
            local ox, oy = ToWorld(loc, t.x + dx * (r + 0.3), t.y + dy * (r + 0.3))
            World.seats[(i - 1) * SeatsPerTable + s + 1] = { pos = vector3(wx, wy, floor), h = (loc.h + face) % 360.0, out = vector3(ox, oy, floor) }
        end
    end

    if not duiReady then
        duiReady = true
        sprite = CreateDui(('nui://%s/html/sign.html'):format(GetCurrentResourceName()), 1024, 1024)
        CreateRuntimeTextureFromDuiHandle(CreateRuntimeTxd(TXD), 'atlas', GetDuiHandle(sprite))
    end
end

function World.clear()
    for _, o in ipairs(objects) do if DoesEntityExist(o) then DeleteEntity(o) end end
    if npc then DeleteEntity(npc) npc = nil end
    for id, h in pairs(fx) do StopParticleFxLooped(h, false) fx[id] = nil end
    objects, chipProps, World.seats, World.tops, World.spawned = {}, {}, {}, {}, false
end

function World.sendSign(data)
    if sprite and IsDuiAvailable(sprite) then SendDuiMessage(sprite, json.encode(data)) end
end

-- Slow updates: NPC cook, chips props and steam follow the shared state
function World.sync(state)
    local wantNpc = Config.NpcCook and state.staff == 0
    if wantNpc and not npc then
        local hash = load(Config.Models.npc)
        if hash and World.spawned then
            local x, y = ToWorld(World.loc, 1.3, 1.3)
            npc = CreatePed(4, hash, x, y, World.floor, World.loc.h + 180.0, false, false)
            SetEntityInvincible(npc, true)
            SetBlockingOfNonTemporaryEvents(npc, true)
            FreezeEntityPosition(npc, true)
            TaskStartScenarioInPlace(npc, 'WORLD_HUMAN_STAND_IMPATIENT', 0, true)
            SetModelAsNoLongerNeeded(hash)
        end
    elseif npc and not wantNpc then
        DeleteEntity(npc)
        npc = nil
    end
    for n, obj in pairs(chipProps) do SetEntityVisible(obj, state.stock.chips >= n * 2 - 1, false) end
    for _, id in ipairs({ 'fryballs', 'frychips' }) do
        if state.busy[id] and not fx[id] then
            RequestNamedPtfxAsset('core')
            while not HasNamedPtfxAssetLoaded('core') do Wait(0) end
            UseParticleFxAsset('core')
            local x, y = ToWorld(World.loc, Points[id].x, 3.3)
            fx[id] = StartParticleFxLoopedAtCoord('ent_anim_bbq', x, y, World.tops[id], 0.0, 0.0, 0.0, 0.7, false, false, false, false)
        elseif fx[id] and not state.busy[id] then
            StopParticleFxLooped(fx[id], false)
            fx[id] = nil
        end
    end
end

---------------------------------------------------------------- per-frame drawing
local drawPoly = DrawTexturedPoly or DrawSpritePoly -- same native, the name depends on the client version
local function tri(a, b, c, ua, ub, uc)
    drawPoly(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, 255, 255, 255, 255, TXD, 'atlas',
        ua[1], ua[2], 1.0, ub[1], ub[2], 1.0, uc[1], uc[2], 1.0)
end

-- Polygons are one-sided, so each triangle is drawn in both windings with readable text on each side
local function quad(left, right, bottom, top, u0, v0, u1, v1)
    local tl, tr = vector3(left.x, left.y, top), vector3(right.x, right.y, top)
    local bl, br = vector3(left.x, left.y, bottom), vector3(right.x, right.y, bottom)
    local function side(a, b, c, d) -- a top-left, b top-right, c bottom-right, d bottom-left
        tri(a, d, c, { u0, v0 }, { u0, v1 }, { u1, v1 })
        tri(a, c, b, { u0, v0 }, { u1, v1 }, { u1, v0 })
    end
    side(tl, tr, br, bl)
    side(tr, tl, bl, br)
end

local function flat(x0, x1, y, z0, z1, v0, v1)
    local loc = World.loc
    local ax, ay = ToWorld(loc, x0, y)
    local bx, by = ToWorld(loc, x1, y)
    quad(vector3(ax, ay, 0.0), vector3(bx, by, 0.0), World.floor + z0, World.floor + z1, 0.0, v0, 1.0, v1)
end

local CELLS = { order = 0, pickup = 1, duty = 2, build = 3, mash = 4, fryballs = 5, cut = 6, frychips = 7 }
local function label(id, right)
    local p, c = Points[id], CELLS[id]
    local x, y = ToWorld(World.loc, p.x, p.work and (id == 'build' and 0.3 or 2.85) or p.y + 0.65)
    local u, v = (c % 4) * 0.25, 0.75 + (c // 4) * 0.125
    quad(vector3(x - right.x * 0.4, y - right.y * 0.4, 0.0), vector3(x + right.x * 0.4, y + right.y * 0.4, 0.0),
        World.floor + 1.75, World.floor + 2.15, u, v, u + 0.25, v + 0.125)
end

local function sphere(x, y, z, size, c)
    DrawMarker(28, x, y, z, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, size, size, size, c[1], c[2], c[3], 255, false, false, 2, false, nil, nil, false)
end

local RAW, GOLD, BURNT = { 168, 158, 92 }, { 150, 84, 28 }, { 45, 28, 18 }
local function mix(a, b, t)
    return { math.floor(a[1] + (b[1] - a[1]) * t), math.floor(a[2] + (b[2] - a[2]) * t), math.floor(a[3] + (b[3] - a[3]) * t) }
end

-- A tray of balls, 6 in a row, drawn straight from the real stock
local function tray(cx, cy, z, count, color)
    for i = 0, math.min(count, 18) - 1 do
        local x, y = ToWorld(World.loc, cx + (i % 6) * 0.075, cy + (i // 6) * 0.075)
        sphere(x, y, z + 0.035, 0.034, color)
    end
end

-- x, y, height, strength: the hanging lamps, the kitchen and the sign
local LAMPS = {
    { -3.85, -9.0, 2.3, 1.2 }, { 3.85, -9.0, 2.3, 1.2 }, { -3.85, -5.0, 2.3, 1.2 }, { 3.85, -5.0, 2.3, 1.2 },
    { -2.6, 1.65, 3.3, 1.5 }, { 2.6, 1.65, 3.3, 1.5 }, { 0.0, -12.6, 3.2, 1.0 },
}
local fryStart = nil
function World.draw(state, duty)
    local loc, tops = World.loc, World.tops
    flat(-4.0, 4.0, -11.37, 2.8, 4.8, 0.0, 0.25)  -- sign above the entrance
    flat(-1.15, 1.15, -0.13, 2.4, 3.55, 0.25, 0.75) -- order board above the counter
    for _, l in ipairs(LAMPS) do
        local x, y = ToWorld(loc, l[1], l[2])
        DrawLightWithRange(x, y, World.floor + l[3], 255, 214, 150, 7.0, l[4])
    end

    local rot = math.rad(GetGameplayCamRot(2).z)
    local right = vector3(math.cos(rot), math.sin(rot), 0.0)
    label('order', right)
    label('pickup', right)
    label('duty', right)
    if duty then
        for id, p in pairs(Points) do if p.work then label(id, right) end end
    end

    if tops.mash then tray(Points.mash.x - 0.15, 3.05, tops.mash, state.stock.rawBalls, RAW) end
    if tops.build then tray(Points.build.x - 0.6, -0.1, tops.build, state.stock.balls, GOLD) end
    if state.busy.fryballs and tops.fryballs then
        fryStart = fryStart or GetGameTimer()
        local st = Config.Stations.fryballs
        local t = math.min(1.0, (GetGameTimer() - fryStart) / (st.seconds * 1000))
        local color = t < st.from and mix(RAW, GOLD, t / st.from) or t < st.to and GOLD or mix(GOLD, BURNT, (t - st.to) / (1.0 - st.to))
        for i = 0, 7 do
            local x, y = ToWorld(loc, Points.fryballs.x - 0.12 + (i % 4) * 0.08, 3.22 + (i // 4) * 0.08)
            sphere(x, y, tops.fryballs + 0.02 + math.sin(GetGameTimer() / 160.0 + i * 1.7) * 0.012, 0.034, color)
        end
    else
        fryStart = nil
    end
end

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    World.clear()
    if sprite then DestroyDui(sprite) end
end)
