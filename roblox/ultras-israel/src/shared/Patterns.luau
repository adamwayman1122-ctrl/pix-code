-- מחזיר true אם המשבצת בצבע הראשי, false אם בצבע המשני.
local Patterns = {}

function Patterns.cell(id: string, col: number, row: number, cols: number, rows: number): boolean
	-- u, v: מיקום יחסי למרכז, ביחידות של חצי גובה
	local half = rows / 2
	local u = (col - 0.5 - cols / 2) / half
	local v = (row - 0.5 - half) / half
	if id == "Stripes" then
		return math.floor((col - 1) / 3) % 2 == 0
	elseif id == "Checker" then
		return (math.floor((col - 1) / 2) + math.floor((row - 1) / 2)) % 2 == 0
	elseif id == "Diamond" then
		local d = math.abs(u) + math.abs(v)
		return d > 1 or d < 0.45
	elseif id == "Rays" then
		return math.floor((math.atan2(v + 1.05, u) / math.pi) * 11) % 2 == 0
	elseif id == "Waves" then
		return math.floor((row + math.sin(col * 0.55) * 1.6) / 3) % 2 == 0
	elseif id == "Heart" then
		local x, y = u * 1.2, v * 1.2 + 0.1
		local k = x * x + y * y - 1
		return k * k * k - x * x * y * y * y > 0
	end
	return true
end

return Patterns
