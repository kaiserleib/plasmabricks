// Fills the App Store listing for the current version from store/listing.md. Safe to re-run.
// Screenshots go up with asc-screenshot-set.mjs. Does not submit anything for review.
//   set -a; . ./.env.local; set +a; node tools/release/asc-listing.mjs
import { readFileSync } from 'node:fs';
import { asc } from './asc.mjs';

const BUNDLE = 'com.comedy302.plasmabricks';
const SITE = 'https://kaiserleib.github.io/plasmabricks/';
const PRIVACY = `${SITE}privacy.html`;
const md = readFileSync(new URL('../../store/listing.md', import.meta.url), 'utf8');
const section = (title) => {
  const m = md.match(new RegExp(`^## ${title}[^\\n]*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm'));
  if (!m) throw new Error(`listing.md has no "${title}" section`);
  return m[1].trim();
};
const step = async (name, fn) => {
  try {
    await fn();
    console.log(`ok    ${name}`);
  } catch (e) {
    console.log(`FAIL  ${name}: ${e.message}`);
  }
};

const app = (await asc('GET', `/v1/apps?filter[bundleId]=${BUNDLE}`)).data[0];
const infos = await asc('GET', `/v1/apps/${app.id}/appInfos?include=appInfoLocalizations`);
const info = infos.data[0];
const infoLoc = infos.included.find((i) => i.type === 'appInfoLocalizations');
const vers = await asc(
  'GET',
  `/v1/apps/${app.id}/appStoreVersions?include=appStoreVersionLocalizations`,
);
const ver = vers.data[0];
const verLoc = vers.included.find((i) => i.type === 'appStoreVersionLocalizations');

await step('subtitle and privacy policy URL', () =>
  asc('PATCH', `/v1/appInfoLocalizations/${infoLoc.id}`, {
    data: {
      type: 'appInfoLocalizations',
      id: infoLoc.id,
      attributes: { subtitle: section('Subtitle'), privacyPolicyUrl: PRIVACY },
    },
  }),
);

const cat = (id) => ({ data: { type: 'appCategories', id } });
await step('category: Games (Action, Casual)', () =>
  asc('PATCH', `/v1/appInfos/${info.id}`, {
    data: {
      type: 'appInfos',
      id: info.id,
      relationships: {
        primaryCategory: cat('GAMES'),
        primarySubcategoryOne: cat('GAMES_ACTION'),
        primarySubcategoryTwo: cat('GAMES_CASUAL'),
      },
    },
  }),
);

await step('version 1.0.0 and copyright', () =>
  asc('PATCH', `/v1/appStoreVersions/${ver.id}`, {
    data: {
      type: 'appStoreVersions',
      id: ver.id,
      attributes: { versionString: '1.0.0', copyright: '2026 302 Comedy LLC' },
    },
  }),
);

await step('description, keywords, promotional text, URLs', () =>
  asc('PATCH', `/v1/appStoreVersionLocalizations/${verLoc.id}`, {
    data: {
      type: 'appStoreVersionLocalizations',
      id: verLoc.id,
      attributes: {
        description: section('Description'),
        keywords: section('Keywords'),
        promotionalText: section('Promotional text'),
        supportUrl: PRIVACY,
        marketingUrl: SITE,
      },
    },
  }),
);

await step('content rights: no third-party content', () =>
  asc('PATCH', `/v1/apps/${app.id}`, {
    data: {
      type: 'apps',
      id: app.id,
      attributes: { contentRightsDeclaration: 'DOES_NOT_USE_THIRD_PARTY_CONTENT' },
    },
  }),
);

await step('age rating: nothing to declare', () =>
  asc('PATCH', `/v1/ageRatingDeclarations/${info.id}`, {
    data: {
      type: 'ageRatingDeclarations',
      id: info.id,
      attributes: {
        violenceCartoonOrFantasy: 'NONE',
        violenceRealistic: 'NONE',
        violenceRealisticProlongedGraphicOrSadistic: 'NONE',
        alcoholTobaccoOrDrugUseOrReferences: 'NONE',
        contests: 'NONE',
        gamblingSimulated: 'NONE',
        gunsOrOtherWeapons: 'NONE',
        medicalOrTreatmentInformation: 'NONE',
        profanityOrCrudeHumor: 'NONE',
        sexualContentGraphicAndNudity: 'NONE',
        sexualContentOrNudity: 'NONE',
        horrorOrFearThemes: 'NONE',
        matureOrSuggestiveThemes: 'NONE',
        advertising: false,
        gambling: false,
        lootBox: false,
        unrestrictedWebAccess: false,
        userGeneratedContent: false,
        messagingAndChat: false,
        parentalControls: false,
        ageAssurance: false,
        healthOrWellnessTopics: false,
        socialMedia: false,
        socialMediaAgeRestricted: false,
        sharedLocation: false,
        datingAndRelationships: false,
      },
    },
  }),
);

await step('review notes', async () => {
  const existing = await asc('GET', `/v1/appStoreVersions/${ver.id}/appStoreReviewDetail`).catch(
    () => null,
  );
  const attributes = { notes: section('Review notes'), demoAccountRequired: false };
  // Once it exists, Apple wants the contact fields with every change; those are set by hand.
  if (existing?.data?.attributes.notes === attributes.notes) return;
  if (existing?.data) {
    await asc('PATCH', `/v1/appStoreReviewDetails/${existing.data.id}`, {
      data: { type: 'appStoreReviewDetails', id: existing.data.id, attributes },
    });
  } else {
    await asc('POST', '/v1/appStoreReviewDetails', {
      data: {
        type: 'appStoreReviewDetails',
        attributes,
        relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: ver.id } } },
      },
    });
  }
});
