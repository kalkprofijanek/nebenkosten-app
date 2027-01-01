# PR-53 – Folgelauf Sicherheitsaudit

Stand: 28. Oktober 2026. Auftrag: Sicherheitsaudit vom 28.10.2026.
Priorität 3. Abhängigkeit: PR-47 bis PR-49 umgesetzt.

Status 1. Januar 2027: offen, vorbereitet, nicht gestartet (siehe
„Vorbereitung und To-dos“).

## Anlass

Der Audit vom 28.10.2026 war ein Teildurchgang:

- Methode: Cloudflare `security-audit-skill`, Profil quick, auf Pakete,
  Skripte und CI beschränkt.
- Quellstand: `cce033c`.
- Lokale Prüfungen nur ohne installierte Abhängigkeiten; pdfmake, vitest und
  vite liefen nicht.

Zurückgestellt bzw. außerhalb des Umfangs:

- weitere mieterseitige PDF-Bausteine (`prepayment-adjustment.ts`,
  `monthly-information-statement.ts`, `tenant-statement-summary.ts`,
  `tenant-statement-consumption.ts`, `heating-summary.ts`,
  `taxes-and-levies.ts`, `approval-log.ts`);
- JSON-Datei-Adapter und File-System-Access-Adapter in
  `packages/persistence`;
- `apps/web` und `packages/core`, darunter: Import-Vorschau, PDF-Kontext,
  Sperrprüfung beim Monatsablesungs-Import gegenüber dem Rechen-Input
  (Ablesung am Vortag des Zeitraumbeginns), Web-PDF-Export.

## Umfang

1. Folgelauf mit Profil standard über `apps/web`, `packages/core` und die
   zurückgestellten Einheiten. Abhängigkeiten werden installiert, damit
   lokale Prüfungen mit pdfmake und vitest in der Sandbox laufen.
2. Die zwei offenen Spuren des ersten Laufs nach Umsetzung von PR-47 und
   PR-49 erneut prüfen.
3. Ergebnisbericht und Ledger außerhalb des Repositorys ablegen. Ins
   Repository kommen nur behobene Punkte (CHANGELOG) und neue Task-Dateien.
   Für unbehobene Befunde gilt `SECURITY.md`.

## Freigegebene Pfade

Keine Codeänderungen. Nur `docs/TASKS/` (neue Task-Dateien für Befunde).

## Vorbereitung und To-dos (1. Januar 2027)

Werkzeugwahl: Der Cloudflare `security-audit-skill` bleibt Hauptwerkzeug.
Decepticon ist verworfen: Es greift Netzwerke und Server an, die App hat kein
Backend. Geplant wurde mit Skill-Stand `ff8913c` und Quellstand `6a97db5`.
Das oben genannte Profil „standard“ gehört im Skill zum aufwendigeren
Sechs-Phasen-Audit. Vorgeschlagen ist stattdessen dessen heutiger Standardweg,
das „unit review“ mit Zweitprüfung und Folgeschritten; die Schätzung unten gilt
dafür.

| Variante              | Umfang                                                             | Dateien | KI-Prüfer | Dauer (Schätzung) |
| --------------------- | ------------------------------------------------------------------ | ------- | --------- | ----------------- |
| Teilaudit (empfohlen) | `apps/web`, `packages/core`, `persistence`, `pdf`, `import-export` | 246     | ca. 60    | ca. 1,2 Stunden   |
| Vollaudit             | gesamtes Repository                                                | 372     | ca. 78    | ca. 1,5 Stunden   |

Schätzung des Skills bei 4 Prüfern gleichzeitig und mittlerer Denktiefe.

- [ ] Freigabe des Inhabers für Ablauf, Umfang und Kontingent einholen.
- [ ] Freigabe für den Datenabfluss einholen: Namen und Versionen öffentlicher
      Abhängigkeiten an OSV und Paketregister; Download einzelner Paketquellen
      ohne Installationsskripte.
- [ ] Vorhandene Meldungen unter _Security → Code scanning_ sichten (Inhaber).
- [ ] Skill neu holen, Planung und Selbsttest der Prüfer wiederholen, dann
      Audit durchführen. Der Standardlauf führt keinen Code aus: Funde
      anschließend einzeln nachstellen.
- [ ] Ergänzend Module aus `trailofbits/skills` nutzen:
      `supply-chain-risk-auditor` und `variant-analysis`.
- [ ] Eigenen Task für Property-Tests der JSON-, CSV- und ZIP-Importe mit
      `fast-check` anlegen (neue Abhängigkeit, nur künstliche Daten).
