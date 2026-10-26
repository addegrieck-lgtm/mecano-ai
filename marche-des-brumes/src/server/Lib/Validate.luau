--[[
	Validate (ModuleScript serveur)
	----------------------------------------------------------------
	Petites fonctions pour vérifier ce que le client envoie.
	Chaque fonction renvoie true si la valeur est acceptable.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))

local Validate = {}

-- Chaîne non vide, de longueur raisonnable
function Validate.String(value: any, maxLength: number?): boolean
	return typeof(value) == "string"
		and #value > 0
		and #value <= (maxLength or Config.Network.MaxStringLength)
end

-- Nombre entier fini compris entre min et max (inclus)
function Validate.Integer(value: any, min: number, max: number): boolean
	return typeof(value) == "number"
		and value == value -- exclut NaN
		and value % 1 == 0
		and value >= min
		and value <= max
end

-- La valeur est une clé existante d'une table de Config (ex. un id de potion)
function Validate.Key(value: any, tbl: { [string]: any }): boolean
	return Validate.String(value) and tbl[value] ~= nil
end

-- Le personnage du joueur est vivant ; renvoie sa HumanoidRootPart
function Validate.GetRoot(player: Player): BasePart?
	local character = player.Character
	if not character then
		return nil
	end
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if not humanoid or humanoid.Health <= 0 then
		return nil
	end
	return character:FindFirstChild("HumanoidRootPart") :: BasePart?
end

-- Le joueur est à moins de maxDistance studs d'une position
function Validate.IsNear(player: Player, position: Vector3, maxDistance: number): boolean
	local root = Validate.GetRoot(player)
	return root ~= nil and (root.Position - position).Magnitude <= maxDistance
end

return Validate
