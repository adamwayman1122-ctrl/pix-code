-- מיקומים ומסעדות: config.lua הוא ברירת המחדל, והשינויים של הרב הראשי נשמרים מעליו
Places, Restaurants, RestaurantList = {}, {}, {}
PlaceConfig = {
    office = Config.Office, synagogue = Config.Synagogue, mikveh = Config.Mikveh,
    slaughter = Config.Slaughter, cemetery = Config.Cemetery, breslov = Config.Breslov,
}

local saved = Store.db.places
saved.points, saved.moved = saved.points or {}, saved.moved or {}
saved.added, saved.removed = saved.added or {}, saved.removed or {}

function PlainCoords(c) return { x = c.x + 0.0, y = c.y + 0.0, z = c.z + 0.0 } end

-- ממלא מחדש את אותן טבלאות, כי קבצים אחרים מחזיקים הפניה אליהן
function RebuildPlaces()
    for key, conf in pairs(PlaceConfig) do Places[key] = saved.points[key] or PlainCoords(conf.coords) end
    for k in pairs(Restaurants) do Restaurants[k] = nil end
    for i = #RestaurantList, 1, -1 do RestaurantList[i] = nil end
    local function add(r)
        if saved.removed[r.id] then return end
        local item = { id = r.id, label = r.label, job = r.job, dairy = r.dairy == true, coords = saved.moved[r.id] or PlainCoords(r.coords) }
        Restaurants[r.id] = item
        RestaurantList[#RestaurantList + 1] = item
    end
    for _, r in ipairs(Config.Restaurants) do add(r) end
    for _, r in ipairs(saved.added) do add(r) end
    GlobalState.pixPlaces = { points = Places, restaurants = RestaurantList }
end
RebuildPlaces()
