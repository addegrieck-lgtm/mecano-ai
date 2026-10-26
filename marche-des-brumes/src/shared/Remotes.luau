--[[
	Remotes (ModuleScript partagé)
	----------------------------------------------------------------
	Liste unique de tous les RemoteEvents du jeu.

	- Le SERVEUR appelle Remotes.Init() au démarrage : il crée un
	  dossier « Remotes » dans ReplicatedStorage avec un RemoteEvent
	  par nom ci-dessous.
	- Le CLIENT et le serveur récupèrent ensuite un remote avec
	  Remotes.Get("NomDuRemote").

	Règle d'or : le client n'envoie que des INTENTIONS
	(« je veux vendre telle potion »). Le serveur vérifie tout
	(distance, cooldown, propriété, argent) avant d'agir.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local FOLDER_NAME = "Remotes"

local Remotes = {}

-- Client -> Serveur : intentions du joueur (toujours validées côté serveur)
-- Serveur -> Client : mises à jour d'état et notifications
Remotes.Names = {
	-- Général
	"ClientReady", -- C->S : le client a fini de charger
	"Notify", -- S->C : message à afficher (texte, type)
	"DataUpdated", -- S->C : copie en lecture seule des données du joueur

	-- Parcelles (phase 1)
	"PlotAssigned", -- S->C : numéro de l'île-parcelle attribuée

	-- Économie (phase 3)
	"RequestHarvest", -- C->S : récolter un nœud de ressource
	"RequestCraft", -- C->S : lancer une recette dans un chaudron
	"RequestCollectPotion", -- C->S : récupérer une potion terminée
	"RequestMovePotion", -- C->S : déplacer une potion (coffre / étagère / sur soi)
	"RequestSell", -- C->S : vendre à un PNJ
	"MarketPricesUpdated", -- S->C : nouveaux prix du marché

	-- Planque (phase 4)
	"RequestBuyUpgrade", -- C->S : acheter une amélioration

	-- Vol et garde (phase 5)
	"RequestSteal", -- C->S : tenter de voler sur une étagère
	"RequestIntercept", -- C->S : récupérer sa potion sur un voleur
	"GuardRaidState", -- S->C : alerte / début / fin de descente

	-- Factions (phase 6)
	"RequestFactionAction", -- C->S : créer, inviter, promouvoir, déposer...
	"FactionUpdated", -- S->C : état de la faction du joueur
	"LeaderboardUpdated", -- S->C : classement des factions

	-- Monétisation (phase 7)
	"RequestPurchase", -- C->S : ouvrir l'invite d'achat d'un produit
	"RequestOpenChest", -- C->S : ouvrir un coffre mystère (payé en Écus)
	"ChestOpened", -- S->C : récompense obtenue
}

-- Ensemble pour vérifier rapidement qu'un nom existe (évite les fautes de frappe)
local validNames = {}
for _, name in Remotes.Names do
	validNames[name] = true
end

local folder: Folder? = nil

-- À appeler UNE fois, côté serveur, avant tout le reste
function Remotes.Init()
	assert(RunService:IsServer(), "Remotes.Init() ne doit être appelé que par le serveur")

	local existing = ReplicatedStorage:FindFirstChild(FOLDER_NAME)
	if existing then
		existing:Destroy()
	end

	local newFolder = Instance.new("Folder")
	newFolder.Name = FOLDER_NAME
	for _, name in Remotes.Names do
		local remote = Instance.new("RemoteEvent")
		remote.Name = name
		remote.Parent = newFolder
	end
	newFolder.Parent = ReplicatedStorage
	folder = newFolder
end

-- Récupère un RemoteEvent par son nom (serveur ou client)
function Remotes.Get(name: string): RemoteEvent
	assert(validNames[name], "Remote inconnu : " .. tostring(name))

	if not folder then
		if RunService:IsServer() then
			error("Remotes.Init() n'a pas encore été appelé côté serveur")
		end
		folder = ReplicatedStorage:WaitForChild(FOLDER_NAME, 30) :: Folder
		assert(folder, "Le dossier Remotes est introuvable : le serveur a-t-il démarré ?")
	end

	local remote = (folder :: Folder):WaitForChild(name, 30)
	assert(remote, "RemoteEvent introuvable : " .. name)
	return remote :: RemoteEvent
end

return Remotes
