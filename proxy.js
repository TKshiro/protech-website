import { next } from '@vercel/functions';
import rules from './frontend/blog-taxonomy-redirects.json' with { type: 'json' };

const tagHubs = rules.tagHubs;
const categories = rules.categories;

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

function redirect(location) {
    return new Response(null, {
        status: 308,
        headers: { Location: location }
    });
}

export default function proxy(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return next();
    const location = taxonomyRedirectLocation(request.url);
    if (!location) return next();
    return redirect(location);
}
