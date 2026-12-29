-- נקודות אווירה לשחקן ולארגון שלו, כולל שמירה.
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")

local Points = {}
local lastGain: { [Player]: { [string]: number } } = {}
local loaded: { [Player]: boolean } = {}

local store: DataStore? = nil
local okStore, storeErr = pcall(function()
	store = DataStoreService:GetDataStore("UltrasIsrael_v1")
end)
if not okStore then
	warn("שמירת נתונים לא פעילה (זה רגיל לפני שמפרסמים את המשחק):", storeErr)
end

local function sections(): Instance
	return workspace:WaitForChild("Stadium"):WaitForChild("Sections")
end

local function key(player: Player): string
	return "p_" .. player.UserId
end

function Points.setup(player: Player)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	local value = Instance.new("IntValue")
	value.Name = "אווירה"
	value.Parent = stats
	stats.Parent = player
	lastGain[player] = {}

	if store then
		local ok, data = pcall(function()
			return (store :: DataStore):GetAsync(key(player))
		end)
		if ok then
			-- שומרים בסוף רק אם הטעינה הצליחה, כדי לא לדרוס נקודות קיימות באפס
			loaded[player] = true
			if typeof(data) == "number" then
				value.Value += data
			end
		else
			warn("טעינת נקודות נכשלה:", data)
		end
	end
end

function Points.save(player: Player)
	local stats = player:FindFirstChild("leaderstats")
	local value = stats and stats:FindFirstChild("אווירה")
	if store and loaded[player] and value and value:IsA("IntValue") then
		local ok, err = pcall(function()
			(store :: DataStore):SetAsync(key(player), value.Value)
		end)
		if not ok then
			warn("שמירת נקודות נכשלה:", err)
		end
	end
end

function Points.clear(player: Player)
	Points.save(player)
	lastGain[player] = nil
	loaded[player] = nil
end

-- reason + cooldown מונעים צבירת נקודות מלחיצות חוזרות
function Points.add(player: Player, amount: number, reason: string, cooldown: number)
	local gains = lastGain[player]
	local group = player:GetAttribute("Group")
	if not gains or not group then
		return
	end
	local now = os.clock()
	if gains[reason] and now - gains[reason] < cooldown then
		return
	end
	gains[reason] = now
	local stats = player:FindFirstChild("leaderstats")
	local value = stats and stats:FindFirstChild("אווירה")
	if value and value:IsA("IntValue") then
		value.Value += amount
	end
	Points.addGroup(group :: string, amount)
end

function Points.addGroup(groupId: string, amount: number)
	local section = sections():FindFirstChild(groupId)
	if section then
		section:SetAttribute("Points", ((section:GetAttribute("Points") :: number?) or 0) + amount)
	end
end

function Points.start()
	task.spawn(function()
		while true do
			task.wait(120)
			for _, player in Players:GetPlayers() do
				Points.save(player)
			end
		end
	end)
	game:BindToClose(function()
		for _, player in Players:GetPlayers() do
			task.spawn(Points.save, player)
		end
		task.wait(2)
	end)
end

return Points
