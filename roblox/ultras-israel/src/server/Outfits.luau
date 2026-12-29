-- בגדים שנבנים מחלקים על גוף הדמות (בלי צורך להעלות תמונות).
local Outfits = {}

local V = Vector3.new
-- פריטים שתופסים את אותו מקום בגוף מחליפים זה את זה
local SLOT = {
	Jersey = "Top", Tee = "Top", Hoodie = "Top", Pants = "Legs", NeckScarf = "Neck",
	Cap = "Head", Bucket = "Head", Beanie = "Head",
}
Outfits.Slot = SLOT

local function attach(model: Instance, body: BasePart, size: Vector3, offset: CFrame, color: Color3, shape: Enum.PartType?): Part
	local p = Instance.new("Part")
	p.Name = "Cloth"
	p.Size = size
	p.Color = color
	p.Material = Enum.Material.Fabric
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Massless = true
	p.CastShadow = false
	if shape then
		p.Shape = shape
	end
	local w = Instance.new("Weld")
	w.Part0 = body
	w.Part1 = p
	w.C0 = offset
	w.Parent = p
	p.Parent = model
	return p
end

local function limb(char: Model, name: string): BasePart?
	local p = char:FindFirstChild(name)
	return if p and p:IsA("BasePart") then p else nil
end

local function shell(model: Instance, char: Model, name: string, scale: number, color: Color3)
	local p = limb(char, name)
	if p then
		attach(model, p, p.Size * scale, CFrame.new(), color)
	end
end

local builders: { [string]: (Instance, Model, Color3, Color3) -> () } = {}

local function top(m: Instance, char: Model, c1: Color3, sleeves: Color3, long: boolean)
	shell(m, char, "UpperTorso", 1.08, c1)
	shell(m, char, "LowerTorso", 1.07, c1)
	for _, side in { "Left", "Right" } do
		shell(m, char, side .. "UpperArm", 1.1, sleeves)
		if long then
			shell(m, char, side .. "LowerArm", 1.1, sleeves)
		end
	end
end

function builders.Jersey(m, char, c1, c2)
	top(m, char, c1, c2, false)
	local t = limb(char, "UpperTorso")
	if t then
		for _, x in { -0.3, 0, 0.3 } do
			attach(m, t, V(t.Size.X * 0.14, t.Size.Y * 1.085, t.Size.Z * 1.12), CFrame.new(t.Size.X * x, 0, 0), c2)
		end
	end
end

function builders.Tee(m, char, c1, c2)
	top(m, char, c1, c1, false)
	local t = limb(char, "UpperTorso")
	if t then
		attach(m, t, V(t.Size.X * 1.1, t.Size.Y * 0.2, t.Size.Z * 1.12), CFrame.new(0, t.Size.Y * 0.1, 0), c2)
	end
end

function builders.Hoodie(m, char, c1, c2)
	top(m, char, c1, c1, true)
	local t = limb(char, "UpperTorso")
	if t then
		attach(m, t, V(t.Size.X * 0.7, 0.55, 0.45), CFrame.new(0, t.Size.Y * 0.42, t.Size.Z * 0.62), c1)
		attach(m, t, V(t.Size.X * 0.6, t.Size.Y * 0.3, 0.12), CFrame.new(0, -t.Size.Y * 0.25, -t.Size.Z * 0.57), c2)
	end
end

function builders.Pants(m, char, c1, c2)
	for _, side in { "Left", "Right" } do
		shell(m, char, side .. "UpperLeg", 1.08, c1)
		shell(m, char, side .. "LowerLeg", 1.08, c1)
		local leg = limb(char, side .. "UpperLeg")
		if leg then
			local s = if side == "Left" then -1 else 1
			attach(m, leg, V(0.08, leg.Size.Y * 1.09, 0.25), CFrame.new(s * leg.Size.X * 0.56, 0, 0), c2)
		end
	end
end

function builders.NeckScarf(m, char, c1, c2)
	local t = limb(char, "UpperTorso")
	if not t then
		return
	end
	local y, z = t.Size.Y * 0.5, t.Size.Z
	attach(m, t, V(t.Size.X * 0.75, 0.4, z * 1.3), CFrame.new(0, y, 0), c1)
	for i = 0, 3 do
		attach(m, t, V(0.42, 0.36, 0.14), CFrame.new(-t.Size.X * 0.22, y - 0.3 - i * 0.36, -z * 0.64), if i % 2 == 0 then c2 else c1)
	end
end

local function head(char: Model): (BasePart?, number, number)
	local h = limb(char, "Head")
	if not h then
		return nil, 0, 0
	end
	-- הגודל של Head כולל לפעמים שוליים, לכן מגבילים את הרוחב
	return h, h.Size.Y, math.clamp(h.Size.X, 1, 1.35)
end

function builders.Cap(m, char, c1, c2)
	local h, y, d = head(char)
	if h then
		attach(m, h, V(d, 0.45, d), CFrame.new(0, y * 0.45, 0), c1)
		attach(m, h, V(d * 0.85, 0.1, 0.75), CFrame.new(0, y * 0.45 - 0.18, -d * 0.5 - 0.35), c2)
	end
end

function builders.Bucket(m, char, c1, c2)
	local h, y, d = head(char)
	if h then
		local lay = CFrame.Angles(0, 0, math.rad(90)) -- גליל של רובלוקס שוכב על ציר X
		attach(m, h, V(0.5, d * 1.15, d * 1.15), CFrame.new(0, y * 0.5, 0) * lay, c1, Enum.PartType.Cylinder)
		attach(m, h, V(0.14, d * 1.65, d * 1.65), CFrame.new(0, y * 0.5 - 0.24, 0) * lay, c2, Enum.PartType.Cylinder)
	end
end

function builders.Beanie(m, char, c1, c2)
	local h, y, d = head(char)
	if h then
		attach(m, h, V(d * 1.08, 0.25, d * 1.08), CFrame.new(0, y * 0.34, 0), c2)
		attach(m, h, V(d, 0.42, d), CFrame.new(0, y * 0.34 + 0.32, 0), c1)
		attach(m, h, V(0.4, 0.4, 0.4), CFrame.new(0, y * 0.34 + 0.65, 0), c2, Enum.PartType.Ball)
	end
end

export type Worn = { [string]: { Id: string, C1: Color3, C2: Color3 } }

function Outfits.apply(char: Model, worn: Worn)
	local old = char:FindFirstChild("UltrasOutfit")
	if old then
		old:Destroy()
	end
	local model = Instance.new("Model")
	model.Name = "UltrasOutfit"
	model.Parent = char
	for _, item in worn do
		builders[item.Id](model, char, item.C1, item.C2)
	end
end

return Outfits
