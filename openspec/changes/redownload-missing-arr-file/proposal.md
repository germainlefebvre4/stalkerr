# Proposal

## Why

Depuis Arr-Suite, une occurrence peut être `downloaded` dans Stalkeer alors que Radarr/Sonarr affiche le média « Absent » (fichier supprimé ou import raté). Le bouton « Force download » est alors masqué et l'API répond `already_downloaded` : il n'existe aucun moyen de retélécharger le fichier.

## What Changes

- L'API accepte le force-download d'une occurrence `downloaded` quand la vérification en direct indique que Radarr/Sonarr n'a pas le fichier. L'occurrence repasse en `processed` et son `DownloadInfo` en `pending`.
- Elle continue de répondre 409 `already_downloaded` quand le fichier est présent, et refuse sans rien modifier si Radarr/Sonarr est injoignable.
- Le panneau « Track Details » ouvert depuis Arr-Suite affiche le bouton et une phrase qui l'explique.

## Capabilities

### New Capabilities
<!-- Aucune nouvelle capacité. -->

### Modified Capabilities
- `force-download-media-occurrence`: retéléchargement d'une occurrence `downloaded` dont le fichier manque.

## Impact

- Code : `internal/api/force_download.go`, `MediaOccurrenceDrawer.tsx`, `RadarrSonarrTab.tsx`, locales `playlist.json` (en, fr), tests.
- API : même contrat. Aucune migration de schéma.
- Hors périmètre : le même bouton depuis Playlist et Suggestions, qui ne connaissent pas l'état du fichier dans Radarr/Sonarr.
