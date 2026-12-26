import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export async function draft(token, request = fetch) {
  if (!token?.trim()) throw new Error('Missing FACEBOOK_PAGE_ACCESS_TOKEN');
  async function graph(path, body) {
    const response = await request('https://graph.facebook.com/v24.0/' + path, {
      method: body ? 'POST' : 'GET', body, redirect: 'error',
      headers: { Authorization: 'Bearer ' + token.trim() },
      signal: AbortSignal.timeout(45000),
    });
    const result = await response.json();
    if (!response.ok || result.error || !result.id) {
      throw new Error('Graph API ' + path.split('?')[0] + ' failed, HTTP ' + response.status + ', code ' + (result.error?.code ?? 'unknown'));
    }
    return result;
  }

  const page = await graph('me?fields=id,name');
  if (page.id !== '1200671279789937' || page.name !== 'GridNova - Daily Sudoku') {
    throw new Error('Expected the GridNova Page token. No upload attempted.');
  }
  const dir = new URL('../community-post/facebook-001/', import.meta.url);
  const message = (await readFile(new URL('caption.txt', dir), 'utf8')).trim();
  const image = await readFile(new URL('puzzle-classic-v2.png', dir));
  const form = new FormData();
  form.set('published', 'false');
  form.set('source', new Blob([image], { type: 'image/png' }), 'puzzle-classic-v2.png');
  const photo = await graph(page.id + '/photos', form);
  const post = await graph(page.id + '/feed', new URLSearchParams({
    message, published: 'false', unpublished_content_type: 'DRAFT',
    'attached_media[0]': JSON.stringify({ media_fbid: photo.id }),
  }));
  if (!/^1200671279789937_\d+$/.test(post.id)) throw new Error('Unexpected draft ID');
  const saved = await graph(post.id + '?fields=id,is_published,message');
  if (saved.is_published !== false || saved.message !== message) throw new Error('Check draft ' + post.id + ' in Business Suite before retrying.');
  return saved.id;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const id = await draft(process.env.FACEBOOK_PAGE_ACCESS_TOKEN);
    process.stdout.write('Verified unpublished draft ' + id + '\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
