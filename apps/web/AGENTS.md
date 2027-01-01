<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This Next.js version has breaking API, convention, and file-structure changes that may differ from your training data. Before writing code, read the relevant guide in `node_modules/next/dist/docs/`, resolved from this file's directory; `next` may not be visible from the monorepo root. Heed deprecation notices.

`next dev` writes and restores this block. Verify that behavior in `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing the block from a diff only recreates an uncommitted change; commit it with your work to keep the tree clean.

<!-- END:nextjs-agent-rules -->

# Web references

- Before changing `proxy.ts`, a locale URL, or a test that checks the address bar, read [web locale routing](../../docs/architecture/web-locale-routing.md).
