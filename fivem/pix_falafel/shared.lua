-- Geometry shared by client and server. Local frame: +x right, +y from the customers towards the kitchen.
Points = {
    order    = { x = -2.6, y = -1.1, face = 0.0,   r = 1.3 },
    pickup   = { x = 2.6,  y = -1.1, face = 0.0,   r = 1.3 },
    build    = { x = 0.0,  y = 1.1,  face = 180.0, r = 1.2, work = true },
    mash     = { x = -3.9, y = 2.3,  face = 0.0,   r = 1.2, work = true },
    fryballs = { x = -1.3, y = 2.3,  face = 0.0,   r = 1.2, work = true },
    cut      = { x = 1.3,  y = 2.3,  face = 0.0,   r = 1.2, work = true },
    frychips = { x = 3.9,  y = 2.3,  face = 0.0,   r = 1.2, work = true },
    duty     = { x = -5.8, y = 1.2,  face = 0.0,   r = 1.3 },
}
SeatsPerTable = 4

function ToWorld(loc, x, y)
    local a = math.rad(loc.h)
    return loc.x + x * math.cos(a) - y * math.sin(a), loc.y + x * math.sin(a) + y * math.cos(a)
end

function FindById(list, id)
    for _, v in ipairs(list) do if v.id == id then return v end end
end
