--[[
	HudController
	----------------------------------------------------------------
	Interface de base, pensée MOBILE D'ABORD :
	  - tailles en « Scale » (proportion de l'écran), pas en pixels
	  - texte qui s'adapte (TextScaled) avec une taille minimale lisible
	  - rien de cliquable en phase 0, mais les futurs boutons feront
	    au moins ~15 % de la hauteur de l'écran sur téléphone

	Phase 0 : affiche un bandeau « Écus » (valeur fictive) et les
	notifications envoyées par le serveur.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Locale = require(Shared:WaitForChild("Locale"))
local Remotes = require(Shared:WaitForChild("Remotes"))

local NOTIFY_COLORS = {
	info = Color3.fromRGB(60, 50, 40),
	succes = Color3.fromRGB(70, 110, 50),
	erreur = Color3.fromRGB(140, 50, 40),
}
local NOTIFY_DURATION = 4 -- secondes d'affichage d'une notification

local lang = Locale.ForPlayer() -- "fr" ou "en"

local HudController = {}

local screenGui: ScreenGui
local currencyLabel: TextLabel
local notifyLabel: TextLabel
local notifyToken = 0 -- pour qu'une ancienne notification n'efface pas la nouvelle

-- Crée un TextLabel lisible sur petit écran
local function makeLabel(parent: Instance, name: string): TextLabel
	local label = Instance.new("TextLabel")
	label.Name = name
	label.BackgroundTransparency = 0.15
	label.BackgroundColor3 = NOTIFY_COLORS.info
	label.TextColor3 = Color3.fromRGB(255, 240, 215)
	label.Font = Enum.Font.GothamBold
	label.TextScaled = true
	label.Parent = parent

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0.25, 0)
	corner.Parent = label

	local sizeLimit = Instance.new("UITextSizeConstraint")
	sizeLimit.MinTextSize = 14
	sizeLimit.MaxTextSize = 32
	sizeLimit.Parent = label

	local padding = Instance.new("UIPadding")
	padding.PaddingLeft = UDim.new(0.04, 0)
	padding.PaddingRight = UDim.new(0.04, 0)
	padding.Parent = label

	return label
end

-- Le serveur envoie une clé de texte + des paramètres ; on traduit ici
local function showNotification(key: string, params: { [string]: any }?, kind: string?)
	if typeof(key) ~= "string" then
		return
	end
	local message = Locale.T(lang, key, typeof(params) == "table" and params or nil)

	notifyToken += 1
	local myToken = notifyToken

	notifyLabel.Text = message
	notifyLabel.BackgroundColor3 = NOTIFY_COLORS[kind or "info"] or NOTIFY_COLORS.info
	notifyLabel.Visible = true
	notifyLabel.Position = UDim2.fromScale(0.5, 0.2)
	TweenService:Create(notifyLabel, TweenInfo.new(0.25), { Position = UDim2.fromScale(0.5, 0.15) }):Play()

	task.delay(NOTIFY_DURATION, function()
		if notifyToken == myToken then
			notifyLabel.Visible = false
		end
	end)
end

function HudController.Init(_controllers)
	local playerGui = Players.LocalPlayer:WaitForChild("PlayerGui")

	screenGui = Instance.new("ScreenGui")
	screenGui.Name = "Hud"
	screenGui.ResetOnSpawn = false -- l'interface survit à la mort du personnage
	screenGui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets -- évite l'encoche des téléphones
	screenGui.Parent = playerGui

	-- Bandeau de monnaie en haut au centre
	currencyLabel = makeLabel(screenGui, "Currency")
	currencyLabel.AnchorPoint = Vector2.new(0.5, 0)
	currencyLabel.Position = UDim2.fromScale(0.5, 0.02)
	currencyLabel.Size = UDim2.fromScale(0.35, 0.07)
	currencyLabel.Text = "— " .. Locale.T(lang, "Currency.Name")

	-- Zone de notification (cachée par défaut)
	notifyLabel = makeLabel(screenGui, "Notification")
	notifyLabel.AnchorPoint = Vector2.new(0.5, 0)
	notifyLabel.Size = UDim2.fromScale(0.7, 0.08)
	notifyLabel.Visible = false

	-- Connecté dès Init : le message de bienvenue arrive juste après « ClientReady »
	Remotes.Get("Notify").OnClientEvent:Connect(showNotification)
end

function HudController.Start()
	-- Les vraies données arriveront en phase 2 ; on affiche déjà la monnaie si elle est envoyée
	Remotes.Get("DataUpdated").OnClientEvent:Connect(function(data)
		if typeof(data) == "table" and typeof(data.Coins) == "number" then
			currencyLabel.Text = string.format("%d %s", math.floor(data.Coins), Locale.T(lang, "Currency.Name"))
		end
	end)
end

return HudController
