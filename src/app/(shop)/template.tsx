/** Remonté à chaque page : le nouveau contenu arrive en fondu. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
