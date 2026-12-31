# MeowStreet-PDA

Mobile-first companion interface for MeowStreets.

## Files
- `index.html` – app structure
- `style.css` – responsive dark MeowStreet design
- `app.js` – navigation and read-only API calls

## Run
Open `index.html` through a local/static web server or deploy the folder as a static site.

## API
Uses `https://api.meowstreets.com/v1/` and sends the key in the `Authorization: Bearer ...` header.
The key is held in `sessionStorage` for the current browser session and is not included in the repository.

## Important
Use a dedicated API key with the lowest required permission level. Never commit or share the key. This app only reads data; it does not perform game actions.
