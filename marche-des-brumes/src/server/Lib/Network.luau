--[[
	Network (ModuleScript serveur)
	----------------------------------------------------------------
	Point d'entrée UNIQUE pour écouter les RemoteEvents côté serveur.
	Chaque écoute passe par Network.On(), qui ajoute automatiquement :
	  - un cooldown par joueur et par remote (anti-spam / anti-exploit)
	  - une protection pcall : une erreur dans un handler est journalisée
	    sans faire planter le reste du serveur

	Les handlers doivent quand même vérifier eux-mêmes le TYPE et la
	VALEUR des arguments reçus (voir Validate.luau) : un exploiteur
	peut envoyer n'importe quoi.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Remotes = require(Shared:WaitForChild("Remotes"))

local Network = {}

-- lastCall[player][remoteName] = os.clock() du dernier appel accepté
local lastCall: { [Player]: { [string]: number } } = {}

Players.PlayerRemoving:Connect(function(player)
	lastCall[player] = nil
end)

-- Écoute un remote client -> serveur.
-- options.Cooldown : secondes minimum entre deux appels (défaut : Config.Network.DefaultCooldown)
function Network.On(name: string, handler: (Player, ...any) -> (), options: { Cooldown: number? }?)
	local cooldown = (options and options.Cooldown) or Config.Network.DefaultCooldown
	local remote = Remotes.Get(name)

	remote.OnServerEvent:Connect(function(player, ...)
		-- 1) Cooldown : on ignore silencieusement les appels trop rapprochés
		local now = os.clock()
		local calls = lastCall[player]
		if not calls then
			calls = {}
			lastCall[player] = calls
		end
		local previous = calls[name]
		if previous and now - previous < cooldown then
			return
		end
		calls[name] = now

		-- 2) Exécution protégée
		local ok, err = pcall(handler, player, ...)
		if not ok then
			warn(string.format("[Network] Erreur dans %s (joueur %s) : %s", name, player.Name, tostring(err)))
		end
	end)
end

-- Envoie un message serveur -> un client
function Network.Fire(player: Player, name: string, ...: any)
	Remotes.Get(name):FireClient(player, ...)
end

-- Envoie un message serveur -> tous les clients
function Network.FireAll(name: string, ...: any)
	Remotes.Get(name):FireAllClients(...)
end

return Network
