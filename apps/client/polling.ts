import { fail, page, profile, social, updateSocial, working } from './store';
let socialAt = 0,
  polling = false;
export async function pollSocial() {
  if (!profile.peek() || polling || working.peek() || document.hidden) return;
  const now = performance.now();
  if (now - socialAt < (['party', 'market'].includes(page.peek()) ? 3200 : 12000) && social.peek()) return;
  socialAt = now;
  polling = true;
  try {
    await updateSocial();
  } catch (e) {
    if (!social.peek()) fail(e);
  } finally {
    polling = false;
  }
}
