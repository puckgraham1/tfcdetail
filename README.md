# TFC direct quote requests

The site sends quote requests to tfcafarelli@gmail.com through the Vercel function at `/api/quote`. Customers enter an email and can provide a phone number. In Gmail, Reply uses the customer's email. Up to four optional vehicle photos can be attached, with a 3 MB total limit.

## Deploy

1. Create a Resend account and verify a sending domain. You can use `tfcdetails.com` or a dedicated subdomain. Add the DNS records Resend provides. Create a sending API key.
2. In your Vercel project's **Settings → Environment Variables**, set `RESEND_API_KEY` to the key and `QUOTE_FROM_EMAIL` to a sender on your verified domain, such as `TFC Mobile Detailing <quotes@tfcdetails.com>`. Select **Production**. Keep the key out of GitHub.
3. In the GitHub repository Vercel uses, replace `index.html`, `site.js`, and `style.css`, and add `api/quote.js` at the repository root. Upload the four files together. Keep your existing image files and folders. These three page files are based on the last TFC export with the logo preview and email button updates. Merge any newer edits before replacing them.
4. After Vercel deploys, send a test quote with your own contact details. Confirm it appears at tfcafarelli@gmail.com and that Reply addresses your test email. Try a second quote with a small photo to check attachment delivery. If you add or change the environment variables after deployment, redeploy.
