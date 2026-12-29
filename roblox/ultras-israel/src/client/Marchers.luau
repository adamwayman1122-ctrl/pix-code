-- הצעדה עצמה: אוהדים, באנר קדמי, אבוקות ותוף. כל שחקן מצייר אותה אצלו לפי השעון.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage.Shared.Config)
local March = require(ReplicatedStorage.Shared.March)

local Marchers = { auto = false }
local player = Players.LocalPlayer
local rgb = Color3.fromRGB
local ROWS, COLS = 6, 4
local SKINS = { rgb(255, 219, 172), rgb(224, 172, 105), rgb(198, 134, 66), rgb(141, 85, 36) }

type Walker = { Parts: { BasePart }, Offsets: { CFrame }, Back: number, X: number, At: CFrame?, Phase: number }
type Group = { Folder: Folder, Walkers: { Walker }, NextBeat: number, Drum: Sound? }
local live: { [string]: Group } = {}

local function elapsed(section: Instance): number?
	local start = section:GetAttribute("MarchStart") :: number?
	local t = start and workspace:GetServerTimeNow() - start
	return if t and t < March.Seconds then t else nil
end

function Marchers.isActive(section: Instance): boolean
	return elapsed(section) ~= nil
end

local function part(parent: Instance, size: Vector3, color: Color3): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	p.Material = Enum.Material.SmoothPlastic
	p.Size = size
	p.Color = color
	p.Parent = parent
	return p
end

local function build(group: any): Group
	local folder = Instance.new("Folder")
	folder.Name = "March" .. group.Id
	local walkers: { Walker } = {}
	local drum: Sound? = nil
	for row = 1, ROWS do
		for col = 1, COLS do
			local shirt = if (row + col) % 3 == 0 then group.Secondary else group.Primary
			local parts: { BasePart } = {
				part(folder, Vector3.new(2, 2.2, 1.1), shirt),
				part(folder, Vector3.new(1.9, 2, 1), rgb(34, 38, 50)),
				part(folder, Vector3.new(1.2, 1.2, 1.2), SKINS[(row * 3 + col) % 4 + 1]),
				part(folder, Vector3.new(2.1, 0.45, 1.3), group.Secondary),
			}
			local offsets = { CFrame.new(0, 3.1, 0), CFrame.new(0, 1, 0), CFrame.new(0, 4.85, 0), CFrame.new(0, 4.1, 0) }
			if (row == 2 or row == 5) and (col == 1 or col == COLS) then
				-- אבוקה מורמת
				local flare = part(folder, Vector3.new(0.3, 1.5, 0.3), group.Primary)
				flare.Material = Enum.Material.Neon
				local smoke = Instance.new("ParticleEmitter")
				smoke.Texture = "rbxasset://textures/particles/smoke_main.dds"
				smoke.Color = ColorSequence.new(if col == 1 then group.Primary else group.Secondary)
				smoke.Size = NumberSequence.new(0.8, 6)
				smoke.Transparency = NumberSequence.new(0.35, 1)
				smoke.Lifetime = NumberRange.new(2, 4)
				smoke.Rate = 10
				smoke.Speed = NumberRange.new(3, 5)
				smoke.SpreadAngle = Vector2.new(20, 20)
				smoke.Parent = flare
				local light = Instance.new("PointLight")
				light.Color = group.Primary
				light.Range = 18
				light.Brightness = 3
				light.Parent = flare
				table.insert(parts, flare)
				table.insert(offsets, CFrame.new(1.2, 6.4, 0))
			elseif row == 4 and col == 2 then
				-- דגל
				table.insert(parts, part(folder, Vector3.new(0.2, 9, 0.2), rgb(215, 215, 220)))
				table.insert(offsets, CFrame.new(1.2, 7, 0))
				table.insert(parts, part(folder, Vector3.new(0.1, 1.8, 6), group.Primary))
				table.insert(offsets, CFrame.new(1.2, 10.4, 3))
				table.insert(parts, part(folder, Vector3.new(0.1, 1.8, 6), group.Secondary))
				table.insert(offsets, CFrame.new(1.2, 8.6, 3))
			elseif row == 3 and col == 3 then
				local d = part(folder, Vector3.new(2.4, 2, 1.6), group.Secondary)
				table.insert(parts, d)
				table.insert(offsets, CFrame.new(0, 2.8, -1.5))
				local s = Instance.new("Sound")
				s.SoundId = Config.Sounds.Drum
				s.Volume = 0.8
				s.RollOffMaxDistance = 180
				s.Parent = d
				drum = s
			end
			table.insert(walkers, {
				Parts = parts, Offsets = offsets, Back = 1 + row * 4, X = (col - (COLS + 1) / 2) * 3.4, Phase = row * 1.3 + col * 2.1,
			})
		end
	end
	-- הבאנר הקדמי
	local cloth = part(folder, Vector3.new(14, 3, 0.15), group.Primary)
	for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
		local gui = Instance.new("SurfaceGui")
		gui.Face = face
		gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
		gui.PixelsPerStud = 30
		local label = Instance.new("TextLabel")
		label.Size = UDim2.fromScale(1, 1)
		label.BackgroundTransparency = 1
		label.Text = group.Banners[2]
		label.TextColor3 = group.Secondary
		label.TextScaled = true
		label.Font = Enum.Font.GothamBlack
		label.Parent = gui
		gui.Parent = cloth
	end
	table.insert(walkers, { Parts = { cloth }, Offsets = { CFrame.new(0, 2.4, 0) }, Back = 3, X = 0, Phase = 0 })
	folder.Parent = workspace
	return { Folder = folder, Walkers = walkers, NextBeat = 0, Drum = drum }
end

local function autoWalk(groupId: string, t: number)
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local root = char and char:FindFirstChild("HumanoidRootPart")
	if hum and root and root:IsA("BasePart") and not player:GetAttribute("Playing") and not player:GetAttribute("Fighting") then
		-- הולכים קצת לפני הבאנר, כל שחקן במקום אחר ברוחב
		local target = (March.at(groupId, t, -7) * CFrame.new(player.UserId % 5 * 2.4 - 4.8, 0, 0)).Position
		if (root.Position - target).Magnitude < 60 then
			hum:MoveTo(target)
		end
	end
end

function Marchers.start()
	local sections = workspace:WaitForChild("Stadium"):WaitForChild("Sections")
	local acc = 0
	RunService.Heartbeat:Connect(function(dt: number)
		local parts: { BasePart }, frames: { CFrame } = {}, {}
		acc += dt
		local tick = acc > 0.25
		if tick then
			acc = 0
		end
		for _, group in Config.Groups do
			local section = sections:FindFirstChild(group.Id)
			local t = section and elapsed(section)
			local g = live[group.Id]
			if not t then
				if g then
					g.Folder:Destroy()
					live[group.Id] = nil
					if player:GetAttribute("Group") == group.Id then
						Marchers.auto = false
					end
				end
				continue
			end
			if not g then
				g = build(group)
				live[group.Id] = g
			end
			for _, w in g.Walkers do
				local goal = March.at(group.Id, t, w.Back) * CFrame.new(w.X, 0, 0)
				-- החלקה, כדי שהפינות לא יקפצו
				local at = if w.At then w.At:Lerp(goal, math.min(1, dt * 6)) else goal
				w.At = at
				local bob = CFrame.new(0, math.abs(math.sin(t * 6 + w.Phase)) * 0.35, 0)
				for i, p in w.Parts do
					table.insert(parts, p)
					table.insert(frames, at * bob * w.Offsets[i])
				end
			end
			if t > g.NextBeat then
				g.NextBeat = t + (if math.floor(t / 0.5) % 4 == 3 then 1 else 0.5)
				if g.Drum then
					g.Drum:Play()
				end
			end
			if tick and Marchers.auto and player:GetAttribute("Group") == group.Id then
				autoWalk(group.Id, t)
			end
		end
		if #parts > 0 then
			workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
		end
	end)
end

return Marchers
