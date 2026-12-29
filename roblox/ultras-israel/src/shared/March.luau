-- מסלול הצעדה. השרת והשחקנים מחשבים את אותו מיקום לפי השעון, בלי לשלוח מיקומים ברשת.
local March = {}

March.HalfX, March.HalfZ = 235, 205 -- כביש הטבעת סביב האצטדיון
March.Speed = 11
March.OnRoad = 560 -- מרחק על הכביש
March.ToGate = 40 -- ומשם אל השער
March.Seconds = (March.OnRoad + March.ToGate) / March.Speed

-- מיקום השער של כל ארגון לאורך הכביש
local LANE = { Beitar = 8, Monkeys = -8, Hapoel = 8, South = -8, Fanatics = 0, Netanya = 0 }
local GATE_AT = { Netanya = 85, Monkeys = 385, Beitar = 385, Hapoel = 965, South = 965, Fanatics = 1265 }

function March.onRing(s: number): (Vector3, Vector3)
	local hx, hz = March.HalfX, March.HalfZ
	s %= 4 * (hx + hz)
	if s < 2 * hx then
		return Vector3.new(-hx + s, 0, -hz), Vector3.new(1, 0, 0)
	end
	s -= 2 * hx
	if s < 2 * hz then
		return Vector3.new(hx, 0, -hz + s), Vector3.new(0, 0, 1)
	end
	s -= 2 * hz
	if s < 2 * hx then
		return Vector3.new(hx - s, 0, hz), Vector3.new(-1, 0, 0)
	end
	s -= 2 * hx
	return Vector3.new(-hx, 0, hz - s), Vector3.new(0, 0, -1)
end

-- מיקום וכיוון אחרי שעברו elapsed שניות. back = כמה מאחורי ראש הצעדה.
function March.at(groupId: string, elapsed: number, back: number?): CFrame
	local d = math.clamp(elapsed * March.Speed, 0, March.OnRoad + March.ToGate) - (back or 0)
	local gate = GATE_AT[groupId]
	local pos, dir = March.onRing(gate - March.OnRoad + math.min(d, March.OnRoad))
	if d > March.OnRoad then
		dir = Vector3.new(0, 0, -math.sign(pos.Z))
		pos += dir * (d - March.OnRoad)
	end
	-- שני ארגונים שחולקים שער צועדים זה לצד זה
	return CFrame.lookAt(pos, pos + dir) * CFrame.new(LANE[groupId], 0, 0)
end

-- מחוץ לקירות האצטדיון
function March.isOutside(p: Vector3): boolean
	return math.abs(p.X) > 190 or math.abs(p.Z) > 156
end

March.FightSpot = Vector3.new(0, 4, 275)

return March
