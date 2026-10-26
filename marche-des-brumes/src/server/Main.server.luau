--[[
	Main (Script serveur) — point de départ de TOUT le serveur
	----------------------------------------------------------------
	1. Crée les RemoteEvents (Remotes.Init)
	2. Charge chaque service dans l'ordre de SERVICE_ORDER
	3. Appelle Init() sur tous les services (préparation, sans dépendance)
	4. Appelle Start() sur tous les services (le jeu démarre)

	Un service est un ModuleScript du dossier Services qui renvoie
	une table avec (facultatif) Init(services) et Start().
	`services` permet à un service d'utiliser les autres, par exemple
	services.DataService.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Remotes = require(Shared:WaitForChild("Remotes"))

-- Ordre de chargement : les services dont les autres dépendent en premier
local SERVICE_ORDER = {
	"NotificationService",
	"DataService",
	"PlotService",
	"MarketService",
	"HarvestService",
	"CraftService",
	"UpgradeService",
	"TheftService",
	"GuardService",
	"FactionService",
	"MonetizationService",
}

Remotes.Init()

local servicesFolder = script.Parent:WaitForChild("Services")
local services = {}

for _, name in SERVICE_ORDER do
	local module = servicesFolder:FindFirstChild(name)
	if module then
		services[name] = require(module)
	else
		warn("[Serveur] Service manquant : " .. name)
	end
end

for _, name in SERVICE_ORDER do
	local service = services[name]
	if service and service.Init then
		service.Init(services)
	end
end

for _, name in SERVICE_ORDER do
	local service = services[name]
	if service and service.Start then
		-- task.spawn : un service lent ou en erreur ne bloque pas les autres
		task.spawn(service.Start)
	end
end

print("[Serveur] Marché des Brumes démarré (" .. #SERVICE_ORDER .. " services)")
