// Barcode -> nutrition. Asks Open Food Facts and USDA together so the test can compare them.
(function (root) {
  const num = (v) => (v === undefined || v === null || v === '' || isNaN(v) ? null : Math.round(Number(v) * 10) / 10);
  const bare = (c) => String(c || '').replace(/\D/g, '').replace(/^0+/, '');

  function readOff(data) {
    const p = data && data.product;
    if (!p || data.status === 0) return null;
    const n = p.nutriments || {};
    const per = num(n['energy-kcal_serving']) !== null ? '_serving' : '_100g';
    return {
      name: p.product_name || 'Unnamed product', brand: (p.brands || '').split(',')[0].trim(),
      per: per === '_serving' ? p.serving_size || '1 serving' : '100 g', per100: per === '_100g',
      cal: num(n['energy-kcal' + per]), protein: num(n['proteins' + per]), carbs: num(n['carbohydrates' + per]), fat: num(n['fat' + per])
    };
  }

  function readUsda(data, code) {
    // The search is by text, so keep only an exact barcode match (their codes vary in leading zeros)
    const f = ((data && data.foods) || []).find((x) => bare(x.gtinUpc) === bare(code));
    if (!f) return null;
    const unit = String(f.servingSizeUnit || '').toLowerCase();
    const byWeight = f.servingSize && ['g', 'grm', 'ml', 'mlt'].includes(unit);
    const k = byWeight ? f.servingSize / 100 : 1;
    const get = (id) => { const x = (f.foodNutrients || []).find((y) => y.nutrientId === id); return x && num(x.value) !== null ? num(x.value * k) : null; };
    const short = unit.startsWith('m') ? 'ml' : 'g';
    return {
      name: f.description || 'Unnamed product', brand: f.brandName || f.brandOwner || '',
      per: byWeight ? [f.householdServingFullText, num(f.servingSize) + ' ' + short].filter(Boolean).join(', ') : '100 g', per100: !byWeight,
      cal: get(1008), protein: get(1003), carbs: get(1005), fat: get(1004)
    };
  }

  async function getJson(url, okMissing) {
    const r = await fetch(url, { signal: AbortSignal.timeout(9000), cache: 'no-store' });
    if (!r.ok && !(okMissing && r.status === 404)) throw new Error('status ' + r.status);
    return r.json();
  }

  async function ask(source, code) {
    const read = source === 'off' ? readOff : (d) => readUsda(d, code);
    // USDA needs a key, so it always goes through our server. Open Food Facts can be asked directly.
    if (source === 'off') {
      try { return { food: read(await getJson('https://world.openfoodfacts.org/api/v2/product/' + code + '.json?fields=code,product_name,brands,serving_size,nutriments', true)), state: 'ok' }; } catch (e) { /* try our server */ }
    }
    try { return { food: read(await getJson('/.netlify/functions/food-lookup?source=' + source + '&code=' + code)), state: 'ok' }; } catch (e) { return { food: null, state: 'error' }; }
  }

  async function usda(code) {
    // The scanner reads US codes as 13 digits with a leading zero; USDA usually lists 12
    if (code.length !== 13 || code[0] !== '0') return ask('usda', code);
    const first = await ask('usda', code.slice(1));
    return first.food || first.state === 'error' ? first : ask('usda', code);
  }

  async function lookup(code) {
    const [off, us] = await Promise.all([ask('off', code), usda(code)]);
    const full = (x) => x.food && x.food.cal !== null;
    // A real serving size beats "per 100 g"
    const good = (x) => full(x) && !x.food.per100;
    const best = good(off) ? 'off' : good(us) ? 'usda' : full(off) ? 'off' : full(us) ? 'usda' : off.food ? 'off' : us.food ? 'usda' : null;
    return { off, usda: us, best, food: best === 'off' ? off.food : best === 'usda' ? us.food : null };
  }

  root.FoodLookup = { lookup, readOff, readUsda };
})(typeof window === 'undefined' ? globalThis : window);
