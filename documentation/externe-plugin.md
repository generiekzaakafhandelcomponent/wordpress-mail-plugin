# WordPress-mail als externe plugin

Verstuurt e-mail met een mailsjabloon uit de WordPress-mailservice. Deze externe plugin staat naast de bestaande plugin; aan de bestaande plugin
verandert niets.

## Instellen

Upload de plugin onder **Externe plugins** en maak een pluginconfiguratie aan.

| Instelling | Wat het doet |
|---|---|
| **Basis-URL** | Het adres van de WordPress-site met de mailservice. |
| **Standaardsjabloon** | Het WordPress-sjabloon voor mail die zonder sjabloon wordt verstuurd, zoals mail die je proces zelf opmaakt. Het sjabloon gebruikt SUBJECT als onderwerp en BODY als inhoud. |

## Gebruiken met de plugin Mail

Koppel in de pluginconfiguratie van **Mail** het contract **Mail** aan je WordPress-mail-configuratie.
Processen en bouwblokken koppel je daarna aan Mail. Vul **Standaardsjabloon** in als je de actie **Mail versturen** gebruikt.

## Wat kan wel en niet

Wel:

- Een WordPress-mailsjabloon versturen, met eigen waarden.
- Een e-mail versturen die je proces zelf opmaakt.

Niet:

- Meer dan één ontvanger, CC of BCC.
- Een eigen afzender of antwoordadres.
- Bijlagen.
