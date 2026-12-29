-- שכבה אחת מעל ESX / QBCore / Qbox / standalone
Bridge = {}

local function started(name) return GetResourceState(name) == 'started' end

local fw = Config.Framework
if fw == 'auto' then
    fw = started('qbx_core') and 'qbox' or started('qb-core') and 'qb' or started('es_extended') and 'esx' or 'standalone'
end
Bridge.name = fw
Bridge.hasMoney = fw ~= 'standalone'

local core
if fw == 'esx' then core = exports['es_extended']:getSharedObject()
elseif fw == 'qb' then core = exports['qb-core']:GetCoreObject() end

local function player(src)
    if fw == 'esx' then return core.GetPlayerFromId(src) end
    if fw == 'qb' then return core.Functions.GetPlayer(src) end
    if fw == 'qbox' then return exports.qbx_core:GetPlayer(src) end
end

-- מזהה קבוע של הדמות, או nil אם השחקן עדיין לא נטען
function Bridge.id(src)
    if fw == 'standalone' then return GetPlayerIdentifierByType(src, 'license') end
    local p = player(src)
    if not p then return nil end
    return fw == 'esx' and p.identifier or p.PlayerData.citizenid
end

function Bridge.charName(src)
    local p = player(src)
    if p and fw == 'esx' then return p.getName() end
    if p then
        local c = p.PlayerData.charinfo
        return c.firstname .. ' ' .. c.lastname
    end
    return GetPlayerName(src) or '?'
end

function Bridge.job(src)
    if fw == 'standalone' then
        if IsPlayerAceAllowed(src, 'rabbanut.chief') then return Config.Job, Config.ChiefGrade end
        if IsPlayerAceAllowed(src, 'rabbanut.rabbi') then return Config.Job, 0 end
        return nil, 0
    end
    local p = player(src)
    if not p then return nil, 0 end
    if fw == 'esx' then
        local j = p.getJob()
        return j.name, tonumber(j.grade) or 0
    end
    local j = p.PlayerData.job
    return j.name, tonumber(j.grade.level) or 0
end

-- מחייב רק אם יש מספיק כסף. ב-standalone אין כסף, אז הכול חינם.
function Bridge.charge(src, amount)
    if not Bridge.hasMoney or amount <= 0 then return true end
    local p = player(src)
    if not p then return false end
    if fw == 'esx' then
        local acc = p.getAccount(Config.Account)
        if not acc or acc.money < amount then return false end
        p.removeAccountMoney(Config.Account, amount, 'rabbanut')
        return true
    end
    if (p.PlayerData.money[Config.Account] or 0) < amount then return false end
    return p.Functions.RemoveMoney(Config.Account, amount, 'rabbanut') ~= false
end

function Bridge.pay(src, amount)
    local p = Bridge.hasMoney and player(src)
    if not p then return false end
    if fw == 'esx' then
        p.addAccountMoney(Config.Account, amount, 'rabbanut')
        return true
    end
    return p.Functions.AddMoney(Config.Account, amount, 'rabbanut') ~= false
end

function Bridge.isShochet(src)
    if fw == 'standalone' then return IsPlayerAceAllowed(src, 'rabbanut.shochet') end
    return Bridge.job(src) == Config.Slaughter.job
end

function Bridge.giveItem(src, item)
    if started('ox_inventory') then return exports.ox_inventory:AddItem(src, item, 1) end
    local p = player(src)
    if not p then return false end
    if fw == 'esx' then return p.addInventoryItem(item, 1) end
    if p.Functions.AddItem then return p.Functions.AddItem(item, 1) end
    return false
end
