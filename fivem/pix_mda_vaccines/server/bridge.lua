-- Everything framework-specific lives here.
Bridge = {}

local kind, core

local function started(name) return GetResourceState(name) == 'started' end

local function framework()
    if kind then return kind end
    local wanted = Config.Framework
    if wanted == 'auto' then
        -- Qbox also answers to 'qb-core', so it has to be checked first.
        wanted = started('qbx_core') and 'qbx'
            or started('qb-core') and 'qb'
            or started('es_extended') and 'esx'
            or 'standalone'
    end
    if wanted == 'qb' then core = exports['qb-core']:GetCoreObject() end
    if wanted == 'esx' then core = exports['es_extended']:getSharedObject() end
    kind = wanted
    print(('[pix_mda_vaccines] framework: %s'):format(kind))
    return kind
end

local function player(src)
    local fw = framework()
    if fw == 'qbx' then return exports.qbx_core:GetPlayer(src) end
    if fw == 'qb' then return core.Functions.GetPlayer(src) end
    if fw == 'esx' then return core.GetPlayerFromId(src) end
end

-- Per-character id; nil while no character is loaded.
function Bridge.identifier(src)
    local fw = framework()
    if fw == 'standalone' then return GetPlayerIdentifierByType(src, 'license') end
    local p = player(src)
    if not p then return nil end
    if fw == 'esx' then return p.identifier end
    return p.PlayerData.citizenid
end

function Bridge.name(src)
    local fw, p = framework(), player(src)
    if p and fw == 'esx' then return p.getName() end
    if p then
        local c = p.PlayerData.charinfo
        return ('%s %s'):format(c.firstname, c.lastname)
    end
    return GetPlayerName(src) or '?'
end

function Bridge.isMedic(src)
    if IsPlayerAceAllowed(src, Config.AcePermission) then return true end
    local fw, p = framework(), player(src)
    if not p then return false end
    if fw == 'esx' then
        local job = p.getJob()
        return job ~= nil and Config.Jobs[job.name] == true
    end
    local job = p.PlayerData.job
    return job ~= nil and Config.Jobs[job.name] == true
        and (not Config.RequireDuty or job.onduty == true)
end

function Bridge.charge(src, amount)
    if not Config.ChargePatient or amount <= 0 then return true end
    local fw = framework()
    if fw == 'standalone' then return true end
    local p = player(src)
    if not p then return false end
    if fw == 'esx' then
        local bank = p.getAccount('bank')
        if not bank or bank.money < amount then return false end
        p.removeAccountMoney('bank', amount, 'MDA vaccine')
        return true
    end
    return p.Functions.RemoveMoney('bank', amount, 'mda-vaccine') == true
end
