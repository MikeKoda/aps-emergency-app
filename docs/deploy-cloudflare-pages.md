# Deploy APS Viewer to Cloudflare Pages

## Prerequisites

- Cloudflare account with `aps.fhir.at` DNS zone
- Node.js installed (for `wrangler` CLI)

## 1. Install Wrangler CLI

```bash
npm install -g wrangler
```

## 2. Authenticate

```bash
wrangler login
```

This opens a browser for OAuth. You only need to do this once.

## 3. Deploy

From the repo root:

```bash
wrangler pages project create aps-viewer
wrangler pages deploy viewer/ --project-name=aps-viewer
```

First deploy creates the project. Subsequent deploys:

```bash
wrangler pages deploy viewer/ --project-name=aps-viewer
```

Cloudflare assigns a URL like `aps-viewer.pages.dev`. Note it for the next step.

## 4. Connect custom domain `aps.fhir.at`

### Option A: Cloudflare Dashboard

1. Go to **Cloudflare Dashboard** → **Pages** → **aps-viewer** → **Custom domains**
2. Click **Set up a custom domain**
3. Enter `aps.fhir.at`
4. Cloudflare auto-creates the DNS record (CNAME to `aps-viewer.pages.dev`)
5. SSL certificate is provisioned automatically

### Option B: Manual DNS

Add a CNAME record in your Cloudflare DNS zone:

```
Type:    CNAME
Name:    aps
Target:  aps-viewer.pages.dev
Proxy:   Yes (orange cloud)
```

## 5. Add Cloudflare Web Analytics

### In the Dashboard

1. Go to **Cloudflare Dashboard** → **Web Analytics**
2. Click **Add a site** → enter `aps.fhir.at`
3. Copy the JS snippet (looks like below)

### Add to the viewer

Add this before the closing `</body>` tag in `viewer/index.html`:

```html
<!-- Cloudflare Web Analytics -->
<script defer src='https://static.cloudflareinsights.com/beacon.min.js'
  data-cf-beacon='{"token": "YOUR_TOKEN_HERE"}'></script>
```

Replace `YOUR_TOKEN_HERE` with the token from the dashboard.

Then redeploy:

```bash
wrangler pages deploy viewer/ --project-name=aps-viewer
```

### What you get (free, no cookies, DSGVO-compliant)

- **Visits & page views** (unique visitors, total views)
- **Referrers** (where traffic comes from)
- **Countries & regions**
- **Device types** (desktop, mobile, tablet)
- **Browsers**
- **Core Web Vitals** (LCP, FID, CLS)
- **Path breakdown** (which pages are viewed)

No cookie banner required — Cloudflare Web Analytics uses no cookies, no local storage, and collects no personal data.

## 6. Verify

```bash
curl -I https://aps.fhir.at
```

Should return `200` with Cloudflare headers.

## Updating the site

After any changes to `viewer/`:

```bash
wrangler pages deploy viewer/ --project-name=aps-viewer
```

Or set up git integration (Cloudflare Dashboard → Pages → aps-viewer → Settings → Builds & deployments → Connect to Git) for auto-deploy on push.

## Rollback

Cloudflare keeps all deployments. To rollback:

1. Dashboard → Pages → aps-viewer → Deployments
2. Find the previous deployment
3. Click **...** → **Rollback to this deployment**

## Cost

Cloudflare Pages free tier:
- Unlimited bandwidth
- 500 deploys/month
- 1 build at a time
- Unlimited sites

Web Analytics: free, unlimited.
