import { DictionaryList } from "../components/dictionary";
import { useData } from "../site/context";

export default function DictionaryPage() {
  const { entries } = useData();

  return <div className="page-content dictionary-page">
    <DictionaryList entries={entries} />
  </div>;
}
