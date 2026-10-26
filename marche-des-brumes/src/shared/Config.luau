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
	Name = "Écus", -- nom affiché (provisoire)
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
	Commun = { DisplayName = "Commun", Color = Color3.fromRGB(200, 200, 200), Weight = 700, ValueMultiplier = 1 },
	Rare = { DisplayName = "Rare", Color = Color3.fromRGB(80, 160, 255), Weight = 220, ValueMultiplier = 2.5 },
	Epique = { DisplayName = "Épique", Color = Color3.fromRGB(170, 90, 255), Weight = 65, ValueMultiplier = 6 },
	Legendaire = { DisplayName = "Légendaire", Color = Color3.fromRGB(255, 170, 40), Weight = 13, ValueMultiplier = 15 },
	Mythique = { DisplayName = "Mythique", Color = Color3.fromRGB(255, 70, 110), Weight = 2, ValueMultiplier = 40 },
}

----------------------------------------------------------------
-- Îles de ressources
----------------------------------------------------------------
Config.ResourceIslands = {
	BoisDesMurmures = { DisplayName = "Bois des Murmures" },
	FalaisesDuVent = { DisplayName = "Falaises du Vent" },
	GrottesDeGivre = { DisplayName = "Grottes de Givre" },
}

----------------------------------------------------------------
-- Ingrédients magiques
-- Island : île où on les récolte
-- BaseValue : valeur indicative (sert au calcul des prix de potions)
----------------------------------------------------------------
Config.Ingredients = {
	ChampignonLueur = { DisplayName = "Champignon-lueur", Rarity = "Commun", Island = "BoisDesMurmures", BaseValue = 2 },
	MousseAmbree = { DisplayName = "Mousse ambrée", Rarity = "Rare", Island = "BoisDesMurmures", BaseValue = 6 },
	FeuilleEternelle = { DisplayName = "Feuille éternelle", Rarity = "Epique", Island = "BoisDesMurmures", BaseValue = 18 },

	PlumeGrise = { DisplayName = "Plume grise", Rarity = "Commun", Island = "FalaisesDuVent", BaseValue = 2 },
	PlumeLune = { DisplayName = "Plume de corbeau-lune", Rarity = "Rare", Island = "FalaisesDuVent", BaseValue = 7 },
	PlumePhenix = { DisplayName = "Plume de phénix", Rarity = "Legendaire", Island = "FalaisesDuVent", BaseValue = 60 },

	CristalBrume = { DisplayName = "Cristal de brume", Rarity = "Commun", Island = "GrottesDeGivre", BaseValue = 3 },
	CristalGivre = { DisplayName = "Cristal de givre", Rarity = "Epique", Island = "GrottesDeGivre", BaseValue = 20 },
	EclatEtoile = { DisplayName = "Éclat d'étoile", Rarity = "Mythique", Island = "GrottesDeGivre", BaseValue = 200 },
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
		DisplayName = "Potion de Lueur",
		Description = "Fait briller doucement celui qui la tient.",
		Rarity = "Commun",
		Ingredients = { ChampignonLueur = 3 },
		CraftTime = 15,
		BasePrice = 12,
	},
	PhiltrePlume = {
		DisplayName = "Philtre de Plume",
		Description = "Rend léger comme une plume pendant quelques instants.",
		Rarity = "Rare",
		Ingredients = { PlumeGrise = 3, PlumeLune = 1 },
		CraftTime = 30,
		BasePrice = 40,
	},
	EssenceGivre = {
		DisplayName = "Essence de Givre",
		Description = "Couvre les objets d'un fin givre étincelant.",
		Rarity = "Epique",
		Ingredients = { CristalBrume = 4, CristalGivre = 1 },
		CraftTime = 60,
		BasePrice = 120,
	},
	ElixirAurore = {
		DisplayName = "Élixir d'Aurore",
		Description = "Fait danser des aurores colorées dans le ciel.",
		Rarity = "Legendaire",
		Ingredients = { FeuilleEternelle = 2, PlumePhenix = 1, MousseAmbree = 3 },
		CraftTime = 180,
		BasePrice = 600,
	},
	ElixirEtoiles = {
		DisplayName = "Élixir des Étoiles",
		Description = "Une constellation miniature tourne autour de la fiole.",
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
			DisplayName = "Mère Sauge, l'herboriste",
			PriceMultipliers = { Commun = 1.15, Rare = 1.05, Epique = 0.9, Legendaire = 0.85, Mythique = 0.8 },
		},
		Alchimiste = {
			DisplayName = "Maître Corvin, l'alchimiste",
			PriceMultipliers = { Commun = 0.9, Rare = 1.1, Epique = 1.15, Legendaire = 1, Mythique = 0.95 },
		},
		Collectionneuse = {
			DisplayName = "Dame Opale, la collectionneuse",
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
	BigChest = { Id = 0, DisplayName = "Coffre agrandi" },
	AutoSeller = { Id = 0, DisplayName = "Vendeur automatique" },
	FastCraft = { Id = 0, DisplayName = "Fabrication x2" },
	PremiumFaction = { Id = 0, DisplayName = "Faction premium" },
}

Config.DevProducts = {
	Boost15Min = { Id = 0, DisplayName = "Boost de vente (15 min)", DurationSeconds = 900, SellMultiplier = 1.5 },
	RareIngredient = { Id = 0, DisplayName = "Ingrédient rare", Ingredient = "PlumeLune", Amount = 3 },
}

----------------------------------------------------------------
-- Anti-exploit : limites par défaut des RemoteEvents
----------------------------------------------------------------
Config.Network = {
	DefaultCooldown = 0.25, -- secondes minimum entre deux appels d'un même remote par un joueur
	MaxStringLength = 64, -- longueur max d'une chaîne envoyée par le client
}

return Config
