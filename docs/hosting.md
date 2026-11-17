# GitHub Pages hosting

- Repository: <https://github.com/vxvware/printasaurus>
- Website: <https://printasaurus.app>
- Hosting: GitHub Pages, published with GitHub Actions from `main`
- DNS and domain registration: Porkbun
- Build runtime: Node.js 24 (see `.nvmrc`)

PDF processing runs in each visitor's browser. Only the contents of `dist/` are
published, including the PDF workers, PDF.js resources, and local fonts. Source
documents and generated booklets are not uploaded to GitHub.

## Deploy an update

Push a tested change to `main`, or run **Test and deploy GitHub Pages** manually
from the Actions tab on `main`. The workflow installs the locked dependencies,
Poppler, and Playwright Chromium; runs the engine tests, production build, and
browser tests; and uploads the build for deployment only when all checks pass.
Local document benchmarks are skipped in CI because their PDFs are not bundled.

Repository Settings → Pages must use **GitHub Actions** as the publishing source,
`printasaurus.app` as the custom domain, and **Enforce HTTPS**. The app expects to
be served at the domain root, not at a repository subpath. GitHub redirects the
default Pages URL to the configured custom domain. A `CNAME` file is not required
when publishing through Actions; the repository's Pages setting owns the domain.

## DNS and HTTPS

Keep Porkbun as the authoritative DNS provider. The website uses these records:

| Type  | Host  | Value                 |
| ----- | ----- | --------------------- |
| A     | `@`   | `185.199.108.153`     |
| A     | `@`   | `185.199.109.153`     |
| A     | `@`   | `185.199.110.153`     |
| A     | `@`   | `185.199.111.153`     |
| AAAA  | `@`   | `2606:50c0:8000::153` |
| AAAA  | `@`   | `2606:50c0:8001::153` |
| AAAA  | `@`   | `2606:50c0:8002::153` |
| AAAA  | `@`   | `2606:50c0:8003::153` |
| CNAME | `www` | `vxvware.github.io`   |

Configure the custom domain in GitHub **before** pointing DNS at Pages. Replace
conflicting parking records at the apex and `www`; preserve mail, verification,
and unrelated records. GitHub manages the HTTPS certificate and redirects `www`
to the apex. Wait for DNS validation and certificate issuance before enabling
HTTPS enforcement. `.app` domains require valid HTTPS to load in browsers.

Optional additional protection: an organization owner can verify the domain at
<https://github.com/organizations/vxvware/settings/pages>. Keep GitHub's generated
`_github-pages-challenge-vxvware` TXT record in Porkbun after verification.

Porkbun API credentials belong outside the repository. They are used only for DNS
administration and must never be included in the website or GitHub Actions.

## Verify the deployed app

With the local development dependencies and Chromium installed:

```sh
PRINTASAURUS_TEST_URL=https://printasaurus.app npm run test:browser -- tests/browser/production.spec.ts tests/browser/workflow.spec.ts
```

This tests the live site without starting local servers. It checks crop editing,
image and PDF inserts, duplex/manual-duplex/one-sided downloads, mobile layout,
and same-origin network requests. The one development-module geometry test is
skipped here; it is included in the pre-deployment CI checks.

Also verify that `https://www.printasaurus.app` redirects to
`https://printasaurus.app` and that the certificate is valid for both names.

## Roll back

Revert the problematic commit on `main` and push. The workflow tests and deploys
the reverted source. A failed build or test run does not replace the current
deployment. No user documents need to be migrated or restored.

If retiring Pages hosting, repoint or remove the website's DNS records before
unlinking its custom domain or deleting the repository.

References: [GitHub custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site),
[Vite deployment](https://vite.dev/guide/static-deploy.html#github-pages).
