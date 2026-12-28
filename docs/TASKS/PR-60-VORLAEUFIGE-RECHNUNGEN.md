# PR-60 – Vorläufige oder geschätzte Rechnungen kennzeichnen

Stand: 11. Dezember 2026. Auftrag: Nutzerauftrag 11.12.2026 (Abgleich der
Abrechnung 2025). Priorität 7. Leitlinie Phase 3: kein Ausgleichskonto, die
App bleibt Abrechnungswerkzeug, keine Hausverwaltung.

## Anlass

Energiekosten eines Teilzeitraums (z. B. Strom einer Wärmepumpe vor dem
Eigentümerwechsel) werden mangels Jahresrechnung aus Zählerstand × Tarif
oder einer Zwischenrechnung geschätzt. Der Ausgleich gegen die
Jahresrechnung erfolgt erst im Folgejahr. Heute ist das nur als freie
Notiz möglich und geht beim nächsten Jahr verloren.

## Umfang

1. **Kennzeichen** (additiv): `CostEntry.provisional` bzw.
   `FuelDelivery.provisional` mit `basis` (`tariff_estimate`,
   `interim_invoice`, `other`) und `note`.
2. **Prüfung im laufenden Jahr:** Hinweis
   `costs.provisional_entry`, damit die Schätzung bei der Freigabe sichtbar
   ist.
3. **Folgejahr:** Beim Anlegen bzw. Prüfen des Folgezeitraums Hinweis
   `costs.provisional_entry_previous_period` mit Liste der vorläufigen
   Positionen des Vorjahres. Kein automatischer Ausgleichsposten.
4. **PDF:** Gesamtabrechnung intern kennzeichnet vorläufige Positionen; die
   Einzelabrechnung nicht (E-60-1).

## Freigegebene Pfade

`packages/schema`, `packages/validators`, `packages/pdf` (nur interne
Gesamtabrechnung), `apps/web/src/features/costs`,
`apps/web/src/features/heating`, `tests/`, `docs/`, `CHANGELOG.md`.

## Tests (zuerst schreiben)

- Vorläufige Position ergibt Hinweis im laufenden Jahr.
- Folgejahr listet die vorläufigen Positionen des Vorjahres.
- Schema-Roundtrip mit und ohne Kennzeichen.

## Entscheidungen (Nutzer, 11.12.2026: „nach Empfehlung“)

- **E-60-1 = A:** Kennzeichnung auch in der Einzelabrechnung: A) nein
  (Empfehlung), B) ja, mit Hinweis auf Ausgleich im Folgejahr.

## Status

offen.
