--[[
	Config (ModuleScript partagé)
	----------------------------------------------------------------
	TOUTES les constantes d'équilibrage du jeu sont regroupées ici.
	Pour rééquilibrer le jeu (prix, temps, probabilités...), on ne
	modifie QUE ce fichier : aucune valeur « magique » ailleurs.

	Ce module est lu par le serveur ET par le client (affichage).
	Le client ne fait jamais confiance à ces valeurs pour décider :
	c'est toujours le serveur qui calcule et valide.

	Les valeurs ci-dessous sont un premier jet ; elles seront
	ajustées en phase 9 (équilibrage).

	Les NOMS affichés (potions, ingrédients...) ne sont pas ici mais
	dans Strings.luau (français + anglais), avec l'id comme clé.
]]

local Config = {}

-- Version des données sauvegardées (à incrémenter si le format change)
Config.DataVersion = 1

----------------------------------------------------------------
-- Serveur
----------------------------------------------------------------
Config.Server = {
	MaxPlayers = 12, -- doit correspondre à la taille de serveur réglée sur le Creator Dashboard
	PlotCount = 12, -- une île-parcelle par joueur
}

----------------------------------------------------------------
-- Monnaie
----------------------------------------------------------------
Config.Currency = {
	StartingAmount = 100,
	MaxAmount = 1e12, -- plafond de sécurité contre les valeurs absurdes
}

----------------------------------------------------------------
-- Raretés (de la plus commune à la plus rare)
-- Weight : poids de tirage lors d'une récolte (plus grand = plus fréquent)
-- ValueMultiplier : multiplicateur appliqué au prix de base
----------------------------------------------------------------
Config.RarityOrder = { "Commun", "Rare", "Epique", "Legendaire", "Mythique" }

Config.Rarities = {
	Commun = { Color = Color3.fromRGB(200, 200, 200), Weight = 700, ValueMultiplier = 1 },
	Rare = { Color = Color3.fromRGB(80, 160, 255), Weight = 220, ValueMultiplier = 2.5 },
	Epique = { Color = Color3.fromRGB(170, 90, 255), Weight = 65, ValueMultiplier = 6 },
	Legendaire = { Color = Color3.fromRGB(255, 170, 40), Weight = 13, ValueMultiplier = 15 },
	Mythique = { Color = Color3.fromRGB(255, 70, 110), Weight = 2, ValueMultiplier = 40 },
}

----------------------------------------------------------------
-- Îles de ressources
----------------------------------------------------------------
Config.ResourceIslands = {
	BoisDesMurmures = {},
	FalaisesDuVent = {},
	GrottesDeGivre = {},
}

----------------------------------------------------------------
-- Ingrédients magiques
-- Island : île où on les récolte
-- BaseValue : valeur indicative (sert au calcul des prix de potions)
----------------------------------------------------------------
Config.Ingredients = {
	ChampignonLueur = { Rarity = "Commun", Island = "BoisDesMurmures", BaseValue = 2 },
	MousseAmbree = { Rarity = "Rare", Island = "BoisDesMurmures", BaseValue = 6 },
	FeuilleEternelle = { Rarity = "Epique", Island = "BoisDesMurmures", BaseValue = 18 },

	PlumeGrise = { Rarity = "Commun", Island = "FalaisesDuVent", BaseValue = 2 },
	PlumeLune = { Rarity = "Rare", Island = "FalaisesDuVent", BaseValue = 7 },
	PlumePhenix = { Rarity = "Legendaire", Island = "FalaisesDuVent", BaseValue = 60 },

	CristalBrume = { Rarity = "Commun", Island = "GrottesDeGivre", BaseValue = 3 },
	CristalGivre = { Rarity = "Epique", Island = "GrottesDeGivre", BaseValue = 20 },
	EclatEtoile = { Rarity = "Mythique", Island = "GrottesDeGivre", BaseValue = 200 },
}

----------------------------------------------------------------
-- Récolte
----------------------------------------------------------------
Config.Harvest = {
	MaxDistance = 12, -- distance max (studs) entre le joueur et le nœud de ressource
	Cooldown = 1.5, -- secondes minimum entre deux récoltes d'un même joueur
	NodeRespawnTime = 20, -- secondes avant qu'un nœud récolté réapparaisse
}

----------------------------------------------------------------
-- Potions (purement magiques : lumière, lévitation, givre...)
-- Ingredients : { [idIngrédient] = quantité }
-- CraftTime : secondes de fabrication dans un chaudron
-- BasePrice : prix de référence avant fluctuation du marché
----------------------------------------------------------------
Config.Potions = {
	PotionLueur = {
		Rarity = "Commun",
		Ingredients = { ChampignonLueur = 3 },
		CraftTime = 15,
		BasePrice = 12,
	},
	PhiltrePlume = {
		Rarity = "Rare",
		Ingredients = { PlumeGrise = 3, PlumeLune = 1 },
		CraftTime = 30,
		BasePrice = 40,
	},
	EssenceGivre = {
		Rarity = "Epique",
		Ingredients = { CristalBrume = 4, CristalGivre = 1 },
		CraftTime = 60,
		BasePrice = 120,
	},
	ElixirAurore = {
		Rarity = "Legendaire",
		Ingredients = { FeuilleEternelle = 2, PlumePhenix = 1, MousseAmbree = 3 },
		CraftTime = 180,
		BasePrice = 600,
	},
	ElixirEtoiles = {
		Rarity = "Mythique",
		Ingredients = { EclatEtoile = 1, CristalGivre = 2, PlumeLune = 2 },
		CraftTime = 420,
		BasePrice = 3000,
	},
}

----------------------------------------------------------------
-- Marché : PNJ marchands et prix fluctuants
-- PriceMultipliers : préférence du PNJ par rareté (1 = prix normal)
----------------------------------------------------------------
Config.Market = {
	UpdateInterval = 180, -- secondes entre deux changements de prix
	FluctuationMin = 0.75, -- prix minimum = 75 % du prix de base
	FluctuationMax = 1.35, -- prix maximum = 135 % du prix de base
	MaxSellDistance = 14, -- distance max (studs) entre le joueur et le PNJ pour vendre
	SellCooldown = 0.5,
	Merchants = {
		Herboriste = {
			PriceMultipliers = { Commun = 1.15, Rare = 1.05, Epique = 0.9, Legendaire = 0.85, Mythique = 0.8 },
		},
		Alchimiste = {
			PriceMultipliers = { Commun = 0.9, Rare = 1.1, Epique = 1.15, Legendaire = 1, Mythique = 0.95 },
		},
		Collectionneuse = {
			PriceMultipliers = { Commun = 0.7, Rare = 0.85, Epique = 1, Legendaire = 1.2, Mythique = 1.3 },
		},
	},
}

----------------------------------------------------------------
-- Inventaire et stockage
----------------------------------------------------------------
Config.Inventory = {
	MaxIngredientStack = 999, -- quantité max par type d'ingrédient
	ShelfCapacity = 6, -- étagère de la planque : potions VOLABLES (non protégées)
	CarryCapacity = 5, -- potions qu'un joueur peut transporter sur lui vers le marché
}

----------------------------------------------------------------
-- Améliorations de la planque (niveau 1 = de départ, gratuit)
----------------------------------------------------------------
Config.Upgrades = {
	Cauldrons = { -- nombre de chaudrons
		{ Value = 1, Cost = 0 },
		{ Value = 2, Cost = 500 },
		{ Value = 3, Cost = 2500 },
		{ Value = 4, Cost = 10000 },
	},
	Chest = { -- capacité du coffre PROTÉGÉ (potions)
		{ Value = 10, Cost = 0 },
		{ Value = 20, Cost = 800 },
		{ Value = 35, Cost = 4000 },
		{ Value = 60, Cost = 15000 },
	},
	Defense = { -- temps (s) qu'un voleur doit rester près de l'étagère pour voler
		{ Value = 2, Cost = 0 },
		{ Value = 3.5, Cost = 1500 },
		{ Value = 5, Cost = 6000 },
	},
}

----------------------------------------------------------------
-- Vol
----------------------------------------------------------------
Config.Theft = {
	MaxStealDistance = 8, -- distance max entre le voleur et l'étagère
	PlayerCooldown = 45, -- secondes entre deux vols d'un même voleur
	VictimProtection = 60, -- secondes pendant lesquelles une victime ne peut pas être revolée
	CarrierWalkSpeed = 10, -- vitesse du porteur (16 = normale)
	InterceptDistance = 10, -- distance à laquelle le propriétaire peut récupérer sa potion
	MaxCarryTime = 180, -- au-delà, la potion volée retourne au propriétaire
}

----------------------------------------------------------------
-- Garde royale
----------------------------------------------------------------
Config.Guard = {
	RaidIntervalMin = 300, -- secondes minimum entre deux descentes
	RaidIntervalMax = 600,
	WarningTime = 10, -- secondes d'alerte avant la descente
	RaidDuration = 25, -- durée de la descente
	CarriedLossFraction = 0.3, -- part de la marchandise transportée perdue si on est attrapé
}

----------------------------------------------------------------
-- Factions
----------------------------------------------------------------
Config.Factions = {
	CreateCost = 1000,
	MaxMembers = 20,
	NameMinLength = 3,
	NameMaxLength = 20,
	Ranks = { "Chef", "Officier", "Membre" }, -- du plus haut au plus bas
	BonusPerOnlineMember = 0.02, -- +2 % sur les ventes par membre connecté sur le même serveur
	MaxBonus = 0.1, -- bonus de groupe plafonné à +10 %
	LeaderboardSize = 50,
}

----------------------------------------------------------------
-- Sauvegarde
----------------------------------------------------------------
Config.Data = {
	PlayerStoreName = "MDB_Joueurs_v1",
	FactionStoreName = "MDB_Factions_v1",
	AutosaveInterval = 120, -- secondes
	MaxRetries = 5,
	RetryDelay = 2, -- secondes (doublé à chaque nouvel essai)
	SessionLockTimeout = 1800, -- secondes : un verrou plus vieux est considéré abandonné
}

----------------------------------------------------------------
-- Monétisation (IDs à remplir : 0 = pas encore créé)
----------------------------------------------------------------
Config.GamePasses = {
	BigChest = { Id = 0 },
	AutoSeller = { Id = 0 },
	FastCraft = { Id = 0 },
	PremiumFaction = { Id = 0 },
}

Config.DevProducts = {
	Boost15Min = { Id = 0, DurationSeconds = 900, SellMultiplier = 1.5 },
	RareIngredient = { Id = 0, Ingredient = "PlumeLune", Amount = 3 },
}

----------------------------------------------------------------
-- Coffres mystères (objets aléatoires), achetés en Écus gagnés en jeu
-- Politique Roblox : les probabilités sont TOUJOURS affichées avant
-- l'achat (calculées à partir des poids ci-dessous). Si un jour les
-- Écus deviennent achetables en Robux, il faudra en plus masquer les
-- coffres là où PolicyService:GetPolicyInfoForPlayerAsync() renvoie
-- ArePaidRandomItemsRestricted = true.
-- Rewards : { Ingredient = id, Amount = quantité, Weight = poids }
----------------------------------------------------------------
Config.MysteryChests = {
	CoffreBrumes = {
		Cost = 300,
		Rewards = {
			{ Ingredient = "MousseAmbree", Amount = 3, Weight = 50 },
			{ Ingredient = "PlumeLune", Amount = 3, Weight = 35 },
			{ Ingredient = "CristalGivre", Amount = 1, Weight = 12 },
			{ Ingredient = "PlumePhenix", Amount = 1, Weight = 3 },
		},
	},
	CoffreAurore = {
		Cost = 2500,
		Rewards = {
			{ Ingredient = "CristalGivre", Amount = 3, Weight = 50 },
			{ Ingredient = "FeuilleEternelle", Amount = 3, Weight = 35 },
			{ Ingredient = "PlumePhenix", Amount = 2, Weight = 13 },
			{ Ingredient = "EclatEtoile", Amount = 1, Weight = 2 },
		},
	},
	OpenCooldown = 2, -- secondes entre deux ouvertures
}

----------------------------------------------------------------
-- Anti-exploit : limites par défaut des RemoteEvents
----------------------------------------------------------------
Config.Network = {
	DefaultCooldown = 0.25, -- secondes minimum entre deux appels d'un même remote par un joueur
	MaxStringLength = 64, -- longueur max d'une chaîne envoyée par le client
}

return Config
