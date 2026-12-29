-- שמירה ב-KVP המובנה של FiveM: אין צורך ב-SQL
Store = {}

local raw = GetResourceKvpString('db')
Store.db = raw and json.decode(raw) or {}
for _, k in ipairs({ 'restaurants', 'reports', 'questions', 'marriages', 'log' }) do
    Store.db[k] = Store.db[k] or {}
end
Store.db.treasury = Store.db.treasury or 0
Store.db.counter = Store.db.counter or 0
Store.db.shabbatMode = Store.db.shabbatMode or 'auto'

function Store.save() SetResourceKvp('db', json.encode(Store.db)) end

function Store.nextId()
    Store.db.counter = Store.db.counter + 1
    return Store.db.counter
end

function Store.log(text)
    table.insert(Store.db.log, 1, { at = os.time(), text = text })
    while #Store.db.log > 60 do table.remove(Store.db.log) end
end
