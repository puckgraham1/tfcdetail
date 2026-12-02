# TFC Mobile Detailing website update

## Upload to GitHub

These four website files are based on the previously exported TFC Mobile Detailing site. If you have edited the GitHub copies since that export, merge the changes before replacing those files.

1. Replace `index.html`, `style.css`, and `site.js` in your GitHub repository and add `tfc-share-logo-v1.jpg` in the same folder as `index.html`. Commit the files together to the branch that Vercel deploys.
2. After Vercel deploys the commit, open <https://tfcdetails.com/tfc-share-logo-v1.jpg> to verify that the image is public. Text someone a fresh link to <https://tfcdetails.com/> to check the preview. Messaging apps can reuse a cached preview for the same URL.
3. Open the quote section on a phone and on desktop. Prepare a sample quote and verify that both buttons open prefilled drafts addressed to TFC.

## How it works

The home page declares an absolute Open Graph image URL. The JPG uses the supplied square logo at its original dimensions.

The form builds the same quote request for both delivery buttons. **Text quote** opens an SMS draft to 503-840-9825. **Email quote** opens a draft to tfcafarelli@gmail.com in the visitor’s default email app or browser mail handler. The customer reviews and sends the draft. **Copy request** is available if an app doesn’t open.

The phone layout emphasizes text and the desktop layout emphasizes email. Visitors can choose either action. Email drafts require customers to add photos in their email app. The existing photo-share option remains available on supported devices.
