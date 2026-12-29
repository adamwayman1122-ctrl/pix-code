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

	-- קורה בין שתי נקודות
	local function beam(parent, name, a, b, t, color, extra)
		local p = part(parent, name, V(t, t, (b - a).Magnitude), CFrame.lookAt((a + b) / 2, b), color, extra)
		p.CastShadow = false
		return p
	end

	-- גדר רשת: עמודים, מוט עליון ופאנל שקוף עם חוטים. cf = מרכז תחתון, לאורך X
	local function mesh(parent, cf, width, height)
		local gray = rgb(172, 176, 184)
		part(parent, "MeshPanel", V(width, height, 0.15), cf * CFrame.new(0, height / 2, 0), gray, { Transparency = 0.86, CastShadow = false })
		for i = 1, 3 do
			part(parent, "MeshBar", V(width, 0.14, 0.2), cf * CFrame.new(0, height * i / 3, 0), gray, { CanCollide = false, CastShadow = false })
		end
		local n = math.max(1, math.floor(width / 8))
		for i = 0, n do
			part(parent, "MeshPost", V(0.3, height, 0.3), cf * CFrame.new(-width / 2 + width * i / n, height / 2, 0), gray, { CanCollide = false, CastShadow = false })
		end
	end

	local stadium = Instance.new("Model")
	stadium.Name = "Stadium"
	local noCollide = { CanCollide = false, CanQuery = false, CanTouch = false }

	-- קרקע וקיר היקפי
	local ground = make("Folder", { Name = "Ground" }, stadium)
	part(ground, "Base", V(820, 4, 760), CFrame.new(0, -2.2, 0), rgb(118, 121, 128), { Material = Enum.Material.Concrete })
	-- גבול העולם, בלתי נראה
	for _, w in { { 820, 2, 0, -379 }, { 820, 2, 0, 379 }, { 2, 760, 409, 0 }, { 2, 760, -409, 0 } } do
		part(ground, "Boundary", V(w[1], 80, w[2]), CFrame.new(w[3], 40, w[4]), rgb(58, 62, 72), { Transparency = 1, CanQuery = false })
	end

	-- מגרש
	local pitch = make("Folder", { Name = "Pitch" }, stadium)
	local stripes = 10
	local sw = (P.HalfX * 2 + 16) / stripes
	for i = 1, stripes do
		part(pitch, "Grass", V(sw, 0.4, P.HalfZ * 2 + 16), CFrame.new(-P.HalfX - 8 + sw * (i - 0.5), 0, 0),
			if i % 2 == 0 then rgb(38, 88, 48) else rgb(42, 96, 52), { Material = Enum.Material.Grass })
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

	-- גדר רשת סביב המגרש; בפינות נשאר מעבר
	for _, s in { -1, 1 } do
		mesh(pitch, CFrame.new(0, 0.2, s * (P.HalfZ + 10)), 200, 6)
		mesh(pitch, CFrame.new(s * (P.HalfX + 10), 0.2, 0) * CFrame.Angles(0, math.rad(90), 0), 130, 6)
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

		-- מדרגות: טריבונת עמידה מבטון
		for r = 1, S.Rows do
			local h = r * S.Rise
			part(model, "Step", V(W, h, S.Depth), origin * CFrame.new(0, h / 2, (r - 0.5) * S.Depth), rgb(150, 153, 160), { Material = Enum.Material.Concrete })
		end
		-- מעברים (רמפות) מחלקים את המושבים לגושים
		local aisles = if W > 100 then { -W / 4, 0, W / 4 } else { 0 }
		local aw = 8
		for _, x in aisles do
			make("WedgePart", {
				Name = "Aisle", Size = V(aw, H, D), Anchored = true, Transparency = 1, CastShadow = false,
				CFrame = origin * CFrame.new(x, H / 2, D / 2 - S.Depth),
			}, model)
		end
		-- מדרגות צהובות במעברים (רק למראה; הולכים על הרמפה השקופה)
		for _, x in aisles do
			for r = 1, S.Rows do
				for half = 0, 1 do
					part(model, "Stair", V(aw, 0.5, 2.1), origin * CFrame.new(x, (r - 1) * S.Rise + 1 + half - 0.2, (r - 1.5 + half / 2) * S.Depth + 1),
						if half == 0 then rgb(236, 208, 40) else rgb(225, 226, 230), { CanCollide = false, CastShadow = false })
				end
			end
		end
		-- מעקות עמידה, עם רווחים למעבר
		local edges = { -W / 2 }
		for _, x in aisles do
			table.insert(edges, x - aw / 2)
			table.insert(edges, x + aw / 2)
		end
		table.insert(edges, W / 2)
		local steel = rgb(112, 108, 114)
		for r = 2, S.Rows, 2 do
			for b = 1, #edges, 2 do
				local a, c = edges[b] + 1.5, edges[b + 1] - 1.5
				local n = math.max(1, math.floor((c - a + 3) / 13))
				local len = (c - a - (n - 1) * 3) / n
				for i = 1, n do
					local at = origin * CFrame.new(a + (i - 1) * (len + 3) + len / 2, r * S.Rise, (r - 1) * S.Depth + 0.4)
					part(model, "Rail", V(len, 0.35, 0.35), at * CFrame.new(0, 3, 0), steel, { CastShadow = false })
					for _, e in { -1, 1 } do
						part(model, "RailPost", V(0.35, 3, 0.35), at * CFrame.new(e * (len / 2 - 0.17), 1.5, 0), steel, { CastShadow = false })
					end
				end
			end
		end

		-- קיר אחורי עם שם
		local wall = part(model, "BackWall", V(W, 46, 2), origin * CFrame.new(0, 23, D + 1), rgb(74, 82, 102))
		part(model, "WallStripe", V(W, 1.5, 0.4), origin * CFrame.new(0, 31, D - 0.2), g.Secondary)
		local nameplate = part(model, "Nameplate", V(math.min(W - 6, 90), 11, 0.4), origin * CFrame.new(0, 38, D - 0.2), g.Primary)
		sign(nameplate, Enum.NormalId.Front, g.Name, g.Secondary)
		wall.CastShadow = false
		-- גג לבן על מסבכים
		local frame = rgb(240, 242, 246)
		part(model, "Roof", V(W, 0.6, 46), origin * CFrame.new(0, 51, D - 21), frame, { Transparency = 0.25, CastShadow = false })
		local zf, zb = D - 43, D - 1
		local function at(x, y, z)
			return (origin * CFrame.new(x, y, z)).Position
		end
		for _, z in { zf, D - 22 } do
			beam(model, "Truss", at(-W / 2, 50.4, z), at(W / 2, 50.4, z), 0.7, frame, noCollide)
			beam(model, "Truss", at(-W / 2, 45, z), at(W / 2, 45, z), 0.7, frame, noCollide)
			local n = math.floor(W / 9)
			for i = 0, n - 1 do
				local x0, x1 = -W / 2 + W * i / n, -W / 2 + W * (i + 1) / n
				local up = i % 2 == 0
				beam(model, "Truss", at(x0, if up then 45 else 50.4, z), at(x1, if up then 50.4 else 45, z), 0.45, frame, noCollide)
			end
		end
		local ribs = math.max(3, math.floor(W / 24))
		for i = 0, ribs do
			local x = -W / 2 + 0.5 + (W - 1) * i / ribs
			beam(model, "Truss", at(x, 45, zf), at(x, 45, zb), 0.6, frame, noCollide)
			for k = 0, 5 do
				local z0, z1 = zf + (zb - zf) * k / 6, zf + (zb - zf) * (k + 1) / 6
				local up = k % 2 == 0
				beam(model, "Truss", at(x, if up then 45 else 50.4, z0), at(x, if up then 50.4 else 45, z1), 0.4, frame, noCollide)
			end
		end
		for _, s in { -1, 1 } do
			part(model, "SideWall", V(0.8, 6, D), origin * CFrame.new(s * (W / 2 + 0.4), 3, D / 2), rgb(74, 82, 102))
			-- גדר רשת גבוהה בין הארגונים, מדורגת עם היציע
			for k = 0, 3 do
				mesh(model, origin * CFrame.new(s * (W / 2 + 0.4), 6 + k * 7, D * (k + 0.5) / 4) * CFrame.Angles(0, math.rad(90), 0), D / 4, 11)
				if k > 0 then
					part(model, "SideWall", V(0.8, 7 * k, D / 4), origin * CFrame.new(s * (W / 2 + 0.4), 6 + 3.5 * k, D * (k + 0.5) / 4), rgb(74, 82, 102))
				end
			end
		end

		-- שלטי בד על הגדר, בצבעי הארגון, קריאים משני הצדדים
		local span = math.min(W - 6, if W > 100 then 196 else 60)
		local nb = if W > 100 then 6 else 3
		for i = 1, nb do
			local flip = i % 2 == 0
			local cloth = part(model, "FenceBanner", V(span / nb - 1, 4.2, 0.12), origin * CFrame.new((i - 0.5 - nb / 2) * span / nb, 3.4, -20.3),
				if flip then g.Secondary else g.Primary, noCollide)
			cloth.Material = Enum.Material.Fabric
			for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
				sign(cloth, face, g.Banners[(i - 1) % #g.Banners + 1], if flip then g.Primary else g.Secondary)
			end
		end

		-- באנר ראשי מעל חזית הגג
		local banner = part(model, "HangingBanner", V(math.min(W - 10, 60), 7, 0.3), origin * CFrame.new(0, 55.2, D - 43), g.Secondary, noCollide)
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
			local base = V(sx * 200, 0, sz * 165)
			part(corners, "Tower", V(4, 80, 4), CFrame.new(base + V(0, 40, 0)), rgb(80, 85, 96), { Material = Enum.Material.Metal })
			local lamp = part(corners, "Floodlight", V(20, 10, 1.5), CFrame.lookAt(base + V(0, 82, 0), V(0, 0, 0)), rgb(255, 250, 235), { Material = Enum.Material.Neon })
			make("SpotLight", { Face = Enum.NormalId.Front, Range = 60, Angle = 100, Brightness = 3 }, lamp)
			-- קיר פינה עם שער כניסה
			local slate = rgb(74, 82, 102)
			part(corners, "CornerWall", V(27, 24, 2), CFrame.new(sx * 124, 12, sz * 152), slate)
			part(corners, "CornerWall", V(26, 24, 2), CFrame.new(sx * 175, 12, sz * 152), slate)
			part(corners, "CornerWall", V(2, 24, 77), CFrame.new(sx * 187, 12, sz * 114.5), slate)
			local lintel = part(corners, "GateSign", V(25, 8, 2.4), CFrame.new(sx * 149.7, 20, sz * 152), rgb(30, 34, 46))
			for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
				sign(lintel, face, "שער " .. ((sx + 1) + (sz + 1) / 2 + 1), rgb(255, 255, 255))
			end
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
	-- מחוץ לאצטדיון ------------------------------------------------------
	local city = make("Folder", { Name = "City" }, stadium)
	local asphalt, paint = rgb(62, 64, 70), rgb(235, 235, 235)
	local RX, RZ, road = 235, 205, 30
	for _, s in { -1, 1 } do
		part(city, "Road", V(RX * 2 + road, 0.2, road), CFrame.new(0, -0.1, s * RZ), asphalt, { Material = Enum.Material.Asphalt })
		part(city, "Road", V(road, 0.2, RZ * 2 - road), CFrame.new(s * RX, -0.1, 0), asphalt, { Material = Enum.Material.Asphalt })
		for i = -11, 11 do
			part(city, "RoadLine", V(8, 0.05, 0.6), CFrame.new(i * 20, 0.03, s * RZ), paint, noCollide)
		end
		for i = -9, 9 do
			part(city, "RoadLine", V(0.6, 0.05, 8), CFrame.new(s * RX, 0.03, i * 20), paint, noCollide)
		end
		for i = -4, 4 do
			for _, spot in { V(i * 52, 0, s * (RZ + 19)), V(s * (RX + 19), 0, i * 44) } do
				part(city, "LampPost", V(0.7, 18, 0.7), CFrame.new(spot + V(0, 9, 0)), rgb(50, 54, 64), { CastShadow = false })
				local bulb = part(city, "Lamp", V(2.4, 0.8, 2.4), CFrame.new(spot + V(0, 18, 0)), rgb(255, 236, 190), { Material = Enum.Material.Neon, CastShadow = false })
				make("PointLight", { Range = 34, Brightness = 0.8, Color = rgb(255, 226, 170) }, bulb)
			end
		end
	end
	-- בניינים
	local walls = { rgb(214, 205, 188), rgb(196, 188, 176), rgb(226, 220, 208), rgb(176, 160, 142), rgb(160, 166, 176) }
	local function building(x, z, yaw)
		local h = 34 + math.floor(rand() * 5) * 11
		local w = 40 + math.floor(rand() * 10)
		local cf = CFrame.new(x, 0, z) * CFrame.Angles(0, math.rad(yaw), 0)
		part(city, "Building", V(w, h, 34), cf * CFrame.new(0, h / 2, 0), walls[1 + math.floor(rand() * #walls)], { Material = Enum.Material.Concrete })
		for y = 16, h - 6, 11 do
			part(city, "Windows", V(w - 6, 4.5, 0.4), cf * CFrame.new(0, y, -17.1), rgb(72, 98, 124), { Material = Enum.Material.Glass, CastShadow = false })
			part(city, "Balcony", V(w * 0.4, 1, 4), cf * CFrame.new(0, y - 3, -19), rgb(230, 230, 230), { CastShadow = false })
		end
		local shop = part(city, "Shop", V(w - 4, 7, 0.4), cf * CFrame.new(0, 4, -17.1), rgb(44, 48, 60), { CastShadow = false })
		local names = { "פלאפל", "קיוסק", "פיצה", "קפה", "מאפייה", "גלידה" }
		local awning = part(city, "ShopSign", V(w - 4, 3, 2.5), cf * CFrame.new(0, 9.2, -18), Config.Palette[4 + math.floor(rand() * 9)])
		sign(awning, Enum.NormalId.Front, names[1 + math.floor(rand() * #names)], rgb(255, 255, 255))
		return shop
	end
	for i = -5, 5 do
		building(i * 58, -278, 180)
		if math.abs(i) > 1 then
			building(i * 58, 278, 0)
		end
	end
	for i = -3, 3 do
		building(315, i * 58, 90)
		building(-315, i * 58, -90)
	end
	-- כיכר מכות מול השער הדרומי: רחבה פתוחה, מכוניות ובובות אימון
	part(city, "Square", V(150, 0.3, 90), CFrame.new(0, -0.04, 274), rgb(150, 146, 140), { Material = Enum.Material.Cobblestone })
	local arch = part(city, "SquareSign", V(44, 6, 1), CFrame.new(0, 17, 234), rgb(30, 34, 46))
	for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
		sign(arch, face, "רחבת המכות", rgb(255, 208, 0))
	end
	for _, sx in { -1, 1 } do
		part(city, "SquarePole", V(1, 20, 1), CFrame.new(sx * 22, 10, 234), rgb(60, 64, 76))
		for i = 0, 2 do
			local car = CFrame.new(sx * 62, 0, 250 + i * 18)
			part(city, "Car", V(12, 2.6, 6), car * CFrame.new(0, 2.2, 0), Config.Palette[3 + i * 2 + (if sx > 0 then 1 else 0)])
			part(city, "CarTop", V(6.5, 2.2, 5.4), car * CFrame.new(0.4, 4.6, 0), rgb(40, 50, 64), { Material = Enum.Material.Glass })
			for _, wx in { -3.8, 3.8 } do
				part(city, "Wheels", V(2.2, 2.2, 6.4), car * CFrame.new(wx, 1.1, 0), rgb(24, 24, 26))
			end
		end
	end
	for i = 1, 4 do
		local cf = CFrame.new(-37.5 + i * 15, 0, 302)
		part(city, "DummyBase", V(3.4, 0.6, 3.4), cf * CFrame.new(0, 0.4, 0), rgb(50, 54, 64))
		local bag = part(city, "Dummy", V(2.2, 5, 2), cf * CFrame.new(0, 3.2, 0), rgb(186, 60, 50), { Material = Enum.Material.Fabric })
		bag:AddTag("UltrasDummy")
		part(city, "DummyHead", V(1.5, 1.5, 1.5), cf * CFrame.new(0, 6.5, 0), rgb(222, 184, 135), { Material = Enum.Material.Fabric })
	end
	make("SpawnLocation", {
		Name = "Entrance", Size = V(16, 0.4, 16), CFrame = CFrame.lookAt(V(149, 0.1, 178), V(149, 0.1, 0)), Anchored = true,
		Color = rgb(60, 160, 255), Neutral = true, Duration = 0, TopSurface = Enum.SurfaceType.Smooth,
	}, city)

	return stadium
end
