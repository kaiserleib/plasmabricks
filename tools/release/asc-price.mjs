// Sets the app's price (USD, other storefronts follow Apple's equivalents) and makes it
// available in every territory:  node tools/release/asc-price.mjs 2.99
import process from 'node:process';
import { asc } from './asc.mjs';

const price = process.argv[2] ?? '2.99';
const app = (await asc('GET', '/v1/apps?filter[bundleId]=com.comedy302.plasmabricks')).data[0];
const points = await asc(
  'GET',
  `/v1/apps/${app.id}/appPricePoints?filter[territory]=USA&limit=200`,
);
const point = points.data.find((p) => p.attributes.customerPrice === price);
if (!point) throw new Error(`no USA price point at ${price}`);
await asc('POST', '/v1/appPriceSchedules', {
  data: {
    type: 'appPriceSchedules',
    relationships: {
      app: { data: { type: 'apps', id: app.id } },
      baseTerritory: { data: { type: 'territories', id: 'USA' } },
      manualPrices: { data: [{ type: 'appPrices', id: '${price}' }] },
    },
  },
  included: [
    {
      type: 'appPrices',
      id: '${price}',
      attributes: { startDate: null },
      relationships: { appPricePoint: { data: { type: 'appPricePoints', id: point.id } } },
    },
  ],
});
console.log(`price: USD ${price} (proceeds ${point.attributes.proceeds})`);

const territories = (await asc('GET', '/v1/territories?limit=200')).data;
try {
  await asc('POST', '/v2/appAvailabilities', {
    data: {
      type: 'appAvailabilities',
      attributes: { availableInNewTerritories: true },
      relationships: {
        app: { data: { type: 'apps', id: app.id } },
        territoryAvailabilities: {
          data: territories.map((t) => ({ type: 'territoryAvailabilities', id: `\${${t.id}}` })),
        },
      },
    },
    included: territories.map((t) => ({
      type: 'territoryAvailabilities',
      id: `\${${t.id}}`,
      attributes: { available: true },
      relationships: { territory: { data: { type: 'territories', id: t.id } } },
    })),
  });
  console.log(`available in ${territories.length} territories`);
} catch (e) {
  console.log(`availability: ${e.message}`);
}
