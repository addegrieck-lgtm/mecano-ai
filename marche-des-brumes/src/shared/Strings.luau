--[[
	Strings (ModuleScript partagé)
	----------------------------------------------------------------
	Tous les textes visibles par les joueurs, en français et en anglais.
	Aucun texte affiché ne doit être écrit « en dur » ailleurs : on
	utilise une clé, traduite par Locale.T().

	Conventions de clés (les ids viennent de Config) :
	  Rarity.<id>            Ingredient.<id>        Island.<id>
	  Potion.<id>.Name       Potion.<id>.Desc       Merchant.<id>
	  GamePass.<id>          DevProduct.<id>        Chest.<id>
	Paramètres : {nom} est remplacé par la valeur fournie.
]]

local Strings = {}

Strings.fr = {
	-- Général
	["Currency.Name"] = "Écus",
	["Notify.Welcome"] = "Bienvenue au Marché des Brumes, {name} !",

	-- Raretés
	["Rarity.Commun"] = "Commun",
	["Rarity.Rare"] = "Rare",
	["Rarity.Epique"] = "Épique",
	["Rarity.Legendaire"] = "Légendaire",
	["Rarity.Mythique"] = "Mythique",

	-- Îles
	["Island.BoisDesMurmures"] = "Bois des Murmures",
	["Island.FalaisesDuVent"] = "Falaises du Vent",
	["Island.GrottesDeGivre"] = "Grottes de Givre",

	-- Ingrédients
	["Ingredient.ChampignonLueur"] = "Champignon-lueur",
	["Ingredient.MousseAmbree"] = "Mousse ambrée",
	["Ingredient.FeuilleEternelle"] = "Feuille éternelle",
	["Ingredient.PlumeGrise"] = "Plume grise",
	["Ingredient.PlumeLune"] = "Plume de corbeau-lune",
	["Ingredient.PlumePhenix"] = "Plume de phénix",
	["Ingredient.CristalBrume"] = "Cristal de brume",
	["Ingredient.CristalGivre"] = "Cristal de givre",
	["Ingredient.EclatEtoile"] = "Éclat d'étoile",

	-- Potions (purement magiques)
	["Potion.PotionLueur.Name"] = "Potion de Lueur",
	["Potion.PotionLueur.Desc"] = "Fait briller doucement celui qui la tient.",
	["Potion.PhiltrePlume.Name"] = "Philtre de Plume",
	["Potion.PhiltrePlume.Desc"] = "Rend léger comme une plume pendant quelques instants.",
	["Potion.EssenceGivre.Name"] = "Essence de Givre",
	["Potion.EssenceGivre.Desc"] = "Couvre les objets d'un fin givre étincelant.",
	["Potion.ElixirAurore.Name"] = "Élixir d'Aurore",
	["Potion.ElixirAurore.Desc"] = "Fait danser des aurores colorées dans le ciel.",
	["Potion.ElixirEtoiles.Name"] = "Élixir des Étoiles",
	["Potion.ElixirEtoiles.Desc"] = "Une constellation miniature tourne autour de la fiole.",

	-- Marchands
	["Merchant.Herboriste"] = "Mère Sauge, l'herboriste",
	["Merchant.Alchimiste"] = "Maître Corvin, l'alchimiste",
	["Merchant.Collectionneuse"] = "Dame Opale, la collectionneuse",

	-- Coffres mystères
	["Chest.CoffreBrumes"] = "Coffre des Brumes",
	["Chest.CoffreAurore"] = "Coffre de l'Aurore",
	["Chest.Odds"] = "Probabilités",

	-- Monétisation
	["GamePass.BigChest"] = "Coffre agrandi",
	["GamePass.AutoSeller"] = "Vendeur automatique",
	["GamePass.FastCraft"] = "Fabrication x2",
	["GamePass.PremiumFaction"] = "Faction premium",
	["DevProduct.Boost15Min"] = "Boost de vente (15 min)",
	["DevProduct.RareIngredient"] = "Ingrédient rare",
}

Strings.en = {
	-- General
	["Currency.Name"] = "Écus",
	["Notify.Welcome"] = "Welcome to the Misty Market, {name}!",

	-- Rarities
	["Rarity.Commun"] = "Common",
	["Rarity.Rare"] = "Rare",
	["Rarity.Epique"] = "Epic",
	["Rarity.Legendaire"] = "Legendary",
	["Rarity.Mythique"] = "Mythic",

	-- Islands
	["Island.BoisDesMurmures"] = "Whispering Woods",
	["Island.FalaisesDuVent"] = "Windy Cliffs",
	["Island.GrottesDeGivre"] = "Frost Caves",

	-- Ingredients
	["Ingredient.ChampignonLueur"] = "Glowcap",
	["Ingredient.MousseAmbree"] = "Amber Moss",
	["Ingredient.FeuilleEternelle"] = "Everleaf",
	["Ingredient.PlumeGrise"] = "Grey Feather",
	["Ingredient.PlumeLune"] = "Moon-Raven Feather",
	["Ingredient.PlumePhenix"] = "Phoenix Feather",
	["Ingredient.CristalBrume"] = "Mist Crystal",
	["Ingredient.CristalGivre"] = "Frost Crystal",
	["Ingredient.EclatEtoile"] = "Star Shard",

	-- Potions (purely magical)
	["Potion.PotionLueur.Name"] = "Glow Potion",
	["Potion.PotionLueur.Desc"] = "Makes its holder softly shine.",
	["Potion.PhiltrePlume.Name"] = "Feather Draught",
	["Potion.PhiltrePlume.Desc"] = "Makes you light as a feather for a moment.",
	["Potion.EssenceGivre.Name"] = "Frost Essence",
	["Potion.EssenceGivre.Desc"] = "Covers objects in a thin, sparkling frost.",
	["Potion.ElixirAurore.Name"] = "Aurora Elixir",
	["Potion.ElixirAurore.Desc"] = "Makes colorful auroras dance in the sky.",
	["Potion.ElixirEtoiles.Name"] = "Starlight Elixir",
	["Potion.ElixirEtoiles.Desc"] = "A tiny constellation swirls around the vial.",

	-- Merchants
	["Merchant.Herboriste"] = "Mother Sage, the herbalist",
	["Merchant.Alchimiste"] = "Master Corvin, the alchemist",
	["Merchant.Collectionneuse"] = "Lady Opal, the collector",

	-- Mystery chests
	["Chest.CoffreBrumes"] = "Mist Chest",
	["Chest.CoffreAurore"] = "Aurora Chest",
	["Chest.Odds"] = "Odds",

	-- Monetization
	["GamePass.BigChest"] = "Bigger Chest",
	["GamePass.AutoSeller"] = "Auto Seller",
	["GamePass.FastCraft"] = "2x Brewing Speed",
	["GamePass.PremiumFaction"] = "Premium Faction",
	["DevProduct.Boost15Min"] = "Sell Boost (15 min)",
	["DevProduct.RareIngredient"] = "Rare Ingredient",
}

return Strings
