-- כל המסכים והכפתורים.
local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage.Shared.Config)
local Patterns = require(ReplicatedStorage.Shared.Patterns)
local Kick = require(script.Parent.Kick)
local Marchers = require(script.Parent.Marchers)

local Ui = {}
local player = Players.LocalPlayer
local Remotes = ReplicatedStorage.Remotes
local State = ReplicatedStorage:WaitForChild("State")
local rgb = Color3.fromRGB

local BG, CARD, TEXT, MUTED, OK = rgb(20, 23, 33), rgb(38, 43, 58), rgb(245, 246, 250), rgb(165, 172, 190), rgb(38, 166, 91)

local gui: ScreenGui
local panel: Frame
local body: ScrollingFrame
local title: TextLabel
local openName: string? = nil
local scales: { UIScale } = {}
local colors = { C1 = rgb(255, 255, 255), C2 = rgb(24, 24, 26) }
local textIndex = 1
local match = { Home = "", Away = "", Minutes = 4 }

local function send(name: string, data: any?)
	Remotes.Action:FireServer(name, data)
end

local function make(class: string, props: any, children: { Instance }?): any
	local inst: any = Instance.new(class)
	local parent = props.Parent
	props.Parent = nil
	if inst:IsA("GuiObject") then
		inst.BorderSizePixel = 0
	end
	if inst:IsA("TextLabel") or inst:IsA("TextButton") then
		inst.Font = Enum.Font.GothamBold
		inst.TextColor3 = TEXT
		inst.TextSize = 18
		inst.TextWrapped = true
	end
	for k, v in props do
		inst[k] = v
	end
	for _, child in children or {} do
		child.Parent = inst
	end
	inst.Parent = parent
	return inst
end

local function round(px: number): Instance
	return make("UICorner", { CornerRadius = UDim.new(0, px) })
end

local function autoScale(parent: Instance)
	table.insert(scales, make("UIScale", { Parent = parent }))
end

local function readable(c: Color3): Color3
	return if c.R * 0.3 + c.G * 0.59 + c.B * 0.11 > 0.55 then rgb(18, 18, 22) else TEXT
end

local function button(parent: Instance, text: string, color: Color3, size: UDim2, order: number, onClick: () -> ()): TextButton
	local b = make("TextButton", {
		Text = text, BackgroundColor3 = color, TextColor3 = readable(color), Size = size, LayoutOrder = order, Parent = parent,
	}, { round(10) })
	b.Activated:Connect(onClick)
	return b
end

local function heading(text: string, order: number)
	make("TextLabel", {
		Text = text, BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 26), TextColor3 = MUTED, TextSize = 17,
		TextXAlignment = Enum.TextXAlignment.Right, LayoutOrder = order, Parent = body,
	})
end

local function grid(order: number, cols: number, cellHeight: number, count: number): Frame
	local rows = math.ceil(count / cols)
	return make("Frame", {
		BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, rows * (cellHeight + 8) - 8), LayoutOrder = order, Parent = body,
	}, {
		make("UIGridLayout", {
			CellSize = UDim2.new(1 / cols, -8, 0, cellHeight), CellPadding = UDim2.fromOffset(8, 8),
			SortOrder = Enum.SortOrder.LayoutOrder, StartCorner = Enum.StartCorner.TopRight,
			HorizontalAlignment = Enum.HorizontalAlignment.Center,
		}),
	})
end

local function myGroup(): any
	return Config.GroupById[player:GetAttribute("Group")]
end

local function mySection(): Instance?
	local g = myGroup()
	return if g then (workspace :: any).Stadium.Sections:FindFirstChild(g.Id) else nil
end

-- בחירת שני צבעים: לוח צבעים מוכנים + פס של כל הגוונים + פס בהירות
local activeSlot = "C1"
local function colorPicker(order: number, onChange: (() -> ())?)
	local frame = make("Frame", {
		BackgroundColor3 = CARD, Size = UDim2.new(1, 0, 0, 126), LayoutOrder = order, Parent = body,
	}, { round(10) })
	local slots = {}
	local function refresh()
		for id, b in slots do
			b.BackgroundColor3 = colors[id]
			b.TextColor3 = readable(colors[id])
			b.Text = (if id == "C1" then "צבע 1" else "צבע 2") .. (if activeSlot == id then " ✔" else "")
		end
		if onChange then
			onChange()
		end
	end
	for i, id in { "C1", "C2" } do
		slots[id] = make("TextButton", {
			Size = UDim2.fromOffset(100, 48), Position = UDim2.new(1, -110, 0, 10 + (i - 1) * 56), Parent = frame,
		}, { round(8), make("UIStroke", { Color = MUTED, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }) })
		slots[id].Activated:Connect(function()
			activeSlot = id
			refresh()
		end)
	end
	local swatches = make("Frame", {
		BackgroundTransparency = 1, Position = UDim2.fromOffset(10, 10), Size = UDim2.new(1, -130, 0, 48), Parent = frame,
	}, {
		make("UIGridLayout", { CellSize = UDim2.new(1 / 7, -5, 0, 21), CellPadding = UDim2.fromOffset(5, 6), SortOrder = Enum.SortOrder.LayoutOrder }),
	})
	for i, c in Config.Palette do
		button(swatches, "", c, UDim2.new(), i, function()
			colors[activeSlot] = c
			refresh()
		end)
	end
	local function bar(y: number, gradient: ColorSequence, pick: (number) -> Color3)
		local b = make("TextButton", {
			Text = "", AutoButtonColor = false, BackgroundColor3 = rgb(255, 255, 255),
			Position = UDim2.fromOffset(10, y), Size = UDim2.new(1, -130, 0, 22), Parent = frame,
		}, { round(8), make("UIGradient", { Color = gradient }) })
		local dragging = false
		local function set(input: InputObject)
			local x = math.clamp((input.Position.X - b.AbsolutePosition.X) / math.max(1, b.AbsoluteSize.X), 0, 1)
			colors[activeSlot] = pick(x)
			refresh()
		end
		local function isPress(input: InputObject): boolean
			return input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch
		end
		b.InputBegan:Connect(function(input: InputObject)
			if isPress(input) then
				dragging = true
				set(input)
			end
		end)
		b.InputChanged:Connect(function(input: InputObject)
			if dragging then
				set(input)
			end
		end)
		b.InputEnded:Connect(function(input: InputObject)
			if isPress(input) then
				dragging = false
			end
		end)
		b.MouseLeave:Connect(function()
			dragging = false
		end)
	end
	local rainbow = {}
	for i = 0, 6 do
		table.insert(rainbow, ColorSequenceKeypoint.new(i / 6, Color3.fromHSV(i / 6 % 1, 1, 1)))
	end
	bar(66, ColorSequence.new(rainbow), function(x)
		return Color3.fromHSV(x * 0.999, 1, 1)
	end)
	bar(95, ColorSequence.new(rgb(0, 0, 0), rgb(255, 255, 255)), function(x)
		local h, s = colors[activeSlot]:ToHSV()
		return Color3.fromHSV(h, if x > 0.6 then s * (1 - (x - 0.6) / 0.4) else math.max(s, 0.0), math.min(1, x / 0.6))
	end)
	refresh()
end

local function textPicker(order: number)
	local g = myGroup()
	local row = grid(order, #g.Banners, 40, #g.Banners)
	local buttons = {}
	local function refresh()
		for i, b in buttons do
			b.BackgroundColor3 = if i == textIndex then OK else CARD
		end
	end
	for i, text in g.Banners do
		buttons[i] = button(row, text, CARD, UDim2.new(), i, function()
			textIndex = i
			refresh()
		end)
	end
	refresh()
end

-- תוכן החלונות -----------------------------------------------------------
local panels: { [string]: { Title: string, Build: () -> () } } = {}
local open: (string) -> ()

panels.Gear = {
	Title = "🎒 ציוד",
	Build = function()
		heading("הצבעים של הציוד, גם לאבוקה ולעשן", 1)
		colorPicker(2)
		heading("הכיתוב על צעיף ובאנר", 3)
		textPicker(4)
		heading("מה לקחת?", 5)
		local g = grid(6, 5, 74, #Config.Gear)
		for i, item in Config.Gear do
			button(g, item.Icon .. "\n" .. item.Name, CARD, UDim2.new(), i, function()
				send("Gear", { Id = item.Id, C1 = colors.C1, C2 = colors.C2, Text = textIndex })
			end)
		end
		button(body, "נקה ציוד", rgb(150, 45, 50), UDim2.new(1, 0, 0, 40), 7, function()
			send("ClearGear")
		end)
	end,
}

panels.Outfit = {
	Title = "👕 בגדים",
	Build = function()
		heading("הצבעים של הבגד", 1)
		colorPicker(2)
		heading("מה ללבוש?", 3)
		local g = grid(4, 4, 74, #Config.Outfits)
		for i, item in Config.Outfits do
			button(g, item.Icon .. "\n" .. item.Name, CARD, UDim2.new(), i, function()
				send("Outfit", { Id = item.Id, C1 = colors.C1, C2 = colors.C2 })
			end)
		end
		button(body, "הורד הכול", rgb(150, 45, 50), UDim2.new(1, 0, 0, 40), 5, function()
			send("ClearOutfit")
		end)
	end,
}

panels.Chant = {
	Title = "🎵 שירים",
	Build = function()
		heading("בחר שיר והיציע ישיר איתך", 1)
		for i, chant in myGroup().Chants do
			button(body, "🎵 " .. chant.Name .. "\n" .. chant.Lines[1], CARD, UDim2.new(1, 0, 0, 62), 1 + i, function()
				send("Chant", { Index = i })
				Ui.close()
			end)
		end
	end,
}

panels.Tifo = {
	Title = "🎨 תפאורות ובאנרים",
	Build = function()
		local previews = {}
		local function paint()
			for _, cell in previews do
				cell.Frame.BackgroundColor3 = if cell.First then colors.C1 else colors.C2
			end
		end
		heading("צבעים", 1)
		colorPicker(2, paint)
		heading("תפאורה לכל היציע", 3)
		local g = grid(4, 3, 104, #Config.Patterns)
		for i, pattern in Config.Patterns do
			local b = button(g, "", CARD, UDim2.new(), i, function()
				send("Tifo", { Id = pattern.Id, C1 = colors.C1, C2 = colors.C2 })
				Ui.close()
			end)
			make("TextLabel", {
				Text = pattern.Name, BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 24), Position = UDim2.new(0, 0, 1, -26), Parent = b,
			})
			local cols, rows = 18, 14
			for c = 1, cols do
				for r = 1, rows do
					local cell = make("Frame", {
						Size = UDim2.fromScale(0.9 / cols + 0.002, 0.66 / rows + 0.004),
						Position = UDim2.fromScale(0.05 + (c - 1) * 0.9 / cols, 0.06 + (rows - r) * 0.66 / rows), Parent = b,
					})
					table.insert(previews, { Frame = cell, First = Patterns.cell(pattern.Id, c, r, cols, rows) })
				end
			end
		end
		paint()
		heading("באנר גדול מעל היציע", 5)
		textPicker(6)
		button(body, "תלה את הבאנר", OK, UDim2.new(1, 0, 0, 44), 7, function()
			send("Banner", { Index = textIndex, C1 = colors.C1, C2 = colors.C2 })
		end)
	end,
}

panels.Pose = {
	Title = "🙌 תנועות",
	Build = function()
		heading("בחר תנועה", 1)
		local g = grid(2, 4, 84, #Config.Poses)
		for i, pose in Config.Poses do
			button(g, pose.Icon .. "\n" .. pose.Name, CARD, UDim2.new(), i, function()
				send("Pose", { Id = pose.Id })
				Ui.close()
			end)
		end
		button(body, "עצור", rgb(150, 45, 50), UDim2.new(1, 0, 0, 40), 3, function()
			send("Pose", {})
			Ui.close()
		end)
	end,
}

panels.March = {
	Title = "🚶 צעדה",
	Build = function()
		local section = mySection()
		local active = section and Marchers.isActive(section)
		heading("צועדים ברחובות סביב האצטדיון עד השער, עם באנר, תופים ואבוקות", 1)
		button(body, if active then "הצטרף לצעדה" else "התחל צעדה", OK, UDim2.new(1, 0, 0, 60), 2, function()
			Marchers.auto = true
			send("March")
			Ui.close()
		end)
		button(body, if Marchers.auto then "הליכה אוטומטית: פועלת" else "הליכה אוטומטית: כבויה", CARD, UDim2.new(1, 0, 0, 50), 3, function()
			Marchers.auto = not Marchers.auto
			open("March")
		end)
		heading("אפשר לקחת דגל, אבוקה או תוף ולצעוד איתם", 4)
		button(body, "🎒 לציוד", CARD, UDim2.new(1, 0, 0, 50), 5, function()
			open("Gear")
		end)
	end,
}

panels.Fight = {
	Title = "👊 מכות",
	Build = function()
		if player:GetAttribute("Fighting") then
			button(body, "צא מהמכות וחזור ליציע", rgb(150, 45, 50), UDim2.new(1, 0, 0, 60), 1, function()
				send("StopFight")
				Ui.close()
			end)
			return
		end
		heading("רק מחוץ לאצטדיון, ורק מול מי שגם בחר להיכנס", 1)
		button(body, "👊 לרחבת המכות", OK, UDim2.new(1, 0, 0, 60), 2, function()
			send("Fight")
			Ui.close()
		end)
		heading("לוחצים על המסך כדי לתת אגרוף. מי שנופל קם אחרי כמה שניות", 3)
		heading("אין עם מי? יש ברחבה בובות אימון", 4)
	end,
}

panels.Match = {
	Title = "⚽ משחק",
	Build = function()
		if State:GetAttribute("Active") then
			if player:GetAttribute("Playing") then
				button(body, "צא מהמשחק וחזור ליציע", rgb(150, 45, 50), UDim2.new(1, 0, 0, 56), 1, function()
					send("MatchLeave")
					Ui.close()
				end)
				return
			end
			heading("עכשיו משחקים. להצטרף ל...", 1)
			for side, attr in { "Home", "Away" } do
				local g = Config.GroupById[State:GetAttribute(attr)]
				button(body, "⚽ " .. g.Name, g.Primary, UDim2.new(1, 0, 0, 56), 1 + side, function()
					send("MatchJoin", { Side = side })
					Ui.close()
				end)
			end
			return
		end
		if match.Home == "" then
			match.Home = myGroup().Id
			match.Away = if match.Home == "Fanatics" then "Hapoel" else "Fanatics"
		end
		for n, spec in { { "Home", "קבוצת הבית" }, { "Away", "קבוצת החוץ" } } do
			heading(spec[2], n * 2 - 1)
			local g = grid(n * 2, 3, 40, #Config.Groups)
			for i, group in Config.Groups do
				local chosen = (match :: any)[spec[1]] == group.Id
				button(g, (if chosen then "✔ " else "") .. group.Name, if chosen then group.Primary else CARD, UDim2.new(), i, function()
					(match :: any)[spec[1]] = group.Id
					open("Match")
				end)
			end
		end
		heading("כמה דקות?", 5)
		local g = grid(6, #Config.MatchMinutes, 40, #Config.MatchMinutes)
		for i, minutes in Config.MatchMinutes do
			button(g, minutes .. " דקות", if match.Minutes == minutes then OK else CARD, UDim2.new(), i, function()
				match.Minutes = minutes
				open("Match")
			end)
		end
		button(body, "התחל משחק!", OK, UDim2.new(1, 0, 0, 52), 7, function()
			send("MatchStart", match)
			Ui.close()
		end)
	end,
}

panels.Group = {
	Title = "🏟️ בחר את האולטראס שלך",
	Build = function()
		heading("אפשר להחליף בכל רגע", 1)
		local g = grid(2, 3, 118, #Config.Groups)
		for i, group in Config.Groups do
			local b = button(g, group.Name .. "\n" .. group.Side, group.Primary, UDim2.new(), i, function()
				send("ChooseGroup", { Id = group.Id })
				colors.C1, colors.C2, textIndex = group.Primary, group.Secondary, 1
				match.Home = ""
				Ui.close()
			end)
			b.TextSize = 21
			make("Frame", { BackgroundColor3 = group.Secondary, Size = UDim2.new(1, 0, 0, 9), Position = UDim2.new(0, 0, 1, -16), Parent = b })
		end
	end,
}

function open(name: string)
	if name ~= "Group" and not myGroup() then
		name = "Group"
	end
	openName = name
	for _, child in body:GetChildren() do
		if not child:IsA("UIListLayout") and not child:IsA("UIPadding") then
			child:Destroy()
		end
	end
	body.CanvasPosition = Vector2.zero
	title.Text = panels[name].Title
	panels[name].Build()
	panel.Visible = true
end
Ui.open = open

function Ui.close()
	openName = nil
	panel.Visible = false
end

-- מסך קבוע ---------------------------------------------------------------
local function buildPanel()
	panel = make("Frame", {
		Name = "Panel", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(680, 500),
		BackgroundColor3 = BG, BackgroundTransparency = 0.04, Visible = false, ZIndex = 5, Parent = gui,
	}, { round(16), make("UIStroke", { Color = rgb(80, 88, 112), Thickness = 2 }) })
	autoScale(panel)
	title = make("TextLabel", {
		BackgroundTransparency = 1, Position = UDim2.fromOffset(70, 10), Size = UDim2.new(1, -90, 0, 40), TextSize = 26,
		TextXAlignment = Enum.TextXAlignment.Right, Parent = panel,
	})
	local close = button(panel, "✕", rgb(150, 45, 50), UDim2.fromOffset(40, 40), 0, function()
		if myGroup() then
			Ui.close()
		end
	end)
	close.Position = UDim2.fromOffset(12, 10)
	body = make("ScrollingFrame", {
		BackgroundTransparency = 1, Position = UDim2.fromOffset(16, 60), Size = UDim2.new(1, -32, 1, -72), CanvasSize = UDim2.new(),
		AutomaticCanvasSize = Enum.AutomaticSize.Y, ScrollBarThickness = 6, Parent = panel,
	}, {
		make("UIListLayout", { Padding = UDim.new(0, 8), SortOrder = Enum.SortOrder.LayoutOrder }),
		make("UIPadding", { PaddingRight = UDim.new(0, 10), PaddingLeft = UDim.new(0, 4), PaddingBottom = UDim.new(0, 8) }),
	})
end

local function buildToolbar()
	local bar = make("Frame", {
		Name = "Toolbar", BackgroundTransparency = 1, AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -10, 0.5, -30),
		Size = UDim2.fromOffset(136, 344), Parent = gui,
	}, {
		make("UIGridLayout", { CellSize = UDim2.fromOffset(64, 64), CellPadding = UDim2.fromOffset(6, 6), SortOrder = Enum.SortOrder.LayoutOrder }),
	})
	autoScale(bar)
	local items: { any } = {
		{ "🎒", "ציוד", "Gear" }, { "👕", "בגדים", "Outfit" }, { "🎵", "שירים", "Chant" }, { "🎨", "תפאורה", "Tifo" },
		{ "🙌", "תנועות", "Pose" }, { "⚽", "משחק", "Match" }, { "🚶", "צעדה", "March" }, { "👊", "מכות", "Fight" }, { "🏟️", "ארגון", "Group" }, { "🏠", "ליציע", nil },
	}
	for i, item in items do
		local b = button(bar, item[1] .. "\n" .. item[2], BG, UDim2.new(), i, function()
			if not item[3] then
				send("GoHome")
			elseif openName == item[3] then
				Ui.close()
			else
				open(item[3])
			end
		end)
		b.BackgroundTransparency = 0.15
		b.TextSize = 16
	end
end

local function buildHud()
	local top = make("Frame", {
		Name = "Top", BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 6), Size = UDim2.fromOffset(480, 230), Parent = gui,
	}, { make("UIListLayout", { Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder, HorizontalAlignment = Enum.HorizontalAlignment.Center }) })
	autoScale(top)
	local score = make("TextLabel", {
		Size = UDim2.new(1, 0, 0, 40), BackgroundColor3 = BG, BackgroundTransparency = 0.15, TextSize = 19, Visible = false, LayoutOrder = 1, Parent = top,
	}, { round(10) })
	local lyric = make("TextButton", {
		Size = UDim2.new(1, 0, 0, 84), BackgroundColor3 = BG, BackgroundTransparency = 0.1, TextSize = 23, Visible = false, LayoutOrder = 2, Parent = top,
	}, { round(10) })
	lyric.Activated:Connect(function()
		send("Sing")
	end)
	local vote = button(top, "", OK, UDim2.new(1, 0, 0, 42), 3, function()
		send("JoinTifo")
	end)
	vote.Visible = false
	local toast = make("TextLabel", {
		Size = UDim2.new(1, 0, 0, 40), BackgroundColor3 = rgb(35, 90, 170), Visible = false, LayoutOrder = 0, Parent = top,
	}, { round(10) })

	local kick = make("TextButton", {
		Name = "Kick", Text = "⚽\nבעיטה", Size = UDim2.fromOffset(104, 104), AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, -185, 1, -24),
		BackgroundColor3 = OK, TextSize = 22, Visible = false, Parent = gui,
	}, { round(52) })
	autoScale(kick)
	kick.InputBegan:Connect(function(input: InputObject)
		if input.UserInputType == Enum.UserInputType.Touch or input.UserInputType == Enum.UserInputType.MouseButton1 then
			Kick.down()
		end
	end)
	kick.InputEnded:Connect(function(input: InputObject)
		if input.UserInputType == Enum.UserInputType.Touch then
			Kick.up()
		end
	end)

	local toastId = 0
	Remotes.Notify.OnClientEvent:Connect(function(text: string)
		toastId += 1
		local mine = toastId
		toast.Text = text
		toast.Visible = true
		task.delay(4, function()
			if toastId == mine then
				toast.Visible = false
			end
		end)
	end)

	local song: any = nil
	Remotes.Chant.OnClientEvent:Connect(function(groupId: string, index: number, start: number)
		local g = myGroup()
		if g and g.Id == groupId then
			song = { Lines = g.Chants[index].Lines, Start = start }
		end
	end)

	local boards = {}
	for _, d in (workspace :: any).Stadium.Corners:GetChildren() do
		if d.Name == "Scoreboard" then
			table.insert(boards, d:WaitForChild("Sign"))
		end
	end

	local acc = 1
	RunService.RenderStepped:Connect(function(dt: number)
		if kick.Visible then
			kick.BackgroundColor3 = OK:Lerp(rgb(230, 60, 40), Kick.charge())
		end
		acc += dt
		if acc < 0.2 then
			return
		end
		acc = 0
		local now = workspace:GetServerTimeNow()
		local active = State:GetAttribute("Active") == true
		local line = "אולטראס ישראל"
		if active then
			local home, away = Config.GroupById[State:GetAttribute("Home")], Config.GroupById[State:GetAttribute("Away")]
			local left = math.max(0, math.ceil((State:GetAttribute("EndsAt") :: number) - now))
			line = string.format("%s  %d  :  %d  %s   ⏱ %d:%02d", home.Name, State:GetAttribute("HomeScore") :: number,
				State:GetAttribute("AwayScore") :: number, away.Name, left // 60, left % 60)
		end
		score.Visible = active
		score.Text = line
		kick.Visible = active and player:GetAttribute("Playing") ~= nil

		lyric.Visible = false
		if song then
			local i = math.floor((now - song.Start) / Config.LineSeconds) + 1
			local text = song.Lines[math.max(1, i)]
			if text then
				local singing = player:GetAttribute("Singing") == song.Start
				lyric.Visible = true
				lyric.Text = "🎵 " .. text .. "\n" .. (if singing then "אתה שר!" else "👆 לחץ כדי לשיר")
				lyric.TextColor3 = if singing then rgb(255, 220, 90) else TEXT
			else
				song = nil
			end
		end

		local section = mySection()
		local count = section and section:GetAttribute("TifoVote")
		vote.Visible = count ~= nil
		if count then
			vote.Text = "🎨 מכינים תפאורה (" .. count .. "), לחץ להצטרף"
		end

		local ranks = {}
		for _, group in Config.Groups do
			local s = (workspace :: any).Stadium.Sections:FindFirstChild(group.Id)
			table.insert(ranks, { Name = group.Name, Points = if s then s:GetAttribute("Points") or 0 else 0 })
		end
		table.sort(ranks, function(a, b)
			return a.Points > b.Points
		end)
		local text = "האווירה הכי חזקה"
		for i = 1, 3 do
			text ..= "\n" .. i .. ". " .. ranks[i].Name .. " - " .. ranks[i].Points
		end
		for _, sign in boards do
			sign.Label.Text = line
			sign.Ranks.Text = text
		end
	end)
end

function Ui.start()
	gui = make("ScreenGui", { Name = "UltrasUI", ResetOnSpawn = false, Parent = player:WaitForChild("PlayerGui") })
	buildToolbar()
	buildHud()
	buildPanel()

	local function rescale()
		local camera = workspace.CurrentCamera
		if camera then
			local size = camera.ViewportSize
			for _, s in scales do
				s.Scale = math.clamp(math.min(size.X / 900, size.Y / 600), 0.5, 1.25)
			end
		end
	end
	rescale()
	if workspace.CurrentCamera then
		workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(rescale)
	end

	ProximityPromptService.PromptTriggered:Connect(function(prompt: ProximityPrompt)
		local name = prompt:GetAttribute("Panel")
		if typeof(name) == "string" and panels[name] then
			open(name)
		end
	end)
	State:GetAttributeChangedSignal("Active"):Connect(function()
		if openName == "Match" then
			open("Match")
		end
	end)
	open("Group")
end

return Ui
