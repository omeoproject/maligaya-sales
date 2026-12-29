// The old address (maligaya-sales) only sends people to the new one, so old bookmarks and shared report links keep working.
export default { fetch(req) { const u = new URL(req.url); return Response.redirect("https://noahsbark.omeodev8.workers.dev" + u.pathname + u.search, 302); } };
