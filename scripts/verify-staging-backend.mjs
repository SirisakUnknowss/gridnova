const project = 'ovonfkjwhckjgqozcsso';
if (process.env.VITE_SUPABASE_URL !== `https://${project}.supabase.co`) {
  throw new Error('Staging must use its isolated Supabase project. Check staging environment secrets.');
}
const key = process.env.VITE_SUPABASE_ANON_KEY ?? '';
if (!key) throw new Error('Staging frontend API key is missing.');
if (!key.startsWith('sb_publishable_')) {
  const payload = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString());
  if (payload.ref !== project || payload.role !== 'anon') {
    throw new Error('Staging frontend requires an anon key from its own project.');
  }
}
process.stdout.write('Isolated staging backend verified.\n');

// A valid OAuth provider can exist even when the game's schema is missing.
// Probe only public resources, without loading player data or following redirects.
const url = process.env.VITE_SUPABASE_URL;
const response = await fetch(url + '/rest/v1/profiles?select=id&limit=0', {
  headers: { apikey: key },
  redirect: 'error',
  signal: AbortSignal.timeout(15000),
});
if (!response.ok) {
  const { code } = await response.json().catch(() => ({}));
  // A private profiles table can legitimately reject anonymous reads.
  if (code !== '42501') {
    throw new Error('Staging profiles unavailable: HTTP ' + response.status + ' ' + (code ?? ''));
  }
}
