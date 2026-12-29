fx_version 'cerulean'
game 'gta5'
lua54 'yes'

name 'pix_falafel'
description 'Falafel restaurant building: ordering, kitchen stations, assembly, pickup and seating'
version '1.1.0'

shared_scripts { 'config.lua', 'shared.lua' }
client_scripts { 'client/world.lua', 'client/main.lua' }
server_scripts { 'server/bridge.lua', 'server/main.lua' }

ui_page 'html/index.html'
files { 'html/*.html', 'html/*.css', 'html/*.js', 'html/fonts/*.woff2', 'stream/pix_falafel.ytyp' }

data_file 'DLC_ITYP_REQUEST' 'stream/pix_falafel.ytyp'
