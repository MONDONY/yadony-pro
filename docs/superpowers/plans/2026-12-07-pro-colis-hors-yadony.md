# Yadony Pro : colis hors Yadony sur un trajet (lot 3b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dans le portail Yadony Pro, l'onglet « Colis » d'un trajet liste aussi les colis hors Yadony (badge), permet d'en enregistrer un nouveau (photo, poids, nature, nom et téléphone de l'expéditeur et du destinataire), de partager son lien (WhatsApp, SMS si le navigateur sait l'ouvrir, copier), de le déclarer livré, rendu ou annulé.

**Architecture:** Nouvelle feature `app/features/external-parcels/{types,services,composables,components,lib}` (modèle : `app/features/trajets`). Le détail du trajet (`app/pages/trajets/[id]/index.vue`, onglet `bids`) affiche une section « Colis hors Yadony » et un panneau latéral « Nouveau colis hors Yadony ». La fonction n'apparaît que si la fiche du trajet porte `externalParcelCount` (drapeau back allumé et lecteur de l'équipe) : sinon rien ne change.

**Tech Stack:** Nuxt 4, Vue 3.5, Pinia, Tailwind, radix-vue (`~/components/ui`), Vitest + happy-dom + @vue/test-utils, Playwright.

**Spec:** `dony-back` `docs/superpowers/specs/2026-12-03-outils-societe-pro-design.md` (sections 1 à 3 et mises à jour du 06/12 (1), (2), (3)). Maquette validée : « Trajet web avec nouveau colis » (HYWebTrajet, https://claude.ai/artifact/DPZvHDAWhrMjs1TD2o7Qfz). Back : yadony-back #817, #818, #819 fusionnées (drapeau `YADONY_EXTERNAL_PARCELS_ENABLED` éteint, non déployé).

## Global Constraints

- Textes en français dans le code (le portail n'a pas d'i18n), aucun tiret cadratin dans l'interface, marque « Yadony ».
- Libellés de bouton courts sur une ligne (2 à 4 mots).
- Pas de prix, paiement, commission ni code de retrait sur un colis hors Yadony. Yadony n'envoie aucun SMS : SMS = lien `sms:` ouvert par l'appareil, proposé seulement si le navigateur sait l'ouvrir (appareil mobile : `navigator.userAgentData?.mobile` ou motif `Android|iPhone|iPad` du user agent), sinon WhatsApp et Copier le lien.
- Photo : le back n'accepte que JPEG, PNG et WebP, 5 Mo au plus (`StorageService`, `max-file-size: 5MB`). Le portail réduit l'image dans le navigateur avant l'envoi (`createImageBitmap`, canvas, JPEG qualité 0,85, côté long 1600 px, qualité abaissée si > 5 Mo). Un fichier que le navigateur ne sait pas décoder (souvent HEIC hors Safari) donne : « Format non pris en charge, choisissez une photo JPEG, PNG ou WebP. ». Refus du back traduits : 413 `file-too-large` / 422 `FILE_TOO_LARGE` (« 5 Mo au maximum »), 422 `INVALID_FILE_TYPE` (format).
- Formulaire : photo, poids, nature, nom expéditeur, téléphone expéditeur, nom destinataire, téléphone destinataire, tous obligatoires ; téléphones envoyés en E.164 (`+` et chiffres) ; noms 80 caractères max, nature 40 max, poids ≥ 0,1 kg et < 10 000 avec 2 décimales max (bornes du back `CreateExternalParcelRequest`).
- Ancien contrat toléré : `externalParcelCount` absent de `GET /announcements/{id}` = section et bouton absents ; 404 `feature-disabled` sur les endpoints = état « indisponible » silencieux.
- Couverture Vitest : lignes, fonctions, instructions ≥ 90 %, branches ≥ 84 % (`vitest.config.ts`), CI `unit` et `e2e` vertes.
- Commits en français sans Co-Authored-By, terminés par `Claude-Session: https://claude.ai/code/session_01BMTrmyjrG9csjbD6YHU1wi`.

## Contrat back utilisé

| Appel | Réponse |
|---|---|
| `GET /announcements/{id}` | + `externalParcelCount` (int), `externalParcelKg` (nombre), absents si fonction éteinte ou lecteur hors équipe |
| `GET /announcements/{id}/external-parcels` | `[ExternalParcelResponse]` : `id, announcementId, trackingNumber, status, weightKg, contentCategory, photoUrl, senderName, senderPhone, recipientName, recipientPhone, createdAt, arrivedAt, deliveredAt` |
| `POST /external-parcels/photos?announcementId=` multipart `file` (JPEG, PNG ou WebP, 5 Mo au plus) | `{key, url}` ; 413 `file-too-large`, 422 `FILE_TOO_LARGE` / `INVALID_FILE_TYPE` |
| `POST /announcements/{id}/external-parcels` `{photoKey, weightKg, contentCategory, senderName, senderPhone, recipientName, recipientPhone}` | 201 `ExternalParcelResponse` ; 422 `weight-exceeds-capacity` (extension `remainingKg`), `external-parcel-trip-not-eligible`, `external-parcel-trip-limit`, `invalid-phone`, `invalid-content-category`, `invalid-photo-key` |
| `GET /external-parcels/{id}/share` | `{trackingUrl, appUrl, senderMessage, recipientArrivalMessage, senderPhone, recipientPhone}` ; 410 `external-parcel-anonymized` |
| `POST /external-parcels/{id}/deliver|return|cancel` | `ExternalParcelResponse` ; 409 `external-parcel-invalid-transition` |

Statuts : `AT_DEPARTURE_STORE, WITH_TRAVELER, ARRIVED, DELIVERED, RETURNED, CANCELLED`. Règles : « J'ai livré » si `ARRIVED` ; « Rendu à l'expéditeur » si `AT_DEPARTURE_STORE|WITH_TRAVELER|ARRIVED` ; « Annuler » si `AT_DEPARTURE_STORE|WITH_TRAVELER` et trajet `ACTIVE|FULL`. Création possible sur un trajet `ACTIVE|FULL|IN_PROGRESS` au kilo, non dédié, avec des kilos libres.

## Review Focus

1. Fonction éteinte : aucun appel `/external-parcels`, aucune section ni bouton nouveaux (test page détail avec et sans `externalParcelCount`).
2. 422 `weight-exceeds-capacity` : « Il reste N kg sur ce trajet » sous le poids, saisie et photo conservées (test composant).
3. Numéro saisi sans indicatif : le sélecteur d'indicatif impose le pays, envoi en E.164 ; numéro invalide refusé avant l'appel (test lib).
4. Navigateur de bureau : bouton SMS absent ; WhatsApp ouvre `https://wa.me/<chiffres>?text=` (test composant de partage).
5. Double clic sur « Enregistrer le colis » : une seule création (test composant).

---

## Task 1 : types, service et règles

**Files:**
- Create: `app/features/external-parcels/types/index.ts`, `app/features/external-parcels/services/externalParcelsService.ts`, `app/features/external-parcels/lib/rules.ts`, `app/features/external-parcels/lib/phone.ts`
- Modify: `app/features/trajets/services/tripsService.ts` et `app/features/trajets/types/index.ts` (lecture de `externalParcelCount`, `externalParcelKg` dans le mapping du détail, champs facultatifs `number | null`)
- Test: `tests/unit/features/external-parcels/{externalParcelsService,rules,phone}.spec.ts`, test existant du service des trajets

**Interfaces (Produces):**
- `type ExternalParcelStatus = 'AT_DEPARTURE_STORE'|'WITH_TRAVELER'|'ARRIVED'|'DELIVERED'|'RETURNED'|'CANCELLED'|'UNKNOWN'`
- `interface ExternalParcel { id, announcementId, trackingNumber, status, weightKg: number, contentCategory, photoUrl: string|null, senderName, senderPhone, recipientName, recipientPhone, createdAt, arrivedAt: string|null, deliveredAt: string|null }`
- `interface ExternalParcelShare { trackingUrl, appUrl, senderMessage, recipientArrivalMessage, senderPhone, recipientPhone }`
- `interface ExternalParcelDraft { photoKey, weightKg: number, contentCategory, senderName, senderPhone, recipientName, recipientPhone }`
- service : `listForTrip(tripId): Promise<ExternalParcel[]>`, `uploadPhoto(tripId, file: File): Promise<string>`, `create(tripId, draft): Promise<ExternalParcel>`, `share(parcelId): Promise<ExternalParcelShare>`, `transition(parcelId, action: 'deliver'|'return'|'cancel'): Promise<ExternalParcel>` ; erreurs : l'erreur `$fetch` remonte telle quelle, `problemCode(err): string|null` lit `data.code`, `problemExtension(err, key)` lit `data[key]`.
- rules : `isExternalParcelsOn(trip): boolean` (= `externalParcelCount` défini), `canAddExternalParcel(trip): boolean`, `canDeliver(p)`, `canReturn(p)`, `canCancel(p, tripStatus)`, `isOpen(p)`.
- phone : `toE164(dialCode: string, local: string): string|null` (retire espaces, points, tirets ; retire un `0` de tête ; refuse moins de 6 ou plus de 15 chiffres), `DIAL_CODES` (FR +33, SN +221, CI +225, ML +223, CM +237, BE +32, ES +34, IT +39, US +1, CA +1, GB +44, DE +49 ; reprendre la liste existante du portail si une existe, chercher `dialCode` dans `app/`).

- [ ] Step 1 : tests qui échouent : mapping (statut inconnu → `UNKNOWN`, `weightKg` chaîne ou nombre) ; chaque méthode appelle le bon verbe et chemin ; `uploadPhoto` envoie `FormData` champ `file` et la query `announcementId` ; règles (table de vérité ci-dessus, `canAddExternalParcel` faux si `externalParcelCount` absent, si statut `DRAFT|COMPLETED|CANCELLED`, si `capacityUnit` au m³, si `isDedicated`/`reservedKg>0`, si `availableKg <= 0` hors capacité libre) ; `toE164('+221','77 123 45 67') === '+221771234567'`, `toE164('+33','06 12 34 56 78') === '+33612345678'`, `toE164('+33','12') === null`.
- [ ] Step 2 : `pnpm vitest run tests/unit/features/external-parcels` → FAIL.
- [ ] Step 3 : implémenter (le service passe par `useApi()` comme `tripsService`).
- [ ] Step 4 : → PASS ; `pnpm lint`.
- [ ] Step 5 : commit `feat(colis-hors-yadony): types, service et règles`.

## Task 2 : section « Colis hors Yadony » de l'onglet Colis du trajet

**Files:**
- Create: `app/features/external-parcels/composables/useTripExternalParcels.ts`, `app/features/external-parcels/components/ExternalParcelsSection.vue`, `ExternalParcelRow.vue`, `ExternalBadge.vue`
- Modify: `app/pages/trajets/[id]/index.vue` (onglet `bids`), `app/features/trajets/components/TripDetailHeader.vue` ou `TripDetailOverview.vue` (ligne « N kg pris, dont M kg de colis hors Yadony » quand `externalParcelKg > 0`)
- Test: `tests/unit/features/external-parcels/ExternalParcelsSection.spec.ts`, test de la page détail

**Interfaces:**
- Consumes : Task 1.
- Produces : `useTripExternalParcels(tripId)` → `{ parcels: Ref<ExternalParcel[]>, status: Ref<'idle'|'loading'|'loaded'|'unavailable'|'error'>, load(), act(parcelId, action): Promise<boolean> }` (404 → `unavailable`, 409 → relit la liste et rend `false` avec message « Ce colis a déjà changé. »).
- `ExternalParcelsSection` props `{ trip }`, émet `changed` (le parent relit le trajet : les kilos bougent).

- [ ] Step 1 : tests : section absente et aucun appel si `externalParcelCount` absent ; liste chargée : une ligne par colis avec badge « Hors Yadony », nature, poids (format `12,5 kg`), destinataire, numéro, statut lisible (« Au magasin », « Remis au voyageur », « Arrivé », « Livré », « Rendu à l'expéditeur », « Annulé ») ; aucun montant ; actions selon les règles avec confirmation pour « Rendu » et « Annuler » (modale existante du portail, chercher `ConfirmDialog` ou équivalent dans `~/components/ui`) ; 409 → message et relecture ; 404 → section masquée sans erreur ; bouton « Nouveau colis » présent seulement si `canAddExternalParcel(trip)`.
- [ ] Step 2 : FAIL. Step 3 : implémenter. Step 4 : PASS + `pnpm lint`.
- [ ] Step 5 : commit `feat(colis-hors-yadony): colis hors Yadony dans l'onglet Colis du trajet`.

## Task 3 : panneau « Nouveau colis hors Yadony »

**Files:**
- Create: `app/features/external-parcels/components/NewExternalParcelPanel.vue`, `PhoneField.vue`
- Modify: `ExternalParcelsSection.vue` (ouvre le panneau)
- Test: `tests/unit/features/external-parcels/NewExternalParcelPanel.spec.ts`

**Interfaces:** Consumes Task 1 (`uploadPhoto`, `create`, `toE164`). Produces : panneau qui émet `created(parcel: ExternalParcel)`.

Contenu (maquette HYWebTrajet, complétée par la spec du 06/12 (3)) : zone « Déposer une photo » (clic ou glisser, JPEG/PNG/WebP, HEIC si le navigateur le décode, réduite avant l'envoi à 5 Mo au plus, aperçu), Poids (kg), Nature (liste des catégories : réutiliser celles du portail, chercher `contentCategor` dans `app/`), Expéditeur : nom, téléphone (`PhoneField` : indicatif + numéro), Destinataire : nom, téléphone, tous avec astérisque ; bouton « Enregistrer le colis » ; sous le bouton : « Ensuite : WhatsApp, SMS depuis votre téléphone, ou copier le lien. »

- [ ] Step 1 : tests : la photo s'envoie dès qu'elle est choisie (indicateur pendant l'envoi) ; non-image ou fichier de plus de 30 Mo → message, pas d'appel ; image illisible (HEIC) → message clair ; 413 / `FILE_TOO_LARGE` / `INVALID_FILE_TYPE` du back → message précis ; deux photos coup sur coup → la réponse périmée est ignorée ; indicatifs par défaut = pays de départ (expéditeur) et d'arrivée (destinataire), France si absents ; panneau impossible à fermer pendant l'enregistrement ; soumission avec un champ manquant → erreur sous chaque champ, pas d'appel ; poids `12,5` accepté (virgule), `0` et `abc` refusés ; numéros envoyés en E.164 ; 422 `weight-exceeds-capacity` avec `remainingKg: 4.5` → « Il reste 4,5 kg sur ce trajet » sous le poids, saisie et clé photo gardées ; 422 `invalid-phone` → erreur sur les deux téléphones ; `external-parcel-trip-not-eligible` → « Ce trajet ne peut pas recevoir de colis hors Yadony. » ; `external-parcel-trip-limit` → « Ce trajet a atteint 50 colis hors Yadony. » ; double clic → un seul `create` ; succès → émet `created`.
- [ ] Step 2 : FAIL. Step 3 : implémenter. Step 4 : PASS + `pnpm lint`.
- [ ] Step 5 : commit `feat(colis-hors-yadony): panneau Nouveau colis hors Yadony`.

## Task 4 : partage (WhatsApp, SMS si possible, copier le lien)

**Files:**
- Create: `app/features/external-parcels/components/ShareExternalParcelDialog.vue`, `app/features/external-parcels/lib/shareLinks.ts`
- Modify: `ExternalParcelsSection.vue` (après `created` : ouvre le partage expéditeur ; ligne `ARRIVED` : bouton « Prévenir » → partage destinataire)
- Test: `tests/unit/features/external-parcels/{ShareExternalParcelDialog,shareLinks}.spec.ts`

**Interfaces:** `whatsAppUrl(phoneE164, text): string` (`https://wa.me/<chiffres>?text=<encodé>`), `smsUrl(phoneE164, text): string` (`sms:<numéro>?&body=<encodé>`), `canOpenSms(): boolean`.

- [ ] Step 1 : tests : titre « Prévenir l'expéditeur » / « Prévenir le destinataire », message prêt visible ; WhatsApp ouvre l'URL attendue dans un nouvel onglet ; SMS présent seulement si `canOpenSms()` ; Copier met `trackingUrl` dans le presse-papiers et affiche « Lien copié » ; 410 → « Ce colis n'est plus partageable. » ; erreur → « Réessayer ».
- [ ] Step 2 : FAIL. Step 3 : implémenter. Step 4 : PASS + `pnpm lint`.
- [ ] Step 5 : commit `feat(colis-hors-yadony): partage du lien de suivi`.

## Task 5 : e2e et vérification

**Files:**
- Create: `tests/e2e/colis-hors-yadony.spec.ts` (modèle `tests/e2e/trajets.spec.ts` : `page.route` sur `**/announcements/**` et `**/external-parcels/**`, session injectée par `__yadonyAuthSeed`)

- [ ] Step 1 : e2e : trajet avec `externalParcelCount: 1` → section visible, « Nouveau colis » ouvre le panneau, saisie complète, enregistrement, dialogue de partage ; trajet sans le champ → aucune section.
- [ ] Step 2 : `pnpm test:coverage` (seuils verts) ; `pnpm lint` ; `pnpm e2e`.
- [ ] Step 3 : commit `test(colis-hors-yadony): parcours e2e du portail`.
