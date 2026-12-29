fx_version 'cerulean'
game 'gta5'
lua54 'yes'

name 'pix_mda_vaccines'
description 'MDA vaccination system (ESX / QBCore / Qbox / standalone)'
version '1.0.0'

shared_scripts { 'config.lua', 'shared/logic.lua' }
server_scripts { 'server/bridge.lua', 'server/main.lua' }
client_script 'client/main.lua'

ui_page 'html/index.html'
files { 'html/index.html', 'html/style.css', 'html/app.js' }
