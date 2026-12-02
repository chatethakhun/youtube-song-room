// Hash routing (#/room/abc): GitHub Pages cannot rewrite unknown paths to index.html,
// so path-based URLs would 404 when opened directly.
const current = () => location.hash.replace(/^#/, '') || '/';

export const router = $state({ path: current() });

window.addEventListener('hashchange', () => {
  router.path = current();
});

export function navigate(path: string) {
  location.hash = path;
}
