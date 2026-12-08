# Documents de test (import)

| Fichier                                 | Ce qu'il teste                                                                                                             |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Rh3 - Demande d’absence exceptionnelle  | Choix avec « Autre : … » (champ conditionnel), justificatif en PJ, avis Favorable/Défavorable du manager, 3 signataires    |
| Rh4 - Demande d’avance sur salaire      | Montants, « Si oui, justification » conditionnel, étape DAF conditionnelle (« si avance > 50 % »), 4 signataires           |
| Rh5-Rh6 - Départ et entretien de sortie | **Deux formulaires dans un fichier** (séparation), cases à choix multiple ambiguës (matériel), grille d’accord à 4 niveaux |
| Test - document vide                    | Message « Le document est vide. »                                                                                          |
| Test - faux fichier                     | Message « Fichier illisible »                                                                                              |

Rh3 à Rh6 sont nouveaux : sans `ANTHROPIC_API_KEY`, l’application répond « Aucun formulaire reconnu ». Avec la clé, ils passent par l’analyse Claude.
