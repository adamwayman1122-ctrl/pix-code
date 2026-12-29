-- בונה את מפת האצטדיון. רץ בזמן הבנייה (lune), והתוצאה נשמרת בקובץ המשחק
-- כדי שאפשר יהיה לראות ולערוך אותה ב-Roblox Studio.
return function(roblox: any, Config: any, Patterns: any)
	local Instance, Vector3, CFrame, Color3, Enum, UDim2 =
		roblox.Instance, roblox.Vector3, roblox.CFrame, roblox.Color3, roblox.Enum, roblox.UDim2
	local rgb = Color3.fromRGB
	local P, S = Config.Pitch, Config.Stand
	local V = Vector3.new

	local function make(class, props, parent)
		local inst = Instance.new(class)
		for k, v in props do
			inst[k] = v
		end
		inst.Parent = parent
		return inst
	end

	local function part(parent, name, size, cf, color, extra)
		local p = make("Part", {
			Name = name, Size = size, CFrame = cf, Color = color, Anchored = true,
			Material = Enum.Material.SmoothPlastic,
			TopSurface = Enum.SurfaceType.Smooth, BottomSurface = Enum.SurfaceType.Smooth,
		}, parent)
		for k, v in extra or {} do
			p[k] = v
		end
		return p
	end

	local function sign(target, face, text, color, back)
		local gui = make("SurfaceGui", {
			Name = "Sign", Face = face, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud,
			PixelsPerStud = 20, LightInfluence = 0.2,
		}, target)
		return make("TextLabel", {
			Name = "Label", Size = UDim2.fromScale(1, 1), BackgroundTransparency = if back then 0 else 1,
			BackgroundColor3 = back or Color3.new(), Text = text, TextColor3 = color,
			TextScaled = true, Font = Enum.Font.GothamBlack,
		}, gui)
	end

	local stadium = Instance.new("Model")
	stadium.Name = "Stadium"
	local noCollide = { CanCollide = false, CanQuery = false, CanTouch = false }

	-- קרקע וקיר היקפי
	local ground = make("Folder", { Name = "Ground" }, stadium)
	part(ground, "Base", V(480, 4, 420), CFrame.new(0, -2.2, 0), rgb(92, 95, 102), { Material = Enum.Material.Concrete })
	for _, w in { { 480, 2, 0, -209 }, { 480, 2, 0, 209 }, { 2, 420, 239, 0 }, { 2, 420, -239, 0 } } do
		part(ground, "OuterWall", V(w[1], 26, w[2]), CFrame.new(w[3], 12.8, w[4]), rgb(58, 62, 72), { Material = Enum.Material.Concrete })
	end

	-- מגרש
	local pitch = make("Folder", { Name = "Pitch" }, stadium)
	local stripes = 10
	local sw = (P.HalfX * 2 + 16) / stripes
	for i = 1, stripes do
		part(pitch, "Grass", V(sw, 0.4, P.HalfZ * 2 + 16), CFrame.new(-P.HalfX - 8 + sw * (i - 0.5), 0, 0),
			if i % 2 == 0 then rgb(48, 128, 52) else rgb(58, 146, 60), { Material = Enum.Material.Grass })
	end
	local white = rgb(245, 245, 245)
	local function line(x, z, sx, sz, cf)
		part(pitch, "Line", V(sx, 0.06, sz), cf or CFrame.new(x, 0.23, z), white, noCollide)
	end
	for _, s in { -1, 1 } do
		line(0, s * P.HalfZ, P.HalfX * 2, 0.6)
		line(s * P.HalfX, 0, 0.6, P.HalfZ * 2)
		line(s * (P.HalfX - 30), 0, 0.6, 72)
		line(s * (P.HalfX - 15), -36, 30, 0.6)
		line(s * (P.HalfX - 15), 36, 30, 0.6)
		line(s * (P.HalfX - 10), 0, 0.6, 38)
		line(s * (P.HalfX - 5), -19, 10, 0.6)
		line(s * (P.HalfX - 5), 19, 10, 0.6)
		line(s * (P.HalfX - 21), 0, 1, 1)
		-- שערים
		local gx, gw, gh = s * P.HalfX, P.GoalHalfWidth, P.GoalHeight
		for _, zs in { -1, 1 } do
			part(pitch, "Post", V(0.6, gh, 0.6), CFrame.new(gx, gh / 2, zs * gw), white)
			part(pitch, "Net", V(6, gh, 0.2), CFrame.new(gx + s * 3, gh / 2, zs * gw), white, { Transparency = 0.7 })
		end
		part(pitch, "Bar", V(0.6, 0.6, gw * 2 + 0.6), CFrame.new(gx, gh, 0), white)
		part(pitch, "Net", V(0.2, gh, gw * 2), CFrame.new(gx + s * 6, gh / 2, 0), white, { Transparency = 0.7 })
		part(pitch, "Net", V(6, 0.2, gw * 2), CFrame.new(gx + s * 3, gh, 0), white, { Transparency = 0.7 })
	end
	line(0, 0, 0.6, P.HalfZ * 2)
	for i = 0, 35 do
		local a = i / 36 * math.pi * 2
		line(0, 0, 0.6, 3.2, CFrame.new(math.cos(a) * 18, 0.23, math.sin(a) * 18) * CFrame.Angles(0, -a, 0))
	end

	-- שלטים סביב המגרש, עם פתחים בפינות
	local adColors = {}
	for _, g in Config.Groups do
		table.insert(adColors, g)
	end
	for _, s in { -1, 1 } do
		for i = 1, 4 do
			local g = adColors[(i + (if s == 1 then 2 else 0)) % #adColors + 1]
			local ad = part(pitch, "AdBoard", V(46, 3, 0.6), CFrame.new(-72 + (i - 1) * 48, 1.7, s * (P.HalfZ + 9)), g.Primary)
			sign(ad, if s == 1 then Enum.NormalId.Front else Enum.NormalId.Back, "אולטראס ישראל", g.Secondary)
		end
		for _, z in { -45, 45 } do
			part(pitch, "AdBoard", V(0.6, 3, 40), CFrame.new(s * (P.HalfX + 9), 1.7, z), rgb(30, 34, 46))
		end
	end

	-- יציעים
	local sections = make("Folder", { Name = "Sections" }, stadium)
	local rng = 7
	local function rand()
		rng = (rng * 16807) % 2147483647
		return rng / 2147483647
	end
	local skins = { rgb(255, 219, 172), rgb(224, 172, 105), rgb(198, 134, 66), rgb(141, 85, 36) }

	for _, g in Config.Groups do
		local model = make("Model", { Name = g.Id }, sections)
		local origin = CFrame.new(g.X, 0, g.Z) * CFrame.Angles(0, math.rad(g.Yaw), 0) -- קדימה = -Z = לכיוון המגרש
		local W, H, D = g.Width, S.Rows * S.Rise, S.Rows * S.Depth
		part(model, "Origin", V(1, 1, 1), origin, g.Primary, { Transparency = 1, CanCollide = false, CanQuery = false })
		model:SetAttribute("Points", 0)
		model:SetAttribute("BannerText", g.Banners[1])

		-- מדרגות: פס בטון ועליו שורת מושבים בצבע
		for r = 1, S.Rows do
			local h = r * S.Rise
			part(model, "Step", V(W, h, S.Depth), origin * CFrame.new(0, h / 2, (r - 0.5) * S.Depth), rgb(150, 153, 160), { Material = Enum.Material.Concrete })
		end
		-- מעברים (רמפות) מחלקים את המושבים לגושים
		local aisles = if W > 100 then { -W / 4, 0, W / 4 } else { 0 }
		local aw = 8
		for _, x in aisles do
			make("WedgePart", {
				Name = "Aisle", Size = V(aw, H, D), Anchored = true, Color = rgb(205, 208, 214), Material = Enum.Material.Concrete,
				CFrame = origin * CFrame.new(x, H / 2, D / 2 - S.Depth),
			}, model)
		end
		local edges = { -W / 2 }
		for _, x in aisles do
			table.insert(edges, x - aw / 2)
			table.insert(edges, x + aw / 2)
		end
		table.insert(edges, W / 2)
		for r = 1, S.Rows do
			for b = 1, #edges, 2 do
				local a, c = edges[b] + 0.4, edges[b + 1] - 0.4
				local color = if Patterns.cell("Diamond", b, r, #edges, S.Rows) or r % 4 ~= 0 then g.Primary else g.Secondary
				part(model, "Seats", V(c - a, 0.9, 1), origin * CFrame.new((a + c) / 2, r * S.Rise + 0.45, r * S.Depth - 0.6), color, { CanCollide = false })
			end
		end

		-- קיר אחורי עם שם
		local wall = part(model, "BackWall", V(W, 46, 2), origin * CFrame.new(0, 23, D + 1), g.Primary)
		part(model, "WallStripe", V(W, 1.5, 0.4), origin * CFrame.new(0, 31, D - 0.2), g.Secondary)
		local nameplate = part(model, "Nameplate", V(math.min(W - 6, 90), 11, 0.4), origin * CFrame.new(0, 38, D - 0.2), g.Primary)
		sign(nameplate, Enum.NormalId.Front, g.Name, g.Secondary)
		wall.CastShadow = false
		-- גג
		part(model, "Roof", V(W, 1.2, 40), origin * CFrame.new(0, 46.6, D - 18), rgb(70, 75, 86), { Material = Enum.Material.Metal })
		part(model, "RoofEdge", V(W, 2.4, 1), origin * CFrame.new(0, 46.6, D - 38.5), g.Secondary)
		for _, s in { -1, 1 } do
			-- גדר צד גבוהה בין הארגונים
			part(model, "SideFence", V(0.6, 12, D + 8), origin * CFrame.new(s * (W / 2 + 0.3), 24, D / 2 - 4), rgb(40, 44, 54), { Transparency = 0.45 })
			part(model, "SideWall", V(0.8, 18, D), origin * CFrame.new(s * (W / 2 + 0.3), 9, D / 2), rgb(40, 44, 54))
		end

		-- באנר ראשי מעל חזית הגג
		local banner = part(model, "HangingBanner", V(math.min(W - 10, 60), 7, 0.3), origin * CFrame.new(0, 51.4, D - 38.5), g.Secondary, noCollide)
		sign(banner, Enum.NormalId.Front, g.Banners[1], g.Primary)

		-- במת מוביל העידוד ועמדות
		local walk = -9
		part(model, "CapoStage", V(8, 3, 6), origin * CFrame.new(0, 1.5, walk), rgb(45, 48, 58), { Material = Enum.Material.DiamondPlate })
		part(model, "CapoStep", V(8, 1.5, 3), origin * CFrame.new(0, 0.75, walk + 4.5), rgb(60, 64, 76))
		part(model, "CapoRail", V(8, 0.3, 0.3), origin * CFrame.new(0, 6, walk - 2.8), g.Secondary)
		for _, k in {
			{ "Outfit", "בגדים", -28 }, { "Gear", "ציוד", -17 }, { "Tifo", "תפאורה", 17 }, { "Chant", "שירים", 28 },
		} do
			local at = origin * CFrame.new(k[3], 0, walk + 1)
			local counter = part(model, "Counter", V(7, 3, 2.5), at * CFrame.new(0, 1.5, 0), g.Primary)
			part(model, "CounterTop", V(7.6, 0.4, 3), at * CFrame.new(0, 3.2, 0), g.Secondary)
			for _, s in { -1, 1 } do
				part(model, "Pole", V(0.4, 9, 0.4), at * CFrame.new(s * 3.3, 4.5, 1), rgb(60, 64, 76))
			end
			local top = part(model, "Awning", V(8, 1.8, 3.4), at * CFrame.new(0, 9.4, 0), g.Primary)
			sign(top, Enum.NormalId.Back, k[2], g.Secondary)
			sign(top, Enum.NormalId.Front, k[2], g.Secondary)
			local prompt = make("ProximityPrompt", {
				ActionText = "פתח", ObjectText = k[2], HoldDuration = 0, MaxActivationDistance = 12, RequiresLineOfSight = false,
			}, counter)
			prompt:SetAttribute("Panel", k[1])
		end

		-- קהל
		local crowd = make("Folder", { Name = "Crowd" }, model)
		local count = math.floor(W * 0.95)
		local used = {}
		for _ = 1, count do
			local x = math.floor((rand() - 0.5) * (W - 6) / 3) * 3
			local r = 5 + math.floor(rand() * (S.Rows - 4))
			local blocked = used[x .. ":" .. r]
			for _, ax in aisles do
				blocked = blocked or math.abs(x - ax) < aw / 2 + 1.5
			end
			if not blocked then
				used[x .. ":" .. r] = true
				local cf = origin * CFrame.new(x, r * S.Rise + 2, (r - 0.55) * S.Depth)
				part(crowd, "Body", V(2, 4, 1.1), cf, if rand() < 0.7 then g.Primary else g.Secondary, noCollide).CastShadow = false
				local head = part(crowd, "Head", V(1.2, 1.2, 1.2), cf * CFrame.new(0, 2.6, 0), skins[1 + math.floor(rand() * 4)], noCollide)
				head.CastShadow = false
			end
		end
	end

	-- פינות: מגדלי תאורה, לוחות תוצאה, רחבת כניסה
	local corners = make("Folder", { Name = "Corners" }, stadium)
	for _, sx in { -1, 1 } do
		for _, sz in { -1, 1 } do
			local base = V(sx * 165, 0, sz * 128)
			part(corners, "Tower", V(4, 70, 4), CFrame.new(base + V(0, 35, 0)), rgb(80, 85, 96), { Material = Enum.Material.Metal })
			local lamp = part(corners, "Floodlight", V(20, 10, 1.5), CFrame.lookAt(base + V(0, 72, 0), V(0, 0, 0)), rgb(255, 250, 235), { Material = Enum.Material.Neon })
			make("SpotLight", { Face = Enum.NormalId.Front, Range = 60, Angle = 100, Brightness = 3 }, lamp)
			-- לוח מופנה למרכז
			if sx == sz then
				local pos = V(sx * 142, 30, sz * 106)
				local board = part(corners, "Scoreboard", V(38, 18, 1.5), CFrame.lookAt(pos, V(0, 22, 0)), rgb(14, 16, 24))
				part(corners, "BoardLeg", V(3, 22, 3), CFrame.new(pos.X, 10.5, pos.Z), rgb(60, 64, 76))
				local label = sign(board, Enum.NormalId.Front, "אולטראס ישראל", rgb(255, 255, 255))
				label.Size = UDim2.fromScale(1, 0.4)
				local ranks = make("TextLabel", {
					Name = "Ranks", Size = UDim2.fromScale(0.94, 0.56), Position = UDim2.fromScale(0.03, 0.42), BackgroundTransparency = 1,
					Text = "", TextColor3 = rgb(255, 208, 0), TextScaled = true, Font = Enum.Font.GothamBold,
				}, label.Parent)
				ranks.LayoutOrder = 1
			end
		end
	end
	part(corners, "Plaza", V(44, 0.4, 44), CFrame.new(140, 0, -108), rgb(120, 125, 138), { Material = Enum.Material.Cobblestone })
	make("SpawnLocation", {
		Name = "Entrance", Size = V(16, 0.6, 16), CFrame = CFrame.lookAt(V(136, 0.4, -100), V(0, 0.4, 0)), Anchored = true,
		Color = rgb(60, 160, 255), Neutral = true, Duration = 0, TopSurface = Enum.SurfaceType.Smooth,
	}, corners)

	return stadium
end
