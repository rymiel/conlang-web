export enum WordClass {
  Noun = "Noun",
  Verb = "Verb",
  Adjective = "Adjective",
}

export function wordClassOf(part: string): WordClass | null {
  if (part === "N") {
    return WordClass.Noun;
  } else if (part === "V") {
    return WordClass.Verb;
  } else if (part === "adj.") {
    return WordClass.Adjective;
  } else {
    return null;
  }
}
