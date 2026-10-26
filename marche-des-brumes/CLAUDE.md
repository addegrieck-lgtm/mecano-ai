# Marché des Brumes — contexte pour Claude

Jeu Roblox : simulator de marché fantastique + factions (inspiré des serveurs faction Minecraft,
Grow a Garden, Steal a Brainrot). Archipel de villages d'automne (feuilles rousses, lanternes,
brume, pontons). L'utilisateur est **débutant complet** sur Studio et Luau : explique chaque
action manuelle étape par étape, **en français**, et dis quoi vérifier.

## Boucle de jeu
1. Récolter des ingrédients sur 3 îles de ressources (raretés : commun, rare, épique, légendaire, mythique).
2. Fabriquer des potions dans un chaudron sur sa parcelle (recettes, temps de fabrication).
3. Vendre aux 3 PNJ du marché central ; prix fluctuants, différents selon le PNJ.
4. Améliorer sa planque : chaudrons, coffre, défenses, décoration.

Risque et social :
- Vol : les potions sur l'**étagère** de la planque (non protégée) sont volables par un joueur présent ;
  le **coffre** est protégé mais de capacité limitée. Le voleur est ralenti et visible, le propriétaire
  peut l'intercepter.
- Une parcelle n'existe que quand son propriétaire est connecté.
- Garde royale : descentes aléatoires sur le marché ; si on est attrapé, on perd 30 % de la marchandise transportée.
- Factions inter-serveurs : chef / officier / membre, banque commune, bonus de groupe, classement des plus riches.

Monétisation (IDs à 0 dans `Config`, l'utilisateur les remplira) : game passes (coffre agrandi,
vendeur automatique, fabrication x2, faction premium), developer products (boost, ingrédient rare),
**coffres mystères payés en Écus avec probabilités toujours affichées**.

## Décisions prises
- Monnaie : **Écus**.
- Langues : **français + anglais** (`Strings.luau` + `Locale.luau`). Aucun texte en dur : le serveur
  envoie une clé + des paramètres, le client traduit. Vérifier avec `node tools/check-strings.mjs`.
- Étagère volable / coffre protégé : validé. Perte de 30 % lors d'une descente de la garde : validé.
- Serveurs de 12 joueurs maximum, une île-parcelle par joueur.

## Contraintes impératives
- Community Standards Roblox : potions purement magiques, aucune référence à la drogue, à l'alcool
  ou à l'intoxication, aucun jeu d'argent.
- Serveur autoritaire : argent, inventaire et vol côté serveur uniquement, validés (distance,
  cooldown, propriété). Le client n'envoie que des intentions via les RemoteEvents (`Remotes.luau`),
  écoutés uniquement via `Network.On` (cooldown + pcall) et vérifiés avec `Validate`.
- DataStore : UpdateAsync, retries, autosave, BindToClose, verrou de session contre la duplication.
- Code Luau modulaire, **commentaires en français**, équilibrage uniquement dans `Config.luau`.
- Interface mobile d'abord (tailles en Scale, gros boutons, TextScaled + UITextSizeConstraint).

## Structure (conventions Rojo, voir `default.project.json`)
- `src/shared` → ReplicatedStorage.Shared (Config, Strings, Locale, Remotes)
- `src/server` → ServerScriptService.Server (Main, Lib/Network, Lib/Validate, Services/*)
- `src/client` → StarterPlayerScripts.Client (Main, Controllers/*)
- Services et contrôleurs : module avec `Init(services)` puis `Start()`, ordre fixé dans `Main`.
- `node tools/build.mjs` génère `build/*.rbxmx` (import sans outil externe : clic droit sur le
  service > Insert from File). Avec le MCP Studio, on peut aussi créer les scripts directement.

## Méthode et avancement
Travail par phases ; à la fin de chaque phase : résumé, liste de tests avec Play, puis **attendre la
confirmation de l'utilisateur** avant de continuer.

- [x] Phase 0 : structure, modules, remotes, HUD de base, FR/EN (code écrit, test Play à confirmer)
- [ ] Phase 1 : map en blocs gris générée par script (île du marché, 12 îles-parcelles, 3 îles de
      ressources, pontons/téléporteurs, spawns) + attribution des parcelles (PlotService)
- [ ] Phase 2 : données joueur, argent, inventaire, sauvegarde (DataService)
- [ ] Phase 3 : récolte, fabrication, vente, prix fluctuants
- [ ] Phase 4 : améliorations de la planque + interface
- [ ] Phase 5 : vol et garde royale
- [ ] Phase 6 : factions et classement
- [ ] Phase 7 : monétisation (game passes, produits, coffres mystères)
- [ ] Phase 8 : habillage automne, sons, tutoriel des 2 premières minutes
- [ ] Phase 9 : équilibrage, tests multijoueurs (serveur local Studio, 2-3 joueurs), checklist de publication
