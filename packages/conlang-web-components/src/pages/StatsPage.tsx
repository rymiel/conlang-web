import { useSite } from "../site/context";
import { PartsContent, SyllableSection } from "../site/stats";

export default function StatsPage() {
  const { statsSections } = useSite();
  const sections = [SyllableSection, PartsContent, ...statsSections];
  return <div className="page-content stats-page">{sections.map((Section, i) => <Section key={i} />)}</div>;
}
