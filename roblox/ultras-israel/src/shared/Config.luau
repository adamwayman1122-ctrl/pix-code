-- כל מה שקל לשנות נמצא כאן: שמות, צבעים, שירים, באנרים וסאונדים.
local rgb = Color3.fromRGB

local Config = {}

-- מידות המגרש והיציעים. אחרי שינוי כאן צריך לבנות את המפה מחדש (ראה README).
Config.Pitch = { HalfX = 100, HalfZ = 65, GoalHalfWidth = 12, GoalHeight = 9 }
Config.Stand = { Rows = 14, Rise = 2, Depth = 4 }

-- X, Z = אמצע הקו הקדמי של היציע. Yaw = לאן היציע פונה. Width = רוחב.
Config.Groups = {
	{
		Id = "Monkeys", Name = "הקופים הירוקים", Side = "יציע צפוני",
		Primary = rgb(0, 140, 62), Secondary = rgb(255, 255, 255),
		X = 0, Z = -95, Yaw = 180, Width = 220,
		Banners = { "הקופים הירוקים", "ירוק זה הלב", "הכרמל כולו שר" },
		Chants = {
			{ Name = "ירוק עולה", Lines = { "ירוק עולה, היציע רועד", "מהים ועד הכרמל הקול לא יורד", "יד ביד עד הדקה האחרונה", "ירוק ולבן, זאת האמונה!" } },
			{ Name = "כל הג'ונגל", Lines = { "כל הג'ונגל קם לשיר", "את כל העיר אנחנו נעיר", "תופים למעלה, צעיף באוויר", "ירוקים, תנו קול אדיר!" } },
		},
	},
	{
		Id = "South", Name = "אולטראס סאות'", Side = "יציע דרומי",
		Primary = rgb(214, 28, 36), Secondary = rgb(255, 255, 255),
		X = 0, Z = 95, Yaw = 0, Width = 220,
		Banners = { "אולטראס סאות'", "הדרום לא נרדם", "אש מהמדבר" },
		Chants = {
			{ Name = "רוח דרומית", Lines = { "רוח דרומית נושבת חזק", "אדום ולבן עד השחק", "מהמדבר באנו לשיר", "הדרום מדליק את העיר!" } },
			{ Name = "לב מדבר", Lines = { "לב של מדבר, קול של סופה", "כל היציע שר בתנופה", "גם בחום וגם בגשם", "הדרום ממשיך לנשום!" } },
		},
	},
	{
		Id = "Beitar", Name = "בית\"ר", Side = "יציע מזרחי ימין",
		Primary = rgb(24, 24, 26), Secondary = rgb(255, 208, 0),
		X = 130, Z = -39, Yaw = 90, Width = 74,
		Banners = { "בית\"ר", "צהוב שחור לנצח", "מהבירה באהבה" },
		Chants = {
			{ Name = "עיר על ההר", Lines = { "עיר על ההר, צהוב בעיניים", "את השיר שלנו שומעים בשמיים", "שחור וצהוב, תרימו ידיים", "ונשיר עד אור הבוקר!" } },
			{ Name = "המנורה דולקת", Lines = { "האור דולק, היציע בוער", "מי שבא לכאן נשאר", "צעיף ביד וקול שלא נגמר", "צהוב שחור, היום ומחר!" } },
		},
	},
	{
		Id = "Hapoel", Name = "אולטראס הפועל", Side = "יציע מזרחי שמאל",
		Primary = rgb(200, 16, 30), Secondary = rgb(24, 24, 26),
		X = 130, Z = 39, Yaw = 90, Width = 74,
		Banners = { "אולטראס הפועל", "אדומים בנשמה", "שרים ביחד" },
		Chants = {
			{ Name = "אדום בנשמה", Lines = { "אדום בנשמה, אדום ברחוב", "איתך אנחנו גם כשלא טוב", "עוד שיר אחד ועוד אחד", "אף פעם לא נשאיר אותך לבד!" } },
			{ Name = "תוף אדום", Lines = { "תוף אדום נותן את הקצב", "כל היציע קופץ במרץ", "יד על כתף ושיר בגרון", "הפועל עד השיר האחרון!" } },
		},
	},
	{
		Id = "Fanatics", Name = "מכבי פאנטיקס", Side = "יציע מערבי ימין",
		Primary = rgb(255, 214, 0), Secondary = rgb(0, 58, 170),
		X = -130, Z = 39, Yaw = -90, Width = 74,
		Banners = { "מכבי פאנטיקס", "צהוב כחול", "העיר שלנו שרה" },
		Chants = {
			{ Name = "צהוב כחול", Lines = { "צהוב כחול ממלא את האוויר", "מול הים אנחנו נשיר", "גל אחרי גל, בלי להפסיק", "מכבי, היציע מדליק!" } },
			{ Name = "לילה בעיר", Lines = { "לילה בעיר והאור לא כבה", "כל השכונה לאצטדיון באה", "דגל למעלה, תוף ברקע", "פאנטיקס לא זזים לרגע!" } },
		},
	},
	{
		Id = "Netanya", Name = "מכבי נתניה", Side = "יציע מערבי שמאל",
		Primary = rgb(255, 196, 0), Secondary = rgb(24, 24, 26),
		X = -130, Z = -39, Yaw = -90, Width = 74,
		Banners = { "מכבי נתניה", "היהלום שלנו", "עיר, ים ואהבה" },
		Chants = {
			{ Name = "היהלום נוצץ", Lines = { "היהלום נוצץ על קו החוף", "השיר שלנו בלי סוף", "צהוב על הלב, שחור בצעיף", "נתניה, היציע מטריף!" } },
			{ Name = "גלים", Lines = { "גלים עולים, גלים יורדים", "אנחנו תמיד פה עומדים", "רוח מהים ודגל ביד", "נתניה, איתך לעד!" } },
		},
	},
}

Config.GroupById = {}
for _, group in Config.Groups do
	Config.GroupById[group.Id] = group
end

Config.Gear = {
	{ Id = "BigFlag", Name = "דגל ענק", Icon = "🚩", Hint = "לחיצה: לנופף" },
	{ Id = "SmallFlag", Name = "דגל יד", Icon = "🏁", Hint = "לחיצה: לנופף" },
	{ Id = "Flare", Name = "אבוקה", Icon = "🔥", Hint = "לחיצה: להדליק / לכבות" },
	{ Id = "Smoke", Name = "רימון עשן", Icon = "💨", Hint = "לחיצה: לזרוק" },
	{ Id = "Drum", Name = "תוף", Icon = "🥁", Hint = "לחיצה: מכה בתוף" },
	{ Id = "Scarf", Name = "צעיף מתוח", Icon = "🧣", Hint = "מחזיקים מעל הראש", Text = true },
	{ Id = "DoubleBanner", Name = "באנר שני מקלות", Icon = "🪧", Hint = "מחזיקים מעל הראש", Text = true },
	{ Id = "Manuela", Name = "מנואלה", Icon = "📯", Hint = "לחיצה: לסובב את הידית" },
	{ Id = "Megaphone", Name = "מגפון", Icon = "📢", Hint = "לחיצה: לצעוק סיסמה" },
	{ Id = "Confetti", Name = "תותח קונפטי", Icon = "🎉", Hint = "לחיצה: לירות" },
}

Config.Outfits = {
	{ Id = "Jersey", Name = "חולצת פסים", Icon = "👕" },
	{ Id = "Tee", Name = "חולצה חלקה", Icon = "🎽" },
	{ Id = "Hoodie", Name = "קפוצ'ון", Icon = "🧥" },
	{ Id = "Pants", Name = "מכנסיים", Icon = "👖" },
	{ Id = "NeckScarf", Name = "צעיף צוואר", Icon = "🧣" },
	{ Id = "Cap", Name = "כובע מצחייה", Icon = "🧢" },
	{ Id = "Bucket", Name = "כובע טמבל", Icon = "👒" },
	{ Id = "Beanie", Name = "כובע צמר", Icon = "🎩" },
}

Config.Poses = {
	{ Id = "Clap", Name = "מחיאות כפיים", Icon = "👏" },
	{ Id = "Up", Name = "ידיים למעלה", Icon = "🙌" },
	{ Id = "Jump", Name = "קפיצות", Icon = "🦘" },
	{ Id = "Sway", Name = "מצד לצד", Icon = "🌊" },
}

Config.Patterns = {
	{ Id = "Stripes", Name = "פסים" },
	{ Id = "Checker", Name = "שחמט" },
	{ Id = "Diamond", Name = "יהלום" },
	{ Id = "Rays", Name = "קרניים" },
	{ Id = "Waves", Name = "גלים" },
	{ Id = "Heart", Name = "לב" },
}

Config.Palette = {
	rgb(255, 255, 255), rgb(24, 24, 26), rgb(130, 135, 145), rgb(214, 28, 36),
	rgb(255, 110, 0), rgb(255, 208, 0), rgb(130, 220, 40), rgb(0, 140, 62),
	rgb(0, 200, 200), rgb(60, 160, 255), rgb(0, 58, 170), rgb(120, 60, 220),
	rgb(255, 80, 180), rgb(120, 70, 35),
}

Config.LineSeconds = 4 -- כמה זמן כל שורה בשיר מוצגת
Config.TifoSeconds = 40
Config.TifoVoteSeconds = 25
Config.TifoShare = 0.3 -- איזה חלק מהיציע צריך להצטרף לתפאורה
Config.FlareSeconds = 75
Config.SmokeSeconds = 22
Config.MaxSmokes = 20
Config.Fight = { Damage = 10, Range = 6.5, Cooldown = 0.45, DownSeconds = 3, SafeSeconds = 6 }
Config.MatchMinutes = { 2, 4, 8 }
Config.BotsPerTeam = 5

-- סאונדים שמגיעים עם רובלוקס. אפשר להחליף ל-"rbxassetid://מספר" של סאונד שלך.
-- להוספת שירה לשיר: הוסף לו למעלה SoundId = "rbxassetid://מספר".
Config.Sounds = {
	Drum = "rbxasset://sounds/bass.wav",
	Siren = "rbxasset://sounds/electronicpingshort.wav",
	Pop = "rbxasset://sounds/Rocket shot.wav",
	Fuse = "rbxasset://sounds/Rocket whoosh 01.wav",
	Punch = "rbxasset://sounds/hit.wav",
	Kick = "rbxasset://sounds/Kerplunk.wav",
	Whistle = "rbxasset://sounds/victory.wav",
}

return Config
