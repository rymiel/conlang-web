export function Phonemic({ children }: { children: string }) {
  return <>/{children}/</>;
}

export function Phonetic({ children }: { children: string }) {
  return <>[{children}]</>;
}

/** The phonetic transcription, or the phonemic one if phonetic doesn't exist. */
export function Pronunciation({ phonemic, phonetic }: { phonemic: string; phonetic: string | undefined }) {
  return phonetic === undefined ? <Phonemic>{phonemic}</Phonemic> : <Phonetic>{phonetic}</Phonetic>;
}
