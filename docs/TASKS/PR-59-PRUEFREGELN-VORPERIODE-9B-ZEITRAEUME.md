# PR-59 – Kleine Prüfregeln: Vorperiode, § 9b-Vorrang, Zeitraum-Überschneidung

Stand: 11. Dezember 2026. Auftrag: Nutzerauftrag 11.12.2026 (Abgleich der
Abrechnung 2025). Priorität 6. Nur Prüfhinweise, keine Rechenänderung.

## Umfang

1. **Vorperiodenwert** (§ 6a Abs. 3 Nr. 5 HeizKV, ADR-0005):
   - Herkunft des übernommenen Vorjahresverbrauchs erfassen
     (`previousConsumptionSource`: `meter_reading`, `service_report`,
     `derived_from_costs`, `estimate`; additiv, optional).
   - Warnung `heating.previous_period_deviation`, wenn der
     witterungsbereinigte Vergleich mehr als ±50 % Veränderung zeigt
     (Schwelle E-59-1).
   - Hinweis `heating.previous_period_derived`, wenn die Herkunft
     `derived_from_costs` oder `estimate` ist.
   - Abgrenzung zu PR-33 (Mehrjahresvergleich): dort Ausreißer über mehrere
     Jahre, hier nur der Vorperiodenwert der Einzelabrechnung.
2. **§ 9b-Vorrang der Zwischenablesung:** Hinweis
   `heating.section_9b_reading_preferred`, wenn ein Nutzerwechsel nach
   Gradtagen aufgeteilt wird und keine Begründung (`readingNotPossibleReason`)
   erfasst ist. § 9b Abs. 2 HeizKV lässt die rechnerische Aufteilung nur
   zu, wenn eine Zwischenablesung nicht möglich ist oder wegen des
   Zeitpunkts keine hinreichend genaue Ermittlung erlaubt.
3. **Überschneidende Leistungszeiträume:** Warnung
   `costs.service_period_overlap`, wenn innerhalb einer Kostenart zwei
   Belege mit sich überschneidendem Leistungszeitraum (`CostEntry.invoice`,
   ADR-0015) auf Mieter verteilt werden. Typisch: Versicherung,
   Grundsteuer, Wartungsverträge nach Eigentümerwechsel (PR-30). Vorher
   prüfen, ob die Belegprüfung (PR-41) Teile davon abdeckt; dann dort
   erweitern statt doppeln.

## Freigegebene Pfade

`packages/schema` (nur Punkt 1 und 2, additive Felder),
`packages/validators`, `apps/web/src/features/heating`,
`apps/web/src/features/costs`, `tests/`, `docs/`, `CHANGELOG.md`.

## Tests (zuerst schreiben)

- Vorperiode +100 % ergibt Warnung; +30 % nicht.
- Herkunft `derived_from_costs` ergibt Hinweis.
- Gradtagsaufteilung ohne Begründung ergibt Hinweis; mit Begründung nicht.
- Zwei Versicherungsbelege mit überlappendem Zeitraum ergeben Warnung;
  aneinandergrenzende Zeiträume nicht.

## Entscheidungen (Nutzer, 11.12.2026: „nach Empfehlung“)

- **E-59-1 = ±50 %:** Schwelle Vorperiode: ±50 % (Vorschlag).
- **E-59-2 = A:** Überschneidung bei fehlendem Leistungszeitraum: A) kein
  Befund (Empfehlung), B) Hinweis „Leistungszeitraum fehlt“.

## Status

offen.
