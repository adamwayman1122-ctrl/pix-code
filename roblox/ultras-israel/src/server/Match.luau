-- משחק כדורגל בין שני ארגונים: שחקני מחשב, ושחקנים אמיתיים שמחליפים אותם.
local PhysicsService = game:GetService("PhysicsService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage.Shared.Config)
local Logic = require(ReplicatedStorage.Shared.MatchLogic)
local Points = require(script.Parent.Points)
local Gear = require(script.Parent.Gear)
local State = ReplicatedStorage:WaitForChild("State")
local Remotes = ReplicatedStorage.Remotes

local Match = {}
local V = Vector3.new
local rng = Random.new()
local SKIN = { Color3.fromRGB(255, 219, 172), Color3.fromRGB(224, 172, 105), Color3.fromRGB(141, 85, 36) }

type Bot = { Side: number, Index: number, Root: Part, Align: AlignPosition, Turn: AlignOrientation, NextKick: number }

local folder: Folder? = nil
local ball: Part? = nil
local bots: { Bot } = {}
local connection: RBXScriptConnection? = nil
local frozenUntil = 0
local lastTouch: { [number]: Player? } = {}
local kickSound: Sound? = nil
local nextPlayerKick: { [Player]: number } = {}
Match.TeleportHome = function(_player: Player) end

pcall(function()
	PhysicsService:RegisterCollisionGroup("Bots")
	PhysicsService:CollisionGroupSetCollidable("Bots", "Bots", false)
end)

local function groupOf(side: number): any
	return Config.GroupById[State:GetAttribute(if side == 1 then "Home" else "Away")]
end

local function announce(text: string)
	Remotes.Notify:FireAllClients(text)
end

local function makePart(parent: Instance, name: string, size: Vector3, color: Color3): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.CanCollide = false
	p.Massless = true
	p.Parent = parent
	return p
end

local function makeBot(side: number, index: number): Bot
	local g = groupOf(side)
	local shirt = if index == 1 then Color3.fromRGB(60, 220, 120):Lerp(g.Secondary, 0.4) else g.Primary
	local model = Instance.new("Model")
	model.Name = g.Name .. " " .. index
	local home = Logic.home(side, index)
	local look = CFrame.lookAt(home + V(0, 3.2, 0), V(0, 3.2, 0))

	local root = makePart(model, "Root", V(2, 5.6, 1.6), shirt)
	root.Transparency = 1
	root.CanCollide = true
	root.Massless = false
	root.CollisionGroup = "Bots"
	root.CustomPhysicalProperties = PhysicalProperties.new(2, 0, 0, 100, 1)
	root.CFrame = look
	local function add(name: string, size: Vector3, c0: CFrame, color: Color3)
		local p = makePart(model, name, size, color)
		p.CFrame = look * c0
		local w = Instance.new("Weld")
		w.Name = "Joint"
		w.Part0, w.Part1, w.C0 = root, p, c0
		w.Parent = p
	end
	add("Torso", V(2, 2, 1), CFrame.new(0, 0.2, 0), shirt)
	add("Stripe", V(0.5, 2.02, 1.04), CFrame.new(0, 0.2, 0), g.Secondary)
	add("Head", V(1.2, 1.2, 1.2), CFrame.new(0, 1.85, 0), SKIN[rng:NextInteger(1, #SKIN)])
	add("LeftLeg", V(0.95, 2, 1), CFrame.new(-0.5, -1.8, 0), g.Secondary)
	add("RightLeg", V(0.95, 2, 1), CFrame.new(0.5, -1.8, 0), g.Secondary)
	add("LeftArm", V(0.8, 2, 0.9), CFrame.new(-1.45, 0.2, 0), shirt)
	add("RightArm", V(0.8, 2, 0.9), CFrame.new(1.45, 0.2, 0), shirt)
	model.PrimaryPart = root

	local att = Instance.new("Attachment")
	att.Parent = root
	local align = Instance.new("AlignPosition")
	align.Mode = Enum.PositionAlignmentMode.OneAttachment
	align.Attachment0 = att
	align.MaxForce = 1e6
	align.MaxVelocity = if index == 1 then 12 else rng:NextNumber(14, 16.5)
	align.Responsiveness = 25
	align.Position = root.Position
	align.Parent = root
	local turn = Instance.new("AlignOrientation")
	turn.Mode = Enum.OrientationAlignmentMode.OneAttachment
	turn.Attachment0 = att
	turn.MaxTorque = 1e6
	turn.Responsiveness = 25
	turn.CFrame = look.Rotation
	turn.Parent = root
	model:AddTag("UltrasBot")
	model.Parent = folder
	root:SetNetworkOwner(nil)
	return { Side = side, Index = index, Root = root, Align = align, Turn = turn, NextKick = 0 }
end

local function playersOn(side: number): { Player }
	local list = {}
	for _, player in Players:GetPlayers() do
		if player:GetAttribute("Playing") == side then
			table.insert(list, player)
		end
	end
	return list
end

-- כל שחקן אמיתי מחליף שחקן מחשב אחד; השוער תמיד נשאר
local function fillBots()
	for side = 1, 2 do
		local want = math.max(1, Config.BotsPerTeam - #playersOn(side))
		for index = 1, Config.BotsPerTeam do
			local found
			for i, bot in bots do
				if bot.Side == side and bot.Index == index then
					found = i
				end
			end
			if index <= want and not found then
				table.insert(bots, makeBot(side, index))
			elseif index > want and found then
				local model = bots[found].Root.Parent
				if model then
					model:Destroy()
				end
				table.remove(bots, found)
			end
		end
	end
end

local function rootOf(player: Player): BasePart?
	local char = player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart")
	return if root and root:IsA("BasePart") then root else nil
end

local function toPitch(player: Player)
	local side = player:GetAttribute("Playing")
	local char = player.Character
	if side and char then
		local s = Logic.sign(side :: number)
		local pos = V(-s * rng:NextNumber(20, 40), 4, rng:NextNumber(-25, 25))
		char:PivotTo(CFrame.lookAt(pos, V(0, 4, 0)))
	end
end

local function kickOff(delay: number)
	frozenUntil = os.clock() + delay
	if ball then
		ball.AssemblyLinearVelocity = Vector3.zero
		ball.AssemblyAngularVelocity = Vector3.zero
		ball.CFrame = CFrame.new(0, 2.5, 0)
	end
	for _, bot in bots do
		bot.Align.Position = Logic.home(bot.Side, bot.Index) + V(0, 3.2, 0)
	end
	for _, side in { 1, 2 } do
		for _, player in playersOn(side) do
			toPitch(player)
		end
	end
	lastTouch = {}
end

local function goal(side: number)
	local attr = if side == 1 then "HomeScore" else "AwayScore"
	State:SetAttribute(attr, (State:GetAttribute(attr) :: number) + 1)
	local g = groupOf(side)
	local scorer = lastTouch[side]
	if scorer then
		Points.add(scorer, 15, "goal", 5)
	end
	Points.addGroup(g.Id, 10)
	announce("⚽ גוווול! " .. g.Name .. (if scorer then ", הבקיע: " .. scorer.DisplayName else ""))
	Remotes.Fx:FireAllClients("Goal", g.Id)
	kickOff(4)
end

local function step(now: number)
	local b = ball
	if not b then
		return
	end
	local pos = b.Position
	if now < frozenUntil then
		return
	end
	local what, value = Logic.check(pos)
	if what == "goal" then
		goal(value)
		return
	elseif what == "out" then
		b.AssemblyLinearVelocity = Vector3.zero
		b.AssemblyAngularVelocity = Vector3.zero
		b.CFrame = CFrame.new(value)
		frozenUntil = now + 0.6
		return
	end

	for side = 1, 2 do
		-- השחקן הכי קרוב (לא השוער) רץ לכדור
		local chaser, best = nil, math.huge
		for _, bot in bots do
			local d = (bot.Root.Position - pos).Magnitude
			if bot.Side == side and bot.Index ~= 1 and d < best then
				chaser, best = bot, d
			end
		end
		for _, bot in bots do
			if bot.Side ~= side then
				continue
			end
			local root = bot.Root
			local target = Logic.target(side, bot.Index, pos, bot == chaser)
			bot.Align.Position = V(target.X, 3.2, target.Z)
			local flat = V(pos.X - root.Position.X, 0, pos.Z - root.Position.Z)
			if flat.Magnitude > 0.5 then
				bot.Turn.CFrame = CFrame.lookAt(Vector3.zero, flat)
			end
			if flat.Magnitude < 3.8 and pos.Y < 7 and now > bot.NextKick then
				bot.NextKick = now + rng:NextNumber(0.7, 1.2)
				b.AssemblyLinearVelocity = Logic.kick(side, bot.Index, pos, rng)
				lastTouch[side] = nil
				if kickSound then
					kickSound:Play()
				end
			end
		end
	end
end

local function finish()
	if connection then
		connection:Disconnect()
		connection = nil
	end
	State:SetAttribute("Active", false)
	local h, a = State:GetAttribute("HomeScore") :: number, State:GetAttribute("AwayScore") :: number
	local home, away = groupOf(1), groupOf(2)
	if h == a then
		announce(`🏁 נגמר בתיקו {h}:{a}`)
	else
		local winner = if h > a then home else away
		Points.addGroup(winner.Id, 25)
		announce(`🏆 {winner.Name} ניצחו! {math.max(h, a)}:{math.min(h, a)}`)
		Remotes.Fx:FireAllClients("Goal", winner.Id)
	end
	for _, player in Players:GetPlayers() do
		Match.leave(player)
	end
	bots = {}
	ball = nil
	kickSound = nil
	if folder then
		folder:Destroy()
		folder = nil
	end
end

function Match.start(player: Player, home: any, away: any, minutes: any): string?
	if State:GetAttribute("Active") then
		return "כבר יש משחק, חכה שייגמר"
	end
	if not Config.GroupById[home] or not Config.GroupById[away] or home == away then
		return "צריך לבחור שתי קבוצות שונות"
	end
	if not table.find(Config.MatchMinutes, minutes) then
		return "אורך משחק לא תקין"
	end
	State:SetAttribute("Home", home)
	State:SetAttribute("Away", away)
	State:SetAttribute("HomeScore", 0)
	State:SetAttribute("AwayScore", 0)
	State:SetAttribute("EndsAt", workspace:GetServerTimeNow() + minutes * 60)

	local f = Instance.new("Folder")
	f.Name = "Match"
	f.Parent = workspace
	folder = f
	local b = Instance.new("Part")
	b.Name = "Ball"
	b.Shape = Enum.PartType.Ball
	b.Size = V(2.2, 2.2, 2.2)
	b.Color = Color3.new(1, 1, 1)
	b.Material = Enum.Material.SmoothPlastic
	b.CustomPhysicalProperties = PhysicalProperties.new(0.3, 0.5, 0.6)
	b.CFrame = CFrame.new(0, 2.5, 0)
	local s = Instance.new("Sound")
	s.SoundId = Config.Sounds.Kick
	s.Volume = 0.6
	s.RollOffMaxDistance = 250
	s.Parent = b
	kickSound = s
	b.Parent = f
	b:SetNetworkOwner(nil)
	ball = b
	fillBots()
	kickOff(3)
	State:SetAttribute("Active", true)
	announce(`⚽ {groupOf(1).Name} נגד {groupOf(2).Name}! פתחו את "משחק" כדי להצטרף`)

	local acc = 0
	connection = RunService.Heartbeat:Connect(function(dt)
		acc += dt
		if acc < 0.05 then
			return
		end
		acc = 0
		if workspace:GetServerTimeNow() >= (State:GetAttribute("EndsAt") :: number) then
			finish()
		else
			step(os.clock())
		end
	end)
	return nil
end

function Match.join(player: Player, side: any): string?
	if not State:GetAttribute("Active") then
		return "אין משחק כרגע. אפשר לפתוח אחד!"
	end
	if side ~= 1 and side ~= 2 then
		return "צד לא תקין"
	end
	if player:GetAttribute("Playing") then
		return "אתה כבר משחק"
	end
	if #playersOn(side) >= Config.BotsPerTeam then
		return "הקבוצה הזאת מלאה"
	end
	Gear.removeAll(player)
	player:SetAttribute("Pose", nil)
	player:SetAttribute("Playing", side)
	fillBots()
	toPitch(player)
	return nil
end

function Match.leave(player: Player)
	if player:GetAttribute("Playing") then
		player:SetAttribute("Playing", nil)
		Match.TeleportHome(player)
		if State:GetAttribute("Active") then
			fillBots()
		end
	end
end

function Match.kick(player: Player, dir: any, power: any)
	local root = rootOf(player)
	local b = ball
	local side = player:GetAttribute("Playing")
	if not b or not root or not side or os.clock() < frozenUntil then
		return
	end
	if typeof(dir) ~= "Vector3" or typeof(power) ~= "number" or power ~= power then
		return
	end
	local flat = V(dir.X, 0, dir.Z)
	if flat.Magnitude ~= flat.Magnitude or flat.Magnitude < 0.01 or flat.Magnitude > 100 then
		return
	end
	if (root.Position - b.Position).Magnitude > 9 or os.clock() < (nextPlayerKick[player] or 0) then
		return
	end
	nextPlayerKick[player] = os.clock() + 0.35
	local p = math.clamp(power, 0, 1)
	b.AssemblyLinearVelocity = flat.Unit * (30 + 65 * p) + V(0, 4 + 24 * p, 0)
	lastTouch[side :: number] = player
	if kickSound then
		kickSound:Play()
	end
end

function Match.respawned(player: Player)
	toPitch(player)
end

function Match.removed(player: Player)
	nextPlayerKick[player] = nil
	for side = 1, 2 do
		if lastTouch[side] == player then
			lastTouch[side] = nil
		end
	end
	if player:GetAttribute("Playing") then
		player:SetAttribute("Playing", nil)
		if State:GetAttribute("Active") then
			fillBots()
		end
	end
end

return Match
