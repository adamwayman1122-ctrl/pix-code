-- תנועות דמות, דגלים, קהל ושחקני מחשב. הכול מקומי, בלי עומס על השרת.
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")


local Animate = {}
local A = CFrame.Angles
local excitedUntil: { [string]: number } = {}

function Animate.excite(groupId: string, seconds: number)
	excitedUntil[groupId] = math.max(excitedUntil[groupId] or 0, workspace:GetServerTimeNow() + seconds)
end

-- תנוחות -----------------------------------------------------------------
local JOINTS = { RightShoulder = true, LeftShoulder = true, Waist = true, Root = true }
local jointCache: { [Model]: any } = setmetatable({}, { __mode = "k" }) :: any

local function jointsOf(char: Model): any
	local found = jointCache[char]
	if found and found.RightShoulder and found.RightShoulder.Parent then
		return found
	end
	found = {}
	for _, d in char:GetDescendants() do
		-- בדמויות חדשות המפרק הוא AnimationConstraint ולא Motor6D; לשניהם יש Transform
		if JOINTS[d.Name] and (d:IsA("Motor6D") or d:IsA("AnimationConstraint")) then
			found[d.Name] = d
		end
	end
	jointCache[char] = found
	return found
end

local function arms(j: any, right: CFrame, left: CFrame)
	if j.RightShoulder and j.LeftShoulder then
		j.RightShoulder.Transform = right
		j.LeftShoulder.Transform = left
	end
end

local poses: { [string]: (any, number) -> () } = {
	Clap = function(j, t)
		local yaw = 0.35 + math.sin(t * 12) * 0.25
		arms(j, A(0, yaw, 0) * A(1.7, 0, 0), A(0, -yaw, 0) * A(1.7, 0, 0))
	end,
	Up = function(j, t)
		local w = math.sin(t * 5) * 0.12
		arms(j, A(0, 0, 0.3 + w) * A(2.9, 0, 0), A(0, 0, -0.3 + w) * A(2.9, 0, 0))
	end,
	Jump = function(j, t)
		arms(j, A(2.8, 0, 0), A(2.8, 0, 0))
		if j.Root then
			j.Root.Transform *= CFrame.new(0, math.abs(math.sin(t * 6)) * 1.5, 0)
		end
	end,
	Sway = function(j, t)
		local s = math.sin(t * 2.5) * 0.3
		arms(j, A(0, 0, 0.25 + s) * A(2.9, 0, 0), A(0, 0, -0.25 + s) * A(2.9, 0, 0))
		if j.Waist then
			j.Waist.Transform *= A(0, 0, s)
		end
	end,
	Guard = function(j, t)
		local b = math.sin(t * 7) * 0.08
		arms(j, A(1.2 + b, 0.3, 0), A(1.2 - b, -0.3, 0))
	end,
	Drum = function(j, t)
		arms(j, A(1.0 + math.sin(t * 9) * 0.25, 0, 0), A(1.0 - math.sin(t * 9) * 0.25, 0, 0))
	end,
}

-- דגלים ומנואלה ----------------------------------------------------------
local function animateFlag(tool: Instance, t: number)
	local pole = tool:FindFirstChild("Pole")
	local sway = pole and pole:FindFirstChild("Sway")
	if not (pole and pole:IsA("BasePart") and sway and sway:IsA("Weld")) then
		return
	end
	local waving = tool:GetAttribute("Waving")
	local base = CFrame.new(0, pole.Size.Y / 2 - 0.8, 0)
	if waving then
		sway.C0 = A(math.sin(t * 4.4) * 0.22 - 0.2, 0, math.sin(t * 2.2) * 0.75) * base
	else
		sway.C0 = base
	end
	local amp, speed = if waving then 1 else 0.45, if waving then 9 else 4
	for _, strip in tool:GetChildren() do
		local w = strip.Name == "Strip" and strip:FindFirstChild("Cloth")
		if w and w:IsA("Weld") then
			local u = strip:GetAttribute("U") :: number
			local phase = u * 6 - t * speed
			w.C0 = CFrame.new(strip:GetAttribute("BX") :: number, strip:GetAttribute("BY") :: number, math.sin(phase) * u * amp)
				* A(0, -math.cos(phase) * u * amp * 0.7, 0)
		end
	end
end

-- קהל --------------------------------------------------------------------
type Fan = { Part: BasePart, Home: CFrame, Phase: number }
local crowds: { [string]: { Fans: { Fan }, Moving: boolean, Model: Instance } } = {}

local function loadCrowd(sections: Instance)
	for _, section in sections:GetChildren() do
		local fans = {}
		local crowd = section:WaitForChild("Crowd")
		for _, p in crowd:GetChildren() do
			if p:IsA("BasePart") then
				-- גוף וראש באותו מקום מקבלים אותה פאזה
				table.insert(fans, { Part = p, Home = p.CFrame, Phase = p.Position.X * 1.7 + p.Position.Z * 2.3 })
			end
		end
		crowds[section.Name] = { Fans = fans, Moving = false, Model = section }
	end
end

local function animateCrowds(t: number)
	local now = workspace:GetServerTimeNow()
	local parts, frames = {}, {}
	for id, crowd in crowds do
		local active = now < (excitedUntil[id] or 0) or now < ((crowd.Model:GetAttribute("ChantUntil") :: number?) or 0)
		if active or crowd.Moving then
			for _, fan in crowd.Fans do
				table.insert(parts, fan.Part)
				table.insert(frames, if active then fan.Home + Vector3.new(0, math.abs(math.sin(t * 6 + fan.Phase)) * 1.2, 0) else fan.Home)
			end
		end
		crowd.Moving = active
	end
	if #parts > 0 then
		workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
	end
end

local function animateBot(bot: Instance, t: number)
	local root = bot:FindFirstChild("Root")
	if not root or not root:IsA("BasePart") then
		return
	end
	local v = root.AssemblyLinearVelocity
	local swing = math.sin(t * 11) * math.clamp(Vector3.new(v.X, 0, v.Z).Magnitude / 16, 0, 1) * 0.8
	for name, spec in { LeftLeg = { -0.5, -0.8, 1 }, RightLeg = { 0.5, -0.8, -1 }, LeftArm = { -1.45, 1.2, -1 }, RightArm = { 1.45, 1.2, 1 } } do
		local limb = bot:FindFirstChild(name)
		local joint = limb and limb:FindFirstChild("Joint")
		if joint and joint:IsA("Weld") then
			joint.C0 = CFrame.new(spec[1], spec[2], 0) * A(swing * spec[3], 0, 0) * CFrame.new(0, -1, 0)
		end
	end
end

function Animate.start()
	loadCrowd(workspace:WaitForChild("Stadium"):WaitForChild("Sections"))

	-- אחרי האנימציות הרגילות, לפני הציור
	RunService.Stepped:Connect(function(t: number)
		for _, player in Players:GetPlayers() do
			local char = player.Character
			if char then
				local punch = char:GetAttribute("PunchAt") :: number?
				local since = if punch then workspace:GetServerTimeNow() - punch else 1
				if since >= 0 and since < 0.3 then
					local reach = math.sin(since / 0.3 * math.pi)
					local right = (char:GetAttribute("PunchSide") :: any) == 1
					local out, guard = A(0.9 + reach * 0.8, 0, 0), A(1.1, 0, 0)
					arms(jointsOf(char), if right then out else guard, if right then guard else out)
					continue
				end
				local pose = char:GetAttribute("ToolPose") or player:GetAttribute("Pose")
				local fn = poses[pose :: any]
				if fn then
					fn(jointsOf(char), t)
				end
			end
		end
	end)

	local acc = 0
	RunService.RenderStepped:Connect(function(dt: number)
		local t = os.clock()
		for _, tool in CollectionService:GetTagged("UltrasFlag") do
			if tool:IsDescendantOf(workspace) then
				animateFlag(tool, t)
			end
		end
		for _, tool in CollectionService:GetTagged("UltrasManuela") do
			local crank = tool:FindFirstChild("Crank")
			local w = crank and crank:FindFirstChild("CrankWeld")
			if w and w:IsA("Weld") and tool:GetAttribute("Cranking") then
				w.C0 = CFrame.new(0, 1.1, 0.85) * A(0, 0, t * 9) * CFrame.new(0, 0.5, 0)
			end
		end
		for _, bot in CollectionService:GetTagged("UltrasBot") do
			animateBot(bot, t)
		end
		acc += dt
		if acc > 1 / 30 then
			acc = 0
			animateCrowds(t)
		end
	end)
end

return Animate
