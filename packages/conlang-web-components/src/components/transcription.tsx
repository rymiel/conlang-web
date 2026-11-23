export function Phonemic({ children }: { children: string }) {
  return <>/{children}/</>;
}

export function Phonetic({ children }: { children: string }) {
  return <>[{children}]</>;
}
