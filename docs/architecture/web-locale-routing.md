# Web locale routing

`apps/web/proxy.ts` decides the public URL for each language on the site. Every page renders under the internal `app/[lang]/` segment, so the route's `lang` param is always set.

## Public addresses

- English is the default language (`i18n.defaultLanguage`) and has no prefix. `/docs/transitions` is the public address. The proxy rewrites it internally to `/en/docs/transitions`, and the address bar keeps the unprefixed URL.
- Other languages keep their prefix. `/ko` and `/ko/docs/...` pass through to `[lang]=ko` unchanged.
- The internal English form is not a public URL. A direct request to `/en/...` redirects to the same path without `/en`, and `/en` redirects to `/`. Each page therefore has one canonical address.

## Locale header

The proxy sets an `x-locale` request header to the language the URL resolves to: the prefix when it is a non-default language, otherwise the default. The root error and not-found pages sit outside `[lang]` and have no `lang` param. They read this header, so they follow the URL's language and not only a cookie.

## Matcher exclusions

The proxy does not run for `api`, `_next/static`, `_next/image`, `favicon.ico`, `opengraph-image`, `twitter-image`, `apple-icon`, or any path that contains a dot.

## E2E paths

Some specs in [E2E diagnostics helpers](../instructions/diagnostics/e2e.md) name `/en/...` addresses, such as `/en/playground/composition` and `/en/docs/putting-it-together`. Those requests redirect to the unprefixed public URL before the page renders. Assert against the unprefixed URL whenever a test checks the address bar.

Permanent redirects for moved doc pages live separately in `apps/web/next.config.ts`.
