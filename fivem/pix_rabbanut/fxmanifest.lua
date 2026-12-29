fx_version 'cerulean'
game 'gta5'
lua54 'yes'

author 'PIX CODE'
description 'Rabbinate roleplay system: kashrut, synagogue, weddings, court, holidays, burial, Shabbat'
version '2.1.0'

shared_script 'config.lua'
client_scripts { 'client/main.lua', 'client/extra.lua', 'client/breslov.lua' }
server_scripts {
    'server/bridge.lua', 'server/store.lua', 'server/places.lua', 'server/calendar.lua', 'server/main.lua',
    'server/food.lua', 'server/holidays.lua', 'server/community.lua', 'server/court.lua', 'server/breslov.lua', 'server/admin.lua', 'server/discord.lua',
}

ui_page 'html/index.html'
files { 'html/index.html', 'html/style.css', 'html/app.js', 'html/img/*.png', 'html/songs/*.mp3', 'html/songs/*.ogg' }
