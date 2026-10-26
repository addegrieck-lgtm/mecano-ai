--[[
	NotificationService
	----------------------------------------------------------------
	Envoie des messages courts à afficher à l'écran du joueur.
	Utilisé par tous les autres services : services.NotificationService.Send(...)

	Phase 0 : répond aussi à « ClientReady » par un message de bienvenue,
	ce qui permet de vérifier que les RemoteEvents fonctionnent dans
	les deux sens.
]]

local Lib = script.Parent.Parent:WaitForChild("Lib")
local Network = require(Lib:WaitForChild("Network"))

local NotificationService = {}

-- key : clé de texte de Strings.luau (traduite par le client dans sa langue)
-- params : valeurs à insérer dans le texte, ex. { name = "Bob" }
-- kind : "info" | "succes" | "erreur" (change la couleur côté client)
function NotificationService.Send(player: Player, key: string, params: { [string]: any }?, kind: string?)
	Network.Fire(player, "Notify", key, params or {}, kind or "info")
end

function NotificationService.Init(_services)
	-- Le client signale qu'il est prêt : on lui souhaite la bienvenue.
	-- Cooldown long : ce message n'a besoin d'arriver qu'une fois.
	Network.On("ClientReady", function(player)
		NotificationService.Send(player, "Notify.Welcome", { name = player.DisplayName }, "succes")
	end, { Cooldown = 10 })
end

function NotificationService.Start()
	print("[Serveur] NotificationService prêt")
end

return NotificationService
