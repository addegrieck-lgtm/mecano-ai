--[[
	Main (LocalScript client) — point de départ de TOUT le client
	----------------------------------------------------------------
	Même principe que le serveur : chaque contrôleur est un ModuleScript
	du dossier Controllers avec Init(controllers) et Start().

	Le client ne fait QUE :
	  - afficher l'interface et les effets
	  - envoyer des intentions au serveur via les RemoteEvents
	Il ne décide jamais de l'argent, de l'inventaire ou d'un vol.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local CONTROLLER_ORDER = {
	"HudController",
}

local controllersFolder = script.Parent:WaitForChild("Controllers")
local controllers = {}

for _, name in CONTROLLER_ORDER do
	local module = controllersFolder:FindFirstChild(name)
	if module then
		controllers[name] = require(module)
	else
		warn("[Client] Contrôleur manquant : " .. name)
	end
end

for _, name in CONTROLLER_ORDER do
	local controller = controllers[name]
	if controller and controller.Init then
		controller.Init(controllers)
	end
end

for _, name in CONTROLLER_ORDER do
	local controller = controllers[name]
	if controller and controller.Start then
		task.spawn(controller.Start)
	end
end

-- Tout est prêt : on prévient le serveur
Remotes.Get("ClientReady"):FireServer()
print("[Client] prêt")
