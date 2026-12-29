-- הציוד שמחזיקים ביד: דגלים, אבוקות, עשן, תופים, מנואלה ועוד.
local Debris = game:GetService("Debris")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local Points = require(script.Parent.Points)
local Fx = ReplicatedStorage.Remotes.Fx

local Gear = {}
local V = Vector3.new
local CYL_UP = CFrame.Angles(0, 0, math.rad(90))
local MAX_TOOLS = 5
local smokes = 0

type Ctx = { Tool: Tool, C1: Color3, C2: Color3, Text: string, Player: Player }

local function piece(parent: Instance, name: string, size: Vector3, color: Color3, shape: Enum.PartType?): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Massless = true
	if shape then
		p.Shape = shape
	end
	p.Parent = parent
	return p
end

local function weld(a: BasePart, b: BasePart, c0: CFrame, name: string?): Weld
	local w = Instance.new("Weld")
	w.Name = name or "Weld"
	w.Part0 = a
	w.Part1 = b
	w.C0 = c0
	w.Parent = b
	return w
end

local function sound(parent: Instance, id: string, volume: number, looped: boolean?): Sound
	local s = Instance.new("Sound")
	s.SoundId = id
	s.Volume = volume
	s.Looped = looped or false
	s.RollOffMaxDistance = 220
	s.Parent = parent
	return s
end

local function textOn(p: BasePart, text: string, color: Color3)
	for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
		local gui = Instance.new("SurfaceGui")
		gui.Face = face
		gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
		gui.PixelsPerStud = 40
		gui.LightInfluence = 0.3
		local label = Instance.new("TextLabel")
		label.Size = UDim2.fromScale(0.94, 0.86)
		label.Position = UDim2.fromScale(0.03, 0.07)
		label.BackgroundTransparency = 1
		label.Text = text
		label.TextColor3 = color
		label.TextScaled = true
		label.Font = Enum.Font.GothamBlack
		label.Parent = gui
		gui.Parent = p
	end
end

function Gear.smokeEmitter(parent: Instance, color: Color3, big: boolean): ParticleEmitter
	local e = Instance.new("ParticleEmitter")
	e.Name = "ColorSmoke"
	e.Texture = "rbxasset://textures/particles/smoke_main.dds"
	e.Color = ColorSequence.new(color)
	e.LightEmission = 0.15
	e.LightInfluence = 0.4
	e.Size = NumberSequence.new({
		NumberSequenceKeypoint.new(0, if big then 2 else 0.6),
		NumberSequenceKeypoint.new(1, if big then 13 else 5),
	})
	e.Transparency = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 0.25),
		NumberSequenceKeypoint.new(0.6, 0.55),
		NumberSequenceKeypoint.new(1, 1),
	})
	e.Lifetime = if big then NumberRange.new(4, 7) else NumberRange.new(2, 3.5)
	e.Rate = if big then 22 else 9
	e.Speed = NumberRange.new(3, 6)
	e.SpreadAngle = Vector2.new(35, 35)
	e.Acceleration = V(1.2, 1.5, 0)
	e.RotSpeed = NumberRange.new(-40, 40)
	e.Rotation = NumberRange.new(0, 360)
	e.Parent = parent
	return e
end

local builders: { [string]: (Ctx) -> () } = {}

local function flag(ctx: Ctx, length: number, w: number, h: number)
	local tool = ctx.Tool
	local handle = piece(tool, "Handle", V(0.3, 1.6, 0.3), Color3.fromRGB(70, 60, 50))
	local pole = piece(tool, "Pole", V(0.2, length, 0.2), Color3.fromRGB(215, 215, 220))
	weld(handle, pole, CFrame.new(0, length / 2 - 0.8, 0), "Sway")
	local cols, bands = 7, 3
	local sw, sh = w / cols, h / bands
	for c = 1, cols do
		for b = 1, bands do
			local strip = piece(tool, "Strip", V(sw + 0.05, sh, 0.06), if b == 2 then ctx.C2 else ctx.C1)
			strip.Material = Enum.Material.Fabric
			strip.CastShadow = false
			local y = length / 2 - sh * (b - 0.5) - 0.1
			strip:SetAttribute("BX", sw * (c - 0.5) + 0.1)
			strip:SetAttribute("BY", y)
			strip:SetAttribute("U", c / cols)
			weld(pole, strip, CFrame.new(sw * (c - 0.5) + 0.1, y, 0), "Cloth")
		end
	end
	tool:AddTag("UltrasFlag")
	tool.Activated:Connect(function()
		tool:SetAttribute("Waving", not tool:GetAttribute("Waving"))
		Points.add(ctx.Player, 2, "flag", 8)
	end)
end

function builders.BigFlag(ctx)
	flag(ctx, 15, 10, 6.5)
end

function builders.SmallFlag(ctx)
	flag(ctx, 6, 4, 2.6)
end

function builders.Flare(ctx)
	local tool = ctx.Tool
	local handle = piece(tool, "Handle", V(0.3, 1.5, 0.3), Color3.fromRGB(190, 40, 35))
	local tip = piece(tool, "Tip", V(0.34, 0.3, 0.34), ctx.C1)
	tip.Material = Enum.Material.Neon
	weld(handle, tip, CFrame.new(0, 0.85, 0))

	local fire = Instance.new("ParticleEmitter")
	fire.Texture = "rbxasset://textures/particles/sparkles_main.dds"
	fire.Color = ColorSequence.new(Color3.new(1, 1, 1), ctx.C1)
	fire.LightEmission = 1
	fire.Size = NumberSequence.new(1.3, 0.1)
	fire.Lifetime = NumberRange.new(0.25, 0.6)
	fire.Rate = 60
	fire.Speed = NumberRange.new(4, 9)
	fire.SpreadAngle = Vector2.new(30, 30)
	fire.Enabled = false
	fire.Parent = tip
	local smoke = Gear.smokeEmitter(tip, ctx.C1, false)
	smoke.Enabled = false
	local light = Instance.new("PointLight")
	light.Color = ctx.C1
	light.Range = 26
	light.Brightness = 5
	light.Enabled = false
	light.Parent = tip
	local hiss = sound(handle, Config.Sounds.Fuse, 0.4)

	local left = Config.FlareSeconds
	local token = 0
	local function set(on: boolean)
		token += 1
		tool:SetAttribute("Lit", on)
		fire.Enabled, smoke.Enabled, light.Enabled = on, on, on
		if not on then
			return
		end
		hiss:Play()
		local mine = token
		task.spawn(function()
			while token == mine and tool.Parent do
				task.wait(1)
				if token ~= mine then
					return
				end
				left -= 1
				if left <= 0 then
					tool:Destroy()
					return
				end
			end
		end)
	end
	tool.Activated:Connect(function()
		set(not tool:GetAttribute("Lit"))
		Points.add(ctx.Player, 3, "flare", 15)
	end)
	tool.Unequipped:Connect(function()
		set(false)
	end)
end

function builders.Smoke(ctx)
	local tool = ctx.Tool
	local handle = piece(tool, "Handle", V(0.55, 1.1, 0.55), Color3.fromRGB(60, 64, 70))
	local band = piece(tool, "Band", V(0.6, 0.35, 0.6), ctx.C1)
	weld(handle, band, CFrame.new())
	local used = false
	tool.Activated:Connect(function()
		local char = ctx.Player.Character
		local root = char and char:FindFirstChild("HumanoidRootPart")
		if used or not root or not root:IsA("BasePart") then
			return
		end
		if smokes >= Config.MaxSmokes then
			ReplicatedStorage.Remotes.Notify:FireClient(ctx.Player, "יש כבר הרבה עשן באצטדיון, חכה רגע")
			return
		end
		used = true
		smokes += 1
		local can = piece(workspace, "SmokeCan", V(1.1, 0.6, 0.6), ctx.C1, Enum.PartType.Cylinder)
		can.CanCollide = true
		can.Massless = false
		can.CFrame = root.CFrame * CFrame.new(1, 1.5, -3)
		can.AssemblyLinearVelocity = root.CFrame.LookVector * 32 + V(0, 24, 0)
		Gear.smokeEmitter(can, ctx.C1, true)
		sound(can, Config.Sounds.Fuse, 0.6):Play()
		Points.add(ctx.Player, 3, "smoke", 15)
		task.delay(Config.SmokeSeconds, function()
			smokes -= 1
			local e = can:FindFirstChild("ColorSmoke")
			if e and e:IsA("ParticleEmitter") then
				e.Enabled = false
			end
			Debris:AddItem(can, 8)
		end)
		tool:Destroy()
	end)
end

-- ציוד שנצמד לחזה במקום ליד. pose = תנוחת הידיים בצד הלקוח.
local function onTorso(ctx: Ctx, root: BasePart, offset: CFrame, pose: string)
	local tool = ctx.Tool
	local w = Instance.new("Weld")
	w.Name = "TorsoWeld"
	w.Part1 = root
	w.C0 = offset
	w.Parent = root
	local char: Model? = nil
	tool.Equipped:Connect(function()
		char = ctx.Player.Character
		local torso = char and (char:FindFirstChild("UpperTorso") or char:FindFirstChild("HumanoidRootPart"))
		if char and torso and torso:IsA("BasePart") then
			w.Part0 = torso
			char:SetAttribute("ToolPose", pose)
		end
	end)
	tool.Unequipped:Connect(function()
		w.Part0 = nil
		if char then
			char:SetAttribute("ToolPose", nil)
		end
	end)
	tool.RequiresHandle = false
end

function builders.Drum(ctx)
	local tool = ctx.Tool
	local body = piece(tool, "DrumBody", V(1.7, 2.6, 2.6), ctx.C1, Enum.PartType.Cylinder)
	for _, y in { -0.8, 0.8 } do
		local rim = piece(tool, "Rim", V(0.2, 2.75, 2.75), ctx.C2, Enum.PartType.Cylinder)
		weld(body, rim, CFrame.new(y, 0, 0))
	end
	local skin = piece(tool, "Skin", V(0.05, 2.5, 2.5), Color3.fromRGB(245, 240, 225), Enum.PartType.Cylinder)
	weld(body, skin, CFrame.new(0.9, 0, 0))
	onTorso(ctx, body, CFrame.new(0, -0.7, -2.1) * CYL_UP, "Drum")
	local hit = sound(body, Config.Sounds.Drum, 1)
	local last = 0
	tool.Activated:Connect(function()
		if os.clock() - last < 0.1 then
			return
		end
		last = os.clock()
		hit.TimePosition = 0
		hit:Play()
		tool:SetAttribute("Hits", ((tool:GetAttribute("Hits") :: number?) or 0) + 1)
		Points.add(ctx.Player, 1, "drum", 3)
	end)
end

function builders.Scarf(ctx)
	local cloth = piece(ctx.Tool, "ScarfCloth", V(4.4, 0.9, 0.08), ctx.C1)
	cloth.Material = Enum.Material.Fabric
	textOn(cloth, ctx.Text, ctx.C2)
	for _, x in { -2.3, 2.3 } do
		weld(cloth, piece(ctx.Tool, "Fringe", V(0.25, 0.9, 0.09), ctx.C2), CFrame.new(x, 0, 0))
	end
	onTorso(ctx, cloth, CFrame.new(0, 2.7, -0.2), "Up")
	ctx.Tool.Equipped:Connect(function()
		Points.add(ctx.Player, 2, "scarf", 15)
	end)
end

function builders.DoubleBanner(ctx)
	local cloth = piece(ctx.Tool, "BannerCloth", V(8, 3.6, 0.08), ctx.C1)
	cloth.Material = Enum.Material.Fabric
	textOn(cloth, ctx.Text, ctx.C2)
	for _, x in { -4, 4 } do
		weld(cloth, piece(ctx.Tool, "Stick", V(0.18, 7, 0.18), Color3.fromRGB(200, 170, 120)), CFrame.new(x, -1.6, 0))
	end
	onTorso(ctx, cloth, CFrame.new(0, 5.2, -0.3), "Up")
	ctx.Tool.Equipped:Connect(function()
		Points.add(ctx.Player, 2, "banner", 15)
	end)
end

function builders.Manuela(ctx)
	local tool = ctx.Tool
	local handle = piece(tool, "Handle", V(0.35, 1.2, 0.35), Color3.fromRGB(50, 52, 60))
	local drum = piece(tool, "SirenBody", V(1.5, 1.2, 1.2), ctx.C1, Enum.PartType.Cylinder)
	weld(handle, drum, CFrame.new(0, 1.1, 0) * CFrame.Angles(0, math.rad(90), 0))
	local horn = piece(tool, "Horn", V(0.35, 1.7, 1.7), ctx.C2, Enum.PartType.Cylinder)
	weld(handle, horn, CFrame.new(0, 1.1, -0.9) * CFrame.Angles(0, math.rad(90), 0))
	local crank = piece(tool, "Crank", V(0.14, 1, 0.14), Color3.fromRGB(200, 200, 205))
	weld(handle, crank, CFrame.new(0, 1.1, 0.85), "CrankWeld")
	weld(crank, piece(tool, "Knob", V(0.25, 0.25, 0.5), ctx.C2), CFrame.new(0, 0.5, 0.2))
	local siren = sound(drum, Config.Sounds.Siren, 0.6, true)
	tool:AddTag("UltrasManuela")

	local token = 0
	local function stop()
		token += 1
		siren:Stop()
		tool:SetAttribute("Cranking", false)
	end
	tool.Activated:Connect(function()
		if tool:GetAttribute("Cranking") then
			stop()
			return
		end
		token += 1
		local mine = token
		tool:SetAttribute("Cranking", true)
		siren.PlaybackSpeed = 0.4
		siren:Play()
		Points.add(ctx.Player, 2, "manuela", 10)
		task.spawn(function()
			-- הצליל עולה לאט ואז יורד, כמו צופר ידני
			for i = 1, 50 do
				task.wait(0.1)
				if token ~= mine then
					return
				end
				siren.PlaybackSpeed = 0.4 + 1.1 * math.sin(i / 50 * math.pi)
			end
			stop()
		end)
	end)
	tool.Unequipped:Connect(stop)
end

function builders.Megaphone(ctx)
	local tool = ctx.Tool
	local handle = piece(tool, "Handle", V(0.3, 0.9, 0.3), Color3.fromRGB(50, 52, 60))
	for i, d in { 0.6, 0.9, 1.25, 1.6 } do
		local ring = piece(tool, "Cone", V(0.4, d, d), if i % 2 == 0 then ctx.C2 else ctx.C1, Enum.PartType.Cylinder)
		weld(handle, ring, CFrame.new(0, 0.7, 0.5 - i * 0.38) * CFrame.Angles(0, math.rad(90), 0))
	end
	local last = 0
	tool.Activated:Connect(function()
		local group = Config.GroupById[ctx.Player:GetAttribute("Group")]
		if not group or os.clock() - last < 2 then
			return
		end
		last = os.clock()
		Fx:FireAllClients("Shout", ctx.Player, group.Banners[math.random(#group.Banners)] .. "!")
		Points.add(ctx.Player, 2, "megaphone", 8)
	end)
end

function builders.Confetti(ctx)
	local tool = ctx.Tool
	local handle = piece(tool, "Handle", V(0.6, 2, 0.6), ctx.C1)
	weld(handle, piece(tool, "Ring", V(0.7, 0.3, 0.7), ctx.C2), CFrame.new(0, 0.8, 0))
	local pop = sound(handle, Config.Sounds.Pop, 0.6)
	local last = 0
	tool.Activated:Connect(function()
		if os.clock() - last < 2.5 then
			return
		end
		last = os.clock()
		pop:Play()
		Fx:FireAllClients("Confetti", handle.Position + V(0, 2, 0), ctx.C1, ctx.C2, 60)
		Points.add(ctx.Player, 2, "confetti", 8)
	end)
end

local function owned(player: Player): { Tool }
	local list = {}
	for _, holder in { player.Character, player:FindFirstChildOfClass("Backpack") } :: { any } do
		for _, item in holder:GetChildren() do
			if item:IsA("Tool") and item:GetAttribute("Kind") then
				table.insert(list, item)
			end
		end
	end
	return list
end

function Gear.removeAll(player: Player)
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	if hum then
		hum:UnequipTools()
	end
	for _, tool in owned(player) do
		tool:Destroy()
	end
end

function Gear.give(player: Player, kind: string, c1: Color3, c2: Color3, text: string): (boolean, string)
	local info
	for _, g in Config.Gear do
		if g.Id == kind then
			info = g
		end
	end
	local backpack = player:FindFirstChildOfClass("Backpack")
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	if not info or not backpack or not hum or hum.Health <= 0 then
		return false, "אי אפשר לקבל ציוד כרגע"
	end
	-- קודם מורידים מהיד, כדי שתנוחת הידיים תתאפס
	hum:UnequipTools()
	local tools = owned(player)
	for i = #tools, 1, -1 do
		if tools[i]:GetAttribute("Kind") == kind then
			tools[i]:Destroy()
			table.remove(tools, i)
		end
	end
	if #tools >= MAX_TOOLS then
		return false, "יש לך כבר " .. MAX_TOOLS .. " פריטים. לחץ על 'נקה ציוד'"
	end
	local tool = Instance.new("Tool")
	tool.Name = info.Icon .. " " .. info.Name
	tool.ToolTip = info.Hint
	tool.CanBeDropped = false
	tool:SetAttribute("Kind", kind)
	builders[kind]({ Tool = tool, C1 = c1, C2 = c2, Text = text, Player = player })
	tool.Parent = backpack
	hum:EquipTool(tool)
	return true, info.Name .. " אצלך. " .. info.Hint
end

function Gear.start()
	Players.PlayerRemoving:Connect(function(player)
		Gear.removeAll(player)
	end)
end

return Gear
