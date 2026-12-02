/**
 * The app lives at rupantorsoft.com/postpilot: the website's Vercel project
 * rewrites /postpilot/* to this app, which is built with this basePath.
 *
 * Next adds it to <Link>, router and redirect() calls by itself. Anything
 * else that names an in-app URL (fetch, window.location, plain <a>/<form>,
 * next/image src, metadata icons, route-handler redirects) goes through
 * withBase().
 */
export const BASE_PATH = "/postpilot";

export const withBase = (path: string) => `${BASE_PATH}${path}`;
