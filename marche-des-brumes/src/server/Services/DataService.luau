--[[
	DataService
	----------------------------------------------------------------
	Chargement / sauvegarde des données joueur (DataStore, UpdateAsync, retries, autosave, BindToClose, verrou de session anti-duplication).
	Phase 2 : à implémenter. Pour l'instant ce module ne fait
	que signaler qu'il est chargé.
]]

local DataService = {}

function DataService.Init(_services) end

function DataService.Start()
	print("[Serveur] DataService chargé (implémentation en phase 2)")
end

return DataService
