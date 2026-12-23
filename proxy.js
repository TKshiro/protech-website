import { next } from '@vercel/functions';
import rules from './frontend/blog-taxonomy-redirects.json' with { type: 'json' };
import vercelConfig from './vercel.json' with { type: 'json' };

const tagHubs = rules.tagHubs;
const categories = rules.categories;
const travelBlogRedirects = new Map(
    (vercelConfig.redirects || [])
        .filter((rule) => isMovedTravelBlogRedirect(rule))
        .map((rule) => [rule.source, rule.destination])
);

function isMovedTravelBlogRedirect(rule) {
    if (!rule || typeof rule.source !== 'string' || typeof rule.destination !== 'string') return false;
    if (rule.statusCode !== 301) return false;
    if (!rule.destination.startsWith('https://travel.pro-tech.jp/')) return false;
    return (
        rule.source.startsWith('/blog/') ||
        rule.source.startsWith('/en/blog/') ||
        rule.source.startsWith('/cn/blog/')
    );
}

function allowedDestination(map, key) {
    if (!key || !Object.prototype.hasOwnProperty.call(map, key)) return '';
    return map[key];
}

export function taxonomyRedirectLocation(input) {
    const url = input instanceof URL ? input : new URL(input, 'https://pro-tech.jp');
    if (url.pathname !== '/blog') return null;
    const tagHub = allowedDestination(tagHubs, url.searchParams.get('tag'));
    if (tagHub) return tagHub;
    const categoryHub = allowedDestination(categories, url.searchParams.get('category'));
    if (categoryHub) return categoryHub;
    return null;
}

export function travelBlogRedirectLocation(input) {
    const url = input instanceof URL ? input : new URL(input, 'https://pro-tech.jp');
    const destination = travelBlogRedirects.get(url.pathname);
    if (!destination) return null;
    const target = new URL(destination);
    target.search = url.search;
    return target.href;
}

function redirect(location, status) {
    return new Response(null, {
        status,
        headers: { Location: location }
    });
}

function taxonomyRedirect(location) {
    return new Response(null, {
        status: 308,
        headers: { Location: location }
    });
}

export default function proxy(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return next();
    const travelLocation = travelBlogRedirectLocation(request.url);
    if (travelLocation) return redirect(travelLocation, 301);
    const location = taxonomyRedirectLocation(request.url);
    if (!location) return next();
    return taxonomyRedirect(location);
}
