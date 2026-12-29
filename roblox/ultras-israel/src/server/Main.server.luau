-- נקודת הכניסה של השרת: מקבל בקשות מהשחקנים, בודק אותן ומפעיל.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local Points = require(script.Parent.Points)
local Outfits = require(script.Parent.Outfits)
local Gear = require(script.Parent.Gear)
local Match = require(script.Parent.Match)
local Street = require(script.Parent.Street)

local Remotes = ReplicatedStorage.Remotes
local State = ReplicatedStorage:WaitForChild("State")
local Sections = workspace:WaitForChild("Stadium"):WaitForChild("Sections")

State:SetAttribute("Active", false)
local worn: { [Player]: Outfits.Worn } = {}
local budget: { [Player]: { Tokens: number, At: number } } = {}
local votes: { [string]: any } = {}

local function notify(player: Player, text: string)
	Remotes.Notify:FireClient(player, text)
end

local function groupOf(player: Player): any
	return Config.GroupById[player:GetAttribute("Group")]
end

local function color(value: any, fallback: Color3): Color3
	if typeof(value) ~= "Color3" then
		return fallback
	end
	local function fix(n: number): number
		return if n == n then math.clamp(n, 0, 1) else 0
	end
	return Color3.new(fix(value.R), fix(value.G), fix(value.B))
end

local function has(list: { any }, id: any): boolean
	for _, item in list do
		if item.Id == id then
			return true
		end
	end
	return false
end

local function goHome(player: Player)
	local group, char = groupOf(player), player.Character
	if group and char then
		Street.stopFighting(player)
		local origin = (Sections:FindFirstChild(group.Id) :: any).Origin.CFrame
		local x = math.random(-8, 8)
		char:PivotTo(origin * CFrame.new(x, 4, -3.5))
	end
end
Match.TeleportHome = goHome
Street.Notify = notify

local function dress(player: Player)
	local char = player.Character
	if char and worn[player] then
		Outfits.apply(char, worn[player])
	end
end

local function members(groupId: string): number
	local n = 0
	for _, player in Players:GetPlayers() do
		if player:GetAttribute("Group") == groupId then
			n += 1
		end
	end
	return n
end

local actions: { [string]: (Player, any) -> () } = {}

function actions.ChooseGroup(player, data)
	local group = Config.GroupById[data.Id]
	if not group then
		return
	end
	if player:GetAttribute("Playing") then
		notify(player, "קודם צא מהמשחק")
		return
	end
	player:SetAttribute("Group", group.Id)
	player:SetAttribute("Singing", nil)
	Gear.removeAll(player)
	worn[player] = {
		Top = { Id = "Jersey", C1 = group.Primary, C2 = group.Secondary },
		Neck = { Id = "NeckScarf", C1 = group.Secondary, C2 = group.Primary },
	}
	dress(player)
	goHome(player)
	notify(player, "ברוכים הבאים ליציע של " .. group.Name .. "!")
end

function actions.GoHome(player)
	if player:GetAttribute("Playing") then
		notify(player, "קודם צא מהמשחק")
	else
		goHome(player)
	end
end

function actions.Gear(player, data)
	local group = groupOf(player)
	if not group then
		return
	end
	if player:GetAttribute("Fighting") then
		notify(player, "קודם צא מהמכות")
		return
	end
	if player:GetAttribute("Playing") then
		notify(player, "אי אפשר לקחת ציוד על המגרש")
		return
	end
	local text = group.Banners[data.Text] or group.Banners[1]
	local _, message = Gear.give(player, data.Id, color(data.C1, group.Primary), color(data.C2, group.Secondary), text)
	notify(player, message)
end

function actions.ClearGear(player)
	Gear.removeAll(player)
end

function actions.Outfit(player, data)
	local group = groupOf(player)
	if not group or not has(Config.Outfits, data.Id) then
		return
	end
	local slot = Outfits.Slot[data.Id]
	worn[player][slot] = { Id = data.Id, C1 = color(data.C1, group.Primary), C2 = color(data.C2, group.Secondary) }
	dress(player)
end

function actions.ClearOutfit(player)
	if worn[player] then
		worn[player] = {}
		dress(player)
	end
end

function actions.Pose(player, data)
	if data.Id == nil or has(Config.Poses, data.Id) then
		player:SetAttribute("Pose", data.Id)
		if data.Id then
			Points.add(player, 1, "pose", 10)
		end
	end
end

function actions.Chant(player, data)
	local group = groupOf(player)
	local chant = group and group.Chants[data.Index]
	if not chant then
		return
	end
	local section = Sections:FindFirstChild(group.Id) :: Instance
	local now = workspace:GetServerTimeNow()
	if now < ((section:GetAttribute("ChantUntil") :: number?) or 0) then
		notify(player, "כבר שרים! לחץ 'לשיר' כדי להצטרף")
		return
	end
	section:SetAttribute("ChantUntil", now + #chant.Lines * Config.LineSeconds + 1)
	section:SetAttribute("ChantStart", now)
	player:SetAttribute("Singing", now)
	Remotes.Chant:FireAllClients(group.Id, data.Index, now)
	Points.add(player, 4, "chant", 15)
end

function actions.Sing(player)
	local group = groupOf(player)
	local section = group and Sections:FindFirstChild(group.Id)
	if section and workspace:GetServerTimeNow() < ((section:GetAttribute("ChantUntil") :: number?) or 0) then
		local start = section:GetAttribute("ChantStart")
		if player:GetAttribute("Singing") ~= start then
			player:SetAttribute("Singing", start)
			Points.add(player, 4, "sing", 15)
		end
	end
end

local function raiseTifo(groupId: string, vote: any)
	local section = Sections:FindFirstChild(groupId) :: Instance
	section:SetAttribute("TifoPattern", vote.Pattern)
	section:SetAttribute("TifoC1", vote.C1)
	section:SetAttribute("TifoC2", vote.C2)
	-- משנים אחרון: הלקוחות מאזינים לערך הזה
	section:SetAttribute("TifoUntil", workspace:GetServerTimeNow() + Config.TifoSeconds)
	Remotes.Notify:FireAllClients("🎨 תפאורה עולה ביציע של " .. Config.GroupById[groupId].Name .. "!")
	for player in vote.Players do
		Points.add(player, 8, "tifo", 30)
	end
	votes[groupId] = nil
	section:SetAttribute("TifoVote", nil)
end

local function joinTifo(player: Player, groupId: string)
	local vote = votes[groupId]
	vote.Players[player] = true
	local count = 0
	for voter in vote.Players do
		if voter.Parent and voter:GetAttribute("Group") == groupId then
			count += 1
		end
	end
	local need = math.max(1, math.ceil(members(groupId) * Config.TifoShare))
	if count >= need then
		raiseTifo(groupId, vote)
	else
		(Sections:FindFirstChild(groupId) :: Instance):SetAttribute("TifoVote", `{count}/{need}`)
	end
end

function actions.Tifo(player, data)
	local group = groupOf(player)
	if not group or not has(Config.Patterns, data.Id) then
		return
	end
	local section = Sections:FindFirstChild(group.Id) :: Instance
	if workspace:GetServerTimeNow() < ((section:GetAttribute("TifoUntil") :: number?) or 0) then
		notify(player, "כבר יש תפאורה למעלה")
		return
	end
	if votes[group.Id] then
		notify(player, "כבר מכינים תפאורה, הצטרפת אליה!")
	else
		local vote = {
			Pattern = data.Id, C1 = color(data.C1, group.Primary), C2 = color(data.C2, group.Secondary), Players = {},
		}
		votes[group.Id] = vote
		task.delay(Config.TifoVoteSeconds, function()
			if votes[group.Id] == vote then
				votes[group.Id] = nil
				section:SetAttribute("TifoVote", nil)
			end
		end)
	end
	joinTifo(player, group.Id)
end

function actions.JoinTifo(player)
	local group = groupOf(player)
	if group and votes[group.Id] then
		joinTifo(player, group.Id)
	end
end

function actions.Banner(player, data)
	local group = groupOf(player)
	local text = group and group.Banners[data.Index]
	if not text then
		return
	end
	local banner = (Sections:FindFirstChild(group.Id) :: any).HangingBanner
	banner.Color = color(data.C1, group.Secondary)
	banner.Sign.Label.Text = text
	banner.Sign.Label.TextColor3 = color(data.C2, group.Primary)
	Points.add(player, 2, "hang", 20)
end

function actions.MatchStart(player, data)
	local err = Match.start(player, data.Home, data.Away, data.Minutes)
	if err then
		notify(player, err)
	end
end

function actions.MatchJoin(player, data)
	if not groupOf(player) then
		return
	end
	Street.stopFighting(player)
	local err = Match.join(player, data.Side)
	notify(player, err or "אתה על המגרש! לחיצה ארוכה = בעיטה חזקה")
end

function actions.MatchLeave(player)
	Match.leave(player)
end

function actions.Kick(player, data)
	Match.kick(player, data.Dir, data.Power)
end

local function canGoOut(player: Player): boolean
	if player:GetAttribute("Playing") then
		notify(player, "קודם צא מהמשחק")
		return false
	end
	return groupOf(player) ~= nil
end

function actions.March(player)
	if canGoOut(player) then
		Street.march(player, groupOf(player))
	end
end

function actions.Fight(player)
	if canGoOut(player) then
		Street.fight(player)
	end
end

function actions.StopFight(player)
	if player:GetAttribute("Fighting") then
		goHome(player)
	end
end

Remotes.Action.OnServerEvent:Connect(function(player: Player, name: any, data: any)
	-- הגבלת קצב: עד 12 בקשות ברצף, מתחדש 6 בשנייה
	local b = budget[player]
	if not b then
		return
	end
	local now = os.clock()
	b.Tokens = math.min(12, b.Tokens + (now - b.At) * 6)
	b.At = now
	if b.Tokens < 1 then
		return
	end
	b.Tokens -= 1
	local action = if typeof(name) == "string" then actions[name] else nil
	if action then
		action(player, if typeof(data) == "table" then data else {})
	end
end)

local function onPlayer(player: Player)
	if budget[player] then
		return
	end
	budget[player] = { Tokens = 12, At = os.clock() }
	local function onCharacter(char: Model)
		char:WaitForChild("HumanoidRootPart")
		if not player:HasAppearanceLoaded() then
			player.CharacterAppearanceLoaded:Wait()
		end
		task.wait(0.2)
		if player.Character ~= char then
			return
		end
		dress(player)
		if player:GetAttribute("Playing") then
			Match.respawned(player)
		else
			goHome(player)
		end
	end
	player.CharacterAdded:Connect(onCharacter)
	if player.Character then
		task.spawn(onCharacter, player.Character)
	end
	Points.setup(player)
end

Players.PlayerAdded:Connect(onPlayer)
for _, player in Players:GetPlayers() do
	task.spawn(onPlayer, player)
end
Players.PlayerRemoving:Connect(function(player)
	Match.removed(player)
	Street.removed(player)
	Points.clear(player)
	worn[player] = nil
	budget[player] = nil
end)

Gear.start()
Points.start()
Street.start()
