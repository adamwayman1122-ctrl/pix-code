-- שמירה ב-KVP המובנה של FiveM: אין צורך ב-SQL
Store = {}

local raw = GetResourceKvpString('db')
Store.db = raw and json.decode(raw) or {}
for _, k in ipairs({ 'restaurants', 'reports', 'questions', 'marriages', 'log',
    'places', 'settings', 'fines', 'warnings', 'meat', 'stock', 'observant', 'barMitzvah', 'points', 'cases', 'graves', 'daily' }) do
    Store.db[k] = Store.db[k] or {}
end
Store.db.treasury = Store.db.treasury or 0
Store.db.counter = Store.db.counter or 0
Store.db.shabbatMode = Store.db.shabbatMode or 'auto'
Store.db.holidayMode = Store.db.holidayMode or 'auto'

function Store.save() SetResourceKvp('db', json.encode(Store.db)) end

function Store.nextId()
    Store.db.counter = Store.db.counter + 1
    return Store.db.counter
end

function Store.log(text)
    table.insert(Store.db.log, 1, { at = os.time(), text = text })
    while #Store.db.log > 60 do table.remove(Store.db.log) end
    if Store.onLog then Store.onLog(text) end
end

-- פעולה שמותרת פעם אחת ביום עברי. נשמר גם אחרי הפעלה מחדש
local function today()
    local d, day = Store.db.daily, Calendar.today()
    if d.day ~= day then
        d = { day = day, used = {} }
        Store.db.daily = d
    end
    return d.used
end
function Store.usedToday(key) return today()[key] == true end
function Store.markToday(key) today()[key] = true end
