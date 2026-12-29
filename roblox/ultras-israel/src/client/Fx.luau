-- אפקטים חד פעמיים: קונפטי, צעקות, חגיגת שער ושירה.
local Debris = game:GetService("Debris")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")
local TextChatService = game:GetService("TextChatService")

local Config = require(ReplicatedStorage.Shared.Config)
local Animate = require(script.Parent.Animate)

local Fx = {}

local function bubble(player: Player, text: string)
	local head = player.Character and player.Character:FindFirstChild("Head")
	if head then
		pcall(function()
			TextChatService:DisplayBubble(head, text)
		end)
	end
end

function Fx.confetti(position: Vector3, c1: Color3, c2: Color3, amount: number)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Transparency = 1
	p.Size = Vector3.one
	p.Position = position
	p.Parent = workspace
	for _, color in { c1, c2 } do
		local e = Instance.new("ParticleEmitter")
		e.Texture = "rbxasset://textures/particles/sparkles_main.dds"
		e.Color = ColorSequence.new(color)
		e.Size = NumberSequence.new(0.7)
		e.Lifetime = NumberRange.new(3, 5)
		e.Speed = NumberRange.new(22, 42)
		e.SpreadAngle = Vector2.new(40, 40)
		e.Acceleration = Vector3.new(0, -14, 0)
		e.Drag = 1.2
		e.RotSpeed = NumberRange.new(-260, 260)
		e.Enabled = false
		e.Parent = p
		task.defer(function()
			e:Emit(amount)
		end)
	end
	Debris:AddItem(p, 7)
end

-- מכה קומית: כוכב וכיתוב שקופצים וקופאים לרגע, בלי דם
local HITS = { "בום!", "פאף!", "טראח!", "באם!" }
local function hit(position: Vector3)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Transparency = 1
	p.Size = Vector3.one
	p.Position = position
	local board = Instance.new("BillboardGui")
	board.Size = UDim2.fromScale(5, 2.2)
	board.AlwaysOnTop = true
	board.Parent = p
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Rotation = math.random(-15, 15)
	label.Text = "💥" .. HITS[math.random(#HITS)]
	label.TextScaled = true
	label.Font = Enum.Font.GothamBlack
	label.TextColor3 = Color3.fromRGB(255, 220, 60)
	label.TextStrokeTransparency = 0
	label.Parent = board
	local s = Instance.new("Sound")
	s.SoundId = Config.Sounds.Punch
	s.Volume = 0.6
	s.Parent = p
	p.Parent = workspace
	s:Play()
	Debris:AddItem(p, 0.7)
end

local function goal(groupId: string)
	local group = Config.GroupById[groupId]
	if not group then
		return
	end
	Animate.excite(groupId, 12)
	local whistle = Instance.new("Sound")
	whistle.SoundId = Config.Sounds.Whistle
	whistle.Volume = 0.5
	whistle.Parent = SoundService
	whistle:Play()
	Debris:AddItem(whistle, 8)
	local origin = ((workspace :: any).Stadium.Sections:FindFirstChild(groupId) :: any).Origin.CFrame
	for i = -1, 1 do
		Fx.confetti((origin * CFrame.new(i * group.Width * 0.3, 14, 12)).Position, group.Primary, group.Secondary, 90)
	end
end

-- שיר: תוף בקצב מהבמה, ובועות מילים מעל מי ששר
local function chant(groupId: string, index: number, start: number)
	local group = Config.GroupById[groupId]
	local song = group and group.Chants[index]
	if not song then
		return
	end
	local origin = ((workspace :: any).Stadium.Sections:FindFirstChild(groupId) :: any).Origin
	local function play(id: string, volume: number, life: number)
		local s = Instance.new("Sound")
		s.SoundId = id
		s.Volume = volume
		s.RollOffMaxDistance = 260
		s.Parent = origin
		s:Play()
		Debris:AddItem(s, life)
	end
	if song.SoundId then
		play(song.SoundId, 1, #song.Lines * Config.LineSeconds + 1)
	end
	task.spawn(function()
		for _, line in song.Lines do
			for _, player in Players:GetPlayers() do
				if player:GetAttribute("Singing") == start then
					bubble(player, line)
				end
			end
			for beat = 1, 8 do
				if beat ~= 4 and beat ~= 8 then
					play(Config.Sounds.Drum, 0.5, 3)
				end
				task.wait(Config.LineSeconds / 8)
			end
		end
	end)
end

function Fx.start()
	ReplicatedStorage.Remotes.Fx.OnClientEvent:Connect(function(kind: string, ...: any)
		if kind == "Confetti" then
			Fx.confetti(...)
		elseif kind == "Shout" then
			bubble(...)
		elseif kind == "Hit" then
			hit(...)
		elseif kind == "Goal" then
			goal(...)
		end
	end)
	ReplicatedStorage.Remotes.Chant.OnClientEvent:Connect(chant)
end

return Fx
