-- בית דין: תביעה -> דיון -> פסק דין -> תשלום
local db, actions = Store.db, Rab.actions

local function isDayan(src)
    local job, grade = Bridge.job(src)
    return Rab.working(src) and job == Config.Job and grade >= Config.DayanGrade
end

local function tell(id, msg, kind)
    local src = Rab.online(id)
    if src then Rab.notify(src, msg, kind) end
end

function actions.fileCase(src, d)
    if not Rab.near(src, Places.office, Rab.REACH) then return { err = 'את התביעה מגישים במשרד הרבנות' } end
    if Rab.moneyBlocked() then return { err = Rab.msg.rest } end
    local target, claim, amount = Rab.int(d.target), Rab.text(d.text, 300), Rab.int(d.amount or 0)
    local me, other = Bridge.id(src), target and Bridge.id(target)
    if not other or other == me then return { err = 'צריך מספר של שחקן אחר שמחובר' } end
    if not claim then return { err = 'צריך לכתוב על מה התביעה' } end
    if not amount or amount > Config.MaxClaim then return { err = ('אפשר לתבוע עד $%d'):format(Config.MaxClaim) } end
    for _, c in ipairs(db.cases) do
        if c.plaintiff == me and c.status ~= 'closed' then return { err = 'כבר יש לך תיק פתוח' } end
    end
    if not Bridge.charge(src, Config.CaseFee) then return { err = Rab.msg.money } end
    if Bridge.hasMoney then db.treasury = db.treasury + Config.CaseFee else amount = 0 end
    local c = {
        id = Store.nextId(), plaintiff = me, plaintiffName = Bridge.charName(src), defendant = other,
        defendantName = Bridge.charName(target), claim = claim, amount = amount, status = 'open', at = os.time(),
    }
    db.cases[#db.cases + 1] = c
    -- מוחקים תיקים ישנים רק אם הם סגורים ואין בהם כסף פתוח
    for i = 1, #db.cases do
        if #db.cases <= 100 then break end
        local o = db.cases[i]
        if o.status == 'closed' and (o.award == 0 or o.collected) then table.remove(db.cases, i) break end
    end
    Rab.commit(('תיק %d: %s נגד %s'):format(c.id, c.plaintiffName, c.defendantName))
    Rab.notifyStaff('תיק חדש בבית הדין')
    tell(other, ('%s תבע/ה אותך בבית הדין. הפרטים במשרד הרבנות'):format(c.plaintiffName), 'error')
    return { ok = true, msg = 'התיק נפתח' }
end

local function openCase(src, id)
    if not isDayan(src) then return nil, 'רק לדיינים במשמרת' end
    local c = Rab.find(db.cases, id)
    if not c or c.status == 'closed' then return nil, 'התיק לא נמצא' end
    local me = Bridge.id(src)
    if c.plaintiff == me or c.defendant == me then return nil, 'אי אפשר לדון בתיק של עצמך' end
    return c
end

function actions.schedule(src, d)
    local c, err = openCase(src, d.id)
    if not c then return { err = err } end
    local when = Rab.text(d.when, 60)
    if not when then return { err = 'צריך לכתוב מתי הדיון' } end
    c.status, c.when = 'scheduled', when
    Rab.commit()
    for _, id in ipairs({ c.plaintiff, c.defendant }) do tell(id, ('נקבע דיון בתיק %d: %s'):format(c.id, when)) end
    return { ok = true, msg = 'הדיון נקבע' }
end

function actions.rule(src, d)
    local c, err = openCase(src, d.id)
    if not c then return { err = err } end
    if Rab.rest() then return { err = 'בשבת ובחג לא דנים' } end
    if c.status ~= 'scheduled' then return { err = 'קודם צריך לקבוע דיון' } end
    local ruling, award = Rab.text(d.text, 300), Rab.int(d.award or 0)
    if not ruling then return { err = 'צריך לכתוב את פסק הדין' } end
    if not award or award > c.amount then return { err = ('הפיצוי הוא עד הסכום שנתבע: $%d'):format(c.amount) } end
    c.status, c.ruling, c.award, c.dayan = 'closed', ruling, award, Bridge.charName(src)
    Rab.commit(('פסק דין בתיק %d, פיצוי $%d'):format(c.id, award))
    for _, id in ipairs({ c.plaintiff, c.defendant }) do tell(id, ('ניתן פסק דין בתיק %d. הפרטים במשרד הרבנות'):format(c.id)) end
    return { ok = true, msg = 'פסק הדין נרשם' }
end

function actions.payCase(src, d)
    local c = Rab.find(db.cases, d.id)
    if not c or c.defendant ~= Bridge.id(src) or c.status ~= 'closed' or c.award < 1 or c.paid then return { err = 'אין חוב לתשלום' } end
    if not Rab.near(src, Places.office, Rab.REACH) then return { err = 'משלמים במשרד הרבנות' } end
    if Rab.moneyBlocked() then return { err = Rab.msg.rest } end
    if not Bridge.charge(src, c.award) then return { err = Rab.msg.money } end
    c.paid = true
    Rab.commit(('שולם הפיצוי בתיק %d'):format(c.id))
    tell(c.plaintiff, 'הפיצוי שלך מחכה במשרד הרבנות', 'success')
    return { ok = true, msg = 'הפיצוי שולם' }
end

function actions.collectCase(src, d)
    local c = Rab.find(db.cases, d.id)
    if not c or c.plaintiff ~= Bridge.id(src) or not c.paid or c.collected then return { err = 'אין פיצוי לאיסוף' } end
    if not Rab.near(src, Places.office, Rab.REACH) then return { err = 'אוספים במשרד הרבנות' } end
    if Rab.moneyBlocked() then return { err = Rab.msg.rest } end
    if not Bridge.pay(src, c.award) then return { err = 'ההעברה נכשלה' } end
    c.collected = true
    Rab.commit()
    return { ok = true, msg = ('קיבלת $%d'):format(c.award) }
end

Rab.onState(function(src, me, out)
    local function view(c)
        return {
            id = c.id, plaintiff = c.plaintiffName, defendant = c.defendantName, claim = c.claim, amount = c.amount, status = c.status,
            when = c.when, ruling = c.ruling, award = c.award, dayan = c.dayan, paid = c.paid,
            canPay = c.defendant == me and c.status == 'closed' and c.award > 0 and not c.paid,
            canCollect = c.plaintiff == me and c.paid and not c.collected or false,
        }
    end
    out.myCases = {}
    for _, c in ipairs(db.cases) do
        if c.plaintiff == me or c.defendant == me then out.myCases[#out.myCases + 1] = view(c) end
    end
    if isDayan(src) then
        out.dayan, out.cases = true, {}
        for _, c in ipairs(db.cases) do
            if c.status ~= 'closed' then out.cases[#out.cases + 1] = view(c) end
        end
    end
end)
