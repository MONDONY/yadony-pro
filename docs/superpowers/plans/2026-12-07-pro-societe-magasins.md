# Yadony Pro : société, magasins, équipe et invitations (lot 3c) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Le patron d'une société (GP Pro validé) gère dans Yadony Pro ses magasins (créer, modifier, archiver, horaires), son équipe (voyageurs porteurs et magasiniers : inviter par pseudo ou par lien WhatsApp, confirmer, retirer, changer de magasin, voir l'activité) et voit les colis de chaque magasin.

**Architecture:** Nouvelle feature `app/features/societe/{types,services,composables,components,lib}` et pages `app/pages/societe/{magasins/index.vue, magasins/nouveau.vue, magasins/[id].vue, equipe.vue}` sous `middleware: ['pro-only']`. Groupe « Société » ajouté à `AppSidebar.vue`, visible seulement si le back répond à `GET /company/stores` (sonde mise en cache dans un store Pinia `company`) : drapeau `YADONY_COMPANY_STORES_ENABLED` éteint (404) ou compte non société (403) = aucune entrée, aucune page atteignable (redirection vers `/cockpit`).

**Tech Stack:** Nuxt 4, Vue 3.5, Pinia, Tailwind, radix-vue (`~/components/ui`), Vitest + happy-dom, Playwright.

**Spec:** `dony-back` `docs/superpowers/specs/2026-12-03-outils-societe-pro-design.md` section 5 (outils du patron) et `2026-11-29-magasins-magasiniers-design.md` (magasins, 4 passages). Maquettes validées, page « magasins » de https://claude.ai/artifact/DPZvHDAWhrMjs1TD2o7Qfz (version du 06/12 : « Expéditeur » retiré des rôles d'invitation, pas de SMS débités, pas de code pour un colis hors Yadony).

## Global Constraints

- Textes en français dans le code, aucun tiret cadratin, marque « Yadony », libellés de bouton courts sur une ligne.
- Rôles d'équipe : `TRAVELER` (« Voyageur ») et `STOREKEEPER` (« Magasinier ») seulement ; pas de rôle « Expéditeur ».
- Aucun SMS envoyé par Yadony : un lien d'invitation se partage par WhatsApp (`https://wa.me/?text=`) ou en le copiant.
- Ancien contrat toléré : 404 (drapeau éteint) ou 403 (pas une société) sur la sonde = fonction invisible, sans message d'erreur.
- Couverture Vitest : lignes, fonctions, instructions ≥ 90 %, branches ≥ 84 % ; CI `unit` et `e2e` vertes.
- Commits en français sans Co-Authored-By, terminés par `Claude-Session: https://claude.ai/code/session_01BMTrmyjrG9csjbD6YHU1wi`.

## Contrat back (dony-back origin/main, paquet `com.yadony.api.company`, lire les DTO dans `company/dto/*.java`)

- Magasins (`StoreController`) : `GET/POST /company/stores`, `PUT /company/stores/{id}`, `POST /company/stores/{id}/archive`. `StoreRequest` : `name, addressLabel, city, country, lat, lng, phoneE164, timezone, openingHours` (JSON, lire le format exact dans `StoreRequest`/`StoreRules`). `StoreResponse` : + `id, status, openNow, nextChangeLabel` (et le rôle départ/arrivée s'il existe : le lire).
- Équipe (`CompanyMemberController`) : `GET/POST /company/members` (`InviteRequest(username, role, storeId)`), `PUT /company/members/{linkId}/store` (`ChangeStoreRequest`), `GET /company/members/{linkId}/activity` (paginé, `MemberActivityResponse(bidId, trackingNumber, step, stepLabel, scannedAt, storeName)`), `POST /company/members/{linkId}/confirm|reject`, `DELETE /company/members/{linkId}`. Statuts : `INVITED, PENDING_CONFIRMATION, ACCEPTED, REFUSED, REMOVED, LEFT`.
- Liens d'invitation (`InviteLinkController`) : `POST /company/invite-links` (`InviteLinkRequest(role, storeId)` → `InviteLinkResponse(url, expiresAt, linkId)`), `GET /company/invite-links`, `POST /company/invite-links/{id}/revoke`.
- Colis d'un magasin (`StoreParcelController`) : `GET /company/stores/{storeId}/parcels?tab=TO_RECEIVE|TO_DELIVER&q=&page=&size=` (`StoreParcelResponse`).
- Erreurs : RFC 7807, `data.code` (ex. `store-not-found`, `wrong-store`, `feature-disabled`) ; lire dans `StoreRules`, `CompanyMemberService`, `CompanyCaller` les codes des refus d'accès d'un non-société et du pseudo inconnu.

## Review Focus

1. Compte GP Pro qui n'est pas une société, ou drapeau éteint : aucune entrée « Société », URL `/societe/*` tapée à la main → `/cockpit`, aucun message d'erreur (tests store + middleware).
2. Pseudo inconnu ou déjà membre à l'invitation : message clair sous le champ, la modale reste ouverte (test).
3. Horaires invalides (fermeture avant ouverture, jour vide) : refus avant l'appel, message sur la ligne (test lib).
4. Archiver un magasin qui a des magasiniers ou des colis : confirmation qui le dit ; refus du back (409) affiché (test).
5. Lien d'invitation : il ne sert qu'une fois et expire ; la liste montre l'expiration, « Révoquer » le retire (test).

---

## Task 1 : socle Société (types, services, sonde, navigation, garde)

**Files:**
- Create: `app/features/societe/types/index.ts`, `app/features/societe/services/{storesService,membersService,inviteLinksService}.ts`, `app/stores/company.ts`, `app/middleware/company-only.ts`
- Modify: `app/components/layout/AppSidebar.vue` (groupe « Société » : « Magasins » → `/societe/magasins`, « Équipe » → `/societe/equipe`, affiché si `useCompanyStore().isCompany`)
- Test: `tests/unit/features/societe/*.spec.ts`, `tests/unit/stores/company.spec.ts`, `tests/unit/middleware/company-only.spec.ts`, test existant de `AppSidebar`

**Interfaces (Produces):**
- types `Store`, `StoreInput`, `OpeningHours`, `CompanyMember`, `MemberRole = 'TRAVELER'|'STOREKEEPER'`, `MemberStatus`, `MemberActivity`, `InviteLink`, `StoreParcel` (champs = DTO back).
- services : `listStores()`, `createStore(input)`, `updateStore(id, input)`, `archiveStore(id)`, `listStoreParcels(storeId, {tab, q, page, size})` ; `listMembers()`, `inviteMember({username, role, storeId?})`, `changeMemberStore(linkId, storeId)`, `memberActivity(linkId, page)`, `confirmMember(linkId)`, `rejectMember(linkId)`, `removeMember(linkId)` ; `createInviteLink({role, storeId?})`, `listInviteLinks()`, `revokeInviteLink(linkId)`.
- store `useCompanyStore()` : `status: 'unknown'|'company'|'not-company'`, `isCompany: boolean`, `probe(): Promise<void>` (appelle `listStores()` une fois par session ; 200 → `company` et garde la liste, 403/404 → `not-company`, autre erreur → reste `unknown` et réessaie au prochain appel), `reset()` branché sur la déconnexion (`stores/auth.ts` `clear()`).
- middleware `company-only` : attend `probe()`, redirige vers `/cockpit` si pas société.

- [ ] Step 1 : tests : chaque service (verbe, chemin, corps) ; sonde 200/403/404/500 ; reset à la déconnexion ; menu sans « Société » si pas société ; garde qui redirige.
- [ ] Step 2 : `pnpm vitest run tests/unit/features/societe tests/unit/stores/company.spec.ts tests/unit/middleware` → FAIL.
- [ ] Step 3 : implémenter (services via `useApi()`).
- [ ] Step 4 : → PASS.
- [ ] Step 5 : commit `feat(societe): socle société, sonde et navigation`.

## Task 2 : liste des magasins et création en 3 étapes

**Files:**
- Create: `app/pages/societe/magasins/index.vue`, `app/pages/societe/magasins/nouveau.vue`, `app/features/societe/components/{StoreCard,StoreForm,OpeningHoursEditor,StorePreview}.vue`, `app/features/societe/lib/openingHours.ts`
- Test: `tests/unit/features/societe/{StoreCard,StoreForm,OpeningHoursEditor,openingHours}.spec.ts`, tests des pages

Maquette : en-tête « Magasins » + bouton « Créer un magasin » ; tuiles « Magasins actifs » (nombre), « Magasiniers » (acceptés, et invitations sans réponse) ; cartes : nom, ville, rôle (Départ / Arrivée si le back le porte), adresse, horaires du jour, « Ouvert » / « Fermé » (`openNow`, `nextChangeLabel`), magasiniers en avatars ; carte « Ajouter un magasin ». Création en 3 étapes : « Le lieu » (nom, adresse avec `GooglePlacesInput` existant de `features/trajets` pour lat/lng/ville/pays, complément), « Horaires » (par jour : fermé ou plages ; téléphone du magasin ; fuseau déduit du pays, modifiable), « Équipe » (facultative : inviter des magasiniers, réutilise la modale de la Task 4) ; aperçu à droite ; bouton « Créer le magasin ». Modifier = même formulaire prérempli (`/societe/magasins/[id]` onglet Réglages, Task 3).

**Interfaces:** `validateOpeningHours(h): Record<string,string>` (erreurs par jour), `todayLabel(h, tz, now)`.

- [ ] Step 1 : tests : liste vide → carte « Ajouter un magasin » seule ; carte complète ; formulaire : champs requis, horaires invalides refusés avant l'appel, création → redirection vers la fiche ; 422 du back affiché sur le champ.
- [ ] Step 2 → 5 : FAIL, implémenter, PASS, commit `feat(societe): magasins, liste et création`.

## Task 3 : fiche d'un magasin (Équipe, Colis, Liens, Réglages)

**Files:**
- Create: `app/pages/societe/magasins/[id].vue`, `app/features/societe/components/{StoreTeamTab,StoreParcelsTab,StoreLinksTab,StoreSettingsTab}.vue`
- Test: specs de chaque onglet, test de la page

Contenu : en-tête (nom, ville, ouvert/fermé) + « Modifier » et « Inviter » ; Équipe : tableau Magasinier / Statut / Dernier passage (dernière activité), actions « Retirer » (confirmation), « Annuler » pour une invitation, « Confirmer » / « Refuser » pour `PENDING_CONFIRMATION`, « Changer de magasin » ; Colis : onglets « À recevoir » / « À livrer », recherche, liste `StoreParcelResponse` (numéro, contenu, poids, expéditeur et destinataire courts, statut, trajet) ; Liens : liens d'invitation de ce magasin (URL, expiration, « Copier », « WhatsApp », « Révoquer ») ; Réglages : formulaire de la Task 2 prérempli + « Archiver le magasin » (confirmation qui cite le nombre de magasiniers et de colis du magasin).

- [ ] Step 1 : tests : chaque onglet (vide, chargé, erreur) ; actions et confirmations ; 409 à l'archivage affiché ; `store-not-found` → retour à la liste avec message.
- [ ] Step 2 → 5 : FAIL, implémenter, PASS, commit `feat(societe): fiche d'un magasin`.

## Task 4 : équipe et invitations

**Files:**
- Create: `app/pages/societe/equipe.vue`, `app/features/societe/components/{MembersTable,InviteMemberDialog,MemberActivityDrawer}.vue`
- Test: specs des composants, test de la page

Contenu (maquette « Voyageurs et expéditeurs », version 06/12, renommée « Équipe ») : onglets « Voyageurs », « Magasiniers », « Invitations » avec compteurs ; tableau Personne / Identité (KYC si le DTO le porte) / Magasin (magasiniers) / Statut (Acceptée, Invitée, À confirmer, Refusée, Retirée, Partie) ; actions Retirer, Annuler, Confirmer, Refuser, « Activité » (tiroir paginé `memberActivity`) ; bloc « À régler » (invitations sans réponse, à confirmer, liens non utilisés). Modale « Inviter une personne » : rôle Voyageur / Magasinier (note par rôle ; magasin obligatoire pour un magasinier), « Par pseudo » (champ Pseudo Yadony, « Envoyer l'invitation ») ou « Par lien WhatsApp » (« Créer le lien » puis « Envoyer sur WhatsApp » et « Copier le lien », mention « Un lien ne sert qu'une fois »).

- [ ] Step 1 : tests : onglets et compteurs ; pseudo inconnu / déjà membre → message sous le champ, modale ouverte ; magasinier sans magasin refusé ; lien créé → boutons WhatsApp (`https://wa.me/?text=` + URL encodée) et Copier ; Révoquer ; Confirmer/Refuser ; tiroir d'activité paginé.
- [ ] Step 2 → 5 : FAIL, implémenter, PASS, commit `feat(societe): équipe et invitations`.

## Task 5 : e2e et vérification

- [ ] Step 1 : `tests/e2e/societe.spec.ts` (modèle `tests/e2e/trajets.spec.ts`, `page.route` sur `**/company/**`) : compte société → menu « Société », créer un magasin, inviter un magasinier par pseudo, créer un lien ; compte non société (403) → pas de menu, `/societe/magasins` mène au cockpit.
- [ ] Step 2 : `pnpm test:coverage` (seuils verts) ; `pnpm e2e` (avec les variables Firebase factices de la CI).
- [ ] Step 3 : commit `test(societe): parcours e2e`.
