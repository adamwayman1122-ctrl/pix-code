-- תפאורה: פסיפס של כרטיסים צבעוניים מעל כל היציע.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage.Shared.Config)
local Patterns = require(ReplicatedStorage.Shared.Patterns)

local Tifo = {}
local S = Config.Stand
local CARD = 4
local RISE_TIME = 2.2

local function show(section: Instance, width: number)
	local untilTime = section:GetAttribute("TifoUntil") :: number?
	if not untilTime or workspace:GetServerTimeNow() >= untilTime then
		return
	end
	local old = section:FindFirstChild("TifoCards")
	if old then
		old:Destroy()
	end
	local origin = (section:WaitForChild("Origin") :: BasePart).CFrame
	local pattern = section:GetAttribute("TifoPattern") :: string
	local c1, c2 = section:GetAttribute("TifoC1") :: Color3, section:GetAttribute("TifoC2") :: Color3
	local folder = Instance.new("Folder")
	folder.Name = "TifoCards"

	local cols = math.floor(width / CARD)
	local parts, homes, delays = {}, {}, {}
	for row = 1, S.Rows do
		for col = 1, cols do
			local p = Instance.new("Part")
			p.Anchored = true
			p.CanCollide = false
			p.CanQuery = false
			p.CanTouch = false
			p.CastShadow = false
			p.Material = Enum.Material.SmoothPlastic
			p.Size = Vector3.new(CARD - 0.08, 3.4, 0.12)
			p.Color = if Patterns.cell(pattern, col, row, cols, S.Rows) then c1 else c2
			local x = (col - 0.5 - cols / 2) * CARD
			local home = origin * CFrame.new(x, row * S.Rise + 6.4, (row - 0.5) * S.Depth) * CFrame.Angles(math.rad(30), 0, 0)
			p.CFrame = home - Vector3.new(0, 7, 0)
			p.Parent = folder
			table.insert(parts, p)
			table.insert(homes, home)
			table.insert(delays, math.abs(x) / width * 1.4)
		end
	end
	folder.Parent = section

	local start = os.clock()
	local function animate(direction: number)
		start = os.clock()
		local done = false
		while not done and folder.Parent do
			local t = os.clock() - start
			done = t > RISE_TIME
			local frames = table.create(#parts)
			for i, home in homes do
				local a = math.clamp((t - delays[i]) / 0.7, 0, 1)
				a = a * a * (3 - 2 * a)
				if direction < 0 then
					a = 1 - a
				end
				frames[i] = home - Vector3.new(0, 7 * (1 - a), 0)
			end
			workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
			RunService.Heartbeat:Wait()
		end
	end
	task.spawn(function()
		animate(1)
		task.wait(math.max(0, (untilTime :: number) - workspace:GetServerTimeNow() - RISE_TIME))
		animate(-1)
		folder:Destroy()
	end)
end

function Tifo.start()
	local sections = workspace:WaitForChild("Stadium"):WaitForChild("Sections")
	for _, group in Config.Groups do
		local section = sections:WaitForChild(group.Id)
		section:GetAttributeChangedSignal("TifoUntil"):Connect(function()
			show(section, group.Width)
		end)
		show(section, group.Width)
	end
end

return Tifo
