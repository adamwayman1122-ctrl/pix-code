-- מה שקורה מחוץ לאצטדיון: צעדות ומכות.
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local March = require(ReplicatedStorage.Shared.March)
local Gear = require(script.Parent.Gear)
local Points = require(script.Parent.Points)
local Remotes = ReplicatedStorage.Remotes
local Sections = workspace:WaitForChild("Stadium"):WaitForChild("Sections")

local Street = {}
Street.Notify = function(_player: Player, _text: string) end

local safeUntil: { [Player]: number } = {}
local lastPunch: { [Player]: number } = {}
local punchSide: { [Player]: number } = {}

local function rootOf(player: Player): (BasePart?, Humanoid?)
	local char = player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart")
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	if root and root:IsA("BasePart") and hum and hum.Health > 0 then
		return root, hum
	end
	return nil, nil
end

-- צעדות ------------------------------------------------------------------
local function marchTime(section: Instance): number?
	local start = section:GetAttribute("MarchStart") :: number?
	local elapsed = start and workspace:GetServerTimeNow() - start
	return if elapsed and elapsed < March.Seconds then elapsed else nil
end

function Street.march(player: Player, group: any)
	local section = Sections:FindFirstChild(group.Id) :: Instance
	local elapsed = marchTime(section)
	if not elapsed then
		elapsed = 0
		section:SetAttribute("MarchStart", workspace:GetServerTimeNow())
		Remotes.Notify:FireAllClients("🚶 " .. group.Name .. " יוצאים לצעדה!")
		Points.add(player, 5, "marchStart", 60)
	end
	Street.stopFighting(player)
	local root = rootOf(player)
	local head = March.at(group.Id, elapsed :: number, -5)
	-- מי שכבר ליד הצעדה לא מוקפץ
	if root and player.Character and (root.Position - head.Position).Magnitude > 45 then
		player.Character:PivotTo(head * CFrame.new(math.random(-5, 5), 4, 0))
	end
end

local function marchLoop()
	while true do
		task.wait(5)
		for _, group in Config.Groups do
			local elapsed = marchTime(Sections:FindFirstChild(group.Id) :: Instance)
			if elapsed then
				local head = March.at(group.Id, elapsed).Position
				for _, player in Players:GetPlayers() do
					local root = rootOf(player)
					if root and player:GetAttribute("Group") == group.Id and (root.Position - head).Magnitude < 45 then
						Points.add(player, 3, "march", 4)
					end
				end
			end
		end
	end
end

-- מכות -------------------------------------------------------------------
-- רק מי שבחר להיכנס יכול להכות או לקבל מכה, ורק מחוץ לאצטדיון.
function Street.stopFighting(player: Player)
	if not player:GetAttribute("Fighting") then
		return
	end
	player:SetAttribute("Fighting", nil)
	local char = player.Character
	if char then
		char:SetAttribute("ToolPose", nil)
	end
	Gear.removeAll(player)
	local _, hum = rootOf(player)
	if hum then
		hum.PlatformStand = false
		hum.Health = hum.MaxHealth
	end
end

local function canFight(player: Player): (BasePart?, Humanoid?)
	local root, hum = rootOf(player)
	if root and hum and player:GetAttribute("Fighting") and March.isOutside(root.Position) and os.clock() > (safeUntil[player] or 0) then
		return root, hum
	end
	return nil, nil
end

local function knockDown(victim: Player, hum: Humanoid, by: Player)
	-- לא מתים: נופלים, מקבלים הגנה לכמה שניות וקמים עם חיים מלאים
	safeUntil[victim] = os.clock() + Config.Fight.SafeSeconds
	hum.Health = hum.MaxHealth
	hum.PlatformStand = true
	Street.Notify(victim, "נפלת! תכף קמים")
	Street.Notify(by, "הפלת את " .. victim.DisplayName .. "!")
	Points.add(by, 6, "ko" .. victim.UserId, 60)
	task.delay(Config.Fight.DownSeconds, function()
		if hum.Parent then
			hum.PlatformStand = false
		end
	end)
end

function Street.punch(player: Player)
	local now = os.clock()
	local root, hum = rootOf(player)
	if not root or not hum or hum.PlatformStand or now - (lastPunch[player] or 0) < Config.Fight.Cooldown then
		return
	end
	if not player:GetAttribute("Fighting") or not March.isOutside(root.Position) then
		Street.Notify(player, "מכות רק מחוץ לאצטדיון")
		return
	end
	lastPunch[player] = now
	-- מי שתוקף מוותר על ההגנה שלו
	safeUntil[player] = nil
	punchSide[player] = 1 - (punchSide[player] or 0)
	local char = player.Character :: Model
	char:SetAttribute("PunchSide", punchSide[player])
	char:SetAttribute("PunchAt", workspace:GetServerTimeNow())

	local function reach(target: Vector3): number?
		local delta = target - root.Position
		if delta.Magnitude > Config.Fight.Range then
			return nil
		end
		local flat = Vector3.new(delta.X, 0, delta.Z)
		if flat.Magnitude > 1.5 and flat.Unit:Dot(root.CFrame.LookVector) < 0.3 then
			return nil
		end
		return delta.Magnitude
	end

	local best, victim, victimHum, at = math.huge, nil :: Player?, nil :: Humanoid?, nil :: Vector3?
	for _, other in Players:GetPlayers() do
		if other ~= player then
			local otherRoot, otherHum = canFight(other)
			local d = otherRoot and reach(otherRoot.Position)
			if otherRoot and d and d < best then
				best, victim, victimHum, at = d, other, otherHum, otherRoot.Position
			end
		end
	end
	for _, dummy in CollectionService:GetTagged("UltrasDummy") do
		if dummy:IsA("BasePart") then
			local d = reach(dummy.Position)
			if d and d < best then
				best, victim, victimHum, at = d, nil, nil, dummy.Position
			end
		end
	end
	if not at then
		return
	end
	Remotes.Fx:FireAllClients("Hit", at + Vector3.new(0, 3, 0))
	if victim and victimHum then
		if victimHum.Health <= Config.Fight.Damage then
			knockDown(victim, victimHum, player)
		else
			victimHum.Health -= Config.Fight.Damage
		end
	else
		Points.add(player, 1, "dummy", 10)
	end
end

function Street.fight(player: Player)
	local root = rootOf(player)
	local backpack = player:FindFirstChildOfClass("Backpack")
	local char = player.Character
	if not root or not backpack or not char or player:GetAttribute("Fighting") then
		return
	end
	Gear.removeAll(player)
	player:SetAttribute("Pose", nil)
	player:SetAttribute("Fighting", true)
	safeUntil[player] = os.clock() + Config.Fight.SafeSeconds

	local tool = Instance.new("Tool")
	tool.Name = "👊 אגרופים"
	tool.ToolTip = "לחיצה: אגרוף"
	tool.RequiresHandle = false
	tool.CanBeDropped = false
	tool:SetAttribute("Kind", "Fists")
	tool.Equipped:Connect(function()
		char:SetAttribute("ToolPose", "Guard")
	end)
	tool.Unequipped:Connect(function()
		char:SetAttribute("ToolPose", nil)
	end)
	tool.Activated:Connect(function()
		Street.punch(player)
	end)
	tool.Parent = backpack
	local hum = char:FindFirstChildOfClass("Humanoid")
	if hum then
		hum:EquipTool(tool)
	end
	char:PivotTo(CFrame.new(March.FightSpot + Vector3.new(math.random(-30, 30), 0, math.random(-12, 12))) * CFrame.Angles(0, math.pi, 0))
	Street.Notify(player, "ברוכים הבאים לרחבה! לחיצה = אגרוף")
end

function Street.removed(player: Player)
	safeUntil[player], lastPunch[player], punchSide[player] = nil, nil, nil
end

function Street.start()
	task.spawn(marchLoop)
end

return Street
