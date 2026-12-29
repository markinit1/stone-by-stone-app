// Backup route to the food databases, used only when the phone can't reach one directly.
// Set USDA_API_KEY in Netlify for a private quota; DEMO_KEY is a small shared one.
exports.handler = async (event) => {
  const { code = '', source = '' } = event.queryStringParameters || {};
  const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
  if (!/^\d{8,14}$/.test(code)) return reply(400, { error: 'bad code' });
  const urls = {
    off: `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,brands,serving_size,nutriments`,
    usda: `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${process.env.USDA_API_KEY || 'DEMO_KEY'}&dataType=Branded&pageSize=10&query=${code}`
  };
  if (!Object.prototype.hasOwnProperty.call(urls, source)) return reply(400, { error: 'bad source' });
  try {
    const r = await fetch(urls[source], { headers: { 'User-Agent': 'StoneByStone/0.1 (https://stonebystone-app.netlify.app)' }, signal: AbortSignal.timeout(8000) });
    // Open Food Facts answers 404 with a normal body when it doesn't know a product
    if (!r.ok && !(source === 'off' && r.status === 404)) return reply(502, { error: 'database answered ' + r.status });
    return reply(200, await r.json());
  } catch (e) {
    return reply(502, { error: 'database not reachable' });
  }
};
