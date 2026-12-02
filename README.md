# TFC Mobile Detailing

Static website exported from TFC Mobile Detailing · Private Preview, version 30.

## Preview locally

Open `index.html` in a browser. For an HTTP preview, run `python3 -m http.server 8000` in this folder and visit <http://localhost:8000>.

## GitHub and Vercel

1. Extract the ZIP and upload the contents of the `tfc-mobile-detailing` folder to your GitHub repository. Keep `index.html` at the repository root and preserve the asset folders.
2. Import that repository into Vercel. Select the **Other** framework preset and leave the build command empty. The repository root is the static site directory.
3. After deployment, open the new URL and try **Prepare Quote** on a phone. The quote form prepares an SMS draft for the customer to send from their messaging app.
