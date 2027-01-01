MEOWSTREET PDA — Reference-style build

Upload these three files to the ROOT of your GitHub Pages repository,
replacing the existing files:

- index.html
- style.css
- app.js

The layout follows the supplied Torn PDA references:

- Fixed dark player header
- Compact mobile cards
- Resource bars
- Cooldowns
- Events
- Messages
- Basic info
- Misc sections

The small cat/game icon in the header opens the game at:

https://meowstreets.com/

The Play page also attempts to show the game in an embedded frame.
If the game or browser blocks embedding, use the
"Open MeowStreets in a new tab" link.

API:

Base URL:
https://api.meowstreets.com/v1

Existing read-only routes used:

- /key
- /me
- /crew
- /me/mews
- /city

The API key is stored in sessionStorage for this browser session only.

The API is read-only and cannot perform game actions.

Live fields display when returned by the API.
Fields not included in the official response are not fabricated.
