# PR-56 – § 6a-Pflichtangaben vor der PDF-Freigabe verbindlich machen

Stand: 11. Dezember 2026. Auftrag: Nutzerauftrag 11.12.2026 (Abgleich der
Abrechnung 2025). Priorität 3.

## Anlass

Die Funktionen sind vorhanden (ADR-0004 Durchschnittsnutzer, ADR-0011
Steuern und Abgaben, ADR-0010 CO₂-Preis je Los), wurden aber in einer
produktiven Abrechnung nicht befüllt. Die zugehörigen Prüfhinweise
(`heating.consumption_benchmark_missing`,
`heating.taxes_and_levies_missing`, CO₂-Preis) sind Warnungen und wurden
beim Statuswechsel bestätigt (`confirmedWarningKeys`). Fehlende oder
unvollständige Angaben nach § 6a berechtigen zur Kürzung um 3 %
(§ 12 Abs. 1 HeizKV).

## Umfang

1. **Einstufung:** Die Prüfhinweise, deren Fehlen ein Kürzungsrecht nach
   § 12 auslöst, erhalten eine Kennzeichnung `reductionRisk: true` im
   Regelverzeichnis (`legal-rules.ts`). Betroffen mindestens:
   Durchschnittsnutzer (§ 6a Abs. 3 Nr. 4), Steuern und Abgaben (Nr. 1 b),
   Vorperiodenvergleich (Nr. 5), Energieträgeranteile (Nr. 1 a).
2. **Freigabe:** Beim Statuswechsel zur PDF-Freigabe verlangen Hinweise mit
   `reductionRisk` statt einfacher Bestätigung eine **Begründung** im
   Audit-Ereignis (Variante A) oder blockieren (Variante B), siehe E-56-1.
3. **Anfangsbestände:** Für Lose aus dem Anfangsbestand ohne Rechnung
   (ADR-0011: `FuelStock` ohne Angaben) wird statt eines Fehlers der Text
   „Anfangsbestand ohne Rechnungsangaben“ im PDF ausgegeben, damit die
   Angabe vollständig, aber ehrlich ist (E-56-2).
4. **CO₂-Preis je Los:** Prüfhinweis, wenn ein verbrauchtes Los aus einem
   Vorjahr stammt, aber mit dem CO₂-Preis des Abrechnungsjahres bewertet
   wird (Lieferdatum vor Abrechnungsbeginn ohne eigenen Lospreis). Hinweis
   im Text: Für Brennstoff, der vor 2021 gekauft wurde, fiel kein CO₂-Preis
   nach BEHG an.
5. **Oberfläche:** Freigabedialog zeigt die betroffenen Hinweise getrennt
   („Kürzungsrisiko § 12 HeizKV“).

## Freigegebene Pfade

`packages/validators`, `packages/pdf` (nur Punkt 3),
`apps/web/src/features/release`, `tests/`, `docs/`, `CHANGELOG.md`.

## Tests (zuerst schreiben)

- Freigabe mit fehlendem Durchschnittsnutzer: ohne Begründung abgelehnt
  (A) bzw. blockiert (B); mit Begründung im Audit-Ereignis gespeichert.
- Los mit Lieferdatum im Vorjahr ohne Lospreis ergibt Prüfhinweis.
- PDF-Text für Anfangsbestand ohne Angaben.

## Entscheidungen (Nutzer, 11.12.2026: „nach Empfehlung“)

- **E-56-1 = A:** A) Begründungspflicht (Empfehlung: erhält Handlungsfreiheit
  bei Einzelfällen, dokumentiert die bewusste Entscheidung), B) Blocker.
- **E-56-2 = A:** Anfangsbestand ohne Rechnung: A) Hinweistext im PDF
  (Empfehlung), B) weiterhin Warnung ohne PDF-Text.
- **E-56-3 = zur Kenntnis:** Ob eine nachgereichte § 6a-Angabe die Kürzung abwendet, ist
  rechtlich nicht geklärt. Die App trifft dazu keine Aussage.

## Status

offen.
