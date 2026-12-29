-- Pure rules, no FiveM natives.
Logic = {}

function Logic.find(id)
    for _, v in ipairs(Config.Vaccines) do
        if v.id == id then return v end
    end
end

-- history: list of { time = unix, medic = name }, oldest first.
-- status: none | partial | full | expired
function Logic.status(vaccine, history, now)
    local count = history and #history or 0
    local r = {
        id = vaccine.id, label = vaccine.label, description = vaccine.description,
        price = vaccine.price, required = vaccine.doses,
        doses = math.min(count, vaccine.doses), status = 'none', canGive = true,
    }
    if count == 0 then return r end

    local last = history[count]
    r.lastTime, r.lastMedic = last.time, last.medic

    if count < vaccine.doses then
        r.status = 'partial'
        r.nextTime = last.time + vaccine.intervalMinutes * 60
        r.canGive = now >= r.nextTime
        return r
    end

    if vaccine.validDays > 0 then
        r.expires = last.time + vaccine.validDays * 86400
    end
    if r.expires and now >= r.expires then
        r.status = 'expired'
    else
        r.status, r.canGive = 'full', false
    end
    return r
end

function Logic.card(records, now)
    local list = {}
    for i, v in ipairs(Config.Vaccines) do
        list[i] = Logic.status(v, records[v.id], now)
    end
    return list
end
