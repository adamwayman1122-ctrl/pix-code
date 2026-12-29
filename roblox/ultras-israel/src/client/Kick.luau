-- בעיטה בכדור: לחיצה קצרה = מסירה, לחיצה ארוכה = בעיטה חזקה.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local Kick = {}
local player = Players.LocalPlayer
local pressedAt: number? = nil

function Kick.down()
	if player:GetAttribute("Playing") then
		pressedAt = os.clock()
	end
end

function Kick.up()
	local at = pressedAt
	pressedAt = nil
	local camera = workspace.CurrentCamera
	if at and camera and player:GetAttribute("Playing") then
		ReplicatedStorage.Remotes.Action:FireServer("Kick", {
			Dir = camera.CFrame.LookVector,
			Power = math.clamp((os.clock() - at) / 0.9, 0, 1),
		})
	end
end

-- 0 עד 1, למד העוצמה במסך
function Kick.charge(): number
	return if pressedAt then math.clamp((os.clock() - pressedAt) / 0.9, 0, 1) else 0
end

function Kick.start()
	local function isKick(input: InputObject): boolean
		return input.UserInputType == Enum.UserInputType.MouseButton1
			or input.KeyCode == Enum.KeyCode.F
			or input.KeyCode == Enum.KeyCode.ButtonR2
	end
	UserInputService.InputBegan:Connect(function(input, processed)
		if not processed and isKick(input) then
			Kick.down()
		end
	end)
	UserInputService.InputEnded:Connect(function(input)
		if isKick(input) then
			Kick.up()
		end
	end)
end

return Kick
