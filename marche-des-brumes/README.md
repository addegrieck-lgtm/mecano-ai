# Marché des Brumes (Roblox)

Simulator de marché fantastique + factions, sur un archipel de villages d'automne.

## Architecture en 1 minute

Roblox sépare le jeu en deux mondes :

- **Le serveur** (un seul, chez Roblox) : il détient la vérité — argent, inventaire, vols, sauvegarde.
- **Les clients** (un par joueur, sur son téléphone/PC) : ils affichent l'écran et envoient des *intentions*.

Ils communiquent par des **RemoteEvents** (comme des boîtes aux lettres). Un tricheur peut envoyer
n'importe quoi depuis son client, donc **le serveur vérifie tout** (distance, cooldown, propriété, argent).

```
ReplicatedStorage
└─ Shared                ← lu par le serveur ET les clients
   ├─ Config             ← toutes les valeurs d'équilibrage (prix, temps, raretés…)
   ├─ Strings            ← tous les textes du jeu, en français et en anglais
   ├─ Locale             ← choisit la langue du joueur et traduit les textes
   └─ Remotes            ← liste des RemoteEvents ; le serveur les crée au démarrage
ServerScriptService
└─ Server                ← invisible pour les joueurs (donc sûr)
   ├─ Main (Script)      ← démarre tous les services dans l'ordre
   ├─ Lib
   │  ├─ Network         ← écoute des remotes avec cooldown anti-spam + protection d'erreur
   │  └─ Validate        ← vérifications des données envoyées par le client
   └─ Services           ← un module par grande fonctionnalité
      ├─ NotificationService  (phase 0)   ├─ CraftService    (phase 3)
      ├─ PlotService          (phase 1)   ├─ UpgradeService  (phase 4)
      ├─ DataService          (phase 2)   ├─ TheftService    (phase 5)
      ├─ MarketService        (phase 3)   ├─ GuardService    (phase 5)
      ├─ HarvestService       (phase 3)   ├─ FactionService  (phase 6)
      └─                                  └─ MonetizationService (phase 7)
StarterPlayer
└─ StarterPlayerScripts
   └─ Client
      ├─ Main (LocalScript) ← démarre les contrôleurs puis envoie « ClientReady »
      └─ Controllers
         └─ HudController   ← interface (mobile d'abord)
```

Chaque service/contrôleur a deux fonctions : `Init` (préparer) puis `Start` (lancer).

## Installer dans Roblox Studio (sans outil externe)

Les fichiers `build/*.rbxmx` contiennent tous les scripts. Pour les importer :

1. Dans l'**Explorer**, clic droit sur **ReplicatedStorage** → *Insert from File…* → `build/Shared.rbxmx`.
2. Clic droit sur **ServerScriptService** → *Insert from File…* → `build/Server.rbxmx`.
3. Déplie **StarterPlayer**, clic droit sur **StarterPlayerScripts** → *Insert from File…* → `build/Client.rbxmx`.

Pour mettre à jour après une nouvelle phase : supprime les dossiers `Shared`, `Server` et `Client`,
puis réimporte les nouveaux fichiers. **Ne modifie pas le code directement dans Studio** :
tes changements seraient écrasés à la prochaine importation.

## Pour les développeurs

- Régénérer les `.rbxmx` : `node tools/build.mjs`
- Vérifier que tous les textes existent en FR et EN : `node tools/check-strings.mjs`
- Compatible [Rojo](https://rojo.space) via `default.project.json` (`rojo serve`).
