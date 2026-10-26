--[[
	Locale (ModuleScript partagé)
	----------------------------------------------------------------
	Traduction des textes : Locale.T(langue, clé, paramètres).
	Langues : "fr" pour les joueurs francophones, "en" pour tous les autres.

	Le serveur n'envoie jamais de phrase toute faite : il envoie une
	CLÉ + des paramètres, et c'est le client qui traduit dans sa langue.
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local Strings = require(script.Parent:WaitForChild("Strings"))

local FALLBACK = "en"

local Locale = {}

-- "fr-fr", "fr-ca"... -> "fr" ; tout le reste -> "en"
function Locale.FromLocaleId(localeId: string?): string
	if typeof(localeId) == "string" and string.sub(string.lower(localeId), 1, 2) == "fr" then
		return "fr"
	end
	return FALLBACK
end

-- Langue d'un joueur (serveur) ou du joueur local (client si player est omis)
function Locale.ForPlayer(player: Player?): string
	if not player and RunService:IsClient() then
		player = Players.LocalPlayer
	end
	return Locale.FromLocaleId(player and player.LocaleId)
end

-- Traduit une clé ; remplace {nom} par params.nom
function Locale.T(lang: string, key: string, params: { [string]: any }?): string
	local text = (Strings[lang] and Strings[lang][key]) or Strings[FALLBACK][key]
	if not text then
		warn("[Locale] Clé de texte manquante : " .. tostring(key))
		return tostring(key)
	end
	if params then
		text = string.gsub(text, "{(%w+)}", function(name)
			local value = params[name]
			return value ~= nil and tostring(value) or nil -- nil = on laisse {nom} tel quel
		end)
	end
	return text
end

return Locale
