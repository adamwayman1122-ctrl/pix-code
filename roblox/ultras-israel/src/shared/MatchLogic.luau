-- ההחלטות של שחקני המחשב. בלי תלות במנוע, כדי שאפשר יהיה לבדוק בנפרד.
-- צד 1 (בית) מגן על X שלילי ותוקף ל-X חיובי. צד 2 הפוך.
local Config = require(script.Parent.Config)
local P = Config.Pitch

local MatchLogic = {}

-- עמדות בסיס לצד 1; הראשון הוא השוער
MatchLogic.Formation = {
	Vector3.new(-96, 0, 0),
	Vector3.new(-55, 0, -28),
	Vector3.new(-55, 0, 28),
	Vector3.new(-18, 0, -22),
	Vector3.new(-18, 0, 22),
}

function MatchLogic.sign(side: number): number
	return if side == 1 then 1 else -1
end

function MatchLogic.home(side: number, index: number): Vector3
	local base = MatchLogic.Formation[index]
	return Vector3.new(base.X * MatchLogic.sign(side), 0, base.Z)
end

function MatchLogic.target(side: number, index: number, ball: Vector3, isChaser: boolean): Vector3
	local s = MatchLogic.sign(side)
	if index == 1 then
		local close = math.abs(ball.X + s * P.HalfX) < 16 and math.abs(ball.Z) < 20
		if close then
			return Vector3.new(ball.X, 0, ball.Z)
		end
		return Vector3.new(-s * (P.HalfX - 3), 0, math.clamp(ball.Z * 0.5, -10, 10))
	end
	if isChaser then
		-- מתייצבים קצת מאחורי הכדור כדי לבעוט קדימה
		return Vector3.new(ball.X - s * 1.5, 0, ball.Z)
	end
	local base = MatchLogic.home(side, index)
	return Vector3.new(
		math.clamp(base.X + ball.X * 0.55, -P.HalfX + 8, P.HalfX - 8),
		0,
		math.clamp(base.Z + ball.Z * 0.35, -P.HalfZ + 4, P.HalfZ - 4)
	)
end

-- מהירות הכדור אחרי בעיטה של שחקן מחשב
function MatchLogic.kick(side: number, index: number, ball: Vector3, rng: Random): Vector3
	local s = MatchLogic.sign(side)
	local goal = Vector3.new(s * P.HalfX, 0, rng:NextNumber(-14, 14))
	local delta = goal - Vector3.new(ball.X, 0, ball.Z)
	if delta.Magnitude < 65 then
		return delta.Unit * rng:NextNumber(75, 98) + Vector3.new(0, rng:NextNumber(6, 20), 0)
	end
	-- מסירה או קידום כדור
	local dir = Vector3.new(s, 0, rng:NextNumber(-0.9, 0.9)).Unit
	local power = if index == 1 then 75 else rng:NextNumber(28, 52)
	return dir * power + Vector3.new(0, if index == 1 then 28 else rng:NextNumber(0, 10), 0)
end

-- מחזיר "goal", הצד שהבקיע; או "out", נקודה להחזרת הכדור; או nil
function MatchLogic.check(ball: Vector3): (string?, any)
	if math.abs(ball.X) > P.HalfX + 1 then
		if math.abs(ball.Z) < P.GoalHalfWidth and ball.Y < P.GoalHeight then
			return "goal", if ball.X > 0 then 1 else 2
		end
		return "out", Vector3.new(math.sign(ball.X) * (P.HalfX - 14), 3, math.sign(ball.Z) * 18)
	elseif math.abs(ball.Z) > P.HalfZ + 1 then
		return "out", Vector3.new(math.clamp(ball.X, -90, 90), 3, math.sign(ball.Z) * (P.HalfZ - 5))
	elseif ball.Y < -10 then
		return "out", Vector3.new(0, 3, 0)
	end
	return nil, nil
end

return MatchLogic
