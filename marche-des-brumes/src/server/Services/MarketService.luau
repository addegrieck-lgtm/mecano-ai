--[[
	MarketService
	----------------------------------------------------------------
	PNJ marchands, prix fluctuants toutes les quelques minutes, vente validée (distance, stock, cooldown).
	Phase 3 : à implémenter. Pour l'instant ce module ne fait
	que signaler qu'il est chargé.
]]

local MarketService = {}

function MarketService.Init(_services) end

function MarketService.Start()
	print("[Serveur] MarketService chargé (implémentation en phase 3)")
end

return MarketService
