/** Sur téléphone, c'est #page qui défile, pas le document (voir components/shop/shell.tsx). Ailleurs, null : la fenêtre. */
export function scroller() {
  const page = document.getElementById("page");
  return page && /auto|scroll/.test(getComputedStyle(page).overflowY) ? page : null;
}
