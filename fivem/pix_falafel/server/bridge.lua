Bridge = {}

local function started(res) return GetResourceState(res) == 'started' end

local cached
local function framework()
    if cached then return cached end
    if Config.Framework ~= 'auto' then cached = Config.Framework return cached end
    -- qbx_core also "provides" qb-core, so it has to be checked first
    if started('qbx_core') then cached = 'qbox'
    elseif started('qb-core') then cached = 'qb'
    elseif started('es_extended') then cached = 'esx' end
    return cached or 'standalone' -- not cached: the framework may still be starting
end
Bridge.framework = framework

local function player(src)
    local fw = framework()
    if fw == 'esx' then return exports['es_extended']:getSharedObject().GetPlayerFromId(src) end
    if fw == 'qbox' then return exports['qbx_core']:GetPlayer(src) end
    if fw == 'qb' then return exports['qb-core']:GetCoreObject().Functions.GetPlayer(src) end
end

function Bridge.identifier(src)
    return GetPlayerIdentifierByType(src, 'license') or ('src:%s'):format(src)
end

function Bridge.hasJob(src)
    if not Config.RequireJob or framework() == 'standalone' then return true end
    local p = player(src)
    if not p then return false end
    local job = framework() == 'esx' and p.job or p.PlayerData.job
    return job ~= nil and job.name == Config.JobName
end

-- method: 'cash' | 'bank'
function Bridge.charge(src, method, amount)
    local fw = framework()
    if fw == 'standalone' or amount <= 0 then return true end
    local p = player(src)
    if not p then return false end
    if fw == 'esx' then
        local name = method == 'cash' and 'money' or 'bank'
        local acc = p.getAccount(name)
        if not acc or acc.money < amount then return false end
        p.removeAccountMoney(name, amount, 'falafel')
        return true
    end
    -- checked here as well because QBCore lets the bank account go below zero
    if (p.PlayerData.money[method] or 0) < amount then return false end
    return p.Functions.RemoveMoney(method, amount, 'falafel') ~= false
end

function Bridge.pay(src, method, amount)
    local fw = framework()
    if fw == 'standalone' or amount <= 0 then return end
    local p = player(src)
    if not p then return end
    if fw == 'esx' then p.addAccountMoney(method == 'cash' and 'money' or 'bank', amount, 'falafel')
    else p.Functions.AddMoney(method, amount, 'falafel') end
end

function Bridge.feed(src, hunger, thirst)
    local fw = framework()
    if fw == 'esx' then -- esx_status works on a 0..1,000,000 scale
        if hunger > 0 then TriggerClientEvent('esx_status:add', src, 'hunger', hunger * 10000) end
        if thirst > 0 then TriggerClientEvent('esx_status:add', src, 'thirst', thirst * 10000) end
    elseif fw ~= 'standalone' then
        local p = player(src)
        if not p then return end
        local m = p.PlayerData.metadata
        local h, t = math.min(100, (m.hunger or 0) + hunger), math.min(100, (m.thirst or 0) + thirst)
        p.Functions.SetMetaData('hunger', h)
        p.Functions.SetMetaData('thirst', t)
        TriggerClientEvent('hud:client:UpdateNeeds', src, h, t)
    end
end
