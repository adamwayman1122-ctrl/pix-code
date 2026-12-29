-- רכב נ נח, רמקול, שירים, ריקודים, הפצה והתבודדות
local db, actions, B = Store.db, Rab.actions, Config.Breslov
local vans = {}      -- [src] = { ent, net, song, at }
local speakers = {}  -- [src] = { x, y, z, song, at, name }
local dancing = {}   -- [src] = מספר סידורי, כדי שטיימר ישן לא יתגמל ריקוד חדש
local danceId = 0

local QUOTES = {
    'מצווה גדולה להיות בשמחה תמיד', 'אין שום ייאוש בעולם כלל',
    'כל העולם כולו גשר צר מאוד, והעיקר לא לפחד כלל', 'אם אתה מאמין שיכולים לקלקל, תאמין שיכולים לתקן',
}
local MUSIC_REST = 'בשבת ובחג לא מפעילים רמקול'

local function sync()
    local v, s = {}, {}
    for src, x in pairs(vans) do v[#v + 1] = { owner = src, net = x.net, song = x.song, at = x.at } end
    for src, x in pairs(speakers) do s[#s + 1] = { owner = src, x = x.x, y = x.y, z = x.z, song = x.song, at = x.at, name = x.name } end
    GlobalState.pixVans, GlobalState.pixSpeakers = v, s
end

local function removeVan(src)
    local v = vans[src]
    if not v then return end
    if DoesEntityExist(v.ent) then DeleteEntity(v.ent) end
    vans[src] = nil
end

local function vanCount()
    local n = 0
    for _ in pairs(vans) do n = n + 1 end
    return n
end

-- הרכב שהשחקן שולט בשירים שלו: יושב בו, או בעל הרכב שעומד לידו
local function controlledVan(src)
    local inside = GetVehiclePedIsIn(GetPlayerPed(src), false)
    for owner, v in pairs(vans) do
        if DoesEntityExist(v.ent) and (inside == v.ent or owner == src and Rab.near(src, GetEntityCoords(v.ent), 10.0)) then return v end
    end
end

local function nearMusic(src, radius)
    for _, v in pairs(vans) do
        if v.song and DoesEntityExist(v.ent) and Rab.near(src, GetEntityCoords(v.ent), radius) then return true end
    end
    for _, s in pairs(speakers) do
        if s.song and Rab.near(src, s, radius) then return true end
    end
    return false
end

function actions.van(src, d)
    if vans[src] and DoesEntityExist(vans[src].ent) then
        if not Rab.near(src, Places.breslov, 15.0) then return { err = 'מחזירים את הרכב במרכז ברסלב' } end
        if not Rab.near(src, GetEntityCoords(vans[src].ent), 25.0) then return { err = 'הרכב לא כאן. תביא אותו קודם' } end
        removeVan(src)
        sync()
        return { ok = true, msg = 'הרכב הוחזר' }
    end
    local van = B.vans[Rab.int(d.model) or 0]
    if not van then return { err = 'בקשה לא תקינה' } end
    if not Rab.near(src, Places.breslov, Rab.REACH) then return { err = Rab.msg.far } end
    if Rab.rest() then return { err = 'בשבת ובחג לא נוסעים' } end
    if Rab.needsKippah(src) then return { err = 'קודם קח כיפה בבית הכנסת' } end
    vans[src] = nil
    if vanCount() >= B.maxVans then return { err = 'כל הרכבים בהפצה. נסה עוד מעט' } end
    local ped = GetPlayerPed(src)
    local p = GetEntityCoords(ped)
    local ent = CreateVehicleServerSetter(GetHashKey(van.model), 'automobile', p.x, p.y, p.z + 0.5, GetEntityHeading(ped))
    if not ent or ent == 0 then return { err = 'הרכב לא נוצר. צריך OneSync פעיל' } end
    local v = { ent = ent }
    vans[src] = v
    SetTimeout(300, function() -- הרכב נרשם ברשת רגע אחרי היצירה
        if vans[src] ~= v or not DoesEntityExist(ent) then return end
        v.net = NetworkGetNetworkIdFromEntity(ent)
        SetVehicleNumberPlateText(ent, ('NANACH%02d'):format(math.random(0, 99)))
        sync()
        TriggerClientEvent('pix_rabbanut:van', src, v.net)
    end)
    return { ok = true, close = true, msg = 'סע בשמחה! השלט נפתח עם ' .. B.key }
end

function actions.speaker(src)
    if speakers[src] then
        speakers[src] = nil
        sync()
        return { ok = true, msg = 'הרמקול נאסף' }
    end
    if Rab.rest() then return { err = MUSIC_REST } end
    if Rab.needsKippah(src) then return { err = 'קודם קח כיפה בבית הכנסת' } end
    if GetVehiclePedIsIn(GetPlayerPed(src), false) ~= 0 then return { err = 'צריך לצאת מהרכב' } end
    local s = PlainCoords(GetEntityCoords(GetPlayerPed(src)))
    s.name, s.song, s.at = Bridge.charName(src), 1, os.time()
    speakers[src] = s
    sync()
    return { ok = true, msg = 'הרמקול הופעל' }
end

-- song = מספר השיר, או nil לעצירה
function actions.music(src, d)
    local song = d.song ~= nil and Rab.int(d.song) or nil
    if d.song ~= nil and not B.songs[song or 0] then return { err = 'אין שיר כזה' } end
    if song and Rab.rest() then return { err = MUSIC_REST } end
    local target
    if d.on == 'van' then target = controlledVan(src)
    elseif d.on == 'speaker' and speakers[src] and Rab.near(src, speakers[src], 15.0) then target = speakers[src] end
    if not target then return { err = 'אתה לא ליד הרכב או הרמקול שלך' } end
    target.song, target.at = song, song and os.time() or nil
    sync()
    return { ok = true, msg = song and 'מנגן: ' .. B.songs[song].label or 'המוזיקה נעצרה' }
end

-- משגיח במשמרת יכול לכבות רמקול שמפריע
function actions.silence(src)
    if not Rab.working(src) then return { err = Rab.msg.staff } end
    local n = 0
    for owner, s in pairs(speakers) do
        if Rab.near(src, s, 20.0) then speakers[owner] = nil; n = n + 1 end
    end
    for _, v in pairs(vans) do
        if v.song and DoesEntityExist(v.ent) and Rab.near(src, GetEntityCoords(v.ent), 20.0) then v.song, v.at = nil, nil; n = n + 1 end
    end
    if n == 0 then return { err = 'אין כאן מוזיקה' } end
    sync()
    return { ok = true, msg = 'המוזיקה כובתה' }
end

function actions.dance(src, d)
    if not nearMusic(src, 20.0) then return { err = 'צריך מוזיקה! תתקרב לרכב או לרמקול שמנגן' } end
    if GetVehiclePedIsIn(GetPlayerPed(src), false) ~= 0 then return { err = 'צריך לצאת מהרכב כדי לרקוד' } end
    local net
    if d.roof == true then
        for _, v in pairs(vans) do
            if v.net and DoesEntityExist(v.ent) and Rab.near(src, GetEntityCoords(v.ent), 6.0) then net = v.net end
        end
        if not net then return { err = 'אין רכב נ נח לידך' } end
    end
    danceId = danceId + 1
    local mine = danceId
    dancing[src] = mine
    TriggerClientEvent('pix_rabbanut:dance', src, net)
    SetTimeout(B.danceSeconds * 1000, function()
        if dancing[src] ~= mine or not nearMusic(src, 20.0) then return end
        local id, friends = Bridge.id(src), 0
        if not id or Rab.cooldown('dance', id, B.danceCooldown) then return end
        local pos = GetEntityCoords(GetPlayerPed(src))
        for other in pairs(dancing) do
            if other ~= src and Rab.near(other, pos, 20.0) then friends = friends + 1 end
        end
        TriggerClientEvent('pix_rabbanut:heal', src, B.danceHeal + math.min(friends, 10) * B.danceHealPerFriend)
        Rab.notify(src, friends > 0 and ('איזו שמחה! רקדת עם עוד %d'):format(friends) or 'איזו שמחה! עם חברים זה שווה יותר', 'success')
        TriggerEvent('pix_rabbanut:danced', src, friends)
    end)
    return { ok = true, close = true }
end

function actions.danceStop(src)
    dancing[src] = nil
    return { ok = true }
end

function actions.book(src, d)
    local target = Rab.int(d.target)
    local other = target and target ~= src and Bridge.id(target)
    if not other or not Rab.near(src, GetEntityCoords(GetPlayerPed(target)), 6.0) then return { err = 'השחקן צריך לעמוד לידך' } end
    local me = Bridge.id(src)
    -- כל שחקן מזכה בנקודה פעם ביום, לא משנה מי נתן
    if Store.usedToday('book:' .. other) then return { err = 'השחקן כבר קיבל היום ספר' } end
    Store.markToday('book:' .. other)
    local p = db.points[me] or { n = 0 }
    p.n, p.name = p.n + 1, Bridge.charName(src)
    db.points[me] = p
    Rab.commit()
    TriggerClientEvent('pix_rabbanut:heal', target, Config.PrayerHeal)
    Rab.notify(target, ('%s נתן/ה לך ספר של רבי נחמן: "%s"'):format(p.name, QUOTES[math.random(#QUOTES)]), 'success')
    return { ok = true, msg = ('הספר נמסר. יש לך %d נקודות הפצה'):format(p.n) }
end

function actions.alone(src)
    local pos = GetEntityCoords(GetPlayerPed(src))
    if GetVehiclePedIsIn(GetPlayerPed(src), false) ~= 0 then return { err = 'צריך לצאת מהרכב' } end
    for _, p in ipairs(GetPlayers()) do
        p = tonumber(p)
        if p ~= src and Rab.near(p, pos, B.aloneDistance) then return { err = 'להתבודדות צריך מקום שקט, בלי אנשים מסביב' } end
    end
    local left = Rab.cooldown('alone', Bridge.id(src), Config.PrayerCooldown)
    if left then return { err = ('אפשר שוב בעוד %d דקות'):format(math.ceil(left / 60)) } end
    TriggerClientEvent('pix_rabbanut:scene', src, 'alone', B.aloneSeconds)
    SetTimeout(B.aloneSeconds * 1000, function()
        if not Rab.near(src, pos, 10.0) then return end
        TriggerClientEvent('pix_rabbanut:heal', src, Config.PrayerHeal * 2)
        Rab.notify(src, QUOTES[math.random(#QUOTES)], 'success')
    end)
    return { ok = true, close = true }
end

-- שעון משותף, כדי שכולם ישמעו את אותו רגע בשיר
RegisterNetEvent('pix_rabbanut:clock', function() TriggerClientEvent('pix_rabbanut:clock', source, os.time()) end)

function Rab.breslovTick()
    local changed, rest = false, Rab.rest()
    for src, v in pairs(vans) do
        if not DoesEntityExist(v.ent) then vans[src] = nil; changed = true
        elseif rest and v.song then v.song, v.at = nil, nil; changed = true end
    end
    if rest and next(speakers) then speakers = {}; changed = true end
    if changed then sync() end
end
CreateThread(function()
    while true do
        Wait(15000)
        Rab.breslovTick()
    end
end)

AddEventHandler('playerDropped', function()
    local src = source
    removeVan(src)
    speakers[src], dancing[src] = nil, nil
    sync()
end)
AddEventHandler('onResourceStop', function(name)
    if name ~= GetCurrentResourceName() then return end
    for src in pairs(vans) do removeVan(src) end
end)

Rab.onState(function(src, _, out)
    local v, s = controlledVan(src), speakers[src]
    out.breslov = {
        atCenter = Rab.near(src, Places.breslov, Rab.REACH), hasVan = vans[src] ~= nil,
        van = v and { song = v.song } or nil, speaker = s and { song = s.song } or nil, music = nearMusic(src, 20.0),
    }
end)
sync()
