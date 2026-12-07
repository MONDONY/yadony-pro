# Yadony Pro : guichet du magasin (lot 3d) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un magasinier (sans abonnement) ou le patron ouvre dans Yadony Pro le guichet d'un magasin : un seul champ (lecteur de codes-barres, caméra ou numéro tapé) reconnaît n'importe quel colis, Yadony ou hors Yadony, et propose ou fait le bon geste (recevoir, remettre au voyageur, marquer arrivé, livrer), avec onglets Réception / Remise / Livraison, journal du jour, lots et « Nouveau colis » au comptoir.

**Architecture:** Nouvelle feature `app/features/guichet/{types,services,composables,components,lib}`, page `app/pages/guichet/[storeId].vue` (et `app/pages/guichet/index.vue` qui redirige vers le magasin unique ou propose le choix), layout `app/layouts/guichet.vue` (barre latérale réduite : Guichet, Mon profil). Accès par un middleware `guichet-access` : un magasinier `ACCEPTED` du magasin (lu par `GET /me/memberships`) ou la société propriétaire, sans exiger l'abonnement (`pro-only` ne s'applique pas à ces pages). Les gestes réutilisent les endpoints existants ; la reconnaissance et les listes utilisent ceux du lot 3a back.

**Tech Stack:** Nuxt 4, Vue 3.5, Pinia, Tailwind, radix-vue, Vitest + happy-dom, Playwright.

**Spec:** `dony-back` `docs/superpowers/specs/2026-12-03-outils-societe-pro-design.md` section 5 (« Accès du magasinier au portail sans abonnement : mode guichet d'après `GET /me/memberships`… Guichet : champ de saisie unique (lecteur de codes-barres, caméra, numéro tapé), onglets Réception, Remise, Livraison, journal du jour, lots. Reconnaît les deux types de colis ») et mises à jour du 06/12 (pas de code de retrait pour un colis hors Yadony : « J'ai livré » ; « Prévenir » = WhatsApp/SMS du téléphone du magasinier, un destinataire à la fois). Maquettes validées « Guichet du magasinier » (version 06/12) de https://claude.ai/artifact/DPZvHDAWhrMjs1TD2o7Qfz. Back : lot 3a (`feature/guichet-magasin-back`, PR jumelle à fusionner AVANT), contrat dans la section suivante.

## Global Constraints

- Textes en français dans le code, aucun tiret cadratin, marque « Yadony », libellés de bouton courts sur une ligne.
- Le guichet ne demande jamais d'abonnement ; les autres pages restent `pro-only`. Un magasinier non PRO qui se connecte arrive sur `/guichet`, jamais sur `/upgrade`.
- Le champ unique garde le focus (lecteur de codes-barres = clavier qui tape puis Entrée) et se vide après chaque lecture ; aucun clic n'est nécessaire pour enchaîner les colis.
- Délai d'annulation de 8 s avant d'envoyer un geste déclenché automatiquement par une lecture (« Annuler 8 s ») ; quitter la page envoie les gestes en attente.
- Yadony n'envoie aucun SMS ; « Prévenir » ouvre WhatsApp (ou `sms:` sur mobile) sur l'appareil, ou copie le lien.
- Ancien contrat toléré : `GET …/lookup` ou `…/journal` en 404 sans code (back sans le lot 3a) → le guichet affiche les listes seulement et le message « Mettez à jour le serveur » n'apparaît pas : le champ utilise la recherche de la liste (`q`) en repli ; `kind` absent = `APP`.
- Couverture Vitest : lignes, fonctions, instructions ≥ 90 %, branches ≥ 84 % ; CI `unit` et `e2e` vertes.
- Commits en français sans Co-Authored-By, terminés par `Claude-Session: https://claude.ai/code/session_01BMTrmyjrG9csjbD6YHU1wi`.

## Contrat back

Droits : société propriétaire, ou magasinier `ACCEPTED` du magasin, magasin `ACTIVE`, KYC vérifié. Erreurs : 403 `wrong-store`, 403 `storekeeper-kyc-required`, 404 `store-not-found` (drapeau magasins éteint, magasin inconnu ou archivé).

- `GET /me/memberships` → `[{linkId, companyId, companyName, role: TRAVELER|STOREKEEPER, storeId, storeName}]` (liens `ACCEPTED` ; magasinier seulement si le magasin est actif).
- `GET /company/stores/{storeId}/parcels?tab=TO_RECEIVE|TO_DELIVER&q=&page=0&size=50` → `PageResponse` (`content[]`, `page`, `size`, `totalElements`, `totalPages`, `last`). Ligne : `bidId` (absent si EXTERNAL), `externalParcelId` (absent si APP), `kind` (`APP`|`EXTERNAL`, absent sur back ancien = APP), `trackingNumber`, `content`, `weightKg`, `senderShortName`, `recipientShortName`, `status`, `departureDate`, `routeLabel`, `canNotifyRecipient`, `side` (`DEPARTURE`|`ARRIVAL`), `announcementId`, `tripParcelCount` (côté départ). `TO_RECEIVE` : Yadony ACCEPTED, HANDED_OVER sans TRANSIT au départ, HANDED_OVER/IN_TRANSIT sans STORE_ARRIVAL à l'arrivée ; hors Yadony `AT_DEPARTURE_STORE` (départ) et `WITH_TRAVELER` (arrivée). `TO_DELIVER` : Yadony ARRIVED et hors Yadony ARRIVED.
- `GET /company/stores/{storeId}/parcels/{bidId}/notify-link` → lien WhatsApp d'un colis Yadony (existant).
- `GET /company/stores/{storeId}/lookup?q=` → toujours 200 : `{"match":"NOT_FOUND"}` ; `{"match":"OTHER_STORE","kind","otherStoreName"?}` ; `{"match":"FOUND","kind","bidId"|"externalParcelId","trackingNumber","status","side","announcementId","routeLabel","senderShortName","recipientShortName"?,"actions":[RECEIVE|HAND_OVER|MARK_ARRIVED|DELIVER_WITH_CODE|DELIVER]}` ; 429 au-delà de 120/min.
- `GET /company/stores/{storeId}/journal?date=YYYY-MM-DD` → `[{at, kind, bidId|externalParcelId, trackingNumber, step, stepLabel, actorFirstName?}]`, du plus récent au plus ancien, jour dans le fuseau du magasin.
- Gestes Yadony (lire le contrat exact dans dony-back `tracking/TrackingController.java`, `dto/QrScanRequest`, et l'usage de l'app mobile `dony_app/lib/features/tracking/bloc/suivi_validation_cubit.dart` en mode magasin) : `POST /tracking/events` `eventType` `DEPART` (= RECEIVE au départ), `TRANSIT` (= HAND_OVER d'un colis au voyageur), `STORE_ARRIVAL` (= MARK_ARRIVED) ; lot `POST /tracking/announcements/{id}/handover-to-carrier` (« Remettre les N colis ») ; livraison `POST /tracking/{bidId}/confirm-delivery` avec le code (3 essais).
- Gestes hors Yadony : `POST /external-parcels/{id}/handover` (HAND_OVER), `/arrive` (MARK_ARRIVED), `/deliver` (DELIVER), `GET /external-parcels/{id}/share` (Prévenir) ; création au comptoir `POST /announcements/{id}/external-parcels` (statut initial `AT_DEPARTURE_STORE` pour un magasinier). Réutiliser `app/features/external-parcels/services/externalParcelsService.ts` et `NewExternalParcelPanel.vue` (lot 3b).

## Review Focus

1. Lecteur de codes-barres : saisie très rapide terminée par Entrée, deux colis lus en moins d'une seconde → deux recherches distinctes, champ vidé, focus gardé (test).
2. Colis d'un autre magasin de la société → « Ce colis part de {magasin} » (ou « est attendu à »), aucun geste ; d'une autre société ou inconnu → « Colis introuvable » (test).
3. Geste automatique annulé pendant les 8 s → rien n'est envoyé ; page quittée → envoi immédiat (test).
4. Code de retrait faux trois fois → message du back (colis bloqué), plus de saisie possible (test).
5. Magasinier non PRO : connexion → `/guichet`, jamais `/upgrade` ; pages `pro-only` toujours fermées (test middleware + OtpForm).

---

## Task 1 : accès au guichet (adhésions, redirection, layout, garde)

**Files:**
- Create: `app/features/guichet/services/membershipsService.ts`, `app/stores/guichet.ts`, `app/middleware/guichet-access.ts`, `app/layouts/guichet.vue`, `app/pages/guichet/index.vue`
- Modify: `app/features/auth/components/OtpForm.vue` (après connexion : PRO → `/cockpit` ; sinon, si une adhésion `STOREKEEPER` existe → `/guichet` ; sinon → `/upgrade`), `app/middleware/auth.global.ts` si nécessaire, `app/components/layout/AppSidebar.vue` (entrée « Guichet » pour la société : un lien par magasin, dans le groupe Société) ; `app/pages/societe/magasins/[id].vue` (bouton « Ouvrir le guichet »)
- Test: specs du store, du middleware, d'`OtpForm`, du layout et de `guichet/index.vue`

**Interfaces:** `useGuichetStore()` : `stores: GuichetStore[]` (`{storeId, storeName, companyName, role: 'STOREKEEPER'|'OWNER'}` ; OWNER = magasins lus par `useCompanyStore()`), `load(): Promise<void>` (une fois par compte, reset à la déconnexion et au changement d'utilisateur, comme la sonde société du lot 3c), `canOpen(storeId): boolean`. Middleware `guichet-access` : session requise, `canOpen(route.params.storeId)` sinon `/guichet`. `/guichet` : 0 magasin → message « Aucun guichet pour ce compte » + lien vers l'accueil ; 1 → redirection ; plusieurs → liste à choisir.

- [ ] Step 1 : tests : magasinier non PRO → `/guichet` après OTP ; PRO → cockpit ; ni PRO ni magasinier → `/upgrade` ; garde ouverte / fermée ; layout réduit (Guichet, Mon profil, mention « Accès magasinier, sans abonnement. Vous ne voyez que le guichet de votre magasin. ») ; pages `pro-only` inchangées.
- [ ] Step 2 → 5 : FAIL, implémenter, PASS, commit `feat(guichet): accès du magasinier sans abonnement`.

## Task 2 : services du guichet et lecture d'une saisie

**Files:**
- Create: `app/features/guichet/types/index.ts`, `app/features/guichet/services/guichetService.ts`, `app/features/guichet/lib/actions.ts`
- Test: specs correspondants

**Interfaces:** `lookup(storeId, q): Promise<LookupResult>` (404 sans code → `{match:'UNSUPPORTED'}` pour le repli ; 429 → erreur dédiée), `listParcels(storeId, tab, {q, page, size})`, `journal(storeId, date?)`, `notifyLink(storeId, bidId)`, `receive(bid)`, `handOver(parcel)`, `markArrived(parcel)`, `deliverWithCode(bidId, code)`, `deliver(externalParcelId)`, `handOverBatch(announcementId)` (chacun aiguille APP / EXTERNAL vers le bon endpoint) ; `actionForTab(result, tab): Action|null` (Réception ↔ RECEIVE ou MARK_ARRIVED, Remise ↔ HAND_OVER, Livraison ↔ DELIVER ou DELIVER_WITH_CODE).

- [ ] Step 1 : tests : chaque appel (verbe, chemin, corps, en reprenant le contrat exact lu dans le back et dans l'app mobile) ; aiguillage APP/EXTERNAL ; `kind` absent = APP ; table de `actionForTab`.
- [ ] Step 2 → 5 : FAIL, implémenter, PASS, commit `feat(guichet): services et règles du guichet`.

## Task 3 : page du guichet, champ unique et caméra

**Files:**
- Create: `app/pages/guichet/[storeId].vue`, `app/features/guichet/components/{GuichetHeader,ScanField,ScanResultCard,GuichetTabs,JournalList,UndoBanner}.vue`, `app/features/guichet/composables/{useGuichet,usePendingGestures}.ts`
- Modify: `app/features/trajets/components/QrScanner.vue` (formats `qr_code` et `code_128`, émet la valeur lue ; l'usage existant de `TripDetailBids` ne change pas)
- Test: specs des composants, de la page et des composables

Comportement : en-tête (magasin, ouvert/fermé, nom du magasinier et de la société) ; onglets Réception (n), Remise (n), Livraison (n) avec compteurs des listes ; champ unique (placeholder selon l'onglet, icône QR, bouton « Caméra ») qui garde le focus ; Entrée lance `lookup`. Résultat :
- FOUND et l'action de l'onglet existe → geste programmé avec bandeau « Colis reçu » / « Remis au voyageur » / « Arrivé au magasin » + « Annuler 8 s » (`usePendingGestures` : file, compte à rebours, envoi à l'échéance ou au départ de la page, annulation) ; `DELIVER_WITH_CODE` et `DELIVER` ne partent jamais seuls : carte avec saisie du code (Yadony) ou bouton « Colis livré » (hors Yadony).
- FOUND sans l'action de l'onglet → carte du colis avec les boutons des `actions` disponibles et le message « Ce colis est à {onglet} ».
- OTHER_STORE → « Ce colis part de {magasin} » ou « est attendu à {magasin} » selon le contexte, ou « Ce colis concerne un autre magasin » sans nom.
- NOT_FOUND → « Colis introuvable ». 429 → « Trop de lectures, patientez une minute ».
- UNSUPPORTED (back ancien) → recherche dans la liste de l'onglet (`q`).
- Journal du jour sous le champ (Heure / Numéro / badge App ou Hors Yadony / étape / auteur).

- [ ] Step 1 : tests des cinq lignes du Review Focus 1 à 3 et de chaque branche ci-dessus.
- [ ] Step 2 → 5 : FAIL, implémenter, PASS, commit `feat(guichet): page du guichet et saisie unique`.

## Task 4 : listes, lots, livraison et nouveau colis

**Files:**
- Create: `app/features/guichet/components/{ReceptionList,RemiseTrips,DeliveryList,DeliveryCodeDialog,NotifyButton}.vue`
- Modify: `app/pages/guichet/[storeId].vue`
- Test: specs

Comportement : Réception = liste `TO_RECEIVE` (deux types, badge) ; Remise = colis `TO_RECEIVE` côté départ regroupés par trajet (`announcementId`, `routeLabel`, date, `tripParcelCount`) avec « Remettre les N colis » (lot, confirmation) et remise un par un ; Livraison = liste `TO_DELIVER` : Yadony → « Saisir le code » (dialogue, 3 essais, message du back), hors Yadony → « Colis livré » (confirmation) ; « Prévenir » : Yadony → `notify-link` (WhatsApp) ; hors Yadony → `share` (WhatsApp, SMS sur mobile, copier). Bouton « Nouveau colis » de l'en-tête : choisit un trajet parmi ceux qui partent de ce magasin et apparaissent dans les listes (trajets de l'onglet Remise), puis ouvre `NewExternalParcelPanel` (lot 3b) ; s'il n'y a aucun trajet, message « Aucun trajet ne part de ce magasin pour l'instant ». Après chaque geste : listes et journal relus.

- [ ] Step 1 : tests : trois onglets (vide, chargé, erreur), lot, code faux ×3 (Review Focus 4), « Colis livré », Prévenir des deux types, Nouveau colis avec et sans trajet.
- [ ] Step 2 → 5 : FAIL, implémenter, PASS, commit `feat(guichet): listes, lots, livraison et nouveau colis`.

## Task 5 : e2e et vérification

- [ ] Step 1 : `tests/e2e/guichet.spec.ts` (`page.route` sur `**/me/memberships`, `**/company/stores/**`, `**/tracking/**`, `**/external-parcels/**`) : magasinier non PRO connecté arrive au guichet ; lecture d'un numéro au clavier + Entrée → « Colis reçu » puis envoi après le délai ; lecture d'un colis d'un autre magasin ; livraison hors Yadony ; société → bouton « Ouvrir le guichet » depuis la fiche du magasin.
- [ ] Step 2 : `pnpm test:coverage` (seuils verts) ; `pnpm e2e` (variables Firebase factices de la CI).
- [ ] Step 3 : commit `test(guichet): parcours e2e`.
