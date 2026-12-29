# PR-70 – Monatsinformation: Etappen, Zählertausch, Monatslauf

Stand: 29. Dezember 2026. Auftrag: Nutzer, 29.12.2026. Entscheidung:
[ADR-0014](../DECISIONS/ADR-0014-FERNABLESUNG-MONATSINFORMATION.md).

## Entscheidungen des Nutzers (29.12.2026)

| Frage               | Entscheidung                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| Empfänger           | nur Mieter, die sich gemeldet und dem E-Mail-Versand zugestimmt haben; kein Brief                        |
| Risiko              | mögliche Kürzung um 3 % (§ 12 Abs. 1 HeizKV) wird bewusst getragen                                       |
| Durchschnittsnutzer | eigene Messwerte der Vorjahre statt Anfrage beim Messdienst                                              |
| Verfügbarkeit       | App, Monatslauf und Versandskript öffentlich im Repository, ohne Daten des Nutzers und allgemein nutzbar |

## Teile

1. Einbau je Gebäude, Empfängerwahl am Objekt, Mailtext.
2. Zählertausch im Monat, Vergleichswert aus eigenen Messwerten,
   Zählernummer und Stände im PDF.
3. Monatslauf `pnpm verbrauchsinfo` und Outlook-Skript (Entwürfe, Versand nur
   mit ausdrücklichem Schalter, Schutz vor Doppelversand).

Freigegebene Pfade: `packages/schema/`, `packages/core/src/monthly-information/`,
`packages/validators/`, `packages/pdf/`, `apps/web/src/features/`, `scripts/`,
`tests/repository/`, `docs/`, `package.json`, `CHANGELOG.md`.
