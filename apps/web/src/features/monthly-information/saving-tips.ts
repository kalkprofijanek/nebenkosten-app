/** Spartipp je Kalendermonat; im Sommer zum Warmwasser. */
export const SAVING_TIPS_URL = 'https://www.verbraucherzentrale.de/beratung'

const TIPS = [
  'Ein Grad weniger Raumtemperatur spart rund 6 % Heizenergie.',
  'Lüften Sie kurz mit weit geöffnetem Fenster statt lange mit gekipptem und drehen Sie die Heizung dabei zu.',
  'Halten Sie Heizkörper frei. Möbel und Vorhänge davor halten die Wärme zurück.',
  'Drehen Sie die Thermostate in der Übergangszeit herunter, sobald die Sonne die Räume wärmt.',
  'Wenn Sie nicht mehr heizen, drehen Sie die Thermostate auf das Frostschutzzeichen.',
  'Duschen braucht meist deutlich weniger warmes Wasser als ein Vollbad.',
  'Ein sparsamer Duschkopf senkt den Warmwasserverbrauch ohne viel Aufwand.',
  'Waschen Sie sich die Hände auch einmal mit kaltem Wasser.',
  'Prüfen Sie vor der Heizzeit, ob alle Heizkörper gleichmäßig warm werden, und melden Sie uns Auffälligkeiten.',
  'Stellen Sie den Thermostat nur so hoch, wie Sie es brauchen. Auf Stufe 5 wird es nicht schneller warm.',
  'Schließen Sie nachts Rollläden und Vorhänge, ohne die Heizkörper zu verdecken.',
  'Senken Sie die Temperatur, wenn Sie länger weg sind, aber lassen Sie die Räume nicht auskühlen.',
] as const

export function savingTip(month: string): string {
  return TIPS[Number(month.slice(5, 7)) - 1]!
}
