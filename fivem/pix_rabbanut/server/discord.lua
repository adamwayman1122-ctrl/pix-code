-- היומן נשלח לדיסקורד אם הוגדר ב-server.cfg:  set rabbanut_webhook "https://discord.com/api/webhooks/..."
-- להשתמש ב-set ולא ב-setr, אחרת הכתובת נחשפת לשחקנים
local queue, sending = {}, false

local function pump()
    local text = table.remove(queue, 1)
    if not text then
        sending = false
        return
    end
    sending = true
    PerformHttpRequest(GetConvar('rabbanut_webhook', ''), function(status)
        if status < 200 or status >= 300 then print(('[pix_rabbanut] Discord webhook failed: HTTP %s'):format(status)) end
    end, 'POST', ('{"username":"Rabbanut","content":%s,"allowed_mentions":{"parse":[]}}'):format(json.encode(text)), { ['Content-Type'] = 'application/json' })
    SetTimeout(1500, pump) -- מגבלת הקצב של דיסקורד
end

function Store.onLog(text)
    if GetConvar('rabbanut_webhook', '') == '' or #queue >= 50 then return end
    queue[#queue + 1] = text
    if not sending then pump() end
end
