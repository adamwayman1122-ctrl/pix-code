-- שימוש: lune run build/build.luau <קובץ מ-rojo> <קובץ פלט>
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local process = require("@lune/process")
local roblox = require("@lune/roblox")

local function load(path: string, env: any)
	env.math, env.table, env.string, env.ipairs, env.pairs = math, table, string, ipairs, pairs
	return luau.load(fs.readFile(path), { debugName = path, environment = env })()
end

local Config = load("src/shared/Config.luau", { Color3 = roblox.Color3 })
local Patterns = load("src/shared/Patterns.luau", {})
local stadium = load("build/stadium.luau", {})(roblox, Config, Patterns)

local place = roblox.deserializePlace(fs.readFile(process.args[1]))
stadium.Parent = place:GetService("Workspace")
fs.writeFile(process.args[2], roblox.serializePlace(place, true))

local count = 0
local dump = {}
for _, inst in stadium:GetDescendants() do
	if inst:IsA("BasePart") then
		count += 1
		local s, c = inst.Size, inst.Color
		local comps = { inst.CFrame:GetComponents() }
		table.insert(dump, {
			n = inst.Name, k = inst.ClassName, s = { s.X, s.Y, s.Z }, c = { c.R, c.G, c.B }, t = inst.Transparency, f = comps,
			x = (function()
				local g = inst:FindFirstChild("Sign")
				return if g then g:FindFirstChild("Label").Text else nil
			end)(),
		})
	end
end
if process.args[3] then
	fs.writeFile(process.args[3], require("@lune/serde").encode("json", dump))
end
print("parts:", count)
