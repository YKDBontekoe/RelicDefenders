// No long-lived credentials. The requested audience binds the identity proof
// to one image digest at one origin. Never print the token or follow redirects.
const origin = 'https://relicdefenders.ykdbonte.dev';
const {
  ACTIONS_ID_TOKEN_REQUEST_URL: url,
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: auth,
  RELEASE_DIGEST: digest,
} = process.env;
if (!url || !auth || !/^sha256:[0-9a-f]{64}$/.test(digest)) throw Error('Missing GitHub identity or digest.');
const identity = new URL(url);
if (identity.protocol !== 'https:') throw Error('GitHub identity requires HTTPS.');
identity.searchParams.set('audience', origin + '/_release/' + digest);
const response = await fetch(identity, {
  headers: { Authorization: 'Bearer ' + auth },
  redirect: 'error',
  signal: AbortSignal.timeout(15000),
});
if (!response.ok) throw Error('GitHub identity request returned ' + response.status);
const { value } = await response.json();
if (!value || typeof value !== 'string') throw Error('Missing identity.');
const result = await fetch(origin + '/_release', {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + value, 'Content-Type': 'text/plain' },
  body: digest,
  redirect: 'error',
  signal: AbortSignal.timeout(20000),
});
if (result.status !== 202)
  throw Error('Release request returned ' + result.status + '. Inspect the release service journal.');
console.log('Server accepted the owner-approved image ' + digest);
